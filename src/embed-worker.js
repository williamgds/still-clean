// Optional semantic layer, off the page's main thread: a long prompt froze the
// tab while the model compared its sentences. The page downloads the model files
// and hands them over; this worker starts the model and embeds sentences.
import { pipeline, env } from './transformers.min.js';

const MODEL = 'Xenova/paraphrase-multilingual-MiniLM-L12-v2';
const BATCH = 8;
let ex = null;
let queue = Promise.resolve(); // one embedding job at a time on the session

self.onmessage = ({ data: d }) => {
  if (d.type === 'init') init(d.files);
  else if (d.type === 'embed') queue = queue.then(() => embed(d.id, d.xs));
};

async function init(files) {
  try {
    const held = new Map(files);
    // Hand Transformers.js the files the page already holds; its own
    // download-and-cache path stalled in Chrome on a cold cache.
    Object.assign(env, {
      allowRemoteModels: false, allowLocalModels: true, localModelPath: '/models/', useBrowserCache: false,
      fetch: (u, o) => {
        const b = held.get(new URL(typeof u === 'string' ? u : u.url || String(u), self.location.href).href);
        return b ? Promise.resolve(new Response(b, { headers: { 'content-length': String(b.size) } })) : fetch(u, o);
      }
    });
    Object.assign(env.backends.onnx.wasm, { wasmPaths: '/vendor/', numThreads: 1, proxy: false });
    ex = await pipeline('feature-extraction', MODEL, { dtype: 'q8', device: 'wasm' });
    self.postMessage({ type: 'ready' });
  } catch (e) {
    self.postMessage({ type: 'error', msg: String((e && e.message) || e) });
  }
}

// Sentences of similar length go in the same batch, so short ones are not padded
// to the longest. Each batch is posted as it finishes, for the progress bar.
async function embed(id, xs) {
  try {
    const order = [...xs].sort((a, b) => a.length - b.length);
    for (let i = 0; i < order.length; i += BATCH) {
      const part = order.slice(i, i + BATCH);
      const vecs = (await ex(part, { pooling: 'mean', normalize: true })).tolist();
      self.postMessage({ type: 'part', id, xs: part, vecs });
    }
    self.postMessage({ type: 'done', id });
  } catch (e) {
    self.postMessage({ type: 'error', id, msg: String((e && e.message) || e) });
  }
}
