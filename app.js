{
const { DEPTS, STAPLES, CATALOG, CUISINES, PROTEINS, MEALS } = window.WN;
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const EQUIP = { oven: 'Oven', stovetop: 'Stovetop', slow: 'Slow cooker', instant: 'Instant Pot', grill: 'Grill', microwave: 'Microwave' };
const METHOD = { oven: 'Oven', stovetop: 'Stovetop', slow: 'Slow cooker', grill: 'Grill or grill pan', instant: 'Instant Pot' };
const RATES = [['skip', 'Skip'], ['okay', 'Okay'], ['repeat', 'Repeat'], ['favorite', 'Favorite']];
const LS = 'weeknight.v1';

const DEFAULT_PROFILE = {
  size: 4, budgetMin: 150, budgetMax: 200, store: "Trader Joe's", dinners: 5,
  cuisines: CUISINES.slice(), proteins: ['chicken', 'beef', 'pork', 'fish', 'seafood', 'turkey', 'meatless'],
  adventure: 'moderate', avoid: 'mustard', rules: 'Keep spicy ingredients optional. Serve dressings on the side. Make meals kid-friendly without cooking separate dinners.',
  equipment: ['oven', 'stovetop', 'slow', 'instant', 'grill', 'microwave'], convenience: 'some', slowWeekly: true,
  staples: ['rice', 'pasta', 'flour', 'tomato', 'beans', 'broth', 'oil', 'spice', 'asian', 'vinegar', 'sweet', 'cond', 'dairy']
};

const S = {
  profile: { ...DEFAULT_PROFILE }, weeks: {}, meals: {},
  ui: { start: '', n: null, open: {}, bump: {}, ai: {}, carry: null, drafts: { actual: '', libai: '', note: '' }, plan: { busy: false, err: '' }, delArm: false, lib: { busy: false, err: '' } }
};

/* ---------- utilities ---------- */
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => '$' + (Math.round(n * 100) / 100).toFixed(2);
const money0 = n => '$' + Math.round(n);
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const short = s => { const d = parse(s); return `${MON[d.getMonth()]} ${d.getDate()}`; };
const range = s => { const a = parse(s), b = parse(addDays(s, 6)); return a.getMonth() === b.getMonth() ? `${MON[a.getMonth()]} ${a.getDate()}–${b.getDate()}` : `${short(s)} – ${short(addDays(s, 6))}`; };
function upcoming() { const t = new Date(); const dow = (t.getDay() + 6) % 7; t.setDate(t.getDate() - dow + (dow >= 5 ? 7 : 0)); return ymd(t); }
function rng(seed) { let h = 1779033703 ^ seed.length; for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = h << 13 | h >>> 19; } return () => { h = Math.imul(h ^ h >>> 16, 2246822507); h = Math.imul(h ^ h >>> 13, 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; }; }
const FR = [[0, ''], [0.25, '¼'], [1 / 3, '⅓'], [0.5, '½'], [2 / 3, '⅔'], [0.75, '¾'], [1, '']];
function frac(x) {
  let w = Math.floor(x), r = x - w, best = FR[0];
  for (const f of FR) if (Math.abs(f[0] - r) < Math.abs(best[0] - r)) best = f;
  if (best[0] === 1) { w++; best = FR[0]; }
  return (w ? String(w) : (best[1] ? '' : '0')) + best[1];
}
const COUNT = ['ea', 'clove', 'can', 'jar', 'pkg', 'bunch', 'stalk'];
const UNIT = { lb: ['lb', 'lb'], oz: ['oz', 'oz'], cup: ['cup', 'cups'], tbsp: ['tbsp', 'tbsp'], tsp: ['tsp', 'tsp'], clove: ['clove', 'cloves'], can: ['can', 'cans'], jar: ['jar', 'jars'], pkg: ['pack', 'packs'], bunch: ['bunch', 'bunches'], stalk: ['stalk', 'stalks'], ea: ['', ''] };
function qty(q, u) {
  let v = u === 'oz' ? Math.max(1, Math.round(q)) : COUNT.includes(u) ? Math.max(0.5, Math.round(q * 2) / 2) : q;
  const txt = u === 'oz' ? String(v) : frac(v);
  const un = (UNIT[u] || [u, u])[v > 1 ? 1 : 0];
  return un ? `${txt} ${un}` : txt;
}
const mins = m => m.m === 'slow' ? '20 min prep · slow cooker' : `${m.t} min`;
const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'item';
const avoidWords = () => S.profile.avoid.split(/[,;\n]/).map(s => s.trim().toLowerCase()).filter(Boolean);
let toastT;
function toast(msg) { let t = document.querySelector('.toast'); if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.append(t); } t.textContent = msg; clearTimeout(toastT); toastT = setTimeout(() => t.remove(), 2600); }

/* ---------- library ---------- */
const library = () => [...MEALS, ...Object.values(S.meals)];
const getMeal = id => MEALS.find(m => m.id === id) || S.meals[id] || null;
function itemDef(k, m) { return CATALOG[k] || m?.x?.[k] || Object.values(S.meals).find(c => c.x?.[k])?.x[k] || null; }
const weekList = () => Object.values(S.weeks).sort((a, b) => a.start < b.start ? -1 : 1);
const curWeek = () => S.weeks['w_' + S.ui.start] || null;

function ratingOf(id) {
  let r = '';
  for (const w of weekList()) for (const s of w.slots) if (s.meal === id && s.rating) r = s.rating;
  return r;
}
function recentIds(start, span = 14) {
  const from = addDays(start, -span), ids = new Set();
  for (const w of weekList()) if (w.start >= from && w.start < start) w.slots.forEach(s => s.meal && ids.add(s.meal));
  return ids;
}
function allowed(m) {
  const p = S.profile;
  if (!p.proteins.includes(m.pr)) return false;
  if (m.m === 'slow' && !(p.equipment.includes('slow') || p.equipment.includes('instant'))) return false;
  if (m.m === 'grill' && !(p.equipment.includes('grill') || p.equipment.includes('stovetop'))) return false;
  if (m.m === 'oven' && !p.equipment.includes('oven')) return false;
  const text = (m.n + ' ' + m.ing.map(i => itemDef(i.k, m)?.n || '').join(' ')).toLowerCase();
  if (avoidWords().some(w => text.includes(w))) return false;
  return ratingOf(m.id) !== 'skip';
}
function nonStaples(m) { return m.ing.filter(i => { const d = itemDef(i.k, m); return d && !d.g; }).map(i => i.k); }
function score(m, chosen, recent, rnd) {
  const p = S.profile;
  let s = rnd() * 1.6;
  if (p.cuisines.includes(m.cu)) s += 1; else s -= 1.5;
  const r = ratingOf(m.id);
  s += { favorite: 3, repeat: 2, okay: 0.3 }[r] || 0;
  if (recent.has(m.id)) s -= r === 'favorite' ? 0.8 : 3;
  const ch = chosen.map(getMeal).filter(Boolean);
  const same = ch.filter(c => c.pr === m.pr).length;
  if (same >= 2) s -= 3; else s -= same * 0.6;
  s -= ch.filter(c => c.cu === m.cu).length * 1.4;
  if (m.m === 'slow' && ch.some(c => c.m === 'slow')) s -= 2;
  if (m.m === 'slow' && p.slowWeekly && !ch.some(c => c.m === 'slow')) s += 1.6;
  const have = new Set(ch.flatMap(nonStaples));
  s += Math.min(1.6, nonStaples(m).filter(k => have.has(k)).length * 0.4);
  const sc = m.tags.includes('shortcut');
  if (p.convenience === 'love' && sc) s += 1; if (p.convenience === 'scratch' && sc) s -= 1.2;
  if (p.adventure === 'conservative' && ['Indian', 'Southeast Asian'].includes(m.cu)) s -= 0.8;
  if (p.adventure === 'adventurous' && !r) s += 0.6;
  return s;
}
function pick(n, chosen, start, seed, exclude = new Set()) {
  const rnd = rng(seed), recent = recentIds(start), out = [];
  for (let i = 0; i < n; i++) {
    let best = null, bs = -1e9;
    for (const m of library()) {
      if (chosen.includes(m.id) || out.includes(m.id) || exclude.has(m.id) || !allowed(m)) continue;
      const s = score(m, [...chosen, ...out], recent, rnd);
      if (s > bs) { bs = s; best = m; }
    }
    if (!best) break;
    out.push(best.id);
  }
  return out;
}
function arrange(ids, n, carry) {
  const days = [...Array(n).keys()], slots = DAYS.map((_, d) => ({ day: d, meal: null, orig: null, carry: false, locked: false, cooked: false, rating: '' }));
  const free = new Set(days), place = (id, d) => { Object.assign(slots[d], { meal: id, orig: id, carry: carry.includes(id), locked: carry.includes(id) }); free.delete(d); };
  const rest = [];
  for (const id of ids) {
    const m = getMeal(id);
    if (carry.includes(id)) { place(id, [...free][0]); continue; }
    if (m.m === 'slow' && free.has(3)) { place(id, 3); continue; }
    if (m.t >= 45 && m.m !== 'slow') { const w = [5, 6].find(d => free.has(d)); if (w !== undefined) { place(id, w); continue; } }
    rest.push(id);
  }
  for (const id of rest) place(id, [...free][0]);
  return slots;
}
function alternatives(w, day) {
  const others = w.slots.filter(s => s.day !== day && s.meal).map(s => s.meal);
  const own = w.slots[day].meal;
  return pick(3, others, w.start, w.id + day + ':' + (S.ui.bump[day] || 0), new Set(own ? [own] : []));
}

