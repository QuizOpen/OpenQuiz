package org.openquiz.app;

import android.content.Context;

/** F-Droid-Variante: keine Google-Dienste, daher nie ein FCM-Token. */
final class FcmBridge {
    interface TokenCallback { void onToken(String tokenOrNull); }

    private FcmBridge() {}

    static void fetchToken(Context context, TokenCallback callback) {
        callback.onToken(null);
    }
}
