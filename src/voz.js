// Dictado por voz (v0.6.0, Parte 1).
// APK: plugin propio «Voz» (SpeechRecognizer de Android; la WebView no trae el reconocimiento del navegador).
// Web: SpeechRecognition / webkitSpeechRecognition (Chrome y Edge, con conexión). Firefox no lo tiene.
// Una «toma» por vez: escucha hasta que la persona hace una pausa (o toca «Listo») y devuelve el texto.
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

let supportPromise = null;
// ¿Se puede dictar acá? → Promise<{ ok, reason }>. Se averigua una vez.
export function voiceSupport() {
  if (supportPromise) return supportPromise;
  if (isNative) {
    supportPromise = Voz.disponible()
      .then((r) => (r?.disponible ? { ok: true } : { ok: false, reason: VOICE_MESSAGES.unavailable }))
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
 *  onEnd({ text, error, cancelled }) — una sola vez; text = lo reconocido (si hubo un error a mitad, lo que llegó).
 * Devuelve { stop() (termina y da el resultado), cancel() (descarta) }.
 */
export function startDictation({ onState = () => {}, onText = () => {}, onLevel = () => {}, onEnd = () => {} } = {}) {
  return isNative ? startNative({ onState, onText, onLevel, onEnd }) : startWeb({ onState, onText, onLevel, onEnd });
}

function startWeb({ onState, onText, onLevel, onEnd }) {
  let finalText = ''; let interim = ''; let error = null; let cancelled = false; let ended = false; let stopTimer = null;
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
    onEnd({ text, error: cancelled || (error === 'aborted' && text) ? null : error, cancelled });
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
  return {
    stop() { if (ended) return; try { r.stop(); } catch { /* ya terminó */ } stopTimer = setTimeout(finish, 4000); },
    cancel() { if (ended) return; cancelled = true; try { r.abort(); } catch { /* ya terminó */ } setTimeout(finish, 300); },
  };
}

function startNative({ onState, onText, onLevel, onEnd }) {
  let interim = ''; let ended = false; let cancelled = false; let stopTimer = null; let ready = false; let retried = false;
  const handles = [];
  const finish = (text, error) => {
    if (ended) return;
    ended = true;
    clearTimeout(stopTimer);
    handles.forEach((h) => { Promise.resolve(h).then((x) => x?.remove?.()).catch(() => {}); });
    onLevel(0);
    const t = cancelled ? '' : String(text || '').trim();
    onEnd({ text: t, error: cancelled ? null : error, cancelled });
  };
  const begin = () => Voz.iniciar({ idioma: VOICE_LANG, sinConexion: typeof navigator !== 'undefined' && navigator.onLine === false })
    .catch((e) => finish('', e?.code === 'SIN_PERMISO' ? 'permission' : e?.code === 'NO_DISPONIBLE' ? 'unavailable' : 'client'));
  handles.push(Voz.addListener('estado', (d) => {
    if (ended) return;
    if (d?.estado === 'escuchando') { ready = true; onState('listening'); } else if (d?.estado === 'hablando') onState('speaking');
    else if (d?.estado === 'procesando') { onState('processing'); onLevel(0); }
  }));
  handles.push(Voz.addListener('nivel', (d) => { if (!ended) onLevel(Number(d?.nivel) || 0); }));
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
  Promise.all(handles).then(begin, begin);
  return {
    stop() { if (ended) return; Voz.detener().catch(() => {}); stopTimer = setTimeout(() => finish(interim, interim ? null : 'nomatch'), 4000); },
    cancel() { if (ended) return; cancelled = true; Voz.cancelar().catch(() => {}); finish('', null); },
  };
}
