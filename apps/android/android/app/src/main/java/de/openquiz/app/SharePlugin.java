package de.openquiz.app;

import android.content.Intent;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Öffnet den Teilen-Dialog von Android; die WebView kennt `navigator.share` nicht. */
@CapacitorPlugin(name = "Share")
public class SharePlugin extends Plugin {
    @PluginMethod
    public void send(PluginCall call) {
        String text = call.getString("text");
        if (text == null || text.isEmpty()) {
            call.reject("text fehlt");
            return;
        }
        Intent intent = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text);
        getActivity().startActivity(Intent.createChooser(intent, null));
        call.resolve();
    }
}
