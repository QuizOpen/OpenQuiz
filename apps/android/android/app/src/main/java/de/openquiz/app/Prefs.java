package de.openquiz.app;

import android.content.Context;
import android.content.SharedPreferences;

/** Server, Sitzung und zuletzt gesehene Benachrichtigung für den Hintergrund-Abruf. */
final class Prefs {
    private static final String FILE = "openquiz_notify";
    private final SharedPreferences sp;

    Prefs(Context context) {
        sp = context.getApplicationContext().getSharedPreferences(FILE, Context.MODE_PRIVATE);
    }

    String serverUrl() { return sp.getString("server", null); }
    String token() { return sp.getString("token", null); }
    /** -1: noch nie abgefragt. */
    long lastId() { return sp.getLong("last_id", -1L); }

    void setCredentials(String serverUrl, String token) {
        SharedPreferences.Editor e = sp.edit();
        // Anderer Server oder anderes Konto: Zähler zurücksetzen.
        if (!serverUrl.equals(serverUrl()) || !token.equals(token())) e.putLong("last_id", -1L);
        e.putString("server", serverUrl).putString("token", token).apply();
    }

    void setLastId(long id) { sp.edit().putLong("last_id", id).apply(); }

    /** Der Spieler hat die dauerhafte Verbindung (Vordergrunddienst) eingeschaltet. Gehört zum Gerät, nicht zum Konto. */
    boolean liveEnabled() { return sp.getBoolean("live", false); }
    void setLive(boolean on) { sp.edit().putBoolean("live", on).apply(); }

    /** Abmelden: Server, Sitzung und Zähler vergessen; die Geräteeinstellung `live` bleibt. */
    void clear() { sp.edit().remove("server").remove("token").remove("last_id").apply(); }
}
