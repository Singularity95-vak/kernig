import { AppError } from './net.js';
import { isBarcode, normalize } from './off.js';

let ready;
function load() {
  ready ??= new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = 'vendor/zxing-reader.js';
    s.onload = ok;
    s.onerror = () => { ready = undefined; s.remove(); fail(new AppError('scanner', 'Der Scanner konnte nicht geladen werden. Öffne die App einmal mit Internet.')); };
    document.head.append(s);
  }).then(() => {
    globalThis.ZXingWASM.prepareZXingModule({
      overrides: { locateFile: (path, prefix) => (path.endsWith('.wasm') ? new URL('vendor/zxing_reader.wasm', document.baseURI).href : prefix + path) },
    });
  });
  return ready;
}

async function decode(imageData) {
  const found = await globalThis.ZXingWASM.readBarcodes(imageData, {
    formats: ['EAN13', 'EAN8', 'UPCA'], tryHarder: true, maxNumberOfSymbols: 1,
  });
  const text = found.find((r) => r.isValid)?.text;
  return text && isBarcode(text) ? normalize(text) : null;
}

const canvas = document.createElement('canvas');
function pixels(src, w, h) {
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(src, 0, 0, w, h);
  return ctx.getImageData(0, 0, w, h);
}

export async function scanFile(file) {
  await load();
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const f = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    return await decode(pixels(img, Math.round(img.naturalWidth * f), Math.round(img.naturalHeight * f)));
  } catch (e) {
    throw e instanceof AppError ? e : new AppError('image', 'Dieses Bild lässt sich nicht öffnen.');
  } finally { URL.revokeObjectURL(url); }
}

// Startet die Kamera und ruft onCode einmal auf. Liefert { stop, torch }.
export async function start(video, onCode, onFail) {
  if (!navigator.mediaDevices?.getUserMedia) throw new AppError('camera', 'Dieser Browser gibt der App keine Kamera.');
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
    });
  } catch (e) {
    if (e.name === 'NotAllowedError') {
      throw new AppError('denied', 'Kein Zugriff auf die Kamera. Erlaube sie am iPhone unter Einstellungen > Apps > Safari > Kamera und öffne den Scanner neu.');
    }
    throw new AppError('camera', 'Die Kamera ist nicht verfügbar oder wird gerade von einer anderen App benutzt.');
  }
  let stopped = false, last = null;
  const stop = () => { stopped = true; stream.getTracks().forEach((t) => t.stop()); video.srcObject = null; };
  try {
    video.srcObject = stream;
    await Promise.all([video.play(), load()]);
  } catch (e) { stop(); throw e instanceof AppError ? e : new AppError('camera', 'Das Kamerabild konnte nicht gestartet werden.'); }

  (async function loop() {
    while (!stopped) {
      if (video.videoWidth) {
        const f = Math.min(1, 1280 / Math.max(video.videoWidth, video.videoHeight));
        const code = await decode(pixels(video, Math.round(video.videoWidth * f), Math.round(video.videoHeight * f)));
        // Erst zwei gleiche Lesungen hintereinander zählen, das verhindert Fehllesungen
        if (code && code === last && !stopped) { stop(); onCode(code); return; }
        if (code) last = code;
      }
      await new Promise((r) => setTimeout(r, 90));
    }
  })().catch(() => { stop(); onFail(new AppError('scanner', 'Der Scanner wurde unterbrochen. Öffne ihn noch einmal.')); });

  const track = stream.getVideoTracks()[0];
  const torch = track.getCapabilities?.().torch ? (on) => track.applyConstraints({ advanced: [{ torch: on }] }) : null;
  return { stop, torch };
}
