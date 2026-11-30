package io.github.luchorcompartidos.notas;

import android.Manifest;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

/**
 * Portapapeles del sistema para copiar y pegar celdas de tablas.
 * La WebView no deja leer el portapapeles desde JavaScript (navigator.clipboard.readText falla sin permiso),
 * así que se lee y se escribe desde acá. ClipboardManager existe desde Android 3, sirve también en Android 5.
 *
 * v0.5.4: imágenes de las notas.
 *  - escribirImagen: la escribe en la caché (carpeta "portapapeles") y copia su content:// del FileProvider de
 *    Capacitor (${applicationId}.fileprovider, con <cache-path>). El sistema le da permiso de lectura a la app que pega.
 *  - guardarImagen: en Android 10+ con MediaStore (Imágenes/ANote, sin permisos); en Android 5 a 9 como archivo en
 *    Pictures/ANote + MediaScanner, con WRITE_EXTERNAL_STORAGE (maxSdkVersion 28; en el 5 viene dado al instalar).
 */
@CapacitorPlugin(
    name = "Portapapeles",
    permissions = { @Permission(strings = { Manifest.permission.WRITE_EXTERNAL_STORAGE }, alias = "galeria") }
)
public class PortapapelesPlugin extends Plugin {

    private ClipboardManager cm() {
        return (ClipboardManager) getContext().getSystemService(Context.CLIPBOARD_SERVICE);
    }

    @PluginMethod
    public void escribir(PluginCall call) {
        String texto = call.getString("texto", "");
        getActivity().runOnUiThread(() -> {
            try {
                cm().setPrimaryClip(ClipData.newPlainText("ANote", texto));
                call.resolve();
            } catch (Exception e) {
                call.reject("No se pudo copiar: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void leer(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            try {
                JSObject o = new JSObject();
                ClipboardManager m = cm();
                ClipData clip = m != null ? m.getPrimaryClip() : null;
                String texto = null;
                if (clip != null && clip.getItemCount() > 0) {
                    CharSequence cs = clip.getItemAt(0).coerceToText(getContext());
                    texto = cs != null ? cs.toString() : null;
                }
                o.put("texto", texto != null ? texto : "");
                o.put("vacio", texto == null || texto.isEmpty());
                call.resolve(o);
            } catch (Exception e) {
                call.reject("No se pudo leer el portapapeles: " + e.getMessage());
            }
        });
    }

    private static String nombreSeguro(String nombre, String porDefecto) {
        String n = nombre == null ? "" : nombre.replaceAll("[\\\\/:*?\"<>|\\n\\r\\t]+", " ").trim();
        return n.isEmpty() ? porDefecto : n;
    }

    @PluginMethod
    public void escribirImagen(PluginCall call) {
        final String datos = call.getString("datos");
        final String mime = call.getString("mime", "image/png");
        final String nombre = nombreSeguro(call.getString("nombre"), "imagen.png");
        if (datos == null || datos.isEmpty()) { call.reject("No llegó la imagen"); return; }
        new Thread(() -> {
            try {
                byte[] bytes = Base64.decode(datos, Base64.DEFAULT);
                File dir = new File(getContext().getCacheDir(), "portapapeles");
                if (!dir.exists() && !dir.mkdirs()) throw new Exception("No se pudo crear la carpeta temporal");
                File[] viejos = dir.listFiles();
                if (viejos != null) for (File v : viejos) v.delete(); // solo queda la última copiada
                File f = new File(dir, nombre);
                try (FileOutputStream os = new FileOutputStream(f)) { os.write(bytes); }
                final Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", f);
                getActivity().runOnUiThread(() -> {
                    try {
                        ClipData clip = new ClipData("Imagen de ANote", new String[] { mime }, new ClipData.Item(uri));
                        cm().setPrimaryClip(clip);
                        call.resolve();
                    } catch (Exception e) {
                        call.reject("No se pudo copiar la imagen: " + e.getMessage());
                    }
                });
            } catch (Exception e) {
                call.reject("No se pudo copiar la imagen: " + e.getMessage());
            }
        }).start();
    }

    @PluginMethod
    public void guardarImagen(PluginCall call) {
        if (Build.VERSION.SDK_INT < 29 && getPermissionState("galeria") != PermissionState.GRANTED) {
            requestPermissionForAlias("galeria", call, "permisoGaleria");
            return;
        }
        guardar(call);
    }

    @PermissionCallback
    private void permisoGaleria(PluginCall call) {
        if (getPermissionState("galeria") == PermissionState.GRANTED) guardar(call);
        else call.reject("Sin permiso para guardar en la galería", "SIN_PERMISO");
    }

    private void guardar(final PluginCall call) {
        final String datos = call.getString("datos");
        final String mime = call.getString("mime", "image/jpeg");
        final String nombre = nombreSeguro(call.getString("nombre"), "ANote.jpg");
        if (datos == null || datos.isEmpty()) { call.reject("No llegó la imagen"); return; }
        new Thread(() -> {
            try {
                byte[] bytes = Base64.decode(datos, Base64.DEFAULT);
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentResolver cr = getContext().getContentResolver();
                    ContentValues v = new ContentValues();
                    v.put(MediaStore.Images.Media.DISPLAY_NAME, nombre);
                    v.put(MediaStore.Images.Media.MIME_TYPE, mime);
                    v.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/ANote");
                    v.put(MediaStore.Images.Media.IS_PENDING, 1);
                    Uri uri = cr.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
                    if (uri == null) throw new Exception("Android no dio un lugar en la galería");
                    try (OutputStream os = cr.openOutputStream(uri)) {
                        if (os == null) throw new Exception("No se pudo abrir el archivo");
                        os.write(bytes);
                    } catch (Exception e) {
                        cr.delete(uri, null, null);
                        throw e;
                    }
                    v.clear();
                    v.put(MediaStore.Images.Media.IS_PENDING, 0);
                    cr.update(uri, v, null, null);
                } else {
                    File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES), "ANote");
                    if (!dir.exists() && !dir.mkdirs()) throw new Exception("No se pudo crear la carpeta " + dir.getAbsolutePath());
                    File f = new File(dir, nombre);
                    int punto = nombre.lastIndexOf('.');
                    String base = punto > 0 ? nombre.substring(0, punto) : nombre;
                    String ext = punto > 0 ? nombre.substring(punto) : "";
                    for (int i = 1; f.exists(); i++) f = new File(dir, base + " (" + i + ")" + ext);
                    try (FileOutputStream os = new FileOutputStream(f)) { os.write(bytes); }
                    MediaScannerConnection.scanFile(getContext(), new String[] { f.getAbsolutePath() }, new String[] { mime }, null);
                }
                JSObject o = new JSObject();
                o.put("carpeta", "Imágenes/ANote");
                call.resolve(o);
            } catch (Exception e) {
                call.reject("No se pudo guardar: " + e.getMessage());
            }
        }).start();
    }
}
