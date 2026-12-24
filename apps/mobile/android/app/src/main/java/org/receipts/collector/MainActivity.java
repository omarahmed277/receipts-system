package org.receipts.collector;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.Plugin;
import android.content.pm.ApplicationInfo;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) {
            try {
                registerPlugin(Class.forName("org.receipts.collector.SyntheticRepositoryPlugin").asSubclass(Plugin.class));
            } catch (ClassNotFoundException ignored) { }
        }
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }
}
