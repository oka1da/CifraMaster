package com.onrender.cifras_app2.twa;

import android.Manifest;
import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.IntentSender;
import android.content.pm.PackageManager;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Typeface;
import android.graphics.pdf.PdfDocument;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.util.Base64;
import android.util.Log;
import android.widget.Toast;
import androidx.activity.result.ActivityResult;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.Scope;
import java.util.Arrays;
import java.util.List;
import java.util.Map;

@CapacitorPlugin(name = "NativeGoogleAuth")
public class NativeGoogleAuthPlugin extends Plugin {

    private static final String TAG = "CifraShell";
    private static final List<Scope> DRIVE_SCOPES = Arrays.asList(
        new Scope("https://www.googleapis.com/auth/drive.file"),
        new Scope("https://www.googleapis.com/auth/userinfo.email"),
        new Scope("https://www.googleapis.com/auth/userinfo.profile")
    );

    private ActivityResultLauncher<IntentSenderRequest> authLauncher;
    private ActivityResultLauncher<String[]> permLauncher;
    private ActivityResultLauncher<Intent> folderLauncher;
    private PluginCall pendingCall;
    private PluginCall pendingPermCall;
    private PluginCall pendingFolderCall;

    @Override
    public void load() {
        super.load();
        authLauncher = getBridge().getActivity().registerForActivityResult(
            new ActivityResultContracts.StartIntentSenderForResult(),
            this::handleAuthResult
        );
        permLauncher = getBridge().getActivity().registerForActivityResult(
            new ActivityResultContracts.RequestMultiplePermissions(),
            this::handlePermResult
        );
        folderLauncher = getBridge().getActivity().registerForActivityResult(
            new ActivityResultContracts.StartActivityForResult(),
            this::handleFolderResult
        );
    }

    @PluginMethod
    public void setKeepScreenOn(PluginCall call) {
        Activity activity = getActivity();
        boolean enabled = call.getBoolean("enabled", false);
        MainActivity.isReaderVolumeScrollActive = enabled;
        if (activity != null) {
            activity.runOnUiThread(() -> {
                try {
                    if (enabled) {
                        activity.getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                    } else {
                        activity.getWindow().clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                    }
                } catch (Exception ignored) {}
            });
        }
        JSObject ret = new JSObject();
        ret.put("enabled", enabled);
        call.resolve(ret);
    }

    @PluginMethod
    public void setAudioPreviewPlaying(PluginCall call) {
        boolean playing = call.getBoolean("playing", false);
        MainActivity.isAudioPreviewPlaying = playing;
        JSObject ret = new JSObject();
        ret.put("playing", playing);
        call.resolve(ret);
    }

    @PluginMethod
    public void requestMicPermission(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Activity unavailable");
            return;
        }
        if (ContextCompat.checkSelfPermission(activity, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
            JSObject ret = new JSObject();
            ret.put("granted", true);
            call.resolve(ret);
            return;
        }
        pendingPermCall = call;
        permLauncher.launch(new String[] { Manifest.permission.RECORD_AUDIO });
    }

    @PluginMethod
    public void requestStoragePermission(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Activity unavailable");
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            // Android 10+: abre o seletor nativo de pasta do Android (SAF) para conceder acesso real ao armazenamento
            try {
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
                intent.addFlags(
                    Intent.FLAG_GRANT_READ_URI_PERMISSION
                        | Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                        | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION
                );
                pendingFolderCall = call;
                folderLauncher.launch(intent);
            } catch (Exception e) {
                pendingFolderCall = null;
                JSObject ret = new JSObject();
                ret.put("granted", false);
                call.resolve(ret);
            }
            return;
        }
        boolean hasWrite = ContextCompat.checkSelfPermission(activity, Manifest.permission.WRITE_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED;
        if (hasWrite) {
            JSObject ret = new JSObject();
            ret.put("granted", true);
            call.resolve(ret);
            return;
        }
        pendingPermCall = call;
        permLauncher.launch(new String[] {
            Manifest.permission.READ_EXTERNAL_STORAGE,
            Manifest.permission.WRITE_EXTERNAL_STORAGE
        });
    }

