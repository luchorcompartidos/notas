// Dictado por voz (v0.6.0, Parte 1).
// APK: plugin propio «Voz» (SpeechRecognizer de Android; la WebView no trae el reconocimiento del navegador).
// Web: SpeechRecognition / webkitSpeechRecognition (Chrome y Edge, con conexión). Firefox no lo tiene.
// Una «toma» por vez: escucha hasta que la persona hace una pausa (o toca «Listo») y devuelve el texto.
// Parte 3 (v0.6.2): con { audio: true } también graba el audio original de la toma (onEnd trae la promesa «audio»).
//   APK: Android 13+ (el plugin graba y le pasa el audio al reconocedor). Web: MediaRecorder a la par del reconocimiento.
import { registerPlugin } from '@capacitor/core';
import { isNative } from './native.js';

export const VOICE_LANG = 'es-AR';
const Voz = isNative ? registerPlugin('Voz') : null;
const WebSR = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition || null) : null;

// Motivo de cada error, en palabras (claves propias, iguales en la web y en el APK).
export const VOICE_MESSAGES = {
  nospeech: 'No se escuchó nada. Tocá el micrófono y hablá cerca del equipo.',
  nomatch: 'No se entendió lo que dijiste. Probá de nuevo, un poco más despacio.',
  net: isNative
    ? 'Sin conexión. Para dictar sin internet, bajá el español en Ajustes de Android → Google → Voz (o «Reconocimiento de voz sin conexión»).'
    : 'Sin conexión: en la web, el dictado por voz necesita internet.',
  audio: 'No se pudo usar el micrófono (¿lo está usando otra app?).',
  permission: isNative
    ? 'ANote no tiene permiso para usar el micrófono. Dalo en Ajustes de Android → Apps → ANote → Permisos → Micrófono.'
    : 'El navegador no dejó usar el micrófono. Permitilo con el candado de la barra de direcciones y probá de nuevo.',
  server: 'El servicio de voz no respondió. Probá de nuevo en unos segundos.',
  busy: 'El reconocimiento de voz está ocupado. Probá de nuevo en unos segundos.',
  lang: 'El reconocimiento de voz de este equipo no tiene español.',
  client: 'No se pudo usar el reconocimiento de voz. Probá de nuevo.',
  unavailable: 'Este equipo no tiene reconocimiento de voz (hace falta la app «Google»).',
  paused: 'Se cortó el dictado porque ANote pasó a segundo plano.',
};

// Android: SpeechRecognizer.ERROR_* → clave propia.
const NATIVE_ERRORS = { 1: 'net', 2: 'net', 3: 'audio', 4: 'server', 5: 'client', 6: 'nospeech', 7: 'nomatch', 8: 'busy', 9: 'permission', 10: 'busy', 11: 'server', 12: 'lang', 13: 'lang', '-1': 'paused' };
// Web: SpeechRecognitionErrorEvent.error → clave propia.
const WEB_ERRORS = { 'no-speech': 'nospeech', aborted: 'aborted', 'audio-capture': 'audio', network: 'net', 'not-allowed': 'permission', 'service-not-allowed': 'permission', 'bad-grammar': 'client', 'language-not-supported': 'lang' };

// Audio original (v0.6.2): si en este equipo grabar a la par deja sin sonido al reconocedor (o a la grabación),
// se apaga solo y se recuerda en el dispositivo.
const AUDIO_OFF_KEY = 'anote-voz-audio-off';
const audioOff = () => { try { return localStorage.getItem(AUDIO_OFF_KEY) === '1'; } catch { return false; } };
const setAudioOff = () => { try { localStorage.setItem(AUDIO_OFF_KEY, '1'); } catch { /* sin almacenamiento */ } };
let nativeAudio = false; // el APK puede grabar el audio (Android 13+ y APK v0.6.2 o más)

// ¿Se puede guardar el audio original del dictado acá? → { ok, reason } (después de voiceSupport()).
export function voiceAudioSupport() {
  if (audioOff()) return { ok: false, reason: 'En este equipo, grabar el audio dejaba sin sonido al dictado: se apagó.' };
  if (isNative) return nativeAudio ? { ok: true } : { ok: false, reason: 'En el APK hace falta Android 13 o más.' };
  const ok = typeof window !== 'undefined' && typeof window.MediaRecorder === 'function' && !!navigator.mediaDevices?.getUserMedia;
  return ok ? { ok: true } : { ok: false, reason: 'Este navegador no puede grabar audio.' };
}

