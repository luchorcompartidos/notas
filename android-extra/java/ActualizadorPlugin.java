package io.github.luchorcompartidos.notas;

import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.net.ConnectivityManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Actualizaciones del APK dentro de la app (v0.7.5). Antes, «Descargar» abría el navegador.
 *  - estado: versión ya descargada (si hay) y si la conexión es medida (datos móviles) → la descarga automática
 *    es «solo con Wi-Fi» por defecto (ConnectivityManager.isActiveNetworkMetered, desde Android 4.1).
 *  - descargar: baja el .apk de la Release (HttpURLConnection sigue la redirección de GitHub), con avance
 *    («progreso»), en un hilo aparte. Verifica el tamaño y que el archivo sea ANote... de esa versión
 *    (getPackageArchiveInfo) antes de darlo por bueno. Se puede cancelar.
 *  - instalar: abre el instalador de Android (siempre pide confirmar; una app no puede instalar sola).
 *    Android 7+: content:// del FileProvider de Capacitor (<cache-path>, carpeta «actualizacion»).
 *    Android 5 y 6: el instalador no acepta content://, solo file://: el archivo va en la caché externa de la app.
 *    Android 8+: hace falta REQUEST_INSTALL_PACKAGES y el permiso «Instalar apps desconocidas» para ANote...;
 *    si falta, se abre esa pantalla y, al volver con el permiso dado, el instalador se abre solo.
 *  - limpiar: borra lo descargado (cuando ya se instaló la versión nueva).
 */
@CapacitorPlugin(name = "Actualizador")
public class ActualizadorPlugin extends Plugin {

    private static final String MIME_APK = "application/vnd.android.package-archive";
    private volatile boolean cancelado = false;
    private volatile boolean bajando = false;
    private String pendienteInstalar = null;

    private File carpeta() {
        Context ctx = getContext();
        File base = null;
        if (Build.VERSION.SDK_INT < 24) base = ctx.getExternalCacheDir();
        if (base == null) base = ctx.getCacheDir();
        File dir = new File(base, "actualizacion");
        if (!dir.exists()) dir.mkdirs();
        if (Build.VERSION.SDK_INT < 24) {
            // El instalador de Android 5/6 lee el archivo por su ruta (file://)
            dir.setReadable(true, false);
            dir.setExecutable(true, false);
        }
        return dir;
    }

    private static String limpio(String version) {
        return version == null ? "" : version.replaceAll("[^0-9A-Za-z._-]", "");
    }

    private File archivo(String version) {
        return new File(carpeta(), "anote-" + limpio(version) + ".apk");
    }

    /** Versión (vX.Y.Z) del .apk completo que haya en la carpeta, o "" si no hay. */
    private String descargada() {
        File[] fs = carpeta().listFiles();
        if (fs == null) return "";
        for (File f : fs) {
            String n = f.getName();
            if (n.startsWith("anote-") && n.endsWith(".apk")) return n.substring(6, n.length() - 4);
        }
        return "";
    }

    private boolean conexionMedida() {
        try {
            ConnectivityManager cm = (ConnectivityManager) getContext().getSystemService(Context.CONNECTIVITY_SERVICE);
            return cm == null || cm.isActiveNetworkMetered();
        } catch (Exception e) {
            return true; // ante la duda, como datos móviles (no bajar sola)
        }
    }

    private boolean puedeInstalar() {
        if (Build.VERSION.SDK_INT < 26) return true;
        return getContext().getPackageManager().canRequestPackageInstalls();
    }

    @PluginMethod
    public void estado(PluginCall call) {
        JSObject o = new JSObject();
        o.put("version", descargada());
        o.put("medida", conexionMedida());
        o.put("bajando", bajando);
        o.put("puedeInstalar", puedeInstalar());
        o.put("sdk", Build.VERSION.SDK_INT);
        call.resolve(o);
    }

    @PluginMethod
    public void cancelar(PluginCall call) {
        cancelado = true;
        call.resolve();
    }

    @PluginMethod
    public void limpiar(PluginCall call) {
        if (!bajando) borrarTodo(null);
        call.resolve();
    }

    private void borrarTodo(File salvo) {
        File[] fs = carpeta().listFiles();
        if (fs == null) return;
        for (File f : fs) if (salvo == null || !f.equals(salvo)) f.delete();
    }

