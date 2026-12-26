package de.openquiz.app;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.service.notification.StatusBarNotification;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

/** Zeigt Benachrichtigungen an; gemeinsam genutzt von Hintergrund-Abruf und FCM. */
final class NotificationHelper {
    private static final String CHANNEL_ID = "games";

    private NotificationHelper() {}

    static void ensureChannel(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationChannel channel = new NotificationChannel(CHANNEL_ID, "Partien", NotificationManager.IMPORTANCE_DEFAULT);
        channel.setDescription("Du bist dran, neue Partien und Ergebnisse");
        context.getSystemService(NotificationManager.class).createNotificationChannel(channel);
    }

    /** Entfernt alle angezeigten Partie-Meldungen; die Dauermeldung des Vordergrunddienstes hat einen eigenen Kanal und bleibt. */
    static void clear(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        for (StatusBarNotification shown : manager.getActiveNotifications()) {
            if (CHANNEL_ID.equals(shown.getNotification().getChannelId())) manager.cancel(shown.getTag(), shown.getId());
        }
    }

    static String title(String kind) {
        switch (kind) {
            case "your_turn": return "Du bist dran";
            case "game_started": return "Neue Partie";
            case "reminder": return "Erinnerung";
            case "game_finished": return "Partie beendet";
            case "idle": return "Lange nicht gesehen";
            case "last_call": return "Letzte Chance";
            case "streak": return "Deine Serie wartet";
            case "club_invitation": return "Einladung in einen Club";
            default: return "OpenQuiz";
        }
    }

    /** {@code name} ist der Gegner bzw. der Einladende; ohne ihn (Server nicht erreichbar, Konto gelöscht) bleibt der Text allgemein. */
    static String body(String kind, String name) {
        boolean named = name != null;
        switch (kind) {
            case "your_turn": return (named ? name : "Dein Gegner") + " hat gespielt. Jetzt bist du an der Reihe.";
            case "game_started": return named ? "Du spielst gegen " + name + ". Wähle die erste Kategorie." : "Ein Gegner ist deiner Partie beigetreten.";
            case "reminder": return named ? name + " wartet auf deinen Zug, sonst läuft die Partie bald ab." : "Deine Partie wartet auf dich, sonst läuft sie bald ab.";
            case "game_finished": return "Wie ist deine Partie " + (named ? "gegen " + name + " " : "") + "ausgegangen? Sieh nach.";
            case "idle": return "Du bist in " + (named ? "deiner Partie gegen " + name : "einer Partie") + " am Zug.";
            case "last_call": return (named ? "Deine Partie gegen " + name : "Eine Partie") + " läuft in weniger als 4 Stunden ab.";
            case "streak": return "Du bist " + (named ? "gegen " + name + " " : "") + "am Zug. Beantworte heute eine Frage, um deine Serie zu halten.";
            case "club_invitation": return (named ? name : "Ein Freund") + " lädt dich in einen Club ein. Sieh nach.";
            default: return "";
        }
    }

    /** Gleiche Art und Partie ersetzen sich gegenseitig, so entstehen keine Doppelmeldungen (Abruf + FCM). */
    static void show(Context context, String kind, String gameId, String name) {
        NotificationManagerCompat manager = NotificationManagerCompat.from(context);
        if (!manager.areNotificationsEnabled()) return;
        ensureChannel(context);
        Intent open = new Intent(context, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        // Mit der Partie als Daten führt der Tipp dorthin (NotifyPlugin meldet den Link der Oberfläche).
        if (gameId != null) open.setAction(Intent.ACTION_VIEW).setData(Uri.parse("openquiz://game/" + gameId));
        // Eine Clubeinladung steht auf der Startseite, egal wo die App zuletzt war.
        else if ("club_invitation".equals(kind)) open.setAction(Intent.ACTION_VIEW).setData(Uri.parse("openquiz://invitations"));
        PendingIntent pending = PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        android.app.Notification n = new NotificationCompat.Builder(context, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stat_openquiz)
                .setContentTitle(title(kind))
                .setContentText(body(kind, name))
                .setContentIntent(pending)
                .setAutoCancel(true)
                .build();
        String tag = kind + ":" + (gameId == null ? "" : gameId);
        try {
            manager.notify(tag, 1, n);
        } catch (SecurityException ignored) {
            // Berechtigung wurde entzogen.
        }
    }
}