let supportPromise = null;
// ¿Se puede dictar acá? → Promise<{ ok, reason }>. Se averigua una vez.
export function voiceSupport() {
  if (supportPromise) return supportPromise;
  if (isNative) {
    supportPromise = Voz.disponible()
      .then((r) => { nativeAudio = !!r?.audio; return r?.disponible ? { ok: true } : { ok: false, reason: VOICE_MESSAGES.unavailable }; })
      .catch(() => ({ ok: false, reason: 'Esta versión del APK no trae el dictado por voz: actualizala.' }));
  } else if (!WebSR) {
    supportPromise = Promise.resolve({ ok: false, reason: 'Este navegador no tiene dictado por voz: usalo en Chrome o Edge, o en la app de Android.' });
  } else if (typeof window !== 'undefined' && window.isSecureContext === false) {
    supportPromise = Promise.resolve({ ok: false, reason: 'El dictado por voz necesita una página segura (https).' });
  } else {
    supportPromise = Promise.resolve({ ok: true });
  }
  return supportPromise;
}

/**
 * Empieza a escuchar. Avisos:
 *  onState('starting' | 'listening' | 'speaking' | 'processing'), onText({ final, interim }), onLevel(0..1),
 *  onEnd({ text, error, cancelled, audio }) — una sola vez; text = lo reconocido (si hubo un error a mitad, lo que llegó);
 *  audio = Promise<{ dataUrl, mime, ms } | null> (null si no se pidió, no se pudo o no hubo texto).
 * Devuelve { stop() (termina y da el resultado), cancel() (descarta) }.
 */
export function startDictation({ onState = () => {}, onText = () => {}, onLevel = () => {}, onEnd = () => {}, audio = false } = {}) {
  const withAudio = audio && voiceAudioSupport().ok;
  return isNative ? startNative({ onState, onText, onLevel, onEnd, withAudio }) : startWeb({ onState, onText, onLevel, onEnd, withAudio });
}

// Después de la toma: si el reconocedor no oyó nada pero la grabación sí (o al revés), grabar a la par no anda en este
// equipo → se apaga para las próximas. peak: 0..1 (o -1 si no se pudo medir). «Sordo» tiene que pasar dos veces
// seguidas (una sola puede ser ruido de fondo sin que la persona hable).
const DEAF_KEY = 'anote-voz-audio-sordo';
const DEAF_PEAK = 0.12;
export function checkAudio(result, { text, error }) {
  if (!result) return null;
  const { peak } = result;
  let deaf = 0;
  try { deaf = Number(localStorage.getItem(DEAF_KEY)) || 0; } catch { /* nada */ }
  const setDeaf = (n) => { try { localStorage.setItem(DEAF_KEY, String(n)); } catch { /* nada */ } };
  if (text) setDeaf(0);
  if (text && peak === 0) { setAudioOff(); return null; } // la grabación quedó muda (el reconocedor sí oyó)
  if (!text && (error === 'nospeech' || error === 'nomatch') && peak > DEAF_PEAK) { // el reconocedor quedó sordo
    setDeaf(deaf + 1);
    if (deaf + 1 >= 2) setAudioOff();
  }
  return text && result.dataUrl ? { dataUrl: result.dataUrl, mime: result.mime, ms: result.ms } : null;
}

const blobToDataUrl = (blob) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(r.result);
  r.onerror = () => reject(r.error);
  r.readAsDataURL(blob);
});

