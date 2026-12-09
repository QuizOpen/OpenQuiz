package de.openquiz.app;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.concurrent.TimeUnit;

/** Brücke zwischen der Web-Oberfläche und Benachrichtigungen (Abruf im Hintergrund bzw. FCM). */
@CapacitorPlugin(
        name = "Notify",
        permissions = {@Permission(strings = {Manifest.permission.POST_NOTIFICATIONS}, alias = "notifications")})
public class NotifyPlugin extends Plugin {
    private static final String WORK_NAME = "openquiz-poll";

    /** Link, mit dem die App gestartet wurde (gesetzt von MainActivity, bevor die Brücke lädt). */
    static String launchLink;

    /** Der aufgerufene https-Link eines VIEW-Intents, sonst `null`. */
    static String linkOf(Intent intent) {
        Uri uri = intent == null ? null : intent.getData();
        return Intent.ACTION_VIEW.equals(intent == null ? null : intent.getAction()) && uri != null ? uri.toString() : null;
    }

    @Override
    public void load() {
        String link = launchLink;
        launchLink = null;
        if (link != null) linkOpened(link);
    }

    /** Die App läuft schon und bekommt einen Link (Launch Mode singleTask). */
    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        String link = linkOf(intent);
        if (link != null) linkOpened(link);
    }

    /** Meldet der Oberfläche den Link; solange sie noch nicht lauscht, bleibt er gemerkt. */
    private void linkOpened(String url) {
        JSObject data = new JSObject();
        data.put("url", url);
        notifyListeners("linkOpened", data, true);
    }

    @PluginMethod
    public void setCredentials(PluginCall call) {
        String server = call.getString("serverUrl");
        String token = call.getString("token");
        if (server == null || server.isEmpty() || token == null || token.isEmpty()) {
            call.reject("serverUrl und token sind erforderlich");
            return;
        }
        Context context = getContext();
        new Prefs(context).setCredentials(server, token);
        NotificationHelper.ensureChannel(context);
        if (BuildConfig.USE_POLLING) schedulePolling(context);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                && getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "permissionResult");
            return;
        }
        resolveAllowed(call);
    }

    @PermissionCallback
    private void permissionResult(PluginCall call) {
        resolveAllowed(call);
    }

    private void resolveAllowed(PluginCall call) {
        JSObject res = new JSObject();
        res.put("notificationsAllowed", androidx.core.app.NotificationManagerCompat.from(getContext()).areNotificationsEnabled());
        call.resolve(res);
    }

    @PluginMethod
    public void clearCredentials(PluginCall call) {
        new Prefs(getContext()).clear();
        WorkManager.getInstance(getContext()).cancelUniqueWork(WORK_NAME);
        call.resolve();
    }

    @PluginMethod
    public void getFcmToken(PluginCall call) {
        FcmBridge.fetchToken(getContext(), token -> {
            JSObject res = new JSObject();
            res.put("token", token); // null in der F-Droid-Variante
            call.resolve(res);
        });
    }

    private static void schedulePolling(Context context) {
        Constraints constraints = new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build();
        PeriodicWorkRequest request = new PeriodicWorkRequest.Builder(PollWorker.class, 15, TimeUnit.MINUTES)
                .setConstraints(constraints)
                .build();
        WorkManager.getInstance(context).enqueueUniquePeriodicWork(WORK_NAME, ExistingPeriodicWorkPolicy.KEEP, request);
    }
}
