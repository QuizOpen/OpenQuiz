package de.openquiz.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;

/**
 * Vordergrunddienst der F-Droid-Variante (optional, schaltet der Spieler ein): hält eine Anfrage an den Server offen
 * (Long-Polling auf {@code /api/notifications?wait=…}), damit Benachrichtigungen sofort ankommen statt erst beim nächsten
 * Abruf des WorkManagers (frühestens nach 15 Minuten, im Standby oft viel später).
 */
public class ListenService extends Service {
    private static final String CHANNEL_ID = "live";
    private static final int NOTIFICATION_ID = 2;
    /** So lange hält der Server die Anfrage höchstens offen (er begrenzt auf 30 s). */
    private static final int WAIT_SECONDS = 25;
    private static final long MAX_BACKOFF_MS = 120_000;

    private volatile Thread worker;

    /** Startet den Dienst, wenn er eingeschaltet ist und Zugangsdaten da sind. Ohne Wirkung in der Play-Variante. */
    static void startIfEnabled(Context context) {
        if (!BuildConfig.USE_POLLING) return;
        Prefs prefs = new Prefs(context);
        if (!prefs.liveEnabled() || prefs.token() == null) return;
        try {
            ContextCompat.startForegroundService(context, new Intent(context, ListenService.class));
        } catch (RuntimeException e) {
            // Android erlaubt den Start im Hintergrund gerade nicht; der nächste App-Start holt es nach.
        }
    }

    static void stop(Context context) {
        context.stopService(new Intent(context, ListenService.class));
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        Notification n = notification();
        if (Build.VERSION.SDK_INT >= 34) startForeground(NOTIFICATION_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        else startForeground(NOTIFICATION_ID, n);

        synchronized (this) {
            if (worker == null || !worker.isAlive()) {
                worker = new Thread(this::listen, "openquiz-listen");
                worker.start();
            }
        }
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        Thread t = worker;
        worker = null;
        if (t != null) t.interrupt();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void listen() {
        Context context = getApplicationContext();
        Prefs prefs = new Prefs(context);
        int failures = 0;
        while (Thread.currentThread() == worker) {
            if (!prefs.liveEnabled() || prefs.token() == null) break;
            long started = System.currentTimeMillis();
            int result = Inbox.poll(context, prefs, WAIT_SECONDS);
            if (Thread.currentThread() != worker) return;
            try {
                if (result == Inbox.UNAUTHORIZED) break;
                if (result == Inbox.RETRY || result == Inbox.FAILED) {
                    failures++;
                    Thread.sleep(Math.min(5_000L << Math.min(failures, 5), MAX_BACKOFF_MS));
                } else {
                    failures = 0;
                    // Kam die Antwort sofort und leer zurück (älterer Server ohne `wait`), nicht im Kreis fragen.
                    if (result == 0 && System.currentTimeMillis() - started < 1_000) Thread.sleep(10_000);
                }
            } catch (InterruptedException e) {
                return;
            }
        }
        if (Thread.currentThread() == worker) stopSelf();
    }

    private Notification notification() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(CHANNEL_ID, getString(R.string.channel_live_name), NotificationManager.IMPORTANCE_MIN);
            channel.setDescription(getString(R.string.channel_live_description));
            getSystemService(NotificationManager.class).createNotificationChannel(channel);
        }
        Intent open = new Intent(this, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pending = PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        return new NotificationCompat.Builder(this, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stat_openquiz)
                .setContentTitle("OpenQuiz")
                .setContentText(getString(R.string.live_waiting))
                .setContentIntent(pending)
                .setOngoing(true)
                .setShowWhen(false)
                .setPriority(NotificationCompat.PRIORITY_MIN)
                .build();
    }
}
