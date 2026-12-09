package de.openquiz.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Startet den Vordergrunddienst nach dem Hochfahren und nach einem App-Update neu, wenn er eingeschaltet ist. */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent == null ? null : intent.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(action) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
            ListenService.startIfEnabled(context);
        }
    }
}
