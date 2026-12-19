package com.onrender.cifras_app2.twa;

import android.annotation.SuppressLint;
import android.content.Context;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.util.Log;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import androidx.activity.ComponentActivity;
import androidx.activity.OnBackPressedCallback;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import java.util.Locale;

public class CifraBrowserOverlay {

    private static final String TAG = "CifraShell";

    public interface PasteHandler {
        void onPasteRequested();
    }

    private final ComponentActivity activity;
    private final PasteHandler pasteHandler;
    private final OnBackPressedCallback backCallback;

    private LinearLayout rootContainer;
    private WebView overlayWebView;
    private LinearLayout bottomBar;

    public CifraBrowserOverlay(ComponentActivity activity, PasteHandler pasteHandler) {
        this.activity = activity;
        this.pasteHandler = pasteHandler;
        this.backCallback = new OnBackPressedCallback(false) {
            @Override
            public void handleOnBackPressed() {
                if (overlayWebView != null && overlayWebView.canGoBack()) {
                    Log.d(TAG, "Overlay back -> WebView.goBack()");
                    overlayWebView.goBack();
                } else {
                    Log.d(TAG, "Overlay back -> close()");
                    close();
                }
            }
        };
        activity.getOnBackPressedDispatcher().addCallback(activity, backCallback);
    }

    public boolean isVisible() {
        return rootContainer != null && rootContainer.getParent() != null;
    }

    @SuppressLint("SetJavaScriptEnabled")
    public void open(String url) {
        if (url == null || url.isEmpty()) {
            return;
        }
        Log.d(TAG, "CifraBrowserOverlay.open: " + url);

        if (rootContainer == null || overlayWebView == null) {
            buildViews();
        }

        if (rootContainer.getParent() == null) {
            ViewGroup content = activity.findViewById(android.R.id.content);
            if (content != null) {
                content.addView(
                    rootContainer,
                    new FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT
                    )
                );
                rootContainer.setElevation(dp(24));
                rootContainer.bringToFront();
                ViewCompat.requestApplyInsets(rootContainer);
            }
        }

        backCallback.setEnabled(true);
        overlayWebView.loadUrl(url);
    }

    public void close() {
        Log.d(TAG, "CifraBrowserOverlay.close()");
        backCallback.setEnabled(false);

        if (overlayWebView != null) {
            try {
                overlayWebView.stopLoading();
                overlayWebView.loadUrl("about:blank");
                overlayWebView.setWebViewClient(new WebViewClient());
                ViewGroup parent = (ViewGroup) overlayWebView.getParent();
                if (parent != null) {
                    parent.removeView(overlayWebView);
                }
                overlayWebView.destroy();
            } catch (Exception ignored) {}
            overlayWebView = null;
        }

        if (rootContainer != null) {
            ViewGroup parent = (ViewGroup) rootContainer.getParent();
            if (parent != null) {
                parent.removeView(rootContainer);
            }
            rootContainer = null;
            bottomBar = null;
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    @SuppressWarnings("deprecation")
    private void buildViews() {
        Context ctx = activity;

        rootContainer = new LinearLayout(ctx);
        rootContainer.setOrientation(LinearLayout.VERTICAL);
        rootContainer.setBackgroundColor(Color.parseColor("#09090b"));
        rootContainer.setClickable(true);
        rootContainer.setFocusable(true);

        overlayWebView = new WebView(ctx);
        LinearLayout.LayoutParams webParams = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            0,
            1.0f
        );
        overlayWebView.setLayoutParams(webParams);

        WebSettings settings = overlayWebView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setSupportMultipleWindows(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setGeolocationEnabled(false);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            settings.setSafeBrowsingEnabled(true);
        }

        CookieManager cookieManager = CookieManager.getInstance();
        cookieManager.setAcceptCookie(true);
        cookieManager.setAcceptThirdPartyCookies(overlayWebView, true);

        overlayWebView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (request == null || request.getUrl() == null) {
                    return true;
                }
                Uri uri = request.getUrl();
                String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase(Locale.US) : "";
                if ("http".equals(scheme) || "https".equals(scheme)) {
                    return false;
                }
                Log.d(TAG, "Overlay blocked non-http scheme: " + uri);
                return true;
            }
        });

        bottomBar = new LinearLayout(ctx);
        bottomBar.setOrientation(LinearLayout.HORIZONTAL);
        bottomBar.setGravity(Gravity.CENTER_VERTICAL);
        bottomBar.setBackgroundColor(Color.parseColor("#111114"));
        int padH = dp(12);
        int padV = dp(8);
        bottomBar.setPadding(padH, padV, padH, padV);

        View topDivider = new View(ctx);
        topDivider.setBackgroundColor(Color.parseColor("#27272a"));
        LinearLayout.LayoutParams divParams = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            dp(1)
        );

        Button btnBack = createBarButton(
            ctx,
            "Voltar",
            Color.parseColor("#1c1c21"),
            Color.parseColor("#e4e4e7"),
            Color.parseColor("#3f3f46")
        );
        LinearLayout.LayoutParams backParams = new LinearLayout.LayoutParams(0, dp(42), 1.0f);
        backParams.setMarginEnd(dp(10));
        btnBack.setLayoutParams(backParams);
        btnBack.setOnClickListener(v -> close());

        Button btnPaste = createBarButton(
            ctx,
            "Colar cifra",
            Color.parseColor("#d4a853"),
            Color.parseColor("#09090b"),
            Color.parseColor("#d4a853")
        );
        LinearLayout.LayoutParams pasteParams = new LinearLayout.LayoutParams(0, dp(42), 1.65f);
        btnPaste.setLayoutParams(pasteParams);
        btnPaste.setOnClickListener(v -> {
            Log.d(TAG, "Overlay 'Colar cifra' clicked");
            if (pasteHandler != null) {
                pasteHandler.onPasteRequested();
            }
        });

        bottomBar.addView(btnBack);
        bottomBar.addView(btnPaste);

        rootContainer.addView(overlayWebView);
        rootContainer.addView(topDivider, divParams);
        rootContainer.addView(
            bottomBar,
            new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            )
        );

        ViewCompat.setOnApplyWindowInsetsListener(rootContainer, (v, windowInsets) -> {
            Insets bars = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
            );
            int bottomInset = bars.bottom;

            rootContainer.setPadding(bars.left, bars.top, bars.right, 0);
            if (bottomBar != null) {
                bottomBar.setPadding(padH, padV, padH, padV + bottomInset);
                bottomBar.setMinimumHeight(dp(56) + bottomInset);
            }
            return WindowInsetsCompat.CONSUMED;
        });
    }

    private Button createBarButton(Context ctx, String text, int bgColor, int textColor, int strokeColor) {
        Button btn = new Button(ctx);
        btn.setText(text);
        btn.setAllCaps(false);
        btn.setTextColor(textColor);
        btn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f);
        btn.setTypeface(Typeface.DEFAULT_BOLD);
        btn.setGravity(Gravity.CENTER);
        btn.setPadding(dp(12), 0, dp(12), 0);

        GradientDrawable bg = new GradientDrawable();
        bg.setColor(bgColor);
        bg.setCornerRadius(dp(12));
        bg.setStroke(dp(1), strokeColor);
        btn.setBackground(bg);
        return btn;
    }

    private int dp(int value) {
        return Math.round(
            TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_DIP,
                value,
                activity.getResources().getDisplayMetrics()
            )
        );
    }
}
