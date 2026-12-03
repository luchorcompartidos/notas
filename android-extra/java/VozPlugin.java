package io.github.luchorcompartidos.notas;

import android.Manifest;
import android.content.Intent;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaCodec;
import android.media.MediaCodecInfo;
import android.media.MediaFormat;
import android.media.MediaMuxer;
import android.media.MediaRecorder;
import android.os.Build;
import android.os.Bundle;
import android.os.ParcelFileDescriptor;
import android.util.Base64;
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

import java.io.File;
import java.io.FileInputStream;
import java.io.OutputStream;
import java.nio.ByteBuffer;
import java.util.ArrayList;
import java.util.concurrent.LinkedBlockingQueue;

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
 *
 * Audio original (v0.6.2, Parte 3): con iniciar({ audio: true }) y Android 13+ (API 33), ANote graba el micrófono
 * (AudioRecord, 16 kHz mono) y le pasa ese mismo audio al reconocedor por un tubo (RecognizerIntent.EXTRA_AUDIO_SOURCE),
 * así no hay dos apps usando el micrófono a la vez. A la par lo guarda en AAC (.m4a, ~32 kbit/s) con MediaCodec +
 * MediaMuxer. Al terminar la toma llega el evento "audio" { datos (base64), mime, ms, pico } (sin "datos" si se
 * descartó o no se pudo). Antes de Android 13 el reconocedor no acepta audio de afuera: no se graba (iniciar
 * devuelve { audio: false }).
 */
@CapacitorPlugin(
    name = "Voz",
    permissions = { @Permission(strings = { Manifest.permission.RECORD_AUDIO }, alias = "microfono") }
)
public class VozPlugin extends Plugin {

    private SpeechRecognizer sr;
    private Grabadora grab; // audio original de la toma en curso (Android 13+), o null
    private long ultimoNivel = 0;

