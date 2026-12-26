package de.openquiz.app;

import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.util.Map;

/**
 * Empfängt FCM-Datennachrichten. Sie enthalten nur Art, Partie und Spitzname ({"k": ..., "g": ..., "n": ...}),
 * der Text entsteht hier auf dem Gerät.
 */
public class OpenQuizMessagingService extends FirebaseMessagingService {
    @Override
    public void onMessageReceived(RemoteMessage message) {
        Map<String, String> data = message.getData();
        String kind = data.get("k");
        if (kind == null) return;
        NotificationHelper.show(getApplicationContext(), kind, data.get("g"), data.get("n"));
    }

    // Ein neues Token meldet die Web-Oberfläche beim nächsten Start (syncNative) beim Server an.
}
