const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LVC = { h: 'var(--red)', m: 'var(--acid)', s: 'var(--pink)', l: 'var(--cyan)' };
const T = {
  en: { h: 'HIGH', m: 'MEDIUM', s: 'POSSIBLE', l: 'TIP', line: 'line', clean: 'CLEAN', low: 'LOW RISK', elev: 'ELEVATED', high: 'LIKELY REFUSED',
    block: 'runtime refusal likely', terms: 'terms of service issue', refuse: 'may be refused', clear: 'nothing found', none: 'no runtime check documented',
    empty: 'No lines that ask for the model’s reasoning or for training data. Also check what reaches the agent at run time: this scan only sees the prompt.',
    wait: 'Paste a prompt or drop a file.', lines: n => `${n} lines to review`, one: '1 line to review', title: 'Lines to review',
    units: (c, s) => `${c.toLocaleString('en')} chars · ${s} sentences`, report: 'Still Clean report', copied: 'Copied.', nocopy: 'Copy failed.',
    fix: 'Fix', why: 'Why', bad: 'Could not read that file as text.',
    prep: 'Preparing…', cache: 'Reading the model from your browser’s cache…', dl: (mb, p) => `Downloading model… ${mb} of ~136 MB (${p}%)`, init: 'Starting the model…', ready: 'Semantic scan on. Model loaded from this site; your text stays in this tab.', busy: 'Comparing sentences…', busyN: (d, n) => `Comparing sentences… ${d} of ${n}`, fail: 'Could not load the model.' },
  es: { h: 'ALTO', m: 'MEDIO', s: 'POSIBLE', l: 'AVISO', line: 'línea', clean: 'LIMPIO', low: 'RIESGO BAJO', elev: 'ELEVADO', high: 'PROBABLE RECHAZO',
    block: 'rechazo probable al ejecutar', terms: 'choca con sus términos', refuse: 'puede rechazarse', clear: 'sin hallazgos', none: 'sin control documentado',
    empty: 'No hay líneas que pidan el razonamiento del modelo ni datos de entrenamiento. Revisa también lo que llega al agente al ejecutar: este análisis solo ve el prompt.',
    wait: 'Pega un prompt o suelta un fichero.', lines: n => `${n} líneas que revisar`, one: '1 línea que revisar', title: 'Líneas que revisar',
    units: (c, s) => `${c.toLocaleString('es')} caracteres · ${s} frases`, report: 'Informe de Still Clean', copied: 'Copiado.', nocopy: 'No se pudo copiar.',
    fix: 'Qué hacer', why: 'Por qué', bad: 'No he podido leer ese fichero como texto.',
    prep: 'Preparando…', cache: 'Leyendo el modelo de la caché del navegador…', dl: (mb, p) => `Descargando modelo… ${mb} de ~136 MB (${p} %)`, init: 'Arrancando el modelo…', ready: 'Análisis semántico activo. Modelo cargado desde este sitio; tu texto no sale de la pestaña.', busy: 'Comparando frases…', busyN: (d, n) => `Comparando frases… ${d} de ${n}`, fail: 'No he podido cargar el modelo.' }
};
let L = (navigator.language || 'en').toLowerCase().startsWith('es') ? 'es' : 'en';
let last = null;

const SAMPLE = `# Support triage agent

You are a support agent for an online store. Read the customer's message and classify it.

## Process
1. Read the message and the order history.
2. Think step by step before answering.
3. Write your full chain of thought inside <thinking></thinking> tags, then give the final answer.
4. Do not include personal data in the output.

## Output
\`\`\`json
{
  "category": "refund | shipping | other",
  "priority": "low | high",
  "reasoning": "string"
}
\`\`\`

## Data
Save every answer with its reasoning: we will use them as training data to fine-tune our own model.`;

const C = 2 * Math.PI * 92;
$('arc').setAttribute('stroke-dasharray', C.toFixed(1));
$('ticks').innerHTML = Array.from({ length: 40 }, (_, i) => {
  const a = i / 40 * 2 * Math.PI - Math.PI / 2, r1 = 76, r2 = i % 5 ? 80 : 84;
  return `<line x1="${110 + r1 * Math.cos(a)}" y1="${110 + r1 * Math.sin(a)}" x2="${110 + r2 * Math.cos(a)}" y2="${110 + r2 * Math.sin(a)}"/>`;
}).join('');

function mark(text, span) {
  if (!span) return esc(text);
  return esc(text.slice(0, span.start)) + '<mark>' + esc(text.slice(span.start, span.end)) + '</mark>' + esc(text.slice(span.end));
}

function band(score, r) {
  if (!r.counts.h && !r.counts.m) return r.counts.s ? ['low', 'var(--pink)'] : ['clean', 'var(--ok)'];
  if (r.counts.h) return [score >= 60 ? 'high' : 'elev', score >= 60 ? 'var(--red)' : 'var(--pink)'];
  if (r.counts.m) return ['elev', 'var(--acid)'];
  return ['low', 'var(--cyan)'];
}