// Web: graba con MediaRecorder (Opus en WebM si se puede, ~24 kbit/s) mientras el navegador reconoce.
const WEB_MAX_MS = 5 * 60 * 1000;
function webRecorder() {
  let stream = null; let rec = null; let ctx = null; let meter = null; let maxTimer = null;
  let peak = 0; let measured = false; let t0 = 0; let t1 = 0; let stopped = false; let keep = true;
  const chunks = [];
  let resolveOut;
  const out = new Promise((r) => { resolveOut = r; });
  const cleanup = () => {
    clearInterval(meter); clearTimeout(maxTimer);
    try { ctx?.close(); } catch { /* nada */ }
    stream?.getTracks().forEach((t) => t.stop());
  };
  const finish = () => {
    cleanup();
    if (!measured) peak = -1; // el medidor no llegó a andar (por ejemplo, audio del navegador en pausa): no se sabe
    if (!keep || !chunks.length) { resolveOut(keep ? { peak } : null); return; }
    const mime = (rec?.mimeType || chunks[0].type || 'audio/webm').split(';')[0];
    const ms = Math.max(0, (t1 || Date.now()) - t0);
    blobToDataUrl(new Blob(chunks, { type: mime })).then((dataUrl) => resolveOut({ dataUrl, mime, ms, peak }), () => resolveOut({ peak }));
  };
  navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }).then((s) => {
    stream = s;
    if (stopped) { cleanup(); resolveOut(null); return; }
    const type = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4', 'audio/webm'].find((t) => window.MediaRecorder.isTypeSupported?.(t));
    rec = new window.MediaRecorder(s, type ? { mimeType: type, audioBitsPerSecond: 24000 } : { audioBitsPerSecond: 24000 });
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = finish;
    rec.start(1000);
    t0 = Date.now();
    maxTimer = setTimeout(() => { t1 = Date.now(); try { rec.stop(); } catch { /* ya paró */ } }, WEB_MAX_MS);
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      const an = ctx.createAnalyser();
      an.fftSize = 512;
      ctx.createMediaStreamSource(s).connect(an);
      const buf = new Uint8Array(an.fftSize);
      meter = setInterval(() => {
        if (ctx.state !== 'running') return;
        measured = true;
        an.getByteTimeDomainData(buf);
        for (let i = 0; i < buf.length; i++) { const d = Math.abs(buf[i] - 128) / 128; if (d > peak) peak = d; }
      }, 100);
    } catch { measured = false; }
  }).catch(() => resolveOut(null));
  return {
    // Termina la grabación; keep = false la descarta. Devuelve la promesa del resultado.
    stop(k = true) {
      if (stopped) return out;
      stopped = true; keep = k;
      if (!t1) t1 = Date.now();
      if (rec && rec.state !== 'inactive') { try { rec.stop(); } catch { finish(); } } else if (rec) finish();
      return out;
    },
  };
}

function startWeb({ onState, onText, onLevel, onEnd, withAudio }) {
  let finalText = ''; let interim = ''; let error = null; let cancelled = false; let ended = false; let stopTimer = null;
  let recorder = null;
  const r = new WebSR();
  r.lang = VOICE_LANG;
  r.interimResults = true;
  r.continuous = false;
  r.maxAlternatives = 1;
  const finish = () => {
    if (ended) return;
    ended = true;
    clearTimeout(stopTimer);
    onLevel(0);
    const text = cancelled ? '' : (finalText || interim).trim();
    const err = cancelled || (error === 'aborted' && text) ? null : error;
    const audio = recorder ? recorder.stop(!cancelled).then((r) => checkAudio(r, { text, error: err })) : Promise.resolve(null);
    onEnd({ text, error: err, cancelled, audio });
  };
  r.onstart = () => onState('listening');
  r.onspeechstart = () => { onState('speaking'); onLevel(0.6); };
  r.onspeechend = () => { onState('processing'); onLevel(0); };
  r.onresult = (e) => {
    let fin = ''; let int = '';
    for (let i = 0; i < e.results.length; i++) {
      const t = e.results[i][0]?.transcript || '';
      if (e.results[i].isFinal) fin += t; else int += t;
    }
    finalText = fin; interim = int;
    onText({ final: finalText, interim });
  };
  r.onerror = (e) => { error = WEB_ERRORS[e.error] || 'client'; };
  r.onend = finish;
  onState('starting');
  try { r.start(); } catch (e) { error = 'busy'; setTimeout(finish, 0); }
  if (withAudio && !ended) { try { recorder = webRecorder(); } catch { recorder = null; } }
  return {
    stop() { if (ended) return; try { r.stop(); } catch { /* ya terminó */ } stopTimer = setTimeout(finish, 4000); },
    cancel() { if (ended) return; cancelled = true; try { r.abort(); } catch { /* ya terminó */ } setTimeout(finish, 300); },
  };
}