    @PluginMethod
    public void disponible(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            JSObject o = new JSObject();
            boolean ok = false;
            try { ok = SpeechRecognizer.isRecognitionAvailable(getContext()); } catch (Exception e) { /* sin servicio */ }
            o.put("disponible", ok);
            o.put("android", Build.VERSION.SDK_INT);
            o.put("audio", ok && Build.VERSION.SDK_INT >= 33); // se puede guardar el audio original (v0.6.2)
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
        final boolean conAudio = Boolean.TRUE.equals(call.getBoolean("audio", false)) && Build.VERSION.SDK_INT >= 33;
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
                // Audio original (Android 13+): ANote graba y el reconocedor escucha lo mismo por un tubo.
                if (conAudio) {
                    try {
                        Grabadora g = new Grabadora();
                        ParcelFileDescriptor lectura = g.iniciar();
                        i.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE, lectura);
                        i.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_CHANNEL_COUNT, 1);
                        i.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_ENCODING, AudioFormat.ENCODING_PCM_16BIT);
                        i.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_SAMPLING_RATE, Grabadora.TASA);
                        grab = g;
                    } catch (Exception e) {
                        grab = null; // sin audio: el reconocedor usa el micrófono como siempre
                    }
                }
                ultimoNivel = 0;
                sr.startListening(i);
                JSObject r = new JSObject();
                r.put("audio", grab != null);
                call.resolve(r);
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
            if (grab != null) grab.terminar(false);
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

    private void liberar() { liberar(true); }

    /** Libera el reconocedor; el audio de la toma se descarta (cancelar, pausa) o se entrega (resultado, error). */
    private void liberar(boolean descartarAudio) {
        if (grab != null) {
            Grabadora g = grab;
            grab = null;
            g.terminar(descartarAudio);
        }
        if (sr == null) return;
        SpeechRecognizer s = sr;
        sr = null;
        try { s.cancel(); } catch (Exception e) { /* nada */ }
        try { s.destroy(); } catch (Exception e) { /* nada */ }
    }

    private void nivel(float n) {
        long ahora = System.currentTimeMillis();
        if (ahora - ultimoNivel < 120) return; // como mucho ~8 por segundo
        ultimoNivel = ahora;
        JSObject o = new JSObject();
        o.put("nivel", Math.max(0f, Math.min(1f, n)));
        notifyListeners("nivel", o);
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
        private boolean listo = false; // ya empezó a escuchar (un error antes de esto se reintenta: su audio no sirve)
        Oyente(SpeechRecognizer s) { propio = s; }
        private boolean vigente() { return sr == propio; }

        private void estado(String e) {
            if (!vigente()) return;
            JSObject o = new JSObject();
            o.put("estado", e);
            notifyListeners("estado", o);
        }

        @Override public void onReadyForSpeech(Bundle params) { listo = true; estado("escuchando"); }
        @Override public void onBeginningOfSpeech() { estado("hablando"); }
        @Override public void onEndOfSpeech() { estado("procesando"); }
        @Override public void onBufferReceived(byte[] buffer) { }
        @Override public void onEvent(int eventType, Bundle params) { }

        @Override public void onRmsChanged(float rmsdB) {
            if (!vigente()) return;
            nivel((rmsdB + 2f) / 12f);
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
            liberar(false);
            notifyListeners("final", o);
        }

        @Override public void onError(int error) {
            if (!vigente()) return;
            liberar(!listo);
            avisarError(error, "error " + error);
        }
    }

    /**
     * Graba la toma (Android 13+): lee el micrófono, pasa el audio crudo al reconocedor por un tubo (hilo aparte, para
     * que la grabación nunca se trabe si el reconocedor deja de leer) y lo comprime en AAC. Al terminar avisa "audio".
     */
    private class Grabadora implements Runnable {
        static final int TASA = 16000;
        private static final long MAXIMO_MS = 5 * 60 * 1000; // como mucho 5 minutos por toma
        private AudioRecord rec;
        private ParcelFileDescriptor lectura;
        private ParcelFileDescriptor escritura;
        private final LinkedBlockingQueue<byte[]> cola = new LinkedBlockingQueue<>();
        private volatile boolean seguir = true;
        private volatile boolean descartar = false;
        private File archivo;
        private MediaCodec codec;
        private MediaMuxer muxer;
        private final MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();
        private int pista = -1;
        private boolean muxerListo = false;
        private int escritas = 0;
        private long muestras = 0;
        private float pico = 0f;

        ParcelFileDescriptor iniciar() throws Exception {
            int min = AudioRecord.getMinBufferSize(TASA, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
            if (min <= 0) throw new IllegalStateException("Sin AudioRecord");
            rec = new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, TASA, AudioFormat.CHANNEL_IN_MONO,
                AudioFormat.ENCODING_PCM_16BIT, Math.max(min * 2, 8192));
            if (rec.getState() != AudioRecord.STATE_INITIALIZED) { rec.release(); throw new IllegalStateException("AudioRecord sin iniciar"); }
            ParcelFileDescriptor[] tubo = ParcelFileDescriptor.createPipe();
            lectura = tubo[0];
            escritura = tubo[1];
            rec.startRecording();
            Thread t = new Thread(this::pasarAlReconocedor, "voz-tubo");
            t.setDaemon(true);
            t.start();
            new Thread(this, "voz-audio").start();
            return lectura;
        }

        void terminar(boolean descartarAudio) {
            if (descartarAudio) descartar = true;
            seguir = false;
        }

        private void pasarAlReconocedor() {
            try (OutputStream os = new ParcelFileDescriptor.AutoCloseOutputStream(escritura)) {
                while (true) {
                    byte[] b = cola.take();
                    if (b.length == 0) break;
                    os.write(b);
                }
            } catch (Exception e) { /* el reconocedor cerró su lado: no hace falta seguir pasándole audio */ }
        }

        private boolean prepararCodificador() {
            try {
                archivo = new File(getContext().getCacheDir(), "dictado-" + System.currentTimeMillis() + ".m4a");
                MediaFormat f = MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC, TASA, 1);
                f.setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC);
                f.setInteger(MediaFormat.KEY_BIT_RATE, 32000);
                f.setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 16384);
                codec = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_AUDIO_AAC);
                codec.configure(f, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE);
                codec.start();
                muxer = new MediaMuxer(archivo.getAbsolutePath(), MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);
                return true;
            } catch (Exception e) {
                cerrarCodificador();
                return false;
            }
        }

        @Override
        public void run() {
            boolean comprimir = prepararCodificador();
            byte[] buf = new byte[2048]; // 64 ms de audio
            long inicio = System.currentTimeMillis();
            try {
                while (seguir && System.currentTimeMillis() - inicio < MAXIMO_MS) {
                    int n = rec.read(buf, 0, buf.length);
                    if (n <= 0) { if (n < 0) break; continue; }
                    byte[] copia = new byte[n];
                    System.arraycopy(buf, 0, copia, 0, n);
                    cola.offer(copia);
                    int max = 0;
                    for (int k = 0; k + 1 < n; k += 2) {
                        int v = Math.abs((short) ((buf[k] & 0xff) | (buf[k + 1] << 8)));
                        if (v > max) max = v;
                    }
                    float p = max / 32768f;
                    if (p > pico) pico = p;
                    if (sr != null) nivel(p * 2.5f);
                    if (comprimir) alimentar(buf, n, false);
                }
            } catch (Exception e) {
                comprimir = false;
            }
            try { rec.stop(); } catch (Exception e) { /* nada */ }
            try { rec.release(); } catch (Exception e) { /* nada */ }
            cola.offer(new byte[0]);
            try { lectura.close(); } catch (Exception e) { /* nada */ }
            long ms = muestras * 1000L / TASA;
            if (comprimir) {
                try {
                    alimentar(new byte[0], 0, true);
                    drenar(true);
                } catch (Exception e) { comprimir = false; }
            }
            boolean listo = comprimir && muxerListo && escritas > 0;
            try { if (muxerListo) muxer.stop(); } catch (Exception e) { listo = false; }
            cerrarCodificador();
            JSObject o = new JSObject();
            o.put("ms", ms);
            o.put("pico", pico);
            o.put("descartado", descartar);
            if (listo && !descartar && archivo != null && archivo.length() > 0) {
                try {
                    byte[] datos = new byte[(int) archivo.length()];
                    try (FileInputStream in = new FileInputStream(archivo)) {
                        int leidos = 0;
                        while (leidos < datos.length) {
                            int r = in.read(datos, leidos, datos.length - leidos);
                            if (r < 0) break;
                            leidos += r;
                        }
                    }
                    o.put("datos", Base64.encodeToString(datos, Base64.NO_WRAP));
                    o.put("mime", "audio/mp4");
                } catch (Exception e) { /* sin audio */ }
            }
            if (archivo != null) archivo.delete();
            notifyListeners("audio", o);
        }

        private void alimentar(byte[] b, int n, boolean fin) {
            int off = 0;
            int intentos = 0;
            do {
                int idx = codec.dequeueInputBuffer(10000);
                if (idx < 0) {
                    drenar(false);
                    if (++intentos > 50) return;
                    continue;
                }
                ByteBuffer in = codec.getInputBuffer(idx);
                if (in == null) return;
                in.clear();
                int k = Math.min(n - off, in.remaining());
                in.put(b, off, k);
                long pts = muestras * 1000000L / TASA;
                muestras += k / 2;
                off += k;
                codec.queueInputBuffer(idx, 0, k, pts, fin && off >= n ? MediaCodec.BUFFER_FLAG_END_OF_STREAM : 0);
                drenar(false);
            } while (off < n);
        }

        private void drenar(boolean fin) {
            int esperas = 0;
            while (true) {
                int idx = codec.dequeueOutputBuffer(info, fin ? 10000 : 0);
                if (idx == MediaCodec.INFO_TRY_AGAIN_LATER) {
                    if (!fin || ++esperas > 100) return;
                    continue;
                }
                if (idx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                    if (!muxerListo) {
                        pista = muxer.addTrack(codec.getOutputFormat());
                        muxer.start();
                        muxerListo = true;
                    }
                    continue;
                }
                if (idx < 0) continue;
                ByteBuffer out = codec.getOutputBuffer(idx);
                if ((info.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) != 0) info.size = 0;
                if (info.size > 0 && muxerListo && out != null) {
                    out.position(info.offset);
                    out.limit(info.offset + info.size);
                    muxer.writeSampleData(pista, out, info);
                    escritas++;
                }
                codec.releaseOutputBuffer(idx, false);
                if ((info.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) return;
            }
        }

        private void cerrarCodificador() {
            try { if (codec != null) codec.stop(); } catch (Exception e) { /* nada */ }
            try { if (codec != null) codec.release(); } catch (Exception e) { /* nada */ }
            try { if (muxer != null) muxer.release(); } catch (Exception e) { /* nada */ }
            codec = null;
            muxer = null;
        }
    }
}
