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
        NotificationChannel channel = new NotificationChannel(CHANNEL_ID, context.getString(R.string.channel_games_name), NotificationManager.IMPORTANCE_DEFAULT);
        channel.setDescription(context.getString(R.string.channel_games_description));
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

    static String title(Context context, String kind) {
        switch (kind) {
            case "your_turn": return context.getString(R.string.title_your_turn);
            case "game_started": return context.getString(R.string.title_game_started);
            case "reminder": return context.getString(R.string.title_reminder);
            case "game_finished": return context.getString(R.string.title_game_finished);
            case "idle": return context.getString(R.string.title_idle);
            case "last_call": return context.getString(R.string.title_last_call);
            case "streak": return context.getString(R.string.title_streak);
            case "club_invitation": return context.getString(R.string.title_club_invitation);
            default: return "OpenQuiz";
        }
    }

    /** {@code name} ist der Gegner bzw. der Einladende; ohne ihn (Server nicht erreichbar, Konto gelöscht) bleibt der Text allgemein. */
    static String body(Context context, String kind, String name) {
        switch (kind) {
            case "your_turn": return text(context, name, R.string.body_your_turn_named, R.string.body_your_turn);
            case "game_started": return text(context, name, R.string.body_game_started_named, R.string.body_game_started);
            case "reminder": return text(context, name, R.string.body_reminder_named, R.string.body_reminder);
            case "game_finished": return text(context, name, R.string.body_game_finished_named, R.string.body_game_finished);
            case "idle": return text(context, name, R.string.body_idle_named, R.string.body_idle);
            case "last_call": return text(context, name, R.string.body_last_call_named, R.string.body_last_call);
            case "streak": return text(context, name, R.string.body_streak_named, R.string.body_streak);
            case "club_invitation": return text(context, name, R.string.body_club_invitation_named, R.string.body_club_invitation);
            default: return "";
        }
    }

    private static String text(Context context, String name, int named, int general) {
        return name == null ? context.getString(general) : context.getString(named, name);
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
                .setContentTitle(title(context, kind))
                .setContentText(body(context, kind, name))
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
