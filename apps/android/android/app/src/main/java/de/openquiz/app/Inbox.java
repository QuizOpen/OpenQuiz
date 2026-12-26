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

/** Fragt das Postfach des Servers ab und zeigt neue Einträge an oder überspringt sie; genutzt von PollWorker, ListenService und MainActivity. */
final class Inbox {
    /** Sitzung abgelaufen, die Zugangsdaten sind gelöscht. */
    static final int UNAUTHORIZED = -1;
    /** Netz- oder Serverproblem, später noch einmal versuchen. */
    static final int RETRY = -2;
    /** Antwort nicht lesbar, ein neuer Versuch ändert daran nichts. */
    static final int FAILED = -3;

    /** Welche Arten von Meldungen {@link NotificationHelper} kennt; der Server liefert keine neueren. Wie in `native.ts`. */
    private static final int NOTIFICATION_VERSION = 2;

    /** Verhindert, dass Worker und Dienst denselben Eintrag zweimal anzeigen. */
    private static final Object LOCK = new Object();

    private Inbox() {}

    /**
     * Merkt sich alles, was jetzt im Postfach liegt, als gesehen, ohne es anzuzeigen. Für das Öffnen der App: Sonst meldete
     * der nächste Abruf noch, was der Spieler gerade in der App sieht. Blockiert, also nicht im Hauptthread aufrufen.
     */
    static void markSeen(Prefs prefs) {
        String server = prefs.serverUrl();
        String token = prefs.token();
        if (server == null || token == null) return;

        HttpURLConnection conn = null;
        try {
            conn = (HttpURLConnection) new URL(server + "/api/notifications?after=" + Math.max(prefs.lastId(), 0)).openConnection();
            conn.setConnectTimeout(15_000);
            conn.setReadTimeout(15_000);
            conn.setRequestProperty("Authorization", "Bearer " + token);
            if (conn.getResponseCode() != 200) return;
            long latest = new JSONObject(read(conn)).getLong("latestId");
            synchronized (LOCK) {
                // Inzwischen abgemeldet oder anders angemeldet: Der Stand gehört zur alten Sitzung.
                if (!token.equals(prefs.token())) return;
                if (latest > prefs.lastId()) prefs.setLastId(latest);
            }
        } catch (IOException | JSONException e) {
            // Nicht erreichbar: Dann zeigt der nächste Abruf die Einträge doch noch.
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private static String read(HttpURLConnection conn) throws IOException {
        StringBuilder sb = new StringBuilder();
        try (BufferedReader r = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8))) {
            String line;
            while ((line = r.readLine()) != null) sb.append(line);
        }
        return sb.toString();
    }

    /** {@code null} auch bei älteren Servern, die keinen Namen mitschicken. */
    private static String nameOf(JSONObject item) {
        return item.isNull("name") ? null : item.optString("name");
    }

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
            String query = "?v=" + NOTIFICATION_VERSION + "&after=" + Math.max(last, 0) + (wait > 0 ? "&wait=" + wait : "");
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

            JSONObject body = new JSONObject(read(conn));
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
                    NotificationHelper.show(context, item.getString("kind"), item.isNull("gameId") ? null : item.getString("gameId"), nameOf(item));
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
