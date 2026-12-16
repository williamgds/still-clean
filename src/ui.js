const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LVC = { h: 'var(--red)', m: 'var(--acid)', l: 'var(--cyan)' };
const T = {
  en: { h: 'HIGH', m: 'MEDIUM', l: 'TIP', line: 'line', clean: 'CLEAN', low: 'LOW RISK', elev: 'ELEVATED', high: 'LIKELY REFUSED',
    block: 'runtime refusal likely', terms: 'terms of service issue', refuse: 'may be refused', clear: 'nothing found', none: 'no runtime check documented',
    empty: 'No lines that ask for the model’s reasoning or for training data. Also check what reaches the agent at run time: this scan only sees the prompt.',
    wait: 'Paste a prompt or drop a file.', lines: n => `${n} lines to review`, one: '1 line to review', title: 'Lines to review',
    units: (c, s) => `${c.toLocaleString('en')} chars · ${s} sentences`, report: 'Still Clean report', copied: 'Copied.', nocopy: 'Copy failed.',
    fix: 'Fix', why: 'Why', bad: 'Could not read that file as text.' },
  es: { h: 'ALTO', m: 'MEDIO', l: 'AVISO', line: 'línea', clean: 'LIMPIO', low: 'RIESGO BAJO', elev: 'ELEVADO', high: 'PROBABLE RECHAZO',
    block: 'rechazo probable al ejecutar', terms: 'choca con sus términos', refuse: 'puede rechazarse', clear: 'sin hallazgos', none: 'sin control documentado',
    empty: 'No hay líneas que pidan el razonamiento del modelo ni datos de entrenamiento. Revisa también lo que llega al agente al ejecutar: este análisis solo ve el prompt.',
    wait: 'Pega un prompt o suelta un fichero.', lines: n => `${n} líneas que revisar`, one: '1 línea que revisar', title: 'Líneas que revisar',
    units: (c, s) => `${c.toLocaleString('es')} caracteres · ${s} frases`, report: 'Informe de Still Clean', copied: 'Copiado.', nocopy: 'No se pudo copiar.',
    fix: 'Qué hacer', why: 'Por qué', bad: 'No he podido leer ese fichero como texto.' }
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
  if (!r.counts.h && !r.counts.m) return ['clean', 'var(--ok)'];
  if (r.counts.h) return [score >= 60 ? 'high' : 'elev', score >= 60 ? 'var(--red)' : 'var(--pink)'];
  if (r.counts.m) return ['elev', 'var(--acid)'];
  return ['low', 'var(--cyan)'];
}

function render() {
  const t = T[L], text = $('src').value;
  const r = analyse(text);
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
  $('counts').innerHTML = ['h', 'm', 'l'].map(k => `<div><b style="color:${LVC[k]}">${r.counts[k]}</b>${t[k]}</div>`).join('');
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
  const md = [`# ${t.report}`, `${last.score}% · ${t.h} ${last.counts.h} · ${t.m} ${last.counts.m} · ${t.l} ${last.counts.l}`,
    last.providers.map(p => `- ${p.name}: ${t[p.status]}`).join('\n'), '',
    ...last.findings.map(f => `- [${t[f.rule.lv]}] ${t.line} ${f.line} — ${f.rule.title[L]}\n  > ${f.text}\n  ${t.fix}: ${f.rule.fix[L]}`)].join('\n');
  try { await navigator.clipboard.writeText(md); $('copied').textContent = t.copied; }
  catch { $('copied').textContent = t.nocopy; }
});

$('src').value = SAMPLE; $('fname').textContent = 'sample.md';
setLang(L);