    @PluginMethod
    public void descargar(final PluginCall call) {
        final String url = call.getString("url", "");
        final String version = call.getString("version", "");
        final long esperado = call.getLong("tamano", 0L);
        if (url.isEmpty() || limpio(version).isEmpty()) { call.reject("Faltan datos de la descarga"); return; }
        if (bajando) { call.reject("Ya hay una descarga en curso"); return; }
        bajando = true;
        cancelado = false;
        new Thread(() -> {
            File destino = archivo(version);
            File parcial = new File(destino.getPath() + ".part");
            HttpURLConnection con = null;
            try {
                borrarTodo(null); // versiones viejas o descargas cortadas
                URL u = new URL(url);
                int saltos = 0;
                while (true) { // GitHub redirige a otro servidor (https → https)
                    con = (HttpURLConnection) u.openConnection();
                    con.setInstanceFollowRedirects(false);
                    con.setConnectTimeout(20000);
                    con.setReadTimeout(30000);
                    con.setRequestProperty("User-Agent", "ANote-Android");
                    con.setRequestProperty("Accept", "application/octet-stream");
                    int code = con.getResponseCode();
                    if (code >= 300 && code < 400 && saltos < 5) {
                        String loc = con.getHeaderField("Location");
                        con.disconnect();
                        if (loc == null) throw new Exception("Redirección sin destino");
                        u = new URL(u, loc);
                        saltos++;
                        continue;
                    }
                    if (code != 200) throw new Exception("El servidor contestó " + code);
                    break;
                }
                long total = con.getContentLength();
                if (total <= 0) total = esperado;
                long bajado = 0;
                long ultimoAviso = 0;
                byte[] buf = new byte[65536];
                try (InputStream in = con.getInputStream(); OutputStream out = new FileOutputStream(parcial)) {
                    int n;
                    while ((n = in.read(buf)) != -1) {
                        if (cancelado) throw new InterruptedException("cancelada");
                        out.write(buf, 0, n);
                        bajado += n;
                        long ahora = System.currentTimeMillis();
                        if (ahora - ultimoAviso > 400) {
                            ultimoAviso = ahora;
                            JSObject p = new JSObject();
                            p.put("version", version);
                            p.put("bajado", bajado);
                            p.put("total", total);
                            notifyListeners("progreso", p);
                        }
                    }
                }
                if (esperado > 0 && bajado != esperado) throw new Exception("La descarga quedó incompleta (" + bajado + " de " + esperado + " bytes)");
                // Que sea ANote... (mismo paquete) y de la versión pedida
                PackageInfo info = getContext().getPackageManager().getPackageArchiveInfo(parcial.getPath(), 0);
                if (info == null) throw new Exception("El archivo bajado no es un instalador válido");
                if (!getContext().getPackageName().equals(info.packageName)) throw new Exception("El instalador no es de ANote...");
                String vn = info.versionName == null ? "" : info.versionName;
                if (!version.replaceFirst("^v", "").equals(vn.replaceFirst("^v", ""))) throw new Exception("El instalador es de otra versión (" + vn + ")");
                if (!parcial.renameTo(destino)) throw new Exception("No se pudo guardar el instalador");
                if (Build.VERSION.SDK_INT < 24) destino.setReadable(true, false);
                JSObject r = new JSObject();
                r.put("version", version);
                r.put("tamano", bajado);
                call.resolve(r);
            } catch (InterruptedException e) {
                parcial.delete();
                call.reject("cancelada");
            } catch (Exception e) {
                parcial.delete();
                call.reject(e.getMessage() != null ? e.getMessage() : e.toString());
            } finally {
                if (con != null) con.disconnect();
                bajando = false;
            }
        }, "anote-actualizacion").start();
    }

    @PluginMethod
    public void instalar(PluginCall call) {
        String version = call.getString("version", "");
        File f = archivo(version);
        if (!f.exists()) { call.reject("No está el instalador descargado"); return; }
        if (!puedeInstalar()) {
            // Android 8+: «Instalar apps desconocidas» → permitir ANote...; al volver se abre el instalador
            pendienteInstalar = version;
            try {
                Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getContext().getPackageName()));
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(i);
            } catch (Exception e) {
                pendienteInstalar = null;
                abrirInstalador(f, call);
                return;
            }
            JSObject o = new JSObject();
            o.put("permiso", "pedido");
            call.resolve(o);
            return;
        }
        abrirInstalador(f, call);
    }

    private void abrirInstalador(File f, PluginCall call) {
        try {
            Uri uri;
            if (Build.VERSION.SDK_INT >= 24) {
                uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", f);
            } else {
                uri = Uri.fromFile(f);
            }
            Intent i = new Intent(Intent.ACTION_VIEW);
            i.setDataAndType(uri, MIME_APK);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getContext().startActivity(i);
            if (call != null) {
                JSObject o = new JSObject();
                o.put("permiso", "ok");
                call.resolve(o);
            }
        } catch (ActivityNotFoundException e) {
            if (call != null) call.reject("No se encontró el instalador de Android");
        } catch (Exception e) {
            if (call != null) call.reject(e.getMessage() != null ? e.getMessage() : e.toString());
        }
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        if (pendienteInstalar != null && puedeInstalar()) {
            File f = archivo(pendienteInstalar);
            pendienteInstalar = null;
            if (f.exists()) abrirInstalador(f, null);
        }
    }
}
