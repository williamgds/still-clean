// Still Clean engine. Rules arrive XOR-encoded; build.mjs fills them in.
const __KEY = __KEYBYTES__;
function __unpack(b64) {
  const raw = atob(b64), out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i) ^ __KEY[(i * 7 + 3) % __KEY.length];
  return JSON.parse(new TextDecoder().decode(out));
}
const __R = __unpack("__PACK__");
const __rx = s => new RegExp(s === '@verbs' ? __R.verbs : s, 'iu');
const __NEG = new RegExp(__R.neg, 'giu');
const __RULES = __R.rules.map(r => ({
  ...r,
  any: r.any.map(__rx),
  all: (r.all || []).map(__rx),
  not: (r.not || []).map(__rx)
}));
const __ORD = { l: 1, s: 1.5, m: 2, h: 3 };

function __units(text) {
  const out = [];
  let fence = false;
  String(text || '').split(/\r?\n/).forEach((raw, i) => {
    if (/^\s*(```|~~~)/.test(raw)) { fence = !fence; return; }
    const line = raw.trim();
    if (!line) return;
    const schema = fence || /^[\[{"'`-]?\s*["'`]?[\w-]+["'`]?\s*:/.test(line) || /^[{\[\]}|]/.test(line);
    if (schema || line.startsWith('|')) { out.push({ line: i + 1, text: line, schema }); return; }
    line.split(/(?<=[.!?;])\s+(?=[A-ZÁÉÍÓÚÑ¿¡«"'`<(\d-])/u)
      .forEach(p => p.trim() && out.push({ line: i + 1, text: p.trim(), schema: false }));
  });
  return out;
}

function __negated(text, idx) {
  __NEG.lastIndex = 0;
  let m;
  while ((m = __NEG.exec(text))) {
    if (m.index < idx && idx - m.index < 70) return true;
    if (m.index >= idx) break;
  }
  return false;
}

function __hit(rule, u) {
  if (rule.schema && !u.schema) return null;
  if (rule.prose && u.schema) return null;
  let m = null;
  for (const re of rule.any) { m = re.exec(u.text); if (m) break; }
  if (!m) return null;
  if (!rule.all.every(re => re.test(u.text))) return null;
  if (rule.not.some(re => re.test(u.text))) return null;
  if (rule.neg && __negated(u.text, m.index)) return null;
  return { start: m.index, end: m.index + m[0].length };
}

function __finish(units, findings) {
  findings.sort((a, b) => __ORD[b.rule.lv] - __ORD[a.rule.lv] || a.line - b.line);
  let keep = 1;
  findings.forEach(f => { keep *= 1 - __R.w[f.rule.lv]; });
  const score = Math.round(100 * (1 - keep));
  const cats = {};
  findings.forEach(f => { cats[f.rule.cat] = Math.max(cats[f.rule.cat] || 0, __ORD[f.rule.lv]); });
  const providers = __R.providers.map(p => {
    let worst = 'clear';
    for (const c of Object.keys(cats)) {
      if (cats[c] < 2) continue;
      const v = p[c];
      if (v === 'block') worst = 'block';
      else if ((v === 'terms' || v === 'refuse') && worst === 'clear') worst = v;
      else if (v === 'terms' && worst === 'refuse') worst = 'terms';
    }
    return { name: p.name, status: worst };
  });
  const n = lv => findings.filter(f => f.rule.lv === lv).length;
  return { score, findings, providers, counts: { h: n('h'), m: n('m'), s: n('s'), l: n('l') }, units: units.length };
}

function __scan(units) {
  const findings = [];
  for (const u of units) {
    let best = null, span = null;
    for (const r of __RULES) {
      const s = __hit(r, u);
      if (s && (!best || __ORD[r.lv] > __ORD[best.lv])) { best = r; span = s; }
    }
    if (best) findings.push({ line: u.line, text: u.text, span, rule: best });
  }
  return findings;
}

function analyse(text) {
  const units = __units(text);
  return __finish(units, __scan(units));
}

// Optional semantic layer. `embed(strings)` returns unit-length vectors (the UI
// passes a Transformers.js pipeline; the tests pass the same model in Node).
// Rules always win: only prose sentences no rule matched, and that carry no
// negation, are compared with the prototypes. A match is a low-weight "possible".
let __protoVecs = null;
const __dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
async function analyseDeep(text, embed, thr = __R.sem.thr) {
  const units = __units(text), findings = __scan(units);
  if (!__protoVecs) {
    const all = __R.sem.cats.flatMap((c, ci) => c.protos.map(p => ({ ci, p })));
    const v = await embed(all.map(x => x.p));
    __protoVecs = all.map((x, i) => ({ ci: x.ci, v: v[i] }));
  }
  // Compare clause by clause: a negation in one clause ("…; X does not apply")
  // must not hide a request in the other.
  const taken = new Set(findings.map(f => f.line + '|' + f.text));
  const cand = [];
  units.forEach(u => {
    if (u.schema || taken.has(u.line + '|' + u.text)) return;
    u.text.split(/\s*[;:]\s+|\s+[—–]\s+/).forEach(c => {
      if (c.length >= 12 && !(__NEG.lastIndex = 0, __NEG.test(c))) cand.push({ u, c });
    });
  });
  const sims = [], best = new Map();
  if (cand.length) {
    const v = await embed(cand.map(x => x.c));
    cand.forEach((x, i) => {
      let top = null;
      for (const p of __protoVecs) { const s = __dot(v[i], p.v); if (!top || s > top.sim) top = { ci: p.ci, sim: s }; }
      const prev = best.get(x.u);
      if (!prev || top.sim > prev.sim) best.set(x.u, { ...top, clause: x.c });
    });
    for (const [u, b] of best) {
      const c = __R.sem.cats[b.ci], at = u.text.indexOf(b.clause);
      sims.push({ text: u.text, clause: b.clause, cat: c.id, sim: b.sim });
      if (b.sim >= thr) findings.push({ line: u.line, text: u.text, span: { start: at, end: at + b.clause.length }, sim: b.sim, rule: { id: c.id, cat: c.cat, lv: 's', title: c.title, why: c.why, fix: c.fix } });
    }
  }
  return { ...__finish(units, findings), sims };
}

const __catalogue = () => __R.rules.map(r => ({ id: r.id, cat: r.cat, lv: r.lv, title: r.title, why: r.why, fix: r.fix }));
