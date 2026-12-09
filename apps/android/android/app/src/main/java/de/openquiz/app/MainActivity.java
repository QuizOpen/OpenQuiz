package de.openquiz.app;

import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Nur beim echten Start: Nach dem Wiederherstellen der Activity wäre der Link aus dem Start-Intent schon eingelöst.
        if (savedInstanceState == null) NotifyPlugin.launchLink = NotifyPlugin.linkOf(getIntent());
        registerPlugin(NotifyPlugin.class);
        super.onCreate(savedInstanceState);
        // Capacitor 9 (System Bars) erwartet Edge-to-Edge; die Ränder setzt Capacitor nativ (insetsHandling "native").
        EdgeToEdge.enable(this);
        // Zurück: erst im Verlauf der Oberfläche (SvelteKit schreibt pushState-Einträge) zurückgehen, erst auf der
        // ersten Seite die App verlassen. Ohne das Plugin @capacitor/app behandelt Capacitor die Taste nicht.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView webView = getBridge() == null ? null : getBridge().getWebView();
                if (webView != null && webView.canGoBack()) {
                    webView.goBack();
                    return;
                }
                setEnabled(false);
                getOnBackPressedDispatcher().onBackPressed();
                setEnabled(true);
            }
        });
    }
}