function startNative({ onState, onText, onLevel, onEnd, withAudio }) {
  let interim = ''; let ended = false; let cancelled = false; let stopTimer = null; let ready = false; let retried = false;
  const handles = [];
  // Audio original: llega en el evento «audio» un poco después del texto (se termina de comprimir).
  let audioResolve = null; let audioTimer = null;
  const audioRaw = new Promise((r) => { audioResolve = r; });
  let audioHandle = null; // aparte de «handles»: tiene que seguir escuchando después del texto
  const settleAudio = (v) => {
    clearTimeout(audioTimer);
    if (audioHandle) { Promise.resolve(audioHandle).then((x) => x?.remove?.()).catch(() => {}); audioHandle = null; }
    if (audioResolve) { const f = audioResolve; audioResolve = null; f(v); }
  };
  if (!withAudio) settleAudio(null);
  const finish = (text, error) => {
    if (ended) return;
    ended = true;
    clearTimeout(stopTimer);
    handles.forEach((h) => { Promise.resolve(h).then((x) => x?.remove?.()).catch(() => {}); });
    onLevel(0);
    const t = cancelled ? '' : String(text || '').trim();
    const err = cancelled ? null : error;
    if (cancelled) settleAudio(null); else if (audioResolve) audioTimer = setTimeout(() => settleAudio(null), 8000);
    const audio = audioRaw.then((r) => checkAudio(r, { text: t, error: err }));
    onEnd({ text: t, error: err, cancelled, audio });
  };
  const begin = () => Voz.iniciar({ idioma: VOICE_LANG, sinConexion: typeof navigator !== 'undefined' && navigator.onLine === false, audio: !!withAudio })
    .then((r) => { if (!r?.audio) settleAudio(null); })
    .catch((e) => { settleAudio(null); finish('', e?.code === 'SIN_PERMISO' ? 'permission' : e?.code === 'NO_DISPONIBLE' ? 'unavailable' : 'client'); });
  handles.push(Voz.addListener('estado', (d) => {
    if (ended) return;
    if (d?.estado === 'escuchando') { ready = true; onState('listening'); } else if (d?.estado === 'hablando') onState('speaking');
    else if (d?.estado === 'procesando') { onState('processing'); onLevel(0); }
  }));
  handles.push(Voz.addListener('nivel', (d) => { if (!ended) onLevel(Number(d?.nivel) || 0); }));
  if (withAudio) audioHandle = Voz.addListener('audio', (d) => {
    if (!audioResolve || d?.descartado) return; // el de un intento anterior (reintento) no cuenta
    const peak = Number(d?.pico);
    settleAudio({
      dataUrl: d?.datos ? `data:${d.mime || 'audio/mp4'};base64,${d.datos}` : null,
      mime: d?.mime || 'audio/mp4', ms: Number(d?.ms) || 0, peak: Number.isFinite(peak) ? peak : -1,
    });
  });
  handles.push(Voz.addListener('parcial', (d) => {
    if (ended) return;
    if (d?.texto) { interim = d.texto; onText({ final: '', interim }); }
  }));
  handles.push(Voz.addListener('final', (d) => finish(d?.texto || interim, (d?.texto || interim) ? null : 'nomatch')));
  handles.push(Voz.addListener('error', (d) => {
    if (ended) return;
    const key = NATIVE_ERRORS[String(d?.codigo)] || 'client';
    // Algunos equipos dan «ocupado» o «error del cliente» justo al empezar: se reintenta una vez.
    if (!ready && !retried && !cancelled && (key === 'busy' || key === 'client')) { retried = true; setTimeout(begin, 350); return; }
    // Con texto ya reconocido (por ejemplo, «Listo» antes del resultado final), vale lo que llegó.
    finish(interim, interim && key !== 'paused' ? null : key);
  }));
  onState('starting');
  // Esperar a que estén los avisos antes de empezar (si no, se puede perder el primero).
  Promise.all(audioHandle ? [...handles, audioHandle] : handles).then(begin, begin);
  return {
    stop() { if (ended) return; Voz.detener().catch(() => {}); stopTimer = setTimeout(() => finish(interim, interim ? null : 'nomatch'), 4000); },
    cancel() { if (ended) return; cancelled = true; Voz.cancelar().catch(() => {}); finish('', null); },
  };
}
