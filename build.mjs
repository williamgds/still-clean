// Build: encode the rules, bundle engine + UI, obfuscate, write dist/.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, cpSync } from 'node:fs';
import { fetchModel } from './fetch-model.mjs';
import { randomBytes } from 'node:crypto';
import JavaScriptObfuscator from 'javascript-obfuscator';

const src = p => readFileSync(new URL(`./src/${p}`, import.meta.url), 'utf8');

export function bundle() {
  const rules = JSON.stringify(JSON.parse(src('rules.json')));
  const key = [...randomBytes(29)];
  const bytes = Buffer.from(rules, 'utf8');
  for (let i = 0; i < bytes.length; i++) bytes[i] ^= key[(i * 7 + 3) % key.length];
  const engine = src('engine.js')
    .replace('__KEYBYTES__', JSON.stringify(key))
    .replace('__PACK__', bytes.toString('base64'));
  return { engine, ui: src('ui.js') };
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const { engine, ui } = bundle();
  const code = `(function(){'use strict';\n${engine}\n${ui}\n})();`;
  const out = JavaScriptObfuscator.obfuscate(code, {
    target: 'browser',
    compact: true,
    controlFlowFlattening: true,
    controlFlowFlatteningThreshold: 0.75,
    deadCodeInjection: true,
    deadCodeInjectionThreshold: 0.35,
    identifierNamesGenerator: 'hexadecimal',
    numbersToExpressions: true,
    renameGlobals: false,
    selfDefending: true,
    simplify: true,
    splitStrings: true,
    splitStringsChunkLength: 5,
    stringArray: true,
    stringArrayCallsTransform: true,
    stringArrayEncoding: ['rc4'],
    stringArrayIndexShift: true,
    stringArrayRotate: true,
    stringArrayShuffle: true,
    stringArrayWrappersCount: 3,
    stringArrayWrappersChainedCalls: true,
    stringArrayWrappersType: 'function',
    stringArrayThreshold: 1,
    transformObjectKeys: true,
    unicodeEscapeSequence: false,
    disableConsoleOutput: true
  }).getObfuscatedCode();

  mkdirSync(new URL('./dist', import.meta.url), { recursive: true }); // keeps dist/.vercel (project link)
  writeFileSync(new URL('./dist/app.js', import.meta.url), out);
  writeFileSync(new URL('./dist/vercel.json', import.meta.url), JSON.stringify({ cleanUrls: true, headers: JSON.parse(readFileSync(new URL('./vercel.json', import.meta.url), 'utf8')).headers }, null, 2));
  for (const f of ['index.html', 'styles.css']) copyFileSync(new URL(`./src/${f}`, import.meta.url), new URL(`./dist/${f}`, import.meta.url));
  // Optional semantic layer: everything it loads is served from this origin.
  await fetchModel();
  const nm = p => new URL(`./node_modules/${p}`, import.meta.url);
  mkdirSync(new URL('./dist/vendor', import.meta.url), { recursive: true });
  copyFileSync(nm('@huggingface/transformers/dist/transformers.min.js'), new URL('./dist/vendor/transformers.min.js', import.meta.url));
  copyFileSync(new URL('./src/embed-worker.js', import.meta.url), new URL('./dist/vendor/embed-worker.js', import.meta.url));
  for (const f of ['ort-wasm-simd-threaded.asyncify.mjs', 'ort-wasm-simd-threaded.asyncify.wasm'])
    copyFileSync(nm(`onnxruntime-web/dist/${f}`), new URL(`./dist/vendor/${f}`, import.meta.url));
  cpSync(new URL('./models', import.meta.url), new URL('./dist/models', import.meta.url), { recursive: true });
  console.log(`dist/app.js ${(out.length / 1024).toFixed(0)} KB (source ${(code.length / 1024).toFixed(0)} KB)`);
}