    private void handleFolderResult(ActivityResult result) {
        PluginCall call = pendingFolderCall;
        pendingFolderCall = null;
        if (call == null) {
            return;
        }
        if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null && result.getData().getData() != null) {
            Uri treeUri = result.getData().getData();
            try {
                int takeFlags = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
                getActivity().getContentResolver().takePersistableUriPermission(treeUri, takeFlags);
            } catch (Exception ignored) {}
            JSObject ret = new JSObject();
            ret.put("granted", true);
            ret.put("uri", treeUri.toString());
            call.resolve(ret);
        } else {
            JSObject ret = new JSObject();
            ret.put("granted", false);
            call.resolve(ret);
        }
    }

    private void handlePermResult(Map<String, Boolean> results) {
        PluginCall call = pendingPermCall;
        pendingPermCall = null;
        if (call == null) {
            return;
        }
        boolean allGranted = results != null && !results.isEmpty();
        if (allGranted) {
            for (Boolean v : results.values()) {
                if (!Boolean.TRUE.equals(v)) {
                    allGranted = false;
                    break;
                }
            }
        }
        JSObject ret = new JSObject();
        ret.put("granted", allGranted);
        call.resolve(ret);
    }

    @PluginMethod
    public void savePdf(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Activity unavailable");
            return;
        }
        String filename = call.getString("filename", "Cifra.pdf");
        if (!filename.toLowerCase().endsWith(".pdf")) filename = filename + ".pdf";
        final String finalName = filename;
        String title = call.getString("title", "Cifra");
        String subtitle = call.getString("subtitle", "");
        String content = call.getString("content", "");
        boolean twoCols = Boolean.TRUE.equals(call.getBoolean("twoColumns", false));

        try {
            PdfDocument doc = new PdfDocument();
            int pageW = 595; // A4 pt
            int pageH = 842;
            int marginX = 36;
            int marginTop = 42;
            int marginBottom = 38;
            int colGap = 20;
            int colW = twoCols ? (pageW - marginX * 2 - colGap) / 2 : (pageW - marginX * 2);

            Paint titlePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
            titlePaint.setColor(Color.parseColor("#111111"));
            titlePaint.setTextSize(16f);
            titlePaint.setTypeface(Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD));

            Paint subPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
            subPaint.setColor(Color.parseColor("#555555"));
            subPaint.setTextSize(10.5f);
            subPaint.setTypeface(Typeface.create(Typeface.SANS_SERIF, Typeface.NORMAL));

            Paint linePaint = new Paint();
            linePaint.setColor(Color.parseColor("#dddddd"));
            linePaint.setStrokeWidth(1f);

            Paint textPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
            textPaint.setColor(Color.parseColor("#18181b"));
            textPaint.setTextSize(twoCols ? 8.5f : 10.5f);
            textPaint.setTypeface(Typeface.MONOSPACE);

            Paint chordPaint = new Paint(textPaint);
            chordPaint.setColor(Color.parseColor("#9a6700"));
            chordPaint.setTypeface(Typeface.create(Typeface.MONOSPACE, Typeface.BOLD));

            float lineHeight = twoCols ? 11.8f : 14.5f;
            String[] rawLines = (content != null ? content : "").replace("\r\n", "\n").replace("\r", "\n").split("\n", -1);

            int pageNum = 1;
            PdfDocument.Page page = doc.startPage(new PdfDocument.PageInfo.Builder(pageW, pageH, pageNum).create());
            Canvas canvas = page.getCanvas();
            float y = marginTop;

            canvas.drawText(title != null ? title : "Cifra", marginX, y, titlePaint);
            y += 16f;
            if (subtitle != null && !subtitle.isEmpty()) {
                canvas.drawText(subtitle, marginX, y, subPaint);
                y += 12f;
            }
            canvas.drawLine(marginX, y, pageW - marginX, y, linePaint);
            y += 18f;

            float contentStartY = y;
            int col = 0;

            for (String line : rawLines) {
                if (y + lineHeight > pageH - marginBottom) {
                    if (twoCols && col == 0) {
                        col = 1;
                        y = (pageNum == 1) ? contentStartY : marginTop;
                    } else {
                        doc.finishPage(page);
                        pageNum++;
                        page = doc.startPage(new PdfDocument.PageInfo.Builder(pageW, pageH, pageNum).create());
                        canvas = page.getCanvas();
                        col = 0;
                        y = marginTop;
                    }
                }
                float x = marginX + (col == 1 ? (colW + colGap) : 0);
                boolean isChord = line.trim().matches("^([A-G][#b]?(m|maj|min|dim|aug|sus|add)?[0-9]*(/[A-G][#b]?)?\\s*)+$");
                canvas.drawText(line, x, y, isChord ? chordPaint : textPaint);
                y += lineHeight;
            }

            doc.finishPage(page);

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentValues values = new ContentValues();
                values.put(MediaStore.Downloads.DISPLAY_NAME, finalName);
                values.put(MediaStore.Downloads.MIME_TYPE, "application/pdf");
                values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/CifraMaster");
                ContentResolver resolver = activity.getContentResolver();
                Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                if (uri == null) {
                    doc.close();
                    call.reject("Falha ao criar PDF em Downloads");
                    return;
                }
                try (OutputStream os = resolver.openOutputStream(uri)) {
                    if (os != null) {
                        doc.writeTo(os);
                        os.flush();
                    }
                }
            } else {
                File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "CifraMaster");
                if (!dir.exists()) dir.mkdirs();
                File outFile = new File(dir, finalName);
                try (FileOutputStream fos = new FileOutputStream(outFile)) {
                    doc.writeTo(fos);
                    fos.flush();
                }
            }
            doc.close();

            activity.runOnUiThread(() ->
                Toast.makeText(activity, "PDF salvo em Downloads/CifraMaster/" + finalName, Toast.LENGTH_LONG).show()
            );
            JSObject ret = new JSObject();
            ret.put("saved", true);
            call.resolve(ret);
        } catch (Exception e) {
            Log.d(TAG, "savePdf failed: " + e.getMessage());
            call.reject("Erro ao gerar PDF: " + e.getMessage());
        }
    }

    @PluginMethod
    public void printWebView(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null || getBridge() == null || getBridge().getWebView() == null) {
            call.reject("WebView unavailable");
            return;
        }
        String title = call.getString("title", "CifraMaster");
        String jobName = (title != null && !title.trim().isEmpty()) ? title.trim() : "CifraMaster";
        activity.runOnUiThread(() -> {
            try {
                PrintManager printManager = (PrintManager) activity.getSystemService(Context.PRINT_SERVICE);
                if (printManager == null) {
                    call.reject("PrintManager unavailable");
                    return;
                }
                PrintDocumentAdapter adapter = getBridge().getWebView().createPrintDocumentAdapter(jobName);
                printManager.print(jobName, adapter, new PrintAttributes.Builder().build());
                JSObject ret = new JSObject();
                ret.put("started", true);
                call.resolve(ret);
            } catch (Exception e) {
                Log.d(TAG, "printWebView failed: " + e.getMessage());
                call.reject("Erro ao imprimir/gerar PDF: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void saveFile(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Activity unavailable");
            return;
        }
        String filename = call.getString("filename", "ciframaster-export.txt");
        String mimeType = call.getString("mimeType", "application/octet-stream");
        String base64 = call.getString("base64", "");
        if (base64 == null || base64.isEmpty()) {
            call.reject("Empty file data");
            return;
        }
        try {
            byte[] data = Base64.decode(base64, Base64.DEFAULT);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentValues values = new ContentValues();
                values.put(MediaStore.Downloads.DISPLAY_NAME, filename);
                values.put(MediaStore.Downloads.MIME_TYPE, mimeType);
                values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/CifraMaster");
                ContentResolver resolver = activity.getContentResolver();
                Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                if (uri == null) {
                    call.reject("Falha ao criar arquivo em Downloads");
                    return;
                }
                try (OutputStream os = resolver.openOutputStream(uri)) {
                    if (os != null) {
                        os.write(data);
                        os.flush();
                    }
                }
            } else {
                File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "CifraMaster");
                if (!dir.exists()) dir.mkdirs();
                File outFile = new File(dir, filename);
                try (FileOutputStream fos = new FileOutputStream(outFile)) {
                    fos.write(data);
                    fos.flush();
                }
            }
            activity.runOnUiThread(() ->
                Toast.makeText(activity, "Salvo em Downloads/CifraMaster/" + filename, Toast.LENGTH_LONG).show()
            );
            JSObject ret = new JSObject();
            ret.put("saved", true);
            call.resolve(ret);
        } catch (Exception e) {
            Log.d(TAG, "saveFile failed: " + e.getMessage());
            call.reject("Erro ao salvar arquivo: " + e.getMessage());
        }
    }

    @PluginMethod
    public void shareContent(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Activity unavailable");
            return;
        }
        String title = call.getString("title", "CifraMaster");
        String text = call.getString("text", "");
        String url = call.getString("url", "");
        String filename = call.getString("filename", "");
        String mimeType = call.getString("mimeType", "text/plain");
        String base64 = call.getString("base64", "");

        try {
            Intent shareIntent = new Intent(Intent.ACTION_SEND);
            if (base64 != null && !base64.isEmpty() && filename != null && !filename.isEmpty()) {
                byte[] data = Base64.decode(base64, Base64.DEFAULT);
                File exportDir = new File(activity.getCacheDir(), "exports");
                if (!exportDir.exists()) exportDir.mkdirs();
                File outFile = new File(exportDir, filename);
                try (FileOutputStream fos = new FileOutputStream(outFile)) {
                    fos.write(data);
                    fos.flush();
                }
                Uri contentUri = FileProvider.getUriForFile(
                    activity,
                    activity.getPackageName() + ".fileprovider",
                    outFile
                );
                shareIntent.setType(mimeType);
                shareIntent.putExtra(Intent.EXTRA_STREAM, contentUri);
                shareIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            } else {
                shareIntent.setType("text/plain");
                String fullText = text != null ? text : "";
                if (url != null && !url.isEmpty()) {
                    fullText = fullText.isEmpty() ? url : (fullText + "\n" + url);
                }
                shareIntent.putExtra(Intent.EXTRA_TEXT, fullText);
            }
            if (title != null && !title.isEmpty()) {
                shareIntent.putExtra(Intent.EXTRA_SUBJECT, title);
            }
            Intent chooser = Intent.createChooser(shareIntent, title != null && !title.isEmpty() ? title : "Compartilhar");
            activity.runOnUiThread(() -> activity.startActivity(chooser));
            JSObject ret = new JSObject();
            ret.put("shared", true);
            call.resolve(ret);
        } catch (Exception e) {
            Log.d(TAG, "shareContent failed: " + e.getMessage());
            call.reject("Erro ao compartilhar: " + e.getMessage());
        }
    }

    @PluginMethod
    public void authorize(PluginCall call) {
        boolean silent = Boolean.TRUE.equals(call.getBoolean("silent", false));
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Activity unavailable");
            return;
        }

        AuthorizationRequest request = AuthorizationRequest.builder()
            .setRequestedScopes(DRIVE_SCOPES)
            .build();

        Log.d(TAG, "NativeGoogleAuth.authorize(silent=" + silent + ")");
        Identity.getAuthorizationClient(activity)
            .authorize(request)
            .addOnSuccessListener(authResult -> {
                if (authResult.hasResolution()) {
                    if (silent) {
                        Log.d(TAG, "NativeGoogleAuth silent -> needs resolution");
                        call.reject("needs_resolution");
                        return;
                    }
                    try {
                        IntentSender sender = authResult.getPendingIntent().getIntentSender();
                        IntentSenderRequest senderRequest = new IntentSenderRequest.Builder(sender).build();
                        pendingCall = call;
                        Log.d(TAG, "NativeGoogleAuth launching consent resolution");
                        authLauncher.launch(senderRequest);
                    } catch (Exception e) {
                        pendingCall = null;
                        Log.d(TAG, "NativeGoogleAuth resolution launch failed: " + e.getMessage());
                        call.reject("Falha ao abrir login Google: " + e.getMessage());
                    }
                } else {
                    String token = authResult.getAccessToken();
                    if (token != null && !token.isEmpty()) {
                        Log.d(TAG, "NativeGoogleAuth got accessToken directly");
                        JSObject ret = new JSObject();
                        ret.put("accessToken", token);
                        call.resolve(ret);
                    } else {
                        call.reject("Token Google vazio");
                    }
                }
            })
            .addOnFailureListener(e -> {
                Log.d(TAG, "NativeGoogleAuth authorize failed: " + e.getMessage());
                call.reject("Falha na autenticação Google: " + e.getMessage());
            });
    }

    private void handleAuthResult(ActivityResult result) {
        PluginCall call = pendingCall;
        pendingCall = null;
        if (call == null) {
            return;
        }
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            Log.d(TAG, "NativeGoogleAuth canceled (resultCode=" + result.getResultCode() + ")");
            call.reject("canceled");
            return;
        }
        try {
            Intent data = result.getData();
            AuthorizationResult authResult = Identity.getAuthorizationClient(getActivity())
                .getAuthorizationResultFromIntent(data);
            String token = authResult.getAccessToken();
            if (token != null && !token.isEmpty()) {
                Log.d(TAG, "NativeGoogleAuth resolved accessToken after consent");
                JSObject ret = new JSObject();
                ret.put("accessToken", token);
                call.resolve(ret);
            } else {
                call.reject("Token Google vazio após consentimento");
            }
        } catch (ApiException e) {
            Log.d(TAG, "NativeGoogleAuth ApiException: " + e.getStatusCode() + " " + e.getMessage());
            call.reject("Erro Google (" + e.getStatusCode() + "): " + e.getMessage());
        }
    }
}
