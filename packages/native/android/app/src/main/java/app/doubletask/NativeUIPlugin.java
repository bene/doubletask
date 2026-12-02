package app.doubletask;

import android.view.WindowManager;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Native counterpart for the web app's Screen Wake Lock, which Android's WebView doesn't support.
 * Theme and full screen go through Capacitor's SystemBars. The JS side lives in
 * packages/web/src/lib/native.ts.
 */
@CapacitorPlugin(name = "NativeUI")
public class NativeUIPlugin extends Plugin {

    @PluginMethod
    public void setKeepAwake(PluginCall call) {
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", false));
        getActivity().runOnUiThread(() -> {
            if (enabled) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            call.resolve();
        });
    }
}
