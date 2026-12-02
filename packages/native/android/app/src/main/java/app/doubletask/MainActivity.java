package app.doubletask;

import android.content.res.Configuration;
import android.graphics.Color;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(NativeUIPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        // Paint the app's own background (see packages/web/src/styles.css) until the page does,
        // instead of a white flash in dark mode. No bridge means there's no WebView on this device.
        if (getBridge() == null) return;
        boolean dark = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        getBridge().getWebView().setBackgroundColor(Color.parseColor(dark ? "#191622" : "#f8f7fc"));
    }
}
