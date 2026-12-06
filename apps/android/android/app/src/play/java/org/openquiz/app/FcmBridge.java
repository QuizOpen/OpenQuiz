package org.openquiz.app;

import android.content.Context;
import com.google.firebase.FirebaseApp;
import com.google.firebase.messaging.FirebaseMessaging;

/** Play-Variante: holt das FCM-Token, sofern Firebase eingerichtet ist (google-services.json vorhanden). */
final class FcmBridge {
    interface TokenCallback { void onToken(String tokenOrNull); }

    private FcmBridge() {}

    static void fetchToken(Context context, TokenCallback callback) {
        try {
            if (FirebaseApp.initializeApp(context) == null && FirebaseApp.getApps(context).isEmpty()) {
                callback.onToken(null);
                return;
            }
            FirebaseMessaging.getInstance().getToken().addOnCompleteListener(task ->
                    callback.onToken(task.isSuccessful() ? task.getResult() : null));
        } catch (RuntimeException e) {
            callback.onToken(null);
        }
    }
}