/* ---------- groceries and money ---------- */
function compute(w) {
  const p = S.profile, f = (p.size || 4) / 4, buy = {}, hand = {};
  for (const s of w.slots) {
    const m = s.meal && getMeal(s.meal); if (!m) continue;
    for (const i of m.ing) {
      const d = itemDef(i.k, m); if (!d) continue;
      const bag = s.carry ? hand : buy;
      const e = bag[i.k] ||= { key: i.k, d, q: 0, meals: [] };
      e.q += i.q * f; if (!e.meals.includes(m.n)) e.meals.push(m.n);
    }
  }
  const av = avoidWords(), groups = {}, restock = [];
  let core = 0, rsel = 0;
  for (const e of Object.values(buy)) {
    e.pk = Math.max(1, Math.ceil(e.q / e.d.s - 1e-6)); e.cost = e.pk * e.d.p;
    e.warn = e.d.w.filter(x => av.includes(x));
    if (e.d.g && p.staples.includes(e.d.g)) { e.sel = !!w.restock?.[e.key]; restock.push(e); if (e.sel) rsel += e.cost; }
    else { (groups[e.d.d] ||= []).push(e); core += e.cost; }
  }
  const order = DEPTS.filter(d => groups[d]).map(d => ({ dept: d, items: groups[d].sort((a, b) => a.d.n.localeCompare(b.d.n)), total: groups[d].reduce((t, e) => t + e.cost, 0) }));
  const onHand = Object.values(hand).filter(e => !buy[e.key] && !(e.d.g && p.staples.includes(e.d.g)));
  const list = [...order.flatMap(g => g.items), ...restock.filter(e => e.sel)];
  return { groups: order, restock, onHand, core, rsel, list, got: list.filter(e => w.checked?.[e.key]).length };
}
function factor(before) {
  const rs = weekList().filter(w => w.actual > 0 && w.est > 0 && (!before || w.start < before)).slice(-4).map(w => w.actual / w.est).sort((a, b) => a - b);
  if (!rs.length) return { f: 1, n: 0 };
  const mid = rs.length % 2 ? rs[(rs.length - 1) / 2] : (rs[rs.length / 2 - 1] + rs[rs.length / 2]) / 2;
  return { f: Math.min(2.5, Math.max(0.6, mid)), n: rs.length };
}

/* ---------- storage: Claude account (db) with a browser copy ---------- */
let db = null, col = null, mode = 'connecting', firstLive = false;
const pending = {}, chains = {}, dirty = new Set(), timers = {};
function local() { try { localStorage.setItem(LS, JSON.stringify({ profile: S.profile, weeks: S.weeks, meals: S.meals })); } catch (e) { } }
function loadLocal() {
  try { const d = JSON.parse(localStorage.getItem(LS) || 'null'); if (d) { S.profile = { ...DEFAULT_PROFILE, ...d.profile }; S.weeks = d.weeks || {}; S.meals = d.meals || {}; } } catch (e) { }
}
const docOf = (kind, o) => kind === 'profile' ? ['profile', { kind, ...o }] : kind === 'week' ? [o.id, { kind, ...o }] : ['meal_' + o.id, { kind, ...o }];
function save(kind, o, delay = 0) {
  if (kind === 'profile') S.profile = o; else if (kind === 'week') S.weeks[o.id] = o; else S.meals[o.id] = o;
  local();
  const [id, body] = docOf(kind, o);
  if (!col || !firstLive) { pending[id] = body; return; }
  dirty.add(id);
  clearTimeout(timers[id]);
  timers[id] = setTimeout(() => write(id, body), delay);
}
function write(id, body) {
  chains[id] = (chains[id] || Promise.resolve()).then(() => col.doc(id).set(JSON.parse(JSON.stringify(body)))).catch(e => {
    if (e?.code === 'quota_exceeded') toast('Your planner storage is full. Delete old recipes to save more.');
    else if (e?.code !== 'unavailable') { mode = 'local'; renderStatus(); }
  }).finally(() => dirty.delete(id));
}
function remove(kind, id) {
  if (kind === 'week') delete S.weeks[id]; else delete S.meals[id];
  local();
  const did = kind === 'week' ? id : 'meal_' + id;
  delete pending[did];
  if (col && firstLive) col.doc(did).delete().catch(() => { });
}
function applySnap(snap) {
  if (snap.metadata.fromCache && snap.empty) return;
  const weeks = {}, meals = {}; let prof = null;
  for (const d of snap.docs) {
    const v = d.data(); if (!v) continue;
    if (v.kind === 'profile') prof = v; else if (v.kind === 'week' && v.id) weeks[v.id] = v; else if (v.kind === 'meal' && v.id) meals[v.id] = v;
  }
  if (!snap.metadata.fromCache && !firstLive) {
    firstLive = true; mode = 'db';
    const hadLocal = Object.keys(S.weeks).length || Object.keys(S.meals).length;
    if (snap.empty && hadLocal) { // first visit with an account: keep what was planned in this browser
      write('profile', { kind: 'profile', ...S.profile });
      for (const w of Object.values(S.weeks)) write(w.id, { kind: 'week', ...w });
      for (const m of Object.values(S.meals)) write('meal_' + m.id, { kind: 'meal', ...m });
      weeks && Object.assign(weeks, S.weeks); Object.assign(meals, S.meals); prof = prof || S.profile;
    }
    for (const [id, body] of Object.entries(pending)) {
      write(id, body);
      if (body.kind === 'week') weeks[body.id] = body; else if (body.kind === 'meal') meals[body.id] = body; else prof = body;
      delete pending[id];
    }
  }
  for (const id of dirty) { if (S.weeks[id]) weeks[id] = S.weeks[id]; if (id === 'profile') prof = S.profile; }
  if (prof) { const { kind, ...rest } = prof; S.profile = { ...DEFAULT_PROFILE, ...rest }; }
  const strip = o => { const { kind, ...r } = o; return r; };
  S.weeks = Object.fromEntries(Object.entries(weeks).map(([k, v]) => [k, strip(v)]));
  S.meals = Object.fromEntries(Object.entries(meals).map(([k, v]) => [k, strip(v)]));
  local(); render(true);
}
async function connect() {
  const t = setTimeout(() => { if (!firstLive) { mode = 'local'; renderStatus(); } }, 10000);
  try {
    const [d, u] = await Promise.all([window.claude?.use?.('db'), window.claude?.use?.('user')]);
    const uid = d && u ? await u.id() : null;
    if (!d || !uid) { clearTimeout(t); mode = 'local'; renderStatus(); return; }
    db = d; col = db.collection('data/users/' + uid);
    col.onSnapshot(s => { if (!s.metadata.fromCache) clearTimeout(t); applySnap(s); }, () => { clearTimeout(t); mode = 'local'; renderStatus(); });
  } catch (e) { clearTimeout(t); mode = 'local'; renderStatus(); }
}
let sample = null, downloads = null;
async function caps() {
  try { sample = await window.claude?.use?.('sample'); } catch (e) { }
  try { downloads = await window.claude?.use?.('downloads'); } catch (e) { }
  render();
}

