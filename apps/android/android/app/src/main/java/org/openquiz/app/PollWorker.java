package org.openquiz.app;

import android.content.Context;
import androidx.annotation.NonNull;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Fragt das Postfach des Servers ab (ohne Google-Dienste) und zeigt neue Einträge an. */
public class PollWorker extends Worker {
    public PollWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    @NonNull
    @Override
    public Result doWork() {
        Context context = getApplicationContext();
        Prefs prefs = new Prefs(context);
        String server = prefs.serverUrl();
        String token = prefs.token();
        if (server == null || token == null) return Result.success();

        long last = prefs.lastId();
        HttpURLConnection conn = null;
        try {
            URL url = new URL(server + "/api/notifications?after=" + Math.max(last, 0));
            conn = (HttpURLConnection) url.openConnection();
            conn.setConnectTimeout(15_000);
            conn.setReadTimeout(15_000);
            conn.setRequestProperty("Authorization", "Bearer " + token);
            int status = conn.getResponseCode();
            if (status == 401) {
                // Sitzung abgelaufen: nicht weiter versuchen, die App meldet sich beim nächsten Start neu an.
                prefs.clear();
                return Result.success();
            }
            if (status != 200) return Result.retry();

            StringBuilder sb = new StringBuilder();
            try (BufferedReader r = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8))) {
                String line;
                while ((line = r.readLine()) != null) sb.append(line);
            }
            JSONObject body = new JSONObject(sb.toString());
            JSONArray items = body.getJSONArray("items");
            if (last < 0) {
                // Erster Abruf: nur den Stand merken, keine alten Meldungen nachliefern.
                prefs.setLastId(body.optLong("latestId", 0));
                return Result.success();
            }
            long newest = last;
            for (int i = 0; i < items.length(); i++) {
                JSONObject item = items.getJSONObject(i);
                NotificationHelper.show(context, item.getString("kind"), item.isNull("gameId") ? null : item.getString("gameId"));
                newest = Math.max(newest, item.getLong("id"));
            }
            if (newest != last) prefs.setLastId(newest);
            return Result.success();
        } catch (IOException e) {
            return Result.retry();
        } catch (JSONException e) {
            return Result.failure();
        } finally {
            if (conn != null) conn.disconnect();
        }
    }
}
