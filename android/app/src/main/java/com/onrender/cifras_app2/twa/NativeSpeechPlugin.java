package com.onrender.cifras_app2.twa;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.ArrayList;

/**
 * Reconhecimento de voz para as barras de pesquisa.
 * Online: serviço padrão do Android. Offline: reconhecedor no dispositivo (Android 13+)
 * ou o padrão com EXTRA_PREFER_OFFLINE nas versões anteriores.
 */
@CapacitorPlugin(
    name = "NativeSpeech",
    permissions = { @Permission(strings = { Manifest.permission.RECORD_AUDIO }, alias = "microphone") }
)
public class NativeSpeechPlugin extends Plugin {

    private SpeechRecognizer recognizer;
    private PluginCall activeCall;

    @PluginMethod
    public void isAvailable(PluginCall call) {
        Context ctx = getContext();
        JSObject ret = new JSObject();
        ret.put("available", SpeechRecognizer.isRecognitionAvailable(ctx));
        boolean onDevice = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
            && SpeechRecognizer.isOnDeviceRecognitionAvailable(ctx);
        ret.put("onDevice", onDevice);
        call.resolve(ret);
    }

    @PluginMethod
    public void start(PluginCall call) {
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            requestPermissionForAlias("microphone", call, "microphonePermissionCallback");
            return;
        }
        begin(call);
    }

    @PermissionCallback
    private void microphonePermissionCallback(PluginCall call) {
        if (getPermissionState("microphone") == PermissionState.GRANTED) {
            begin(call);
        } else {
            call.reject("Permissão do microfone negada", "permission-denied");
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        Activity activity = getActivity();
        if (activity != null) {
            activity.runOnUiThread(() -> {
                if (recognizer != null) {
                    try {
                        recognizer.stopListening();
                    } catch (Exception ignored) {}
                }
            });
        }
        call.resolve();
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        Activity activity = getActivity();
        if (activity != null) {
            activity.runOnUiThread(() -> {
                PluginCall pending = activeCall;
                activeCall = null;
                destroyRecognizer();
                if (pending != null) {
                    pending.reject("Cancelado", "cancelled");
                }
            });
        }
        call.resolve();
    }

    private void begin(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Activity unavailable", "error");
            return;
        }
        final boolean preferOffline = Boolean.TRUE.equals(call.getBoolean("preferOffline", false));
        final String language = call.getString("language", "pt-BR");
        activity.runOnUiThread(() -> {
            Context ctx = getContext();
            if (!SpeechRecognizer.isRecognitionAvailable(ctx)) {
                call.reject("Reconhecimento de voz indisponível", "unavailable");
                return;
            }
            PluginCall previous = activeCall;
            activeCall = null;
            destroyRecognizer();
            if (previous != null) {
                previous.reject("Cancelado", "cancelled");
            }
            try {
                boolean useOnDevice = preferOffline
                    && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                    && SpeechRecognizer.isOnDeviceRecognitionAvailable(ctx);
                recognizer = useOnDevice
                    ? SpeechRecognizer.createOnDeviceSpeechRecognizer(ctx)
                    : SpeechRecognizer.createSpeechRecognizer(ctx);
                activeCall = call;
                recognizer.setRecognitionListener(new Listener(call));
                Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, language);
                intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
                intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
                intent.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, preferOffline);
                intent.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, ctx.getPackageName());
                recognizer.startListening(intent);
            } catch (Exception e) {
                activeCall = null;
                destroyRecognizer();
                call.reject("Falha ao iniciar o reconhecimento de voz", "error");
            }
        });
    }

    private void destroyRecognizer() {
        if (recognizer != null) {
            try {
                recognizer.setRecognitionListener(null);
                recognizer.cancel();
                recognizer.destroy();
            } catch (Exception ignored) {}
            recognizer = null;
        }
    }

    private static String firstResult(Bundle bundle) {
        if (bundle == null) {
            return "";
        }
        ArrayList<String> list = bundle.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        return (list != null && !list.isEmpty() && list.get(0) != null) ? list.get(0) : "";
    }

    private static String mapError(int error) {
        switch (error) {
            case 1: // NETWORK_TIMEOUT
            case 2: // NETWORK
            case 4: // SERVER
                return "network";
            case 6: // SPEECH_TIMEOUT
            case 7: // NO_MATCH
                return "no-speech";
            case 9: // INSUFFICIENT_PERMISSIONS
                return "permission-denied";
            case 12: // LANGUAGE_NOT_SUPPORTED
            case 13: // LANGUAGE_UNAVAILABLE
                return "language-unavailable";
            case 8: // RECOGNIZER_BUSY
                return "busy";
            default:
                return "error";
        }
    }

    private class Listener implements RecognitionListener {

        private final PluginCall call;

        Listener(PluginCall call) {
            this.call = call;
        }

        private boolean isCurrent() {
            return activeCall == call;
        }

        @Override
        public void onReadyForSpeech(Bundle params) {
            if (isCurrent()) {
                notifyListeners("state", new JSObject().put("state", "listening"));
            }
        }

        @Override
        public void onBeginningOfSpeech() {}

        @Override
        public void onRmsChanged(float rmsdB) {
            if (isCurrent()) {
                notifyListeners("level", new JSObject().put("rms", rmsdB));
            }
        }

        @Override
        public void onBufferReceived(byte[] buffer) {}

        @Override
        public void onEndOfSpeech() {}

        @Override
        public void onError(int error) {
            if (!isCurrent()) {
                return;
            }
            activeCall = null;
            destroyRecognizer();
            call.reject("Erro de reconhecimento de voz (" + error + ")", mapError(error));
        }

        @Override
        public void onResults(Bundle results) {
            if (!isCurrent()) {
                return;
            }
            activeCall = null;
            destroyRecognizer();
            JSObject ret = new JSObject();
            ret.put("text", firstResult(results));
            call.resolve(ret);
        }

        @Override
        public void onPartialResults(Bundle partialResults) {
            if (!isCurrent()) {
                return;
            }
            String text = firstResult(partialResults);
            if (!text.isEmpty()) {
                notifyListeners("partial", new JSObject().put("text", text));
            }
        }

        @Override
        public void onEvent(int eventType, Bundle params) {}
    }

    @Override
    protected void handleOnDestroy() {
        destroyRecognizer();
        activeCall = null;
        super.handleOnDestroy();
    }
}
