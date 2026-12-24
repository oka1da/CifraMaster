package com.onrender.cifras_app2.twa;

import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.util.Log;
import android.view.Display;
import android.view.KeyEvent;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.Toast;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.SystemBarStyle;
import androidx.browser.customtabs.CustomTabsIntent;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.regex.Pattern;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {

    public static final String TAG = "CifraShell";
    public static final String APP_HOST = "localhost";
    public static volatile boolean isReaderVolumeScrollActive = false;
    public static volatile boolean isAudioPreviewPlaying = false;
    private static final Pattern ONLY_URL_PATTERN = Pattern.compile("^https?://\\S+$", Pattern.CASE_INSENSITIVE);

    private CifraBrowserOverlay cifraBrowserOverlay;
    private String lastHandledOAuthUrl;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(NativeGoogleAuthPlugin.class);
        registerPlugin(NativeSpeechPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(
            this,
            SystemBarStyle.dark(Color.TRANSPARENT),
            SystemBarStyle.dark(Color.TRANSPARENT)
        );
        getWindow().getDecorView().setBackgroundColor(Color.parseColor("#09090b"));

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                Bridge b = getBridge();
                WebView wv = b != null ? b.getWebView() : null;
                if (wv == null) {
                    setEnabled(false);
                    getOnBackPressedDispatcher().onBackPressed();
                    setEnabled(true);
                    return;
                }
                String js =
                    "(function(){"
                        + "function isVis(el){return !!(el && !el.classList.contains('view-hidden') && getComputedStyle(el).display!=='none');}"
                        + "var modalIds=['cm-dialog-modal','legal-doc-modal','home-help-modal','queue-help-modal','scroll-suggest-info-modal','scroll-auto-info-modal','chord-modal','online-preview-modal','online-modal','setlist-quick-queue-modal','pl-rename-modal','pl-playback-settings-modal','pl-play-mode-modal','queue-play-mode-modal','queue-add-picker-sheet','queue-builder-modal','playlist-view-modal','pl-add-picker-sheet','playlist-modal','song-modal','move-to-playlist-modal','custom-tab-modal','recent-settings-modal','playlist-settings-modal','stage-mode-modal','account-modal'];"
                        + "for(var i=0;i<modalIds.length;i++){"
                        + "  var el=document.getElementById(modalIds[i]);"
                        + "  if(isVis(el)){"
                        + "    if(modalIds[i]==='queue-add-picker-sheet'){"
                        + "      var subBack=document.getElementById('btn-queue-other-back');"
                        + "      if(isVis(subBack)){subBack.click();return 'handled';}"
                        + "    }"
                        + "    var closeBtn=el.querySelector('[id^=\"btn-close-\"], .modal-close, .close-btn, .pl-editor-back-btn');"
                        + "    if(closeBtn){closeBtn.click();return 'handled';}"
                        + "    el.classList.add('view-hidden');return 'handled';"
                        + "  }"
                        + "}"
                        + "var cfg=document.getElementById('settings-modal');"
                        + "if(cfg && cfg.classList.contains('open')){"
                        + "  var bc=document.getElementById('btn-close-settings-modal');"
                        + "  if(bc){bc.click();return 'handled';}"
                        + "  if(typeof closeSettingsModal==='function'){closeSettingsModal();return 'handled';}"
                        + "  cfg.classList.remove('open');return 'handled';"
                        + "}"
                        + "var drawer=document.getElementById('side-drawer');"
                        + "if(drawer && drawer.classList.contains('open')){"
                        + "  if(drawer.classList.contains('is-in-subview')){"
                        + "    if(typeof window.showDrawerSubview==='function'){window.showDrawerSubview('drawer-view-main');return 'handled';}"
                        + "    var drawerBack=drawer.querySelector('[data-drawer-back]');"
                        + "    if(drawerBack){drawerBack.click();return 'handled';}"
                        + "  }"
                        + "  var accountAccordion=document.getElementById('drawer-account-accordion');"
                        + "  if(accountAccordion && accountAccordion.classList.contains('is-expanded')){"
                        + "    var accountToggle=document.getElementById('btn-home-account');"
                        + "    if(accountToggle){accountToggle.click();return 'handled';}"
                        + "  }"
                        + "  if(typeof closeSideDrawer==='function'){closeSideDrawer();return 'handled';}"
                        + "  drawer.classList.remove('open');return 'handled';"
                        + "}"
                        + "var tv=document.getElementById('tuner-view');"
                        + "if(isVis(tv)){"
                        + "  var bt=tv.querySelector('[id*=\"close\"], [id*=\"back\"], .tuner-back-btn, .btn-back');"
                        + "  if(bt){bt.click();return 'handled';}"
                        + "  if(typeof closeTunerView==='function'){closeTunerView();return 'handled';}"
                        + "  tv.classList.add('view-hidden');return 'handled';"
                        + "}"
                        + "var mv=document.getElementById('metronome-view');"
                        + "if(isVis(mv)){"
                        + "  var bm=mv.querySelector('[id*=\"close\"], [id*=\"back\"], .metro-back-btn, .btn-back');"
                        + "  if(bm){bm.click();return 'handled';}"
                        + "  if(typeof closeMetronomeView==='function'){closeMetronomeView();return 'handled';}"
                        + "  mv.classList.add('view-hidden');return 'handled';"
                        + "}"
                        + "var rv=document.getElementById('reader-view');"
                        + "if(isVis(rv)){"
                        + "  var pops=['adjust-scope-pop','restore-confirm-pop','adjust-pop','font-pop','scroll-pop','key-pop','capo-pop'];"
                        + "  for(var j=0;j<pops.length;j++){"
                        + "    var p=document.getElementById(pops[j]);"
                        + "    if(isVis(p)){if(typeof closeCtrlPops==='function'){closeCtrlPops();return 'handled';}p.classList.add('view-hidden');return 'handled';}"
                        + "  }"
                        + "  if(typeof closeReader==='function'){closeReader();return 'handled';}"
                        + "  rv.classList.add('view-hidden');return 'handled';"
                        + "}"
                        + "var hv=document.getElementById('home-view');"
                        + "var sb=document.getElementById('home-search-backdrop');"
                        + "var sp=document.getElementById('home-search-popup');"
                        + "var so=document.getElementById('home-scoped-search-overlay');"
                        + "if((hv && (hv.classList.contains('is-search-mode') || hv.classList.contains('is-repertoire-searching'))) || isVis(sb) || isVis(sp) || isVis(so)){"
                        + "  if(typeof handleHomeSearchBack==='function' && handleHomeSearchBack()){return 'handled';}"
                        + "  if(typeof exitRepertoireSearchMode==='function'){exitRepertoireSearchMode();return 'handled';}"
                        + "  var cancelSearch=document.getElementById('home-cancel-search');"
                        + "  if(cancelSearch){cancelSearch.click();return 'handled';}"
                        + "}"
                        + "if(typeof state!=='undefined' && state && state.activeTab && state.activeTab!=='Todas'){"
                        + "  state.activeTab='Todas';"
                        + "  if(typeof renderHome==='function'){renderHome({force:true,skipEntryAnim:true});}"
                        + "  return 'handled';"
                        + "}"
                        + "return 'exit';"
                        + "})()";
                wv.evaluateJavascript(js, value -> {
                    if ("\"handled\"".equals(value)) {
                        Log.d(TAG, "Main back -> handled by web UI");
                    } else if (wv.canGoBack()) {
                        Log.d(TAG, "Main back -> webView.goBack()");
                        wv.goBack();
                    } else {
                        Log.d(TAG, "Main back -> exiting app");
                        setEnabled(false);
                        getOnBackPressedDispatcher().onBackPressed();
                        setEnabled(true);
                    }
                });
            }
        });

        cifraBrowserOverlay = new CifraBrowserOverlay(this, this::handlePasteFromOverlay);

        Bridge bridge = getBridge();
        WebView webView = bridge != null ? bridge.getWebView() : null;
        if (bridge != null && webView != null) {
            WebSettings settings = webView.getSettings();
            settings.setSupportMultipleWindows(true);
            settings.setJavaScriptCanOpenWindowsAutomatically(true);

            bridge.setWebViewClient(new CifraShellWebViewClient(bridge, this));
            webView.setWebChromeClient(new CifraShellChromeClient(bridge, this));
            webView.post(() -> {
                String curUrl = webView.getUrl();
                if (curUrl != null && curUrl.contains(APP_HOST)) {
                    Log.d(TAG, "onCreate post -> injecting ciframaster_is_twa=1");
                    webView.evaluateJavascript("try{sessionStorage.setItem('ciframaster_is_twa','1')}catch(e){}", null);
                }
            });

            ViewCompat.setOnApplyWindowInsetsListener(webView, (v, windowInsets) -> {
                Insets bars = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                );
                int bottom = bars.bottom;
                ViewGroup.LayoutParams lp = v.getLayoutParams();
                if (lp instanceof ViewGroup.MarginLayoutParams) {
                    ViewGroup.MarginLayoutParams mlp = (ViewGroup.MarginLayoutParams) lp;
                    mlp.leftMargin = bars.left;
                    mlp.topMargin = bars.top;
                    mlp.rightMargin = bars.right;
                    mlp.bottomMargin = bottom;
                    v.setLayoutParams(mlp);
                } else {
                    v.setPadding(bars.left, bars.top, bars.right, bottom);
                }
                return windowInsets;
            });
            ViewCompat.requestApplyInsets(webView);
        }

        handleOAuthCallbackIntent(getIntent(), "onCreate");
        handleIncomingFileIntent(getIntent());
        pedirAltaTaxa();
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (isReaderVolumeScrollActive && !isAudioPreviewPlaying && (keyCode == KeyEvent.KEYCODE_VOLUME_DOWN || keyCode == KeyEvent.KEYCODE_VOLUME_UP)) {
            Bridge b = getBridge();
            WebView wv = b != null ? b.getWebView() : null;
            if (wv != null) {
                int dir = keyCode == KeyEvent.KEYCODE_VOLUME_DOWN ? 1 : -1;
                String js = "(function(){var rv=document.getElementById('reader-view');if(!rv||rv.classList.contains('view-hidden'))return;var area=document.getElementById('reader-scroll-area');if(!area)return;var step=Math.max(120,Math.round(area.clientHeight*0.42));area.scrollBy({top:" + dir + "*step,behavior:'smooth'});})();";
                wv.evaluateJavascript(js, null);
                return true;
            }
        }
        return super.onKeyDown(keyCode, event);
    }

    private void handleIncomingFileIntent(Intent intent) {
        if (intent == null || !Intent.ACTION_VIEW.equals(intent.getAction())) return;
        Uri uri = intent.getData();
        if (uri == null) return;
        String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase(Locale.US) : "";
        if (!"content".equals(scheme) && !"file".equals(scheme)) return;
        try {
            String name = "arquivo.txt";
            try (Cursor c = getContentResolver().query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
                if (c != null && c.moveToFirst() && c.getString(0) != null) {
                    name = c.getString(0);
                }
            } catch (Exception ignored) {}
            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            try (InputStream in = getContentResolver().openInputStream(uri)) {
                if (in == null) return;
                byte[] buf = new byte[8192];
                int n;
                int total = 0;
                while ((n = in.read(buf)) > 0 && total < 2 * 1024 * 1024) {
                    baos.write(buf, 0, n);
                    total += n;
                }
            }
            String content = new String(baos.toByteArray(), StandardCharsets.UTF_8);
            final String fName = name;
            final String fContent = content;
            Bridge b = getBridge();
            WebView wv = b != null ? b.getWebView() : null;
            if (wv != null) {
                wv.postDelayed(() -> {
                    String js = "if(typeof window.__cmHandleIncomingFile==='function'){window.__cmHandleIncomingFile("
                        + JSONObject.quote(fName) + "," + JSONObject.quote(fContent) + ");}";
                    wv.evaluateJavascript(js, null);
                }, 700);
            }
        } catch (Exception e) {
            Log.d(TAG, "handleIncomingFileIntent failed: " + e.getMessage());
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        pedirAltaTaxa();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            pedirAltaTaxa();
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleOAuthCallbackIntent(intent, "onNewIntent");
        handleIncomingFileIntent(intent);
    }

    private void handleOAuthCallbackIntent(Intent intent, String source) {
        if (intent == null) {
            return;
        }
        Uri data = intent.getData();
        String dataString = intent.getDataString();
        if (data == null || dataString == null) {
            return;
        }
        String host = data.getHost() != null ? data.getHost().toLowerCase(Locale.US) : "";
        if (!APP_HOST.equals(host)) {
            return;
        }

        boolean hasQueryOAuth = data.getQueryParameter("code") != null || data.getQueryParameter("error") != null;
        String fragment = data.getFragment() != null ? data.getFragment() : "";
        boolean hasFragmentOAuth = fragment.contains("access_token=") || fragment.contains("error=");

        if (!hasQueryOAuth && !hasFragmentOAuth) {
            Log.d(TAG, "[" + source + "] App Link ignored (no OAuth params): " + dataString);
            return;
        }
        if (dataString.equals(lastHandledOAuthUrl)) {
            Log.d(TAG, "[" + source + "] OAUTH_CALLBACK duplicate ignored");
            return;
        }
        lastHandledOAuthUrl = dataString;

        Bridge bridge = getBridge();
        WebView mainWebView = bridge != null ? bridge.getWebView() : null;
        if (mainWebView != null) {
            Log.d(TAG, "[" + source + "] OAUTH_CALLBACK -> loading in main WebView: " + dataString);
            mainWebView.post(() -> mainWebView.loadUrl(dataString));
        }
    }

    private void handlePasteFromOverlay() {
        ClipboardManager clipboard = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
        String clipText = null;
        if (clipboard != null && clipboard.hasPrimaryClip()) {
            ClipData clip = clipboard.getPrimaryClip();
            if (clip != null && clip.getItemCount() > 0) {
                CharSequence cs = clip.getItemAt(0).coerceToText(this);
                if (cs != null) {
                    clipText = cs.toString();
                }
            }
        }

        String trimmed = clipText != null ? clipText.trim() : "";
        if (trimmed.isEmpty() || ONLY_URL_PATTERN.matcher(trimmed).matches()) {
            Log.d(TAG, "PASTE_REJECTED: empty or URL-only clipboard (len=" + trimmed.length() + ")");
            Toast.makeText(this, "Copie a cifra completa e tente de novo", Toast.LENGTH_SHORT).show();
            return;
        }

        Bridge bridge = getBridge();
        WebView mainWebView = bridge != null ? bridge.getWebView() : null;
        if (mainWebView == null) {
            Log.d(TAG, "PASTE_FAILED: main WebView is null");
            Toast.makeText(this, "Abra a cifra no app antes de colar", Toast.LENGTH_SHORT).show();
            return;
        }

        String quotedText = JSONObject.quote(clipText);
        String js =
            "(function(t){"
                + "var ta = document.getElementById('online-paste-manual-textarea');"
                + "var b  = document.getElementById('btn-online-apply-manual-paste');"
                + "if (!ta || !b) return 'no-ui';"
                + "ta.value = t;"
                + "b.click();"
                + "return 'ok';"
                + "})(" + quotedText + ")";

        Log.d(TAG, "PASTE_INJECT: evaluating JS into main WebView (chars=" + clipText.length() + ")");
        mainWebView.evaluateJavascript(js, value -> {
            Log.d(TAG, "PASTE_CALLBACK: result=" + value);
            if ("\"ok\"".equals(value)) {
                if (cifraBrowserOverlay != null) {
                    cifraBrowserOverlay.close();
                }
            } else {
                Toast.makeText(this, "Abra a cifra no app antes de colar", Toast.LENGTH_SHORT).show();
            }
        });
    }

    /**
     * Roteador central de URLs externas.
     * Retorna false apenas quando o WebView principal deve tratar a navegação normalmente.
     */
    public boolean routeExternalUrl(Uri uri, String source) {
        if (uri == null) {
            Log.d(TAG, "[" + source + "] IGNORE_NULL_URI");
            return true;
        }
        String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase(Locale.US) : "";
        if (!"http".equals(scheme) && !"https".equals(scheme)) {
            Log.d(TAG, "[" + source + "] IGNORE_NON_HTTP_SCHEME: " + uri);
            return true;
        }

        String host = uri.getHost() != null ? uri.getHost().toLowerCase(Locale.US) : "";
        String path = uri.getPath() != null ? uri.getPath() : "";

        if (APP_HOST.equals(host)) {
            Log.d(TAG, "[" + source + "] ALLOW_APP_HOST: " + uri);
            return false;
        }

        if (isGoogleSearchHost(host) && path.startsWith("/search")) {
            Log.d(TAG, "[" + source + "] OPEN_CIFRA_BROWSER: " + uri);
            if (cifraBrowserOverlay != null) {
                runOnUiThread(() -> cifraBrowserOverlay.open(uri.toString()));
            }
            return true;
        }

        if ("accounts.google.com".equals(host) && path.startsWith("/o/oauth2/")) {
            Log.d(TAG, "[" + source + "] OPEN_CUSTOM_TAB: " + uri);
            runOnUiThread(() -> {
                try {
                    CustomTabsIntent customTabsIntent = new CustomTabsIntent.Builder().build();
                    customTabsIntent.launchUrl(this, uri);
                } catch (ActivityNotFoundException e) {
                    Log.d(TAG, "[" + source + "] OPEN_CUSTOM_TAB_FAILED: " + e.getMessage());
                }
            });
            return true;
        }

        Log.d(TAG, "[" + source + "] OPEN_SYSTEM_BROWSER: " + uri);
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, uri);
            intent.addCategory(Intent.CATEGORY_BROWSABLE);
            startActivity(intent);
        } catch (ActivityNotFoundException e) {
            Log.d(TAG, "[" + source + "] OPEN_SYSTEM_BROWSER_FAILED: " + e.getMessage());
        }
        return true;
    }

    @Override
    public void onDestroy() {
        if (cifraBrowserOverlay != null) {
            cifraBrowserOverlay.close();
        }
        super.onDestroy();
    }

    private void pedirAltaTaxa() {
        if (getBridge() == null) return;
        Window w = getWindow();
        Display d = getWindowManager().getDefaultDisplay();
        Display.Mode atual = d.getMode(), melhor = atual;
        for (Display.Mode m : d.getSupportedModes()) {
            if (m.getPhysicalWidth() == atual.getPhysicalWidth()
                && m.getPhysicalHeight() == atual.getPhysicalHeight()
                && m.getRefreshRate() > melhor.getRefreshRate()) melhor = m;
        }
        float hz = melhor.getRefreshRate();
        WindowManager.LayoutParams lp = w.getAttributes();
        lp.preferredDisplayModeId = melhor.getModeId();
        lp.preferredRefreshRate = hz;
        w.setAttributes(lp);
        if (Build.VERSION.SDK_INT >= 35) {
            w.setFrameRateBoostOnTouchEnabled(true);
            w.setFrameRatePowerSavingsBalanced(false);
            getBridge().getWebView().setRequestedFrameRate(hz);
        }
        Log.d("CifraShell", "Taxa pedida: " + hz);
    }

    private boolean isGoogleSearchHost(String host) {
        return "google.com".equals(host)
            || host.endsWith(".google.com")
            || "google.com.br".equals(host)
            || host.endsWith(".google.com.br");
    }
}
