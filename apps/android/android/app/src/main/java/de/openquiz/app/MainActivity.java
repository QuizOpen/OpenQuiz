package de.openquiz.app;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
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
    }
}
