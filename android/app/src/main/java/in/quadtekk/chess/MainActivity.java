package in.quadtekk.chess;

import android.content.pm.ActivityInfo;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

/**
 * The app's only screen: a WebView with the bundled web app (Capacitor's BridgeActivity).
 *
 * Phones stay in portrait (the board and the controls are laid out for it); tablets, whose
 * smallest side is at least 600 dp, may turn.
 *
 * Registers the app's own plugin: AppUpdaterPlugin (in-app updates, #76).
 */
public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Local plugins must be registered before the bridge starts (super.onCreate).
        registerPlugin(AppUpdaterPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        boolean tablet = getResources().getConfiguration().smallestScreenWidthDp >= 600;
        setRequestedOrientation(
            tablet ? ActivityInfo.SCREEN_ORIENTATION_FULL_USER : ActivityInfo.SCREEN_ORIENTATION_USER_PORTRAIT
        );
    }
}