/* ---------- header ---------- */
function renderHeader() {
  const route = (location.hash.slice(1) || 'week');
  document.querySelectorAll('#nav a').forEach(a => a.getAttribute('href') === '#' + route ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  const w = curWeek(), ws = weekList();
  $('wkLabel').textContent = 'Week of ' + range(S.ui.start);
  const first = ws[0]?.start || S.ui.start, last = [ws.at(-1)?.start || S.ui.start, upcoming()].sort().at(-1);
  $('prevWk').disabled = S.ui.start <= [first, upcoming()].sort()[0];
  $('nextWk').disabled = S.ui.start > last;
  let st = 0;
  if (w) {
    const c = w.status === 'final' ? compute(w) : null;
    st = w.status !== 'final' ? 1 : (w.slots.some(s => s.rating || s.cooked) || w.actual ? 4 : 3);
    if (st === 3 && c && c.list.length && c.got === c.list.length) st = 4;
  }
  const lab = [['Propose', 'Dinners picked for you'], ['Swap', 'Trade any meal'], ['Finalize', 'Lock the menu'], ['Shop', 'One combined list'], ['Rate', 'Shape next week']];
  $('steps').innerHTML = lab.map((l, i) => `<li class="${i < st ? 'done' : i === st ? 'on' : ''}" ${i === st ? 'aria-current="step"' : ''}><span>${l[0]}</span>${l[1]}</li>`).join('');
}
function renderStatus() {
  const el = $('status'); if (!el) return;
  el.textContent = mode === 'db' ? 'Saved to your Claude account.' : mode === 'connecting' ? 'Connecting to your saved plans…' : (window.WNP ? 'Saved on this device.' : 'Saved in this browser only.');
}

/* ---------- views ---------- */
function render(soft) {
  renderHeader();
  const a = document.activeElement;
  if (soft && a && $('view').contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && a.type !== 'checkbox' && a.type !== 'radio') return;
  const route = location.hash.slice(1) || 'week';
  const v = { week: vWeek, recipes: vRecipes, groceries: vGroceries, library: vLibrary, household: vHousehold }[route] || vWeek;
  $('view').innerHTML = v() + '<p class="note" id="status" style="margin-top:40px"></p>';
  renderStatus();
}
function summary() {
  const p = S.profile;
  return `For ${p.size} · ${money0(p.budgetMin)}–${money0(p.budgetMax)} a week · ${esc(p.store || 'your store')}`;
}
function tagRow(m, s) {
  const av = avoidWords(), warn = [...new Set(m.ing.flatMap(i => (itemDef(i.k, m)?.w || []).filter(x => av.includes(x))))];
  return `<div class="tags"><span class="tag">${esc(mins(m))}</span><span class="tag">${esc(m.cu)}</span><span class="tag">${esc(PROTEINS[m.pr] || m.pr)}</span>${m.m === 'slow' ? '<span class="tag hot">Slow cooker</span>' : ''}${m.tags.includes('shortcut') ? '<span class="tag">Store shortcut</span>' : ''}${m.tags.includes('heat optional') ? '<span class="tag">Heat optional</span>' : ''}${s?.carry ? '<span class="tag hot">Carried over</span>' : ''}${m.src === 'claude' ? '<span class="tag">From Claude</span>' : ''}${warn.map(x => `<span class="tag warn">Check labels: ${esc(x)}</span>`).join('')}</div>`;
}
const ART = `<svg viewBox="0 0 420 320" role="img" aria-label="A dinner plate beside a week of meal cards"><rect x="0" y="0" width="420" height="320" rx="28" fill="#2a1a2e"/><g opacity=".22" stroke="#fff6ef" stroke-width="2"><path d="M0 70h420M0 150h420M0 230h420"/></g><ellipse cx="150" cy="200" rx="104" ry="18" fill="#00000055"/><circle cx="150" cy="168" r="100" fill="#fff6ef"/><circle cx="150" cy="168" r="78" fill="#f3e7df"/><path d="M98 170c10-34 92-40 104 0c-10 30-94 34-104 0z" fill="#f2b134"/><circle cx="128" cy="150" r="14" fill="#e8472d"/><circle cx="162" cy="146" r="12" fill="#e8472d"/><circle cx="146" cy="176" r="13" fill="#c93a22"/><path d="M112 192c18 10 58 12 78-2" stroke="#4f8a3c" stroke-width="7" stroke-linecap="round" fill="none"/><path d="M128 196l6-8M150 200l4-9M170 196l3-9" stroke="#6aa553" stroke-width="5" stroke-linecap="round"/><rect x="30" y="64" width="8" height="150" rx="4" fill="#d9cfc9"/><path d="M26 64v36M34 64v36M42 64v36" stroke="#d9cfc9" stroke-width="3"/><rect x="262" y="64" width="9" height="160" rx="4" fill="#d9cfc9"/><g font-family="Figtree,sans-serif" font-size="13" font-weight="700">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => `<rect x="296" y="${34 + i * 38}" width="100" height="30" rx="9" fill="${i < 5 ? ['#e8472d', '#f2b134', '#fff6ef', '#f2b134', '#e8472d'][i] : '#ffffff22'}"/><text x="308" y="${54 + i * 38}" fill="${i < 5 ? '#2a1a2e' : '#fff6ef'}">${d}</text><rect x="328" y="${45 + i * 38}" width="${i < 5 ? 52 - i * 4 : 30}" height="7" rx="3.5" fill="${i < 5 ? '#2a1a2e33' : '#ffffff33'}"/>`).join('')}</g></svg>`;

function vWeek() {
  const w = curWeek();
  if (!w) {
    const prev = weekList().filter(x => x.start < S.ui.start && x.status === 'final').at(-1);
    const left = prev ? prev.slots.filter(s => s.meal && !s.cooked && getMeal(s.meal)) : [];
    if (S.ui.carry === null) S.ui.carry = left.map(s => s.meal);
    const n = S.ui.n || S.profile.dinners;
    return `<section class="empty"><div><h1>Dinners for the week of ${esc(range(S.ui.start))}</h1><p style="margin:14px 0 22px;font-size:18px">${summary()}. Pick how many dinners to plan; the rest stay flexible for leftovers or eating out.</p>
    <p style="font-weight:700;margin-bottom:8px">Dinners this week</p><div class="seg" role="group" aria-label="Dinners this week">${[3, 4, 5, 6, 7].map(k => `<button data-a="setn" data-v="${k}" aria-pressed="${k === n}">${k}</button>`).join('')}</div>
    ${left.length ? `<p style="font-weight:700;margin:22px 0 8px">Carry over from last week</p><div class="pills">${left.map(s => `<label><input type="checkbox" data-a="carry" data-id="${esc(s.meal)}" ${S.ui.carry.includes(s.meal) ? 'checked' : ''}>${esc(getMeal(s.meal).n)}</label>`).join('')}</div><p class="note" style="margin-top:6px">Their ingredients go on a separate "check at home" list instead of being bought again.</p>` : ''}
    ${sample ? `<label for="note" style="font-weight:700;display:block;margin:22px 0 8px">Anything Claude should know this week?</label><textarea id="note" placeholder="e.g. Tuesday is soccer, so something fast. Use up the chicken thighs in the freezer. Guests Saturday.">${esc(S.ui.drafts.note)}</textarea>` : ''}
    <div class="row" style="margin-top:18px">${sample ? `<button class="btn pri" data-a="aiplan" ${S.ui.plan.busy ? 'disabled' : ''}>${S.ui.plan.busy ? '<span class="spin"></span> Claude is planning your week…' : `Plan ${n} dinners with Claude`}</button><button class="btn" data-a="propose" ${S.ui.plan.busy ? 'disabled' : ''}>Quick propose</button>` : `<button class="btn pri" data-a="propose">Propose ${n} dinners</button>`}<a class="btn" href="#household" style="text-decoration:none;display:inline-flex;align-items:center">Edit household</a></div>
    ${S.ui.plan.err ? `<p class="note err" style="margin-top:10px">${esc(S.ui.plan.err)}</p>` : ''}${!sample && window.WNP ? '<p class="note" style="margin-top:10px">To plan with Claude from a note about your week, add your Anthropic API key under <a href="#household">Household</a>.</p>' : ''}
    <p class="note" style="margin-top:14px">${sample ? 'Claude picks from your recipe library, leaning on your favorites, and writes a new recipe only when your note calls for one. Quick propose picks instantly without Claude. ' : ''}You'll review and swap meals before any recipes or grocery list are made.</p></div><div>${ART}</div></section>`;
  }
  const c = compute(w), fct = factor(w.start), est = (c.core + c.rsel) * fct.f, p = S.profile, fin = w.status === 'final';
  const maxB = Math.max(p.budgetMax, est) * 1.08;
  const ms = w.slots.map(s => s.meal && getMeal(s.meal)).filter(Boolean);
  const cnt = (arr) => Object.entries(arr.reduce((o, k) => (o[k] = (o[k] || 0) + 1, o), {}));
  const days = w.slots.map(s => {
    const m = s.meal && getMeal(s.meal), date = short(addDays(w.start, s.day));
    if (!m) {
      return `<article class="day flex"><div class="dname">${DAYS[s.day]}<small>${date}</small></div><div><p class="note" style="font-size:16px">Flexible night: leftovers, eating out or a family favorite.</p>${fin ? '' : `<div class="row" style="margin-top:10px"><button class="btn sm" data-a="swap" data-d="${s.day}" aria-expanded="${!!S.ui.open[s.day]}">Add a dinner</button></div>${altBox(w, s.day)}`}</div></article>`;
    }
    const act = fin ? `<div class="row" style="margin-top:6px"><label class="chk"><input type="checkbox" data-a="cooked" data-d="${s.day}" ${s.cooked ? 'checked' : ''}>Cooked it</label></div><div class="rate" role="group" aria-label="Rate ${esc(m.n)}">${RATES.map(r => `<button data-a="rate" data-d="${s.day}" data-v="${r[0]}" aria-pressed="${s.rating === r[0]}">${r[1]}</button>`).join('')}</div>`
      : `<div class="row"><button class="btn sm" data-a="swap" data-d="${s.day}" aria-expanded="${!!S.ui.open[s.day]}">${S.ui.open[s.day] ? 'Close options' : 'Swap meal'}</button>${s.orig && s.orig !== s.meal && getMeal(s.orig) ? `<button class="btn sm" data-a="restore" data-d="${s.day}">Restore ${esc(getMeal(s.orig).n)}</button>` : ''}<button class="btn sm" data-a="lock" data-d="${s.day}" aria-pressed="${s.locked}">${s.locked ? 'Locked' : 'Lock'}</button><button class="btn sm" data-a="flex" data-d="${s.day}">Make flexible</button></div>${altBox(w, s.day)}`;
    return `<article class="day"><div class="dname">${DAYS[s.day]}<small>${date}</small></div><div class="meal"><h3>${esc(m.n)}</h3><p>${esc(m.desc)}</p>${s.why ? `<p class="why">${esc(s.why)}</p>` : ''}${tagRow(m, s)}${act}</div></article>`;
  }).join('');
  const side = `<aside class="side">
   <div class="panel"><p style="font-weight:700">Estimated dinner groceries</p><div class="big">${money0(est)}</div>
    <div class="bar" aria-hidden="true"><i style="width:${Math.min(100, est / maxB * 100)}%;background:${est > p.budgetMax ? 'var(--acc)' : 'var(--ok)'}"></i><u style="left:${p.budgetMin / maxB * 100}%"></u><u style="left:${p.budgetMax / maxB * 100}%"></u></div>
    <p class="note">Weekly budget ${money0(p.budgetMin)}–${money0(p.budgetMax)} · ${est > p.budgetMax ? `${money0(est - p.budgetMax)} over the top of it` : `${money0(p.budgetMax - est)} left for everything else`}</p>
    <div style="margin-top:12px"><div class="kv"><span>Groceries, full packages</span><span>${money(c.core)}</span></div><div class="kv"><span>Pantry restock picked</span><span>${money(c.rsel)}</span></div>${fct.n ? `<div class="kv"><span>Adjusted to your receipts</span><span>×${fct.f.toFixed(2)}</span></div>` : ''}</div>
    <p class="note" style="margin-top:8px">Planning estimates, not shelf prices.${fct.n ? '' : ' Log what you spend and later estimates adjust to your receipts.'}</p></div>
   <div class="panel"><p style="font-weight:700;margin-bottom:8px">This week's mix</p><div class="tags" style="margin:0">${cnt(ms.map(m => m.cu)).map(([k, v]) => `<span class="tag">${esc(k)}${v > 1 ? ' ×' + v : ''}</span>`).join('')}</div><div class="tags">${cnt(ms.map(m => PROTEINS[m.pr] || m.pr)).map(([k, v]) => `<span class="tag hot">${esc(k)}${v > 1 ? ' ×' + v : ''}</span>`).join('')}</div></div>
   <div class="panel">${fin ? `<p style="font-weight:700">Menu finalized</p><div class="row" style="margin:12px 0 18px"><a class="btn pri" href="#groceries" style="text-decoration:none;display:inline-flex;align-items:center">Open grocery list</a><button class="btn" data-a="reopen">Reopen menu</button></div>
      <label for="actual" style="font-weight:700;display:block;margin-bottom:6px">What did the dinner groceries cost?</label><div class="row" style="flex-wrap:nowrap"><input type="number" id="actual" min="0" step="0.01" inputmode="decimal" placeholder="${w.actual ? '' : 'e.g. 172.40'}" value="${esc(S.ui.drafts.actual || w.actual || '')}"><button class="btn" data-a="actual">Save</button></div>${w.actual ? `<p class="note" style="margin-top:6px">Logged ${money(w.actual)} against an estimate of ${money(w.est || est)}.</p>` : ''}`
      : `<p style="font-weight:700">Happy with the menu?</p><p class="note">Finalizing builds the recipes and one combined grocery list.</p><div class="row" style="margin-top:12px"><button class="btn pri" data-a="finalize">Finalize menu</button><button class="btn" data-a="repropose">Re-propose unlocked</button></div>
      ${sample ? `<label for="note" style="font-weight:700;display:block;margin:20px 0 6px">Re-plan with Claude</label><textarea id="note" placeholder="e.g. Make Wednesday meatless and keep the week under $150.">${esc(S.ui.drafts.note || w.note || '')}</textarea><div class="row" style="margin-top:8px"><button class="btn" data-a="aireplan" ${S.ui.plan.busy ? 'disabled' : ''}>${S.ui.plan.busy ? '<span class="spin"></span> Re-planning…' : 'Re-plan unlocked nights'}</button></div>${S.ui.plan.err ? `<p class="note err" style="margin-top:8px">${esc(S.ui.plan.err)}</p>` : '<p class="note" style="margin-top:6px">Locked nights stay as they are.</p>'}` : ''}`}
     <div class="row" style="margin-top:16px"><button class="btn sm" data-a="delweek">${S.ui.delArm ? 'Tap again to delete this week' : 'Delete this week'}</button></div></div></aside>`;
  return `<div class="sec"><div><h1>${fin ? 'This week\'s dinners' : 'Proposed dinners'}</h1><p class="note" style="margin-top:6px">${summary()} · ${ms.length} dinners</p>${w.summary ? `<p class="plan">${esc(w.summary)}</p>` : ''}${w.note ? `<p class="note" style="margin-top:6px">Your note: ${esc(w.note)}</p>` : ''}</div></div><div class="grid"><div class="days">${days}</div>${side}</div>`;
}
function altBox(w, day) {
  if (!S.ui.open[day]) return '';
  const ids = alternatives(w, day), ai = S.ui.ai[day] || {};
  const row = (m, a) => `<div class="alt"><div><b>${esc(m.n)}</b><span>${esc(mins(m))} · ${esc(m.cu)} · ${esc(m.desc)}</span></div><button class="btn sm" ${a}>Use this</button></div>`;
  return `<div class="alts">${ids.map(id => row(getMeal(id), `data-a="use" data-d="${day}" data-id="${esc(id)}"`)).join('') || '<p class="note">No other recipes fit your household settings.</p>'}
  ${(ai.meals || []).map((m, i) => row(m, `data-a="useai" data-d="${day}" data-i="${i}"`)).join('')}
  ${ai.err ? `<p class="note err">${esc(ai.err)}</p>` : ''}
  <div class="row"><button class="btn sm" data-a="more" data-d="${day}">Show other options</button>${sample ? `<button class="btn sm" data-a="askai" data-d="${day}" ${ai.busy ? 'disabled' : ''}>${ai.busy ? '<span class="spin"></span> Claude is thinking…' : 'Ask Claude for new ideas'}</button>` : ''}</div></div>`;
}

function vRecipes() {
  const w = curWeek();
  if (!w) return `<h1>Recipes</h1><p style="margin-top:12px">No menu for the week of ${esc(range(S.ui.start))} yet. <a href="#week">Propose dinners</a> first.</p>`;
  const f = S.profile.size / 4, slots = w.slots.filter(s => s.meal && getMeal(s.meal));
  return `<div class="sec"><div><h1>Recipes</h1><p class="note" style="margin-top:6px">Quantities for ${S.profile.size} ${S.profile.size === 1 ? 'person' : 'people'}. ${w.status === 'final' ? '' : 'The menu isn\'t finalized yet, so these may change.'}</p></div></div>
  <nav class="toc" aria-label="Recipes this week">${slots.map(s => `<a href="#recipes" data-a="jump" data-id="r${s.day}">${DAYS[s.day].slice(0, 3)} · ${esc(getMeal(s.meal).n)}</a>`).join('')}</nav>
  ${slots.map(s => { const m = getMeal(s.meal); return `<section class="recipe" id="r${s.day}"><header><p class="note" style="margin:0 0 4px;font-weight:700">${DAYS[s.day]} · ${esc(mins(m))} · ${esc(METHOD[m.m] || m.m)}</p><h2>${esc(m.n)}</h2><p>${esc(m.desc)}</p>${tagRow(m, s)}</header>
   <div><h3 style="margin-bottom:8px">Ingredients</h3><ul class="ing">${m.ing.map(i => { const d = itemDef(i.k, m); return d ? `<li><span>${esc(d.n)}${i.note ? `, ${esc(i.note)}` : ''}</span><b>${esc(qty(i.q * f, d.u))}</b></li>` : ''; }).join('')}<li><span>Salt and pepper</span><b>to taste</b></li></ul></div>
   <div><h3 style="margin-bottom:8px">Method</h3><ol class="st">${m.steps.map(t => `<li>${esc(t)}</li>`).join('')}</ol>${f !== 1 ? `<p class="note">Steps are written for 4; seasoning amounts in them scale by ${frac(f)}×.</p>` : ''}${m.tip ? `<p class="tip">${esc(m.tip)}</p>` : ''}</div></section>`; }).join('')}`;
}

function vGroceries() {
  const w = curWeek();
  if (!w) return `<h1>Groceries</h1><p style="margin-top:12px">No menu for the week of ${esc(range(S.ui.start))} yet. <a href="#week">Propose dinners</a> first.</p>`;
  const c = compute(w), fct = factor(w.start);
  const item = (e, extra = '') => `<div class="gi ${w.checked?.[e.key] ? 'got' : ''}"><input type="checkbox" id="g-${esc(e.key)}" data-a="check" data-k="${esc(e.key)}" ${w.checked?.[e.key] ? 'checked' : ''}><label for="g-${esc(e.key)}"><span class="nm">${esc(e.d.n)}</span><span class="sub" style="display:block">Need ${esc(qty(e.q, e.d.u))} · buy ${e.pk} × ${esc(e.d.l)} · for ${esc(e.meals.join(', '))}</span>${e.warn.map(x => `<span class="tag warn" style="display:inline-block;margin-top:4px">Check label: ${esc(x)}</span>`).join('')}${extra}</label><span class="pr">${money(e.cost)}</span></div>`;
  return `<div class="sec"><div><h1>Shopping list</h1><p class="note" style="margin-top:6px">${esc(S.profile.store)} · week of ${esc(range(w.start))}${w.status === 'final' ? '' : ' · menu not finalized yet'}</p></div>
   <div class="row"><button class="btn" data-a="copy">Copy list</button>${downloads ? '<button class="btn pri" data-a="download">Download printable plan</button>' : ''}</div></div>
  <div class="grid"><div>
   <p style="font-weight:700">${c.got} of ${c.list.length} items in the cart</p><div class="prog"><i style="width:${c.list.length ? c.got / c.list.length * 100 : 0}%"></i></div>
   ${c.groups.map(g => `<section class="dept"><h3>${esc(g.dept)}<span>${money(g.total)}</span></h3>${g.items.map(e => item(e)).join('')}</section>`).join('')}
   ${c.restock.length ? `<section class="dept"><h3>Pantry restock<span>${money(c.rsel)}</span></h3><p class="note" style="margin:8px 0">You usually keep these. Add any you're running low on.</p>${c.restock.map(e => `<div class="gi ${w.checked?.[e.key] && e.sel ? 'got' : ''}"><input type="checkbox" id="r-${esc(e.key)}" data-a="restock" data-k="${esc(e.key)}" ${e.sel ? 'checked' : ''} aria-label="Add ${esc(e.d.n)} to the list"><label for="r-${esc(e.key)}"><span class="nm">${esc(e.d.n)}</span><span class="sub" style="display:block">Recipes use ${esc(qty(e.q, e.d.u))} · ${esc(e.d.l)}${e.sel ? ' · on the list' : ''}</span></label><span class="pr">+${money(e.cost)}</span></div>${e.sel ? `<div class="gi ${w.checked?.[e.key] ? 'got' : ''}" style="padding-left:38px;grid-template-columns:28px minmax(0,1fr)"><input type="checkbox" id="g-${esc(e.key)}" data-a="check" data-k="${esc(e.key)}" ${w.checked?.[e.key] ? 'checked' : ''}><label for="g-${esc(e.key)}" class="sub">In the cart</label></div>` : ''}`).join('')}</section>` : ''}
   ${c.onHand.length ? `<section class="dept"><h3>Check at home first<span>bought last week</span></h3><p class="note" style="margin:8px 0">For carried-over dinners. Buy only what's used up or past its date; freeze or use raw meat within its safe storage window.</p>${c.onHand.map(e => `<div class="gi"><span aria-hidden="true">·</span><span><span class="nm">${esc(e.d.n)}</span><span class="sub" style="display:block">${esc(qty(e.q, e.d.u))} for ${esc(e.meals.join(', '))}</span></span><span></span></div>`).join('')}</section>` : ''}
  </div><aside class="side"><div class="panel"><p style="font-weight:700">Estimated total</p><div class="big">${money(c.core + c.rsel)}</div>
   ${fct.n ? `<p class="note" style="margin-top:6px">Your receipts have run ×${fct.f.toFixed(2)} these estimates, so plan on about ${money0((c.core + c.rsel) * fct.f)}.</p>` : ''}
   <div style="margin-top:12px">${c.groups.map(g => `<div class="kv"><span>${esc(g.dept)}</span><span>${money(g.total)}</span></div>`).join('')}<div class="kv"><span>Pantry restock</span><span>${money(c.rsel)}</span></div></div>
   <p class="note" style="margin-top:10px">Priced by full package, not by the portion each recipe uses. Planning estimates, not live shelf prices.</p></div></aside></div>`;
}

function vLibrary() {
  const ws = weekList().filter(w => w.status === 'final'), top = Math.max(1, ...ws.map(w => Math.max(w.est || 0, w.actual || 0)));
  const fct = factor();
  const rated = library().map(m => [m, ratingOf(m.id)]).filter(x => x[1] === 'favorite' || x[1] === 'repeat');
  const card = m => { const r = ratingOf(m.id); return `<div class="panel"><h3>${esc(m.n)}</h3><p class="note" style="margin-top:4px">${esc(mins(m))} · ${esc(m.cu)} · ${esc(PROTEINS[m.pr] || m.pr)}${r ? ' · rated ' + esc(r) : ''}</p>${m.src === 'claude' ? `<div class="row" style="margin-top:10px"><button class="btn sm" data-a="delmeal" data-id="${esc(m.id)}">Remove</button></div>` : ''}</div>`; };
  const mine = Object.values(S.meals);
  return `<div class="sec"><div><h1>Library</h1><p class="note" style="margin-top:6px">Spending, favorites and every recipe the planner can choose from.</p></div></div>
   <section class="panel"><h2 style="margin-bottom:6px">Estimate vs. receipt</h2><p class="note" style="margin-bottom:14px">${fct.n ? `Over your last ${fct.n} logged ${fct.n === 1 ? 'week' : 'weeks'}, receipts ran ×${fct.f.toFixed(2)} the estimate. New weeks are adjusted by that much.` : 'Finalize a week and log what you spent; future estimates adjust to your receipts.'}</p>
    <div class="hist">${ws.length ? ws.slice(-8).reverse().map(w => `<div class="hrow"><b>${esc(range(w.start))}</b><div class="hb" aria-hidden="true"><i style="width:${(w.est || 0) / top * 100}%"></i>${w.actual ? `<i class="a" style="width:${w.actual / top * 100}%"></i>` : ''}</div><span class="note" style="text-align:right">${money0(w.est || 0)} est.<br>${w.actual ? money0(w.actual) + ' paid' : 'not logged'}</span></div>`).join('') : '<p class="note">No finalized weeks yet.</p>'}</div>
    ${ws.length ? '<p class="note" style="margin-top:10px">Grey bar: estimate. Red bar: what you paid.</p>' : ''}</section>
   <h2 style="margin:36px 0 12px">Family favorites</h2>${rated.length ? `<div class="lib">${rated.map(x => card(x[0])).join('')}</div><p class="note" style="margin-top:8px">Favorites come back often; Repeat meals come back now and then; Skip removes a meal from future weeks.</p>` : '<p class="note">Rate dinners after you cook them and favorites collect here.</p>'}
   <h2 style="margin:36px 0 12px">Add a dish with Claude</h2>
   ${sample ? `<div class="row" style="flex-wrap:nowrap;max-width:720px"><input type="text" id="libai" placeholder="e.g. a sheet-pan dinner with chicken sausage" value="${esc(S.ui.drafts.libai)}"><button class="btn pri" data-a="libai" ${S.ui.lib.busy ? 'disabled' : ''}>${S.ui.lib.busy ? '<span class="spin"></span> Writing…' : 'Create recipe'}</button></div>${S.ui.lib.err ? `<p class="note err" style="margin-top:8px">${esc(S.ui.lib.err)}</p>` : '<p class="note" style="margin-top:8px">Claude writes a full recipe for 4 with grocery packages and prices, and it joins your rotation.</p>'}` : (window.WNP ? '<p class="note">Add your Anthropic API key under <a href="#household">Household</a> to have Claude write recipes.</p>' : '<p class="note">Claude isn\'t available in this view, so new recipes can\'t be written here.</p>')}
   ${mine.length ? `<h2 style="margin:36px 0 12px">Your recipes</h2><div class="lib">${mine.map(card).join('')}</div>` : ''}
   <h2 style="margin:36px 0 12px">Built-in recipes</h2><div class="lib">${MEALS.map(card).join('')}</div>`;
}

function vHousehold() {
  const p = S.profile;
  const pills = (name, opts, sel, type = 'checkbox') => `<div class="pills">${Object.entries(opts).map(([k, v]) => `<label><input type="${type}" name="${name}" value="${esc(k)}" data-live ${(type === 'radio' ? sel === k : sel.includes(k)) ? 'checked' : ''}>${esc(v)}</label>`).join('')}</div>`;
  return `<div class="sec"><div><h1>Household</h1><p class="note" style="margin-top:6px">Every proposal follows these settings. Changes save as you make them.</p></div></div>
  <form id="hh" class="fields" onsubmit="return false">
   <div class="field"><label for="size">People at dinner</label><input type="number" id="size" min="1" max="12" value="${p.size}" data-live></div>
   <div class="field"><label for="bmin">Weekly grocery budget</label><div class="row" style="flex-wrap:nowrap"><input type="number" id="bmin" min="0" value="${p.budgetMin}" aria-label="Budget from" data-live><span>to</span><input type="number" id="bmax" min="0" value="${p.budgetMax}" aria-label="Budget to" data-live></div></div>
   <div class="field"><label for="store">Grocery store</label><input type="text" id="store" value="${esc(p.store)}" data-live></div>
   <div class="field"><label for="dinners">Dinners to plan by default</label><select id="dinners" data-live>${[3, 4, 5, 6, 7].map(k => `<option ${k === p.dinners ? 'selected' : ''}>${k}</option>`).join('')}</select></div>
   <fieldset class="field" style="grid-column:1/-1"><legend>Cuisines you enjoy</legend>${pills('cu', Object.fromEntries(CUISINES.map(c => [c, c])), p.cuisines)}</fieldset>
   <fieldset class="field" style="grid-column:1/-1"><legend>Proteins you eat</legend>${pills('pr', PROTEINS, p.proteins)}</fieldset>
   <fieldset class="field"><legend>How adventurous?</legend>${pills('adv', { conservative: 'Familiar', moderate: 'Some variety', adventurous: 'Adventurous' }, p.adventure, 'radio')}</fieldset>
   <fieldset class="field"><legend>Store-bought shortcuts</legend>${pills('conv', { love: 'Love them', some: 'When they save time', scratch: 'Mostly scratch' }, p.convenience, 'radio')}</fieldset>
   <fieldset class="field" style="grid-column:1/-1"><legend>Kitchen equipment</legend>${pills('eq', EQUIP, p.equipment)}</fieldset>
   <div class="field"><label for="avoid">Never include</label><input type="text" id="avoid" value="${esc(p.avoid)}" placeholder="e.g. mustard, mushrooms" data-live><p class="note" style="margin-top:6px">Separate with commas. Products whose labels may contain these get a warning.</p></div>
   <div class="field"><label for="rules">House rules for Claude</label><textarea id="rules" data-live>${esc(p.rules)}</textarea></div>
   <div class="field"><label class="chk"><input type="checkbox" id="slow" ${p.slowWeekly ? 'checked' : ''} data-live>Include one slow-cooker dinner each week</label></div>
   <fieldset class="field" style="grid-column:1/-1"><legend>Staples you usually keep</legend>${pills('st', STAPLES, p.staples)}<p class="note" style="margin-top:6px">These move to a "Pantry restock" section instead of the main list.</p></fieldset>
  </form>
  ${window.WNP ? `<section class="panel" style="margin-top:36px"><h2 style="margin-bottom:8px">Claude</h2>${window.WNP.getKey() ? `<p>Claude planning is on. Your API key is stored only on this device and sent only to Anthropic.</p><div class="row" style="margin-top:12px"><button class="btn" data-a="delkey">Remove key</button></div>` : `<p>Planning with Claude, new meal ideas and new recipes use your own Anthropic API key, billed to your Anthropic account. Create one in the Claude Console at <a href="https://platform.claude.com/settings/keys">platform.claude.com</a>.</p><div class="row" style="margin-top:12px;flex-wrap:nowrap;max-width:640px"><input type="password" id="apikey" autocomplete="off" placeholder="sk-ant-…" aria-label="Anthropic API key"><button class="btn pri" data-a="savekey">Save key</button></div><p class="note" style="margin-top:8px">The key stays on this device. Anyone who can open the app on it can use the key, so set a spend limit in the Console.</p>`}</section>` : ''}
  <section class="panel" style="margin-top:20px"><h2 style="margin-bottom:8px">Backup</h2><p>Save your household settings, weeks, ratings and recipes to a file, or restore them from one. Use this to move your plans between ${window.WNP ? 'this app and the Claude version' : 'this page and the phone app'}.</p>
   <div class="row" style="margin-top:12px">${downloads ? '<button class="btn" data-a="backup">Save backup file</button>' : '<button class="btn" data-a="backupcopy">Copy backup</button>'}<label class="btn" for="restore" style="display:inline-flex;align-items:center">Restore from file<input type="file" id="restore" accept=".json,application/json" style="position:absolute;opacity:0;width:1px;height:1px"></label></div>
   <p class="note" style="margin-top:8px">Restoring adds the file's weeks and recipes and replaces weeks with the same dates.</p></section>`;
}

/* ---------- actions ---------- */
const wk = () => curWeek();
const clone = o => JSON.parse(JSON.stringify(o));
function setSlot(day, fn, delay) { const w = clone(wk()); fn(w.slots[day], w); save('week', w, delay); render(); }
function proposeWeek() {
  const n = S.ui.n || S.profile.dinners, carry = (S.ui.carry || []).filter(getMeal).slice(0, n);
  const ids = [...carry, ...pick(n - carry.length, carry, S.ui.start, S.ui.start + ':' + Date.now())];
  if (!ids.length) { toast('No recipes fit your household settings. Loosen them under Household.'); return; }
  const w = { id: 'w_' + S.ui.start, start: S.ui.start, status: 'draft', slots: arrange(ids, n, carry), checked: {}, restock: {}, actual: 0, est: 0, created: Date.now() };
  S.ui.open = {}; S.ui.ai = {}; S.ui.carry = null; S.ui.n = null;
  save('week', w); render();
}
function repropose() {
  const w = clone(wk()), keep = w.slots.filter(s => s.meal && s.locked).map(s => s.meal);
  const todo = w.slots.filter(s => s.meal && !s.locked);
  const ids = pick(todo.length, keep, w.start, w.id + ':' + Date.now());
  todo.forEach((s, i) => { if (ids[i]) { s.meal = ids[i]; s.orig = ids[i]; s.why = ''; } });
  S.ui.open = {}; save('week', w); render(); toast('New picks for every unlocked night.');
}
function fromAI(o) {
  const ing = [], x = {}, names = Object.fromEntries(Object.entries(CATALOG).map(([k, d]) => [d.n.toLowerCase(), k]));
  for (const i of (o.ingredients || []).slice(0, 25)) {
    const nm = String(i.name || '').trim(), q = Number(i.qty);
    if (!nm || !(q > 0)) continue;
    let k = names[nm.toLowerCase()];
    if (k && CATALOG[k].u !== i.unit) k = null;
    if (!k) {
      k = 'x-' + slug(nm);
      const s = Number(i.packageQty), p = Number(i.packagePrice);
      x[k] = { n: nm.slice(0, 60), d: DEPTS.includes(i.department) ? i.department : 'Pantry aisle', u: UNIT[i.unit] ? i.unit : 'ea', s: s > 0 ? s : q, l: String(i.package || 'package').slice(0, 40), p: p >= 0 && p < 100 ? p : 3, g: STAPLES[i.staple] ? i.staple : '', w: [] };
    }
    ing.push({ k, q, note: String(i.note || '').slice(0, 40) });
  }
  if (ing.length < 2 || !Array.isArray(o.steps) || !o.name) return null;
  return {
    id: 'c-' + slug(o.name).slice(0, 24) + '-' + Math.random().toString(36).slice(2, 7), n: String(o.name).slice(0, 80), desc: String(o.description || '').slice(0, 240),
    cu: CUISINES.includes(o.cuisine) ? o.cuisine : 'American', pr: PROTEINS[o.protein] ? o.protein : 'chicken', t: Math.min(600, Math.max(5, Number(o.minutes) || 30)),
    m: METHOD[o.method] ? o.method : 'stovetop', tags: (Array.isArray(o.tags) ? o.tags : []).filter(t => ['quick', 'kid-friendly', 'shortcut', 'heat optional', 'make-ahead'].includes(t)),
    ing, steps: o.steps.slice(0, 9).map(s => String(s).slice(0, 400)), tip: String(o.tip || '').slice(0, 240), x, src: 'claude'
  };
}
function profileText(p) {
  return `Household: ${p.size} people. Store: ${p.store}. Weekly grocery budget $${p.budgetMin}-$${p.budgetMax}.
Cuisines they enjoy: ${p.cuisines.join(', ')}. Proteins they eat: ${p.proteins.join(', ')}. Adventurousness: ${p.adventure}. Store-bought shortcuts: ${p.convenience}.
Equipment: ${p.equipment.map(e => EQUIP[e]).join(', ')}. Never include: ${p.avoid || 'nothing'}. House rules: ${p.rules || 'none'}.`;
}
function mealSchema(p) {
  const known = Object.values(CATALOG).map(d => `${d.n} (${d.u})`).join('; ');
  return `{"name","description" (one sentence listing the components),"cuisine" (one of ${CUISINES.join(', ')}),"protein" (one of ${Object.keys(PROTEINS).join(', ')}),"minutes" (total time; for slow cooker the full cook time),"method" (one of oven, stovetop, slow, grill),"tags" (any of quick, kid-friendly, shortcut, heat optional, make-ahead),"ingredients":[{"name","qty" (number),"unit" (one of lb, oz, cup, tbsp, tsp, ea, clove, can, jar, pkg, bunch, stalk),"note" (prep such as "diced", optional),"department" (one of ${DEPTS.join(', ')}),"package" (what to buy, e.g. "12 oz bag"),"packageQty" (number, same unit as qty),"packagePrice" (realistic US dollars at ${p.store}),"staple" (one of ${Object.keys(STAPLES).join(', ')} or "")}],"steps":[4-7 precise steps with exact amounts, temperatures, times and doneness temperatures for meat],"tip" (optional)}.
Recipes serve 4. Leave out salt, pepper and water. Keep spicy items optional and on the side. Where one of these known grocery items fits, use its exact name and unit: ${known}.`;
}
const aiErr = e => ({
  not_granted: 'Claude isn\'t available here.', rate_limited: 'Claude is busy. Try again in a minute.', parse: 'Claude\'s answer couldn\'t be read as a plan. Try again.',
  bad_key: 'Your Anthropic API key was rejected. Check it under Household.', offline: 'You\'re offline. Planning with Claude needs a connection; Quick propose works offline.',
  refused: 'Claude declined this request. Try rewording your note.', no_credit: 'Your Anthropic account is out of credit. Add credit in the Claude Console.'
}[e?.code] || 'Claude couldn\'t answer just now. Try again.');
async function askClaude(task, count, avoid) {
  const p = S.profile;
  const prompt = `You write family dinner recipes for a weekly meal planner. Reply with JSON only.
${profileText(p)}
Task: ${task}
Do not suggest any of these: ${avoid.join('; ') || 'none'}.
Return {"meals":[...]} with exactly ${count} meal(s). Each meal: ${mealSchema(p)}`;
  const v = await sample.json(prompt, { modelTier: 'default' });
  return (v?.meals || []).map(fromAI).filter(Boolean);
}
async function planAI(mode) {
  const p = S.profile;
  let w, targets;
  if (mode === 'new') {
    const n = S.ui.n || p.dinners, carry = (S.ui.carry || []).filter(getMeal).slice(0, n);
    w = { id: 'w_' + S.ui.start, start: S.ui.start, status: 'draft', slots: arrange(carry, n, carry), checked: {}, restock: {}, actual: 0, est: 0, created: Date.now() };
    targets = w.slots.filter(s => s.day < n && !s.meal).map(s => s.day);
  } else {
    w = clone(wk());
    targets = w.slots.filter(s => s.meal && !s.locked).map(s => s.day);
    if (!targets.length) { toast('Every dinner is locked. Unlock some nights to re-plan them.'); return; }
  }
  if (!targets.length) { proposeWeek(); return; }
  const note = (S.ui.drafts.note || (mode === 'replan' ? w.note : '') || '').trim();
  const keep = w.slots.filter(s => s.meal && !targets.includes(s.day)).map(s => s.meal);
  S.ui.plan = { busy: true, err: '' }; render();
  try {
    const recent = recentIds(w.start);
    const lib = library().filter(m => allowed(m) && !keep.includes(m.id));
    const libText = lib.map(m => `${m.id} | ${m.n} | ${m.cu} | ${m.pr} | ${mins(m)} | ${m.m}${ratingOf(m.id) ? ' | rated ' + ratingOf(m.id) : ''}${recent.has(m.id) ? ' | served in the last 2 weeks' : ''}`).join('\n');
    const fixed = w.slots.filter(s => s.meal && !targets.includes(s.day)).map(s => `${DAYS[s.day]}: ${getMeal(s.meal).n}${s.carry ? ' (carried over; ingredients already bought)' : ''}`).join('; ');
    const prompt = `You plan a family's weekly dinners. Reply with JSON only.
${profileText(p)}
Week of ${range(w.start)}. Plan a dinner for exactly these nights: ${targets.map(d => DAYS[d]).join(', ')}. Already set: ${fixed || 'nothing'}. Any other night is flexible.
The family's note for this week: ${note || 'none'}

Recipe library (id | name | cuisine | protein | time | method | history):
${libText}

Rules: prefer library recipes, chosen by id. Favor meals rated favorite or repeat, and avoid meals served in the last 2 weeks unless rated favorite. Vary cuisines and proteins across the whole week, with no protein more than twice. ${p.slowWeekly && p.equipment.some(e => e === 'slow' || e === 'instant') ? 'Include one slow-cooker dinner, on the busiest night. ' : ''}Reuse fresh ingredients across meals to cut waste and cost, and keep the week's groceries inside the budget. Follow the note closely: busy nights get quick meals, ingredients to use up get used, special nights get something special. Write a new recipe only when no library recipe serves the note well, and at most 2 new recipes.
Return {"summary":"one or two sentences on how this week fits the note and the budget","days":[{"day":"Monday","use":"a library id, or empty when new is given","new":null or a recipe object,"why":"one short sentence on why this dinner fits this night"}]} with one entry for each night listed. A recipe object is: ${mealSchema(p)}`;
    const v = await sample.json(prompt, { modelTier: 'default' });
    const used = new Set(keep);
    let added = 0, placed = 0;
    for (const e of (Array.isArray(v?.days) ? v.days : [])) {
      const d = DAYS.indexOf(String(e?.day || '').trim().replace(/^./, c => c.toUpperCase()));
      if (!targets.includes(d) || w.slots[d].done) continue;
      let id = null;
      if (e.use && lib.some(m => m.id === e.use) && !used.has(e.use)) id = e.use;
      else if (e.new && typeof e.new === 'object' && added < 2) { const m = fromAI(e.new); if (m) { save('meal', m); id = m.id; added++; } }
      if (!id) continue;
      Object.assign(w.slots[d], { meal: id, orig: id, carry: false, locked: false, why: String(e.why || '').slice(0, 200), done: true });
      used.add(id); placed++;
    }
    if (!placed) throw { code: 'parse' };
    const missing = targets.filter(d => !w.slots[d].done);
    const fill = pick(missing.length, [...used], w.start, w.id + ':fill:' + Date.now());
    missing.forEach((d, i) => { if (fill[i]) Object.assign(w.slots[d], { meal: fill[i], orig: fill[i], carry: false, locked: false, why: '' }); });
    w.slots.forEach(s => delete s.done);
    w.note = note; w.summary = String(v.summary || '').slice(0, 400); w.by = 'claude';
    S.ui.plan = { busy: false, err: '' }; S.ui.drafts.note = ''; S.ui.open = {}; S.ui.ai = {}; S.ui.carry = null; S.ui.n = null;
    save('week', w); render();
    toast(added ? `Week planned. ${added} new ${added === 1 ? 'recipe' : 'recipes'} added to your library.` : 'Week planned from your recipe library.');
  } catch (e) {
    if (e?.code === 'not_granted') sample = null;
    S.ui.plan = { busy: false, err: aiErr(e) }; render();
  }
}
async function aiSwap(day) {
  const w = wk(), ai = S.ui.ai[day] = { busy: true, meals: [], err: '' }; render();
  try {
    const others = w.slots.filter(s => s.meal && s.day !== day).map(s => getMeal(s.meal)?.n).filter(Boolean);
    const cur = w.slots[day].meal ? getMeal(w.slots[day].meal)?.n : '';
    const ms = await askClaude(`Suggest 3 different dinners for ${DAYS[day]} that would round out this week's menu (${others.join(', ') || 'nothing else yet'}) with a different cuisine or protein${cur ? `, as alternatives to ${cur}` : ''}.`, 3, [...others, cur, ...library().map(m => m.n)].filter(Boolean).slice(0, 60));
    ai.meals = ms; if (!ms.length) ai.err = 'Claude\'s answer couldn\'t be read as recipes. Try again.';
  } catch (e) {
    ai.err = aiErr(e);
    if (e?.code === 'not_granted') sample = null;
  }
  ai.busy = false; render();
}
async function libAI() {
  const txt = (S.ui.drafts.libai || '').trim();
  if (!txt) { S.ui.lib.err = 'Describe the dish you want first.'; render(); return; }
  S.ui.lib = { busy: true, err: '' }; render();
  try {
    const [m] = await askClaude(`Write a complete family dinner recipe for: ${txt}`, 1, []);
    if (!m) throw { code: 'parse' };
    save('meal', m); S.ui.drafts.libai = ''; S.ui.lib = { busy: false, err: '' }; render(); toast(`${m.n} added to your recipes.`);
  } catch (e) {
    S.ui.lib = { busy: false, err: e?.code === 'parse' ? 'Claude\'s answer couldn\'t be read as a recipe. Try again.' : aiErr(e) };
    render();
  }
}
function backupText() { return JSON.stringify({ app: 'weeknight', version: 1, saved: new Date().toISOString(), profile: S.profile, weeks: S.weeks, meals: S.meals }, null, 1); }
async function restore(file) {
  if (!file) return;
  try {
    const d = JSON.parse(await file.text());
    if (d?.app !== 'weeknight' || typeof d.weeks !== 'object') throw 0;
    let n = 0;
    if (d.profile && typeof d.profile === 'object') save('profile', { ...DEFAULT_PROFILE, ...d.profile });
    for (const m of Object.values(d.meals || {})) if (m?.id && m.n && Array.isArray(m.ing) && Array.isArray(m.steps)) save('meal', m);
    for (const w of Object.values(d.weeks || {})) if (w?.id && /^w_\d{4}-\d{2}-\d{2}$/.test(w.id) && Array.isArray(w.slots) && w.slots.length === 7) { save('week', w); n++; }
    render(); toast(`Restored ${n} ${n === 1 ? 'week' : 'weeks'}.`);
  } catch (e) { toast('That file isn\'t a Weeknight backup.'); }
}
function listText(w) {
  const c = compute(w);
  const lines = [`${S.profile.store} list · week of ${range(w.start)}`, ''];
  for (const g of c.groups) { lines.push(g.dept.toUpperCase()); g.items.forEach(e => lines.push(`${w.checked?.[e.key] ? '[x]' : '[ ]'} ${e.d.n}: ${e.pk} × ${e.d.l} (~${money(e.cost)})`)); lines.push(''); }
  const rs = c.restock.filter(e => e.sel);
  if (rs.length) { lines.push('PANTRY RESTOCK'); rs.forEach(e => lines.push(`${w.checked?.[e.key] ? '[x]' : '[ ]'} ${e.d.n}: ${e.d.l} (~${money(e.cost)})`)); lines.push(''); }
  if (c.onHand.length) { lines.push('CHECK AT HOME (bought last week)'); c.onHand.forEach(e => lines.push(`- ${e.d.n}: ${qty(e.q, e.d.u)}`)); lines.push(''); }
  lines.push(`Estimated total ${money(c.core + c.rsel)} (planning estimate)`);
  return lines.join('\n');
}
function printable(w) {
  const c = compute(w), f = S.profile.size / 4, slots = w.slots;
  const e = esc;
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Dinner plan · week of ${e(range(w.start))}</title><style>body{font:12pt/1.45 Georgia,serif;color:#000;background:#fff;max-width:7.5in;margin:0.5in auto;padding:0 12px}h1{font-size:22pt;margin:0 0 4pt}h2{font-size:15pt;margin:0 0 4pt;page-break-after:avoid}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #999;padding:5pt 6pt;text-align:left;vertical-align:top}.r{page-break-before:always}.box{display:inline-block;width:10pt;height:10pt;border:1px solid #000;margin-right:6pt;vertical-align:-1pt}small{color:#444}@media print{body{margin:0}}</style></head><body>
<h1>Dinners · week of ${e(range(w.start))}</h1><p><small>For ${S.profile.size} · ${e(S.profile.store)} · estimated groceries ${money(c.core + c.rsel)} (planning estimate)</small></p>
<table><tr><th>Day</th><th>Dinner</th><th>Time</th></tr>${slots.map(s => { const m = s.meal && getMeal(s.meal); return `<tr><td>${DAYS[s.day]}</td><td>${m ? e(m.n) + (s.carry ? ' <small>(carried over)</small>' : '') : '<small>Flexible</small>'}</td><td>${m ? e(mins(m)) : ''}</td></tr>`; }).join('')}</table>
<h2 style="margin-top:20pt">Grocery checklist</h2>${c.groups.map(g => `<p><b>${e(g.dept)}</b></p>${g.items.map(x => `<div><span class="box"></span>${e(x.d.n)}: ${x.pk} × ${e(x.d.l)} <small>~${money(x.cost)}</small></div>`).join('')}`).join('')}
${c.restock.filter(x => x.sel).length ? `<p><b>Pantry restock</b></p>${c.restock.filter(x => x.sel).map(x => `<div><span class="box"></span>${e(x.d.n)}: ${e(x.d.l)} <small>~${money(x.cost)}</small></div>`).join('')}` : ''}
${c.onHand.length ? `<p><b>Check at home first</b></p>${c.onHand.map(x => `<div>· ${e(x.d.n)}: ${e(qty(x.q, x.d.u))}</div>`).join('')}` : ''}
${slots.filter(s => s.meal && getMeal(s.meal)).map(s => { const m = getMeal(s.meal); return `<section class="r"><p><small>${DAYS[s.day]} · ${e(mins(m))}</small></p><h2>${e(m.n)}</h2><p>${e(m.desc)}</p><table>${m.ing.map(i => { const d = itemDef(i.k, m); return d ? `<tr><td>${e(d.n)}${i.note ? ', ' + e(i.note) : ''}</td><td>${e(qty(i.q * f, d.u))}</td></tr>` : ''; }).join('')}</table><ol>${m.steps.map(t => `<li>${e(t)}</li>`).join('')}</ol>${m.tip ? `<p><i>${e(m.tip)}</i></p>` : ''}</section>`; }).join('')}
</body></html>`;
}
function readProfile() {
  const f = $('hh'); if (!f) return;
  const vals = n => [...f.querySelectorAll(`input[name="${n}"]:checked`)].map(i => i.value);
  const num = (id, d) => { const v = Number($(id).value); return v > 0 ? v : d; };
  const p = {
    ...S.profile, size: Math.min(12, num('size', S.profile.size)), budgetMin: num('bmin', 0), budgetMax: num('bmax', S.profile.budgetMax), store: $('store').value.trim() || 'your store',
    dinners: Number($('dinners').value), cuisines: vals('cu'), proteins: vals('pr'), adventure: vals('adv')[0] || 'moderate', convenience: vals('conv')[0] || 'some',
    equipment: vals('eq'), avoid: $('avoid').value, rules: $('rules').value, slowWeekly: $('slow').checked, staples: vals('st')
  };
  if (p.budgetMin > p.budgetMax) p.budgetMax = p.budgetMin;
  save('profile', p, 600);
}

document.addEventListener('click', async e => {
  const b = e.target.closest('[data-a]'); if (!b || b.tagName === 'INPUT') return;
  const a = b.dataset.a, d = Number(b.dataset.d);
  if (a !== 'delweek') S.ui.delArm = false;
  switch (a) {
    case 'setn': S.ui.n = Number(b.dataset.v); render(); break;
    case 'propose': proposeWeek(); break;
    case 'swap': S.ui.open[d] = !S.ui.open[d]; render(); break;
    case 'more': S.ui.bump[d] = (S.ui.bump[d] || 0) + 1; render(); break;
    case 'use': S.ui.open[d] = false; S.ui.ai[d] = null; setSlot(d, s => { if (!s.orig) s.orig = b.dataset.id; s.meal = b.dataset.id; s.carry = false; s.why = ''; }); break;
    case 'useai': { const m = S.ui.ai[d]?.meals?.[Number(b.dataset.i)]; if (!m) break; save('meal', m); S.ui.open[d] = false; S.ui.ai[d] = null; setSlot(d, s => { if (!s.orig) s.orig = m.id; s.meal = m.id; s.carry = false; s.why = ''; }); toast(`${m.n} saved to your recipes.`); break; }
    case 'askai': aiSwap(d); break;
    case 'lock': setSlot(d, s => { s.locked = !s.locked; }); break;
    case 'flex': S.ui.open[d] = false; setSlot(d, s => { s.meal = null; s.locked = false; s.carry = false; s.why = ''; }); break;
    case 'restore': setSlot(d, s => { s.meal = s.orig; s.why = ''; }); break;
    case 'finalize': { const w = clone(wk()); w.status = 'final'; const c = compute(w); w.est = Math.round((c.core + c.rsel) * 100) / 100; S.ui.open = {}; save('week', w); render(); window.scrollTo({ top: 0 }); toast('Menu finalized. Recipes and the grocery list are ready.'); break; }
    case 'reopen': { const w = clone(wk()); w.status = 'draft'; save('week', w); render(); break; }
    case 'repropose': repropose(); break;
    case 'aiplan': document.activeElement?.blur?.(); planAI('new'); break;
    case 'aireplan': document.activeElement?.blur?.(); planAI('replan'); break;
    case 'delweek': if (!S.ui.delArm) { S.ui.delArm = true; render(); break; } S.ui.delArm = false; remove('week', wk().id); S.ui.carry = null; render(); toast('Week deleted.'); break;
    case 'rate': setSlot(d, s => { s.rating = s.rating === b.dataset.v ? '' : b.dataset.v; if (s.rating && s.rating !== 'skip') s.cooked = true; }); break;
    case 'actual': { const v = Number($('actual').value); if (!(v > 0)) { toast('Enter what you spent, e.g. 172.40'); break; } const w = clone(wk()); w.actual = Math.round(v * 100) / 100; if (!w.est) { const c = compute(w); w.est = c.core + c.rsel; } S.ui.drafts.actual = ''; save('week', w); render(); toast('Logged. Future estimates will use it.'); break; }
    case 'copy': try { await navigator.clipboard.writeText(listText(wk())); toast('Shopping list copied.'); } catch (er) { toast('Copy was blocked here. Select the list and copy it instead.'); } break;
    case 'download': try { await downloads.save({ filename: `dinner-plan-${wk().start}.html`, data: printable(wk()) }); toast('Saved. Open it in a browser and print.'); } catch (er) { if (er?.code !== 'declined') toast('The file couldn\'t be saved here.'); } break;
    case 'jump': e.preventDefault(); $(b.dataset.id)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); break;
    case 'libai': libAI(); break;
    case 'savekey': { const k = ($('apikey')?.value || '').trim(); if (!/^sk-ant-/.test(k)) { toast('That doesn\'t look like an Anthropic API key (it starts with sk-ant-).'); break; } window.WNP.setKey(k); sample = await window.claude.use('sample'); render(); toast('Key saved. Claude planning is on.'); break; }
    case 'delkey': window.WNP.setKey(''); sample = null; render(); toast('Key removed from this device.'); break;
    case 'backup': try { await downloads.save({ filename: `weeknight-backup-${ymd(new Date())}.json`, data: backupText() }); toast('Backup saved.'); } catch (er) { if (er?.code !== 'declined') toast('The file couldn\'t be saved here. Try Copy instead.'); } break;
    case 'backupcopy': try { await navigator.clipboard.writeText(backupText()); toast('Backup copied. Paste it into a .json file to keep it.'); } catch (er) { toast('Copy was blocked here.'); } break;
    case 'delmeal': { const id = b.dataset.id; if (weekList().some(w => w.slots.some(s => s.meal === id))) { toast('That recipe is on a weekly menu. Swap it out first.'); break; } remove('meal', id); render(); break; }
  }
});
document.addEventListener('change', e => {
  const t = e.target, a = t.dataset.a;
  if (t.id === 'restore') { restore(t.files?.[0]); t.value = ''; return; }
  if (t.closest('#hh')) { readProfile(); return; }
  if (a === 'carry') { const id = t.dataset.id; S.ui.carry = t.checked ? [...new Set([...(S.ui.carry || []), id])] : (S.ui.carry || []).filter(x => x !== id); return; }
  if (a === 'cooked') setSlot(Number(t.dataset.d), s => { s.cooked = t.checked; });
  if (a === 'check') { const w = clone(wk()); w.checked = { ...w.checked, [t.dataset.k]: t.checked }; save('week', w, 500); render(); }
  if (a === 'restock') { const w = clone(wk()); w.restock = { ...w.restock, [t.dataset.k]: t.checked }; save('week', w, 500); render(); }
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'actual') S.ui.drafts.actual = t.value;
  if (t.id === 'libai') S.ui.drafts.libai = t.value;
  if (t.id === 'note') S.ui.drafts.note = t.value;
  if (t.closest('#hh') && t.type !== 'checkbox' && t.type !== 'radio') readProfile();
});
document.addEventListener('keydown', e => { if (e.key !== 'Enter') return; if (e.target.id === 'libai') { e.target.blur(); libAI(); } if (e.target.id === 'actual') { e.target.blur(); document.querySelector('[data-a="actual"]')?.click(); } });
document.addEventListener('focusout', () => setTimeout(() => { const a = document.activeElement; if (!a || !$('view').contains(a) || !/INPUT|TEXTAREA|SELECT/.test(a.tagName)) renderHeader(); }, 0));
$('prevWk').addEventListener('click', () => { document.activeElement?.blur?.(); S.ui.start = addDays(S.ui.start, -7); S.ui.open = {}; S.ui.ai = {}; S.ui.carry = null; S.ui.delArm = false; S.ui.drafts.note = ''; S.ui.plan = { busy: false, err: '' }; render(); });
$('nextWk').addEventListener('click', () => { document.activeElement?.blur?.(); S.ui.start = addDays(S.ui.start, 7); S.ui.open = {}; S.ui.ai = {}; S.ui.carry = null; S.ui.delArm = false; S.ui.drafts.note = ''; S.ui.plan = { busy: false, err: '' }; render(); });
addEventListener('hashchange', () => { document.activeElement?.blur?.(); render(); window.scrollTo({ top: 0 }); });

/* ---------- boot ---------- */
function start(d) {
  loadLocal();
  S.ui.start = d?.start || upcoming();
  if (d?.drafts) S.ui.drafts = { ...S.ui.drafts, ...d.drafts };
  const ws = weekList(), up = upcoming();
  if (!d?.start && !S.weeks['w_' + up]) { const last = ws.filter(w => w.start <= up).at(-1); if (last && last.status !== 'final') S.ui.start = last.start; }
  render(); connect(); caps();
}
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ start: S.ui.start, drafts: S.ui.drafts }));
hot?.ready ? hot.ready(start) : start(hot?.data ?? {});
}
