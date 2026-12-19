package com.onrender.cifras_app2.twa;

import android.net.Uri;
import android.util.Log;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeWebViewClient;
import java.util.Locale;

public class CifraShellWebViewClient extends BridgeWebViewClient {

    private static final String TAG = "CifraShell";
    private final MainActivity activity;

    public CifraShellWebViewClient(Bridge bridge, MainActivity activity) {
        super(bridge);
        this.activity = activity;
    }

    @Override
    public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
        if (request == null) {
            return false;
        }
        Uri url = request.getUrl();
        if (url == null) {
            return false;
        }
        if (!request.isForMainFrame()) {
            return false;
        }
        return activity.routeExternalUrl(url, "shouldOverrideUrlLoading");
    }

    @Override
    public void onPageFinished(WebView view, String url) {
        super.onPageFinished(view, url);
        if (view == null || url == null) {
            return;
        }
        Uri parsed = Uri.parse(url);
        String host = parsed.getHost() != null ? parsed.getHost().toLowerCase(Locale.US) : "";
        if (MainActivity.APP_HOST.equals(host)) {
            Log.d(TAG, "onPageFinished(" + host + ") -> injecting ciframaster_is_twa=1");
            view.evaluateJavascript("try{sessionStorage.setItem('ciframaster_is_twa','1')}catch(e){}", null);
        }
    }
}
