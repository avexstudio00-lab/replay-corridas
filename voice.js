// Narração com vozes Piper (pt-BR) geradas no próprio navegador, sem servidor e sem custo.
// Modelos: rhasspy/piper-voices (MIT), baixados uma vez e guardados no cache do navegador.
import { createPiperPhonemize } from './vendor/piper-phonemize.js';

const HF = 'https://huggingface.co/rhasspy/piper-voices/resolve/main/';
const ORT_BASE = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.18.0/dist/';
const PHONEMIZE_BASE = 'https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/piper_phonemize';
const CACHE = 'rc-voices-v1';

export const VOICES = [
  { id: 'faber', label: 'Faber', desc: 'Voz masculina', path: 'pt/pt_BR/faber/medium/pt_BR-faber-medium.onnx' },
  { id: 'cadu', label: 'Cadu', desc: 'Voz masculina', path: 'pt/pt_BR/cadu/medium/pt_BR-cadu-medium.onnx' },
  { id: 'jeff', label: 'Jeff', desc: 'Voz masculina', path: 'pt/pt_BR/jeff/medium/pt_BR-jeff-medium.onnx' },
  { id: 'edresson', label: 'Edresson', desc: 'Voz masculina', path: 'pt/pt_BR/edresson/low/pt_BR-edresson-low.onnx' },
];

let ortPromise = null;
function loadOrt() {
  if (window.ort) return Promise.resolve(window.ort);
  if (!ortPromise) {
    ortPromise = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = ORT_BASE + 'ort.wasm.min.js';
      s.onload = () => {
        window.ort.env.wasm.wasmPaths = ORT_BASE;
        window.ort.env.wasm.numThreads = 1; // sem cross-origin isolation, 1 thread é o seguro
        res(window.ort);
      };
      s.onerror = () => rej(new Error('Falha ao carregar o motor de voz'));
      document.head.appendChild(s);
    });
  }
  return ortPromise;
}

async function cachedFetch(url, onProgress) {
  let cache = null;
  try { cache = await caches.open(CACHE); const hit = await cache.match(url); if (hit) return hit.arrayBuffer(); } catch (e) { /* sem Cache API */ }
  const res = await fetch(url);
  if (!res.ok) throw new Error('Download da voz falhou (' + res.status + ')');
  const total = +res.headers.get('content-length') || 0;
  let buf;
  if (res.body && total && onProgress) {
    const reader = res.body.getReader();
    const parts = []; let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value); got += value.length;
      onProgress(got / total);
    }
    const out = new Uint8Array(got); let o = 0;
    parts.forEach((p) => { out.set(p, o); o += p.length; });
    buf = out.buffer;
  } else {
    buf = await res.arrayBuffer();
  }
  try { if (cache) await cache.put(url, new Response(buf.slice(0), { headers: { 'content-type': 'application/octet-stream' } })); } catch (e) { /* cache cheio */ }
  return buf;
}

export async function isDownloaded(id) {
  const v = VOICES.find((x) => x.id === id);
  if (!v) return false;
  try { const c = await caches.open(CACHE); return !!(await c.match(HF + v.path)); } catch (e) { return false; }
}

const sessions = {};
async function getVoice(id, onProgress) {
  if (sessions[id]) return sessions[id];
  const v = VOICES.find((x) => x.id === id);
  if (!v) throw new Error('Voz desconhecida');
  sessions[id] = (async () => {
    const ort = await loadOrt();
    const cfg = JSON.parse(new TextDecoder().decode(await cachedFetch(HF + v.path + '.json')));
    const model = await cachedFetch(HF + v.path, onProgress);
    const session = await ort.InferenceSession.create(model, { executionProviders: ['wasm'] });
    return { cfg, session, ort };
  })();
  try { return await sessions[id]; } catch (e) { delete sessions[id]; throw e; }
}

function phonemize(text, espeakVoice) {
  return new Promise((resolve, reject) => {
    const input = JSON.stringify([{ text }]);
    createPiperPhonemize({
      print: (data) => { try { resolve(JSON.parse(data).phoneme_ids); } catch (e) { reject(e); } },
      printErr: (m) => console.warn('phonemize:', m),
      locateFile: (url) => (url.endsWith('.wasm') ? PHONEMIZE_BASE + '.wasm' : url.endsWith('.data') ? PHONEMIZE_BASE + '.data' : url),
    }).then((mod) => mod.callMain(['-l', espeakVoice, '--input', input, '--espeak_data', '/espeak-ng-data'])).catch(reject);
  });
}

function chunks(text) {
  const t = text.replace(/\s+/g, ' ').trim();
  if (!t) return [];
  return (t.match(/[^.!?…]+[.!?…]*/g) || [t]).map((s) => s.trim()).filter(Boolean);
}

// Retorna { pcm: Float32Array, sampleRate }
export async function synth(text, id, { rate = 1, onProgress } = {}) {
  const { cfg, session, ort } = await getVoice(id, onProgress);
  const sr = cfg.audio.sample_rate;
  const inf = cfg.inference || {};
  const parts = [];
  for (const c of chunks(text)) {
    const ids = await phonemize(c, cfg.espeak.voice);
    const feeds = {
      input: new ort.Tensor('int64', BigInt64Array.from(ids.map(BigInt)), [1, ids.length]),
      input_lengths: new ort.Tensor('int64', BigInt64Array.from([BigInt(ids.length)])),
      scales: new ort.Tensor('float32', Float32Array.from([inf.noise_scale ?? 0.667, (inf.length_scale ?? 1) / rate, inf.noise_w ?? 0.8])),
    };
    if (cfg.speaker_id_map && Object.keys(cfg.speaker_id_map).length) feeds.sid = new ort.Tensor('int64', BigInt64Array.from([0n]));
    const out = await session.run(feeds);
    parts.push(out.output.data);
    parts.push(new Float32Array(Math.round(sr * 0.18))); // pausa curta entre frases
  }
  const len = parts.reduce((a, p) => a + p.length, 0);
  const pcm = new Float32Array(len);
  let o = 0;
  parts.forEach((p) => { pcm.set(p, o); o += p.length; });
  // normaliza volume
  let peak = 0;
  for (let i = 0; i < pcm.length; i++) peak = Math.max(peak, Math.abs(pcm[i]));
  if (peak > 0) { const g = 0.92 / peak; for (let i = 0; i < pcm.length; i++) pcm[i] *= g; }
  return { pcm, sampleRate: sr };
}

window.Voice = { VOICES, synth, isDownloaded };
window.dispatchEvent(new Event('voice-ready'));