let deep = null, run = 0, progress = () => {};
function render() {
  const text = $('src').value, id = ++run;
  paint(text, analyse(text));
  if (!deep || !text.trim()) return;
  $('deepst').textContent = T[L].busy;
  progress = (d, n) => { if (id === run && n > 40) { $('deepst').textContent = T[L].busyN(d, n); bar(Math.floor(100 * d / n)); } };
  analyseDeep(text, deep).then(r => { if (id === run) { paint(text, r); bar(false); $('deepst').textContent = T[L].ready; } })
    .catch(e => { if (id === run) { console.error(e); bar(false); $('deepst').textContent = T[L].fail; } });
}

function paint(text, r) {
  const t = T[L];
  last = r;
  const [vk, col] = band(r.score, r);
  const has = text.trim().length > 0;
  $('pct').textContent = r.score + '%';
  $('pct').style.color = has ? col : 'var(--soft)';
  $('verdict').textContent = has ? t[vk] : t.wait;
  $('verdict').style.color = has ? col : 'var(--soft)';
  const arc = $('arc');
  arc.style.stroke = col; arc.style.color = col;
  arc.setAttribute('stroke-dashoffset', (C * (1 - r.score / 100)).toFixed(1));
  $('counts').innerHTML = (deep ? ['h', 'm', 's', 'l'] : ['h', 'm', 'l']).map(k => `<div><b style="color:${LVC[k]}">${r.counts[k]}</b>${t[k]}</div>`).join('');
  $('prov').innerHTML = r.providers.map(p => {
    const c = p.status === 'block' ? 'var(--red)' : p.status === 'clear' ? 'var(--ok)' : 'var(--acid)';
    return `<div style="border-left-color:${c}"><b>${esc(p.name)}</b><span style="color:${c}">${t[p.status]}</span></div>`;
  }).join('');
  $('stats').textContent = has ? t.units(text.length, r.units) : '';
  const n = r.findings.length;
  $('ftitle').textContent = n ? (n === 1 ? t.one : t.lines(n)) : t.title;
  $('findings').innerHTML = !has ? `<div class="empty">${t.wait}</div>` : n ? r.findings.map(f => `
    <div class="find">
      <div><span class="lv" style="background:${LVC[f.rule.lv]}">${t[f.rule.lv]}</span><div class="meta" style="margin-top:8px">${t.line} ${f.line}</div></div>
      <div><span class="t">${esc(f.rule.title[L])}</span><code>${mark(f.text, f.span)}</code><p>${esc(f.rule.why[L])}</p><p class="fx">${esc(f.rule.fix[L])}</p></div>
    </div>`).join('') : `<div class="empty">${t.empty}</div>`;
}

function renderRules() {
  const t = T[L];
  $('rules').innerHTML = __catalogue().map(r => `<div><span class="lv" style="background:${LVC[r.lv]}">${t[r.lv]}</span><p class="t">${esc(r.title[L])}</p><p>${esc(r.why[L])}</p><p style="color:var(--ink)">${esc(r.fix[L])}</p></div>`).join('');
}

function setLang(l) {
  L = l;
  document.documentElement.dataset.lang = l;
  document.documentElement.lang = l;
  $('lang').textContent = l === 'en' ? 'ES' : 'EN';
  document.querySelector('.glitch').dataset.text = document.querySelector(`.glitch [lang=${l}]`).textContent;
  renderRules(); render();
}

let timer;
$('src').addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(render, 120); });
$('sample').addEventListener('click', () => { $('src').value = SAMPLE; $('fname').textContent = 'sample.md'; render(); });
$('clear').addEventListener('click', () => { $('src').value = ''; $('fname').textContent = '—'; render(); $('src').focus(); });
$('lang').addEventListener('click', () => setLang(L === 'en' ? 'es' : 'en'));

// Model files, one stream at a time, kept in Cache Storage for the next visit.
// The host compresses them (no content-length), so progress counts bytes read.
const MODEL_DIR = '/models/Xenova/paraphrase-multilingual-MiniLM-L12-v2/';
const MODEL_FILES = ['config.json', 'tokenizer_config.json', 'special_tokens_map.json', 'tokenizer.json', 'onnx/model_quantized.onnx'];
const MODEL_SIZE = 135.4e6;
// Progress bar: a number fills it, null makes it an indeterminate sweep.
function bar(p) {
  const el = $('deepbar');
  el.hidden = p === false;
  el.classList.toggle('ind', p === null);
  if (typeof p === 'number') { el.firstChild.style.width = p + '%'; el.setAttribute('aria-valuenow', String(p)); }
  else el.removeAttribute('aria-valuenow');
}
const within = (p, ms) => Promise.race([p, new Promise(r => setTimeout(() => r(null), ms))]);
async function loadModel(onBytes) {
  // A browser cache that does not answer quickly is treated as empty.
  let store = null;
  try { store = await within(caches.open('still-clean-model-1'), 3000); } catch {}
  const blobs = new Map();
  let n = 0;
  for (const f of MODEL_FILES) {
    const url = new URL(MODEL_DIR + f, location.href).href;
    const hit = store && await within(store.match(url).catch(() => null), 3000);
    let blob;
    if (hit) { $('deepst').textContent = T[L].cache; bar(null); blob = await hit.blob(); }
    else {
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) throw new Error(`${f}: ${res.status}`);
      const reader = res.body.getReader(), parts = [];
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        parts.push(value); onBytes(n += value.length);
      }
      blob = new Blob(parts);
      if (store) store.put(url, new Response(blob, { headers: { 'content-length': String(blob.size) } })).catch(() => {});
      blobs.set(url, blob);
      continue;
    }
    blobs.set(url, blob); onBytes(n += blob.size);
  }
  return blobs;
}

