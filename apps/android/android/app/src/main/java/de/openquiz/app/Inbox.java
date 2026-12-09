package de.openquiz.app;

import android.content.Context;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Fragt das Postfach des Servers ab und zeigt neue Einträge an; gemeinsam genutzt von PollWorker und ListenService. */
final class Inbox {
    /** Sitzung abgelaufen, die Zugangsdaten sind gelöscht. */
    static final int UNAUTHORIZED = -1;
    /** Netz- oder Serverproblem, später noch einmal versuchen. */
    static final int RETRY = -2;
    /** Antwort nicht lesbar, ein neuer Versuch ändert daran nichts. */
    static final int FAILED = -3;

    /** Verhindert, dass Worker und Dienst denselben Eintrag zweimal anzeigen. */
    private static final Object LOCK = new Object();

    private Inbox() {}

    /**
     * Ein Abruf. Mit {@code waitSeconds > 0} hält der Server die Anfrage offen, bis etwas Neues da ist (Long-Polling).
     *
     * @return Anzahl neu angezeigter Einträge (0 oder mehr), sonst {@link #UNAUTHORIZED}, {@link #RETRY} oder {@link #FAILED}
     */
    static int poll(Context context, Prefs prefs, int waitSeconds) {
        String server = prefs.serverUrl();
        String token = prefs.token();
        if (server == null || token == null) return 0;

        long last = prefs.lastId();
        // Der erste Abruf merkt sich nur den Stand und wartet nicht.
        int wait = last < 0 ? 0 : waitSeconds;
        HttpURLConnection conn = null;
        try {
            String query = "?after=" + Math.max(last, 0) + (wait > 0 ? "&wait=" + wait : "");
            conn = (HttpURLConnection) new URL(server + "/api/notifications" + query).openConnection();
            conn.setConnectTimeout(15_000);
            conn.setReadTimeout(wait * 1000 + 15_000);
            conn.setRequestProperty("Authorization", "Bearer " + token);
            int status = conn.getResponseCode();
            if (status == 401) {
                // Sitzung abgelaufen: nicht weiter versuchen, die App meldet sich beim nächsten Start neu an.
                prefs.clear();
                return UNAUTHORIZED;
            }
            if (status != 200) return RETRY;

            StringBuilder sb = new StringBuilder();
            try (BufferedReader r = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8))) {
                String line;
                while ((line = r.readLine()) != null) sb.append(line);
            }
            JSONObject body = new JSONObject(sb.toString());
            JSONArray items = body.getJSONArray("items");
            synchronized (LOCK) {
                long known = prefs.lastId();
                if (known < 0) {
                    // Erster Abruf: nur den Stand merken, keine alten Meldungen nachliefern.
                    prefs.setLastId(body.optLong("latestId", 0));
                    return 0;
                }
                long newest = known;
                int shown = 0;
                for (int i = 0; i < items.length(); i++) {
                    JSONObject item = items.getJSONObject(i);
                    long id = item.getLong("id");
                    if (id <= known) continue; // hat der andere Abrufer schon angezeigt
                    NotificationHelper.show(context, item.getString("kind"), item.isNull("gameId") ? null : item.getString("gameId"));
                    newest = Math.max(newest, id);
                    shown++;
                }
                if (newest != known) prefs.setLastId(newest);
                return shown;
            }
        } catch (IOException e) {
            return RETRY;
        } catch (JSONException e) {
            return FAILED;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }
}
