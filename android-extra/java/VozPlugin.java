package io.github.luchorcompartidos.notas;

import android.Manifest;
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
 * Dictado por voz (v0.6.0). La WebView del APK no ofrece el reconocimiento de voz del navegador, así que se usa
 * android.speech.SpeechRecognizer (existe desde Android 2.2: no sube el mínimo de Android 5.0) con el servicio de
 * voz del equipo (en general, el de la app de Google). Sin dependencias nuevas.
 *
 * Métodos: disponible(), iniciar({ idioma, sinConexion }), detener() (termina y da el resultado), cancelar().
 * Eventos: "estado" { estado: escuchando | hablando | procesando }, "nivel" { nivel: 0..1 }, "parcial" { texto },
 *          "final" { texto }, "error" { codigo, mensaje }. Después de "final" o "error" no llega nada más.
 *
 * Permiso RECORD_AUDIO: en Android 5 viene dado al instalar; desde Android 6 se pide la primera vez.
 * SpeechRecognizer se crea y se usa siempre en el hilo principal (lo exige Android).
 */
@CapacitorPlugin(
    name = "Voz",
    permissions = { @Permission(strings = { Manifest.permission.RECORD_AUDIO }, alias = "microfono") }
)
public class VozPlugin extends Plugin {

    private SpeechRecognizer sr;
    private long ultimoNivel = 0;

    @PluginMethod
    public void disponible(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            JSObject o = new JSObject();
            boolean ok = false;
            try { ok = SpeechRecognizer.isRecognitionAvailable(getContext()); } catch (Exception e) { /* sin servicio */ }
            o.put("disponible", ok);
            o.put("android", Build.VERSION.SDK_INT);
            call.resolve(o);
        });
    }

    @PluginMethod
    public void iniciar(PluginCall call) {
        if (getPermissionState("microfono") != PermissionState.GRANTED) {
            requestPermissionForAlias("microfono", call, "permisoMicrofono");
            return;
        }
        empezar(call);
    }

    @PermissionCallback
    private void permisoMicrofono(PluginCall call) {
        if (getPermissionState("microfono") == PermissionState.GRANTED) empezar(call);
        else call.reject("Sin permiso para usar el micrófono", "SIN_PERMISO");
    }

    private void empezar(final PluginCall call) {
        final String idioma = call.getString("idioma", "es-AR");
        final boolean sinConexion = Boolean.TRUE.equals(call.getBoolean("sinConexion", false));
        getActivity().runOnUiThread(() -> {
            try {
                liberar();
                if (!SpeechRecognizer.isRecognitionAvailable(getContext())) {
                    call.reject("Este equipo no tiene un servicio de reconocimiento de voz", "NO_DISPONIBLE");
                    return;
                }
                sr = SpeechRecognizer.createSpeechRecognizer(getContext());
                sr.setRecognitionListener(new Oyente(sr));
                Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, idioma);
                i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, idioma);
                i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
                i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
                i.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getContext().getPackageName());
                // Sin conexión: que use el paquete de idioma bajado (si lo hay). La constante existe desde Android 6.
                if (sinConexion && Build.VERSION.SDK_INT >= 23) i.putExtra("android.speech.extra.PREFER_OFFLINE", true);
                ultimoNivel = 0;
                sr.startListening(i);
                call.resolve();
            } catch (Exception e) {
                liberar();
                call.reject("No se pudo empezar a escuchar: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void detener(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            try { if (sr != null) sr.stopListening(); } catch (Exception e) { /* ya terminó */ }
            call.resolve();
        });
    }

    @PluginMethod
    public void cancelar(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            liberar();
            call.resolve();
        });
    }

    // Si la app pasa a segundo plano mientras escucha, se corta (Android no deja usar el micrófono desde atrás).
    @Override
    protected void handleOnPause() {
        super.handleOnPause();
        if (sr != null) {
            liberar();
            avisarError(-1, "pausa");
        }
    }

    @Override
    protected void handleOnDestroy() {
        liberar();
        super.handleOnDestroy();
    }

    private void liberar() {
        if (sr == null) return;
        SpeechRecognizer s = sr;
        sr = null;
        try { s.cancel(); } catch (Exception e) { /* nada */ }
        try { s.destroy(); } catch (Exception e) { /* nada */ }
    }

    private void avisarError(int codigo, String mensaje) {
        JSObject o = new JSObject();
        o.put("codigo", codigo);
        o.put("mensaje", mensaje);
        notifyListeners("error", o);
    }

    private static String primero(Bundle b) {
        if (b == null) return "";
        ArrayList<String> r = b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        return r != null && !r.isEmpty() && r.get(0) != null ? r.get(0) : "";
    }

    /** Oyente de un reconocedor: si ya se reemplazó o se liberó, no avisa nada (eventos tardíos). */
    private class Oyente implements RecognitionListener {
        private final SpeechRecognizer propio;
        Oyente(SpeechRecognizer s) { propio = s; }
        private boolean vigente() { return sr == propio; }

        private void estado(String e) {
            if (!vigente()) return;
            JSObject o = new JSObject();
            o.put("estado", e);
            notifyListeners("estado", o);
        }

        @Override public void onReadyForSpeech(Bundle params) { estado("escuchando"); }
        @Override public void onBeginningOfSpeech() { estado("hablando"); }
        @Override public void onEndOfSpeech() { estado("procesando"); }
        @Override public void onBufferReceived(byte[] buffer) { }
        @Override public void onEvent(int eventType, Bundle params) { }

        @Override public void onRmsChanged(float rmsdB) {
            if (!vigente()) return;
            long ahora = System.currentTimeMillis();
            if (ahora - ultimoNivel < 120) return; // como mucho ~8 por segundo
            ultimoNivel = ahora;
            float n = Math.max(0f, Math.min(1f, (rmsdB + 2f) / 12f));
            JSObject o = new JSObject();
            o.put("nivel", n);
            notifyListeners("nivel", o);
        }

        @Override public void onPartialResults(Bundle partialResults) {
            if (!vigente()) return;
            JSObject o = new JSObject();
            o.put("texto", primero(partialResults));
            notifyListeners("parcial", o);
        }

        @Override public void onResults(Bundle results) {
            if (!vigente()) return;
            JSObject o = new JSObject();
            o.put("texto", primero(results));
            liberar();
            notifyListeners("final", o);
        }

        @Override public void onError(int error) {
            if (!vigente()) return;
            liberar();
            avisarError(error, "error " + error);
        }
    }
}