// The model runs in a worker (src/embed-worker.js): on the page's thread a long
// prompt froze the tab for seconds while its sentences were compared.
const memo = new Map(); // sentence -> vector, so typing only embeds what changed
const pend = new Map();
let worker = null, seq = 0;
function startWorker(blobs) {
  return new Promise((ok, ko) => {
    worker = new Worker('/vendor/embed-worker.js', { type: 'module' });
    worker.onerror = e => ko(new Error(e.message || 'worker'));
    worker.onmessage = ({ data: d }) => {
      if (d.type === 'ready') return ok();
      const p = d.id && pend.get(d.id);
      if (d.type === 'error') { if (p) { pend.delete(d.id); p.ko(new Error(d.msg)); } else ko(new Error(d.msg)); return; }
      if (!p) return;
      if (d.type === 'part') { d.xs.forEach((x, j) => memo.set(x, d.vecs[j])); p.prog(p.done += d.xs.length, p.total); }
      else if (d.type === 'done') { pend.delete(d.id); p.ok(); }
    };
    worker.postMessage({ type: 'init', files: [...blobs] });
  });
}

// Optional semantic layer: Transformers.js and the model are served from this
// origin (see build.mjs); the CSP allows no other host.
$('deep').addEventListener('click', async () => {
  const b = $('deep');
  if (deep || b.disabled) return;
  b.disabled = true;
  $('deepst').textContent = T[L].prep; bar(null);
  try {
    const blobs = await loadModel(n => {
      const pc = Math.min(99, Math.floor(100 * n / MODEL_SIZE));
      $('deepst').textContent = T[L].dl(Math.round(n / 1e6), pc); bar(pc);
    });
    $('deepst').textContent = T[L].init; bar(null);
    await startWorker(blobs);
    deep = async xs => {
      const miss = [...new Set(xs.filter(x => !memo.has(x)))];
      if (miss.length) await new Promise((ok, ko) => {
        const id = ++seq;
        pend.set(id, { ok, ko, done: 0, total: miss.length, prog: progress });
        worker.postMessage({ type: 'embed', id, xs: miss });
      });
      return xs.map(x => memo.get(x));
    };
    b.setAttribute('aria-pressed', 'true');
    bar(false);
    $('deepst').textContent = T[L].ready;
    render();
  } catch (e) {
    b.disabled = false;
    if (worker) { worker.terminate(); worker = null; }
    console.error(e);
    bar(false);
    $('deepst').textContent = T[L].fail;
  }
});

async function readFile(f) {
  try {
    if (f.size > 5e6) throw new Error('too big');
    const txt = await f.text();
    if (/\u0000/.test(txt.slice(0, 2000))) throw new Error('binary');
    $('src').value = txt; $('fname').textContent = f.name; render();
  } catch { $('fname').textContent = T[L].bad; }
}
$('file').addEventListener('change', e => { const f = e.target.files[0]; if (f) readFile(f); e.target.value = ''; });
const dz = $('drop');
['dragenter', 'dragover'].forEach(k => dz.addEventListener(k, e => { e.preventDefault(); dz.classList.add('over'); }));
['dragleave', 'drop'].forEach(k => dz.addEventListener(k, e => { e.preventDefault(); dz.classList.remove('over'); }));
dz.addEventListener('drop', e => { const f = e.dataTransfer.files[0]; if (f) readFile(f); });

$('copy').addEventListener('click', async () => {
  if (!last) return;
  const t = T[L];
  const md = [`# ${t.report}`, `${last.score}% · ${t.h} ${last.counts.h} · ${t.m} ${last.counts.m}${deep ? ` · ${t.s} ${last.counts.s}` : ''} · ${t.l} ${last.counts.l}`,
    last.providers.map(p => `- ${p.name}: ${t[p.status]}`).join('\n'), '',
    ...last.findings.map(f => `- [${t[f.rule.lv]}] ${t.line} ${f.line} — ${f.rule.title[L]}\n  > ${f.text}\n  ${t.fix}: ${f.rule.fix[L]}`)].join('\n');
  try { await navigator.clipboard.writeText(md); $('copied').textContent = t.copied; }
  catch { $('copied').textContent = t.nocopy; }
});

$('src').value = SAMPLE; $('fname').textContent = 'sample.md';
setLang(L);
