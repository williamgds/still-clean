// Download the embedding model for the optional semantic layer, pinned to one
// revision and checked by SHA-256. The files are served from our own origin, so
// the browser never talks to a third party. Skips files already present and valid.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export const MODEL = 'Xenova/paraphrase-multilingual-MiniLM-L12-v2';
const REV = '2c4055b12046f11709e9df2c122e59ffbdc2f900';
const FILES = {
  'config.json': null,
  'tokenizer_config.json': null,
  'special_tokens_map.json': null,
  'tokenizer.json': 'b60b6b43406a48bf3638526314f3d232d97058bc93472ff2de930d43686fa441',
  'onnx/model_quantized.onnx': '66fc00f5f29afcaff34092e1bdd20008ca3918265a82fb9695a551e510cc4ebc'
};

const sha = buf => createHash('sha256').update(buf).digest('hex');

export async function fetchModel(root = new URL('./models/', import.meta.url)) {
  for (const [file, want] of Object.entries(FILES)) {
    const dest = new URL(`${MODEL}/${file}`, root);
    if (existsSync(dest) && (!want || sha(readFileSync(dest)) === want)) continue;
    const res = await fetch(`https://huggingface.co/${MODEL}/resolve/${REV}/${file}`);
    if (!res.ok) throw new Error(`${file}: HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (want && sha(buf) !== want) throw new Error(`${file}: SHA-256 mismatch`);
    mkdirSync(dirname(dest.pathname), { recursive: true });
    writeFileSync(dest, buf);
    console.log(`fetched ${file} (${(buf.length / 1e6).toFixed(1)} MB)`);
  }
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) await fetchModel();
