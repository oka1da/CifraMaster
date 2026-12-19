package com.onrender.cifras_app2.twa;

import android.Manifest;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Message;
import android.util.Log;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.PermissionRequest;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import androidx.core.content.ContextCompat;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeWebChromeClient;
import java.util.Collections;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.atomic.AtomicBoolean;

public class CifraShellChromeClient extends BridgeWebChromeClient {

    private static final String TAG = "CifraShell";
    private final MainActivity activity;
    private final Set<WebView> pendingTempViews = Collections.synchronizedSet(new HashSet<>());

    public CifraShellChromeClient(Bridge bridge, MainActivity activity) {
        super(bridge);
        this.activity = activity;
    }

    @Override
    public void onPermissionRequest(PermissionRequest request) {
        if (request == null) {
            return;
        }
        boolean wantsAudio = false;
        for (String res : request.getResources()) {
            if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res)) {
                wantsAudio = true;
                break;
            }
        }
        if (wantsAudio && ContextCompat.checkSelfPermission(activity, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
            Log.d(TAG, "onPermissionRequest -> granting AUDIO_CAPTURE directly");
            activity.runOnUiThread(() -> request.grant(request.getResources()));
            return;
        }
        super.onPermissionRequest(request);
    }

    @Override
    public boolean onCreateWindow(WebView view, boolean isDialog, boolean isUserGesture, Message resultMsg) {
        if (resultMsg == null || !(resultMsg.obj instanceof WebView.WebViewTransport)) {
            return false;
        }

        Log.d(TAG, "onCreateWindow intercepted (isDialog=" + isDialog + ", isUserGesture=" + isUserGesture + ")");

        WebView tempWebView = new WebView(view.getContext());
        tempWebView.setVisibility(View.INVISIBLE);
        pendingTempViews.add(tempWebView);

        ViewGroup content = activity.findViewById(android.R.id.content);
        if (content != null) {
            content.addView(tempWebView, new FrameLayout.LayoutParams(1, 1));
        }

        AtomicBoolean handled = new AtomicBoolean(false);

        Runnable cleanup = () -> {
            pendingTempViews.remove(tempWebView);
            try {
                tempWebView.stopLoading();
                tempWebView.setWebViewClient(new WebViewClient());
                ViewGroup parent = (ViewGroup) tempWebView.getParent();
                if (parent != null) {
                    parent.removeView(tempWebView);
                }
                tempWebView.destroy();
            } catch (Exception ignored) {}
        };

        tempWebView.setWebViewClient(new WebViewClient() {
            private void handleOnce(WebView wv, Uri uri, String via) {
                if (uri == null || "about:blank".equalsIgnoreCase(uri.toString())) {
                    return;
                }
                if (handled.compareAndSet(false, true)) {
                    Log.d(TAG, "onCreateWindow captured URL via " + via + ": " + uri);
                    activity.routeExternalUrl(uri, "onCreateWindow:" + via);
                    wv.post(cleanup);
                }
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView wv, WebResourceRequest request) {
                if (request != null) {
                    handleOnce(wv, request.getUrl(), "shouldOverrideUrlLoading");
                }
                return true;
            }

            @Override
            @SuppressWarnings("deprecation")
            public boolean shouldOverrideUrlLoading(WebView wv, String url) {
                if (url != null) {
                    handleOnce(wv, Uri.parse(url), "shouldOverrideUrlLoadingLegacy");
                }
                return true;
            }

            @Override
            public void onPageStarted(WebView wv, String url, Bitmap favicon) {
                if (url != null) {
                    handleOnce(wv, Uri.parse(url), "onPageStarted");
                }
            }

            @Override
            public void onLoadResource(WebView wv, String url) {
                if (url != null) {
                    handleOnce(wv, Uri.parse(url), "onLoadResource");
                }
            }
        });

        // Safety cleanup if no URL ever arrives
        tempWebView.postDelayed(() -> {
            if (handled.compareAndSet(false, true)) {
                Log.d(TAG, "onCreateWindow timed out without URL; cleaning up tempWebView");
                cleanup.run();
            }
        }, 5000);

        WebView.WebViewTransport transport = (WebView.WebViewTransport) resultMsg.obj;
        transport.setWebView(tempWebView);
        resultMsg.sendToTarget();
        return true;
    }
}
