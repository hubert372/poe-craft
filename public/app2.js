// Tryb PoE2.
import { makeCtx, ilvlInfo, resolveTargets, RULES2, bloodVial, forgeIron, EXTRA_BASE, poolRunes } from './engine2.js';
import { makePrice, priceId } from './prices2.js';
import { buildSteps } from './guide2.js';
import { modRegex } from './regex.js';
import { itemCard, baseProps } from './itemcard.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const one = s => String(s).split('\n').join(' / ');
// grafiki: najpierw oficjalny CDN gry, potem kopia z poe2db; gdy obu brak, obrazek znika
const img = b => (b.i ? `<img src="https://web.poecdn.com/image/${b.i}.png" data-fb="https://cdn.poe2db.tw/image/${b.i}.webp" alt="" loading="lazy">` : '<img alt="" style="visibility:hidden">');
document.addEventListener('error', e => {
  const t = e.target; if (t.tagName !== 'IMG') return;
  if (t.dataset.fb) { const fb = t.dataset.fb; delete t.dataset.fb; t.src = fb; } else t.style.visibility = 'hidden';
}, true);
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
const fmt = x => (x < 1 ? (Math.round(x * 100) / 100).toLocaleString('pl') : x < 10 ? (Math.round(x * 10) / 10).toLocaleString('pl') : Math.round(x).toLocaleString('pl'));

const MARTIAL = ['One Hand Mace', 'Two Hand Mace', 'Warstaff', 'Spear', 'Bow', 'Crossbow', 'One Hand Sword', 'Two Hand Sword', 'One Hand Axe', 'Two Hand Axe', 'Dagger', 'Claw', 'Flail', 'Talisman', 'TrapTool'];
const CASTER = ['Wand', 'Staff', 'Sceptre'];
const ARMOUR = ['Body Armour', 'Helmet', 'Gloves', 'Boots', 'TowerShield', 'CrestShield', 'Targe', 'Buckler', 'Focus'];
const CATS = [['Bronie', MARTIAL], ['Bronie casterów', CASTER], ['Pancerze', ARMOUR], ['Biżuteria', ['Ring', 'Amulet', 'Belt', 'Quiver']], ['Jewele', ['Jewel']]];

let D = null, ctx = null, worker = null;
let P = { ex: {}, names: {}, src: {}, divine: null, errors: [], fetchedAt: null };
const S = {
  cat: 0, cls: 'Bow', baseId: null, targets: [], ilvl: null, q: '', bq: '',
  results: null, snap: null, sel: null, busy: false, prog: '', job: 0, error: null,
  overrides: store.get('overrides2', {}), league: store.get('league2', null),
};
const base = () => D.bases.find(b => b.id === S.baseId);
const clsName = c => D.extras.classes[c] || c;

init();
async function init() {
  const [bases, mods, extras] = await Promise.all(['bases', 'mods', 'extras'].map(n => fetch(`data2/${n}.json`).then(r => r.json())));
  D = { bases, mods, extras };
  for (const c of CATS) c[1] = c[1].filter(x => D.extras.classes[x]);
  worker = new Worker('worker2.js', { type: 'module' });
  worker.onmessage = onWorker;
  worker.onerror = e => { S.busy = false; S.error = 'Błąd obliczeń: ' + (e.message || 'nieznany'); renderRun(); };
  bind(); renderItem(); renderFoot();
  if (/^0\./.test(D.extras.version)) {
    $('#banner').hidden = false;
    $('#banner').innerHTML = `Dane modów pochodzą z plików gry w wersji <strong>${esc(D.extras.version)}</strong>, czyli sprzed patcha 1.0.0. Nowe bazy (miecze, sztylety, pułapki z 1.0) i zmienione mody pojawią się, gdy publiczne repozytorium danych (repoe-fork/poe2) zostanie zaktualizowane – wtedy uruchom <code>npm run update-data-poe2</code>. Zmiany z patch notes, które nie zależą od tych plików, są już uwzględnione.`;
  }
  fetch('/api/version').then(r => r.json()).then(v => { if (v.commit) $('#foot').insertAdjacentHTML('afterbegin', `Wersja aplikacji: ${esc(v.commit)} z ${esc(v.date)}.<br>`); }).catch(() => {});
  await loadLeagues();
}

async function loadLeagues() {
  const sel = $('#league');
  try {
    const leagues = await fetch('/api/leagues2').then(r => r.json());
    if (!Array.isArray(leagues) || !leagues.length) throw new Error(leagues.error || 'zła odpowiedź');
    if (!leagues.some(l => l.id === S.league)) S.league = leagues[0].id;
    sel.innerHTML = leagues.map(l => `<option value="${esc(l.id)}"${l.id === S.league ? ' selected' : ''}>${esc(l.name)}</option>`).join('');
    await loadPrices();
  } catch (e) {
    sel.innerHTML = '<option>brak lig</option>';
    $('#pstat').innerHTML = '<span class="warn">Brak cen – serwer nie połączył się z poe.ninja</span>'; $('#pstat').title = String(e.message || e);
  }
}
async function loadPrices() {
  $('#pstat').textContent = 'Pobieram ceny…';
  try {
    const d = await fetch('/api/prices2?league=' + encodeURIComponent(S.league)).then(r => r.json());
    if (d.error) throw new Error(d.error);
    P = d;
    const n = Object.keys(P.ex).length;
    const t = P.fetchedAt ? new Date(P.fetchedAt).toLocaleTimeString('pl', { hour: '2-digit', minute: '2-digit' }) : '';
    $('#pstat').innerHTML = n > 1 ? `Ceny z poe.ninja · ${t}${P.errors.length ? ' <span class="warn">(nieaktualne)</span>' : ''}` : '<span class="warn">Brak cen</span>';
    $('#pstat').title = P.errors.join('\n');
  } catch (e) { $('#pstat').innerHTML = '<span class="warn">Brak cen</span>'; $('#pstat').title = String(e.message || e); }
  if (S.results) renderRes();
}

// ---------- 1. przedmiot ----------
function renderItem() {
  const el = $('#item');
  if (S.baseId) {
    el.innerHTML = `<button class="back" data-act="change">‹ Wróć do wyboru przedmiotu</button><div id="pcard"></div>
      ${(base().sk || []).length > 1 ? `<div style="margin-top:14px"><div class="dim small">Skill na Twoim amulecie (tylko do podglądu – nie wpływa na craft)</div>
      <div class="chips" style="margin-bottom:0">${base().sk.map(x => `<button class="chip" data-skill="${esc(x)}" aria-pressed="${S.skill === x}">${skImg(base(), x)}${esc(x)}</button>`).join('')}</div></div>` : ''}
      ${runesFor(base().c).length ? `<div style="margin-top:14px"><div class="dim small">Runy zmieniające pulę modów (Aldur's Legacy) – zaznacz te, które włożysz w gniazdo</div>
      <div class="chips" style="margin-bottom:0">${runesFor(base().c).map(r => `<button class="chip" data-rune="${esc(r.n)}" aria-pressed="${S.runes.includes(r.n)}" title="${esc(r.text)}">${esc(r.n)} · ${esc(r.text)}</button>`).join('')}</div></div>` : ''}
      ${hasQuality() ? `<div class="row" style="margin-top:14px"><label class="dim small">Catalyst <select id="cat"><option value="">brak</option>${catalysts().map(c => `<option${S.catal === c.n ? ' selected' : ''}>${esc(c.n)}</option>`).join('')}</select></label>
      <label class="dim small">Jakość % <input type="number" id="qual" min="0" max="${maxQuality()}" value="${Math.min(S.qual, maxQuality())}" style="width:72px"></label>
      <span class="dim small grow">Maks. ${maxQuality()}% na tym przedmiocie. Catalyst mnoży wartości modów ze swoim tagiem, wynik jest obcinany w dół (np. +3 poziomy daje +4 dopiero od 34% jakości).</span></div>` : ''}`;
    renderCard();
    return;
  }
  el.innerHTML = `<div class="seg">${CATS.map((c, i) => `<button data-cat="${i}" aria-pressed="${i === S.cat}">${c[0]}</button>`).join('')}</div>
    <div class="chips">${CATS[S.cat][1].map(c => `<button class="chip" data-cls="${esc(c)}" aria-pressed="${c === S.cls}">${esc(clsName(c))}</button>`).join('')}</div>
    <input type="search" id="bq" placeholder="Szukaj bazy po nazwie (we wszystkich kategoriach)" value="${esc(S.bq)}">
    <div class="bases" id="bases"></div>`;
  renderBases();
}
// ---------- jakość z catalystów (pierścienie i amulety) ----------
// Reguła (poe2wiki.net/wiki/Quality): wartość moda × (1 + jakość), wynik obcinany w dół. Catalyst działa na mody z jego tagiem.
const CAT_TAGS = { Attack: 'attack', Attribute: 'attribute', Caster: 'caster', Chaos: 'chaos', Cold: 'cold', Fire: 'fire', Life: 'life', Lightning: 'lightning', Mana: 'mana', Minion: 'minion', Physical: 'physical', Speed: 'speed', Armour: 'defences' };
const catalysts = () => D.extras.currency.filter(x => x.cat === 'Catalysty (biżuteria)').map(x => ({ n: x.n, tag: CAT_TAGS[Object.keys(CAT_TAGS).find(k => x.desc.includes('enhances ' + k))] })).filter(x => x.tag);
const hasQuality = () => ctx && (base().c === 'Ring' || base().c === 'Amulet' || base().im.some(x => /Catalysts can be applied/i.test(x)));
const catsFor = m => catalysts().filter(c => m.tg.includes(c.tag)).map(c => c.n);
const catNote = m => { const c = catsFor(m); return c.length ? `Catalyst: ${c.join(' albo ')}.` : 'Żaden catalyst nie podbija tego moda (mod nie ma w plikach gry pasującego tagu).'; };
function maxQuality() {
  let q = 20;
  for (const x of base().im) { const m = x.match(/\+(\d+)% to Maximum Quality/); if (m) q += +m[1]; }
  if (S.targets.some(t => famOf(t).members.some(m => m.id === 'EssenceBreach'))) q += 20; // Essence of the Breach
  return Math.min(50, q); // twardy limit od 1.0.0
}
function scaleText(m, q) {
  const vals = new Set(m.st.flatMap(s => [Math.abs(s[1]), Math.abs(s[2])]).filter(Boolean).map(String));
  return m.x.replace(/\d+(?:\.\d+)?/g, n => {
    if (!vals.has(String(+n))) return n;
    const dec = (n.split('.')[1] || '').length, f = 10 ** dec;
    return (Math.floor(+n * (1 + q / 100) * f + 1e-9) / f).toFixed(dec);
  });
}
const skImg = (b, name) => { const i = (b.ski || [])[(b.sk || []).indexOf(name)]; return i ? img({ i }) : ''; };
// runy zmieniające pulę modów (Aldur's Legacy)
const runesFor = c => { const cats = augCats(c); return poolRunes(D).filter(r => cats.includes(r.cat)); };
const activeRunes = () => (S.baseId ? runesFor(base().c).filter(r => S.runes.includes(r.n)) : []);
const runeExtra = () => { const a = activeRunes(); return { tags: a.filter(r => r.tag).map(r => r.tag), dP: a.reduce((s, r) => s + (r.dP || 0), 0), dS: a.reduce((s, r) => s + (r.dS || 0), 0) }; };
function toggleRune(n) {
  S.runes = S.runes.includes(n) ? S.runes.filter(x => x !== n) : [...S.runes, n];
  ctx = makeCtx(D, base(), runeExtra());
  S.targets = S.targets.filter(t => ctx.families.some(f => f.key === t.key)); // mody z wyłączonej puli znikają
  while (count(0) > ctx.lim.maxP) S.targets.splice(S.targets.findIndex(t => famOf(t).g === 0), 1);
  while (count(1) > ctx.lim.maxS) S.targets.splice(S.targets.findIndex(t => famOf(t).g === 1), 1);
  touch(); renderItem(); renderMods(); renderRef();
}
function renderCard() {
  const el = $('#pcard'); if (!el || !ctx) return;
  const b = base();
  const cat = hasQuality() && S.qual > 0 ? catalysts().find(c => c.n === S.catal) : null;
  const q = cat ? Math.min(S.qual, maxQuality()) : 0;
  const mods = S.targets.map(t => {
    const f = famOf(t), m = f.members[Math.min(t.minIdx, f.members.length - 1)].m;
    const boosted = cat && m.tg.includes(cat.tag);
    return { x: boosted ? scaleText(m, q) : m.x, g: f.g, kind: boosted ? 'cat' : f.kind === 'b' ? 'blood' : f.kind === 'd' ? 'des' : f.kind === 'e' ? 'ess' : '' };
  });
  const props = baseProps(b.p, 2); if (cat) props.push(['Quality', `+${q}% (${cat.n})`]);
  const sk = b.sk || [];
  // kilka skilli na bazie (np. Absent/Lament/Portent Amulet) = lista możliwych; pliki gry nie mówią, jak gra wybiera
  const chosen = sk.length === 1 ? sk[0] : S.skill;
  const skill = chosen ? { name: chosen, img: skImg(b, chosen) } : null;
  const notes = sk.length > 1 && !chosen ? [`Grants Skill: jeden z ${sk.length} (wybierz poniżej)`] : [];
  for (const r of activeRunes()) notes.push(`${r.n}: ${r.text}`);
  if (ctx.lim.maxP !== 3 || ctx.lim.maxS !== 3) notes.push(`Mieści ${ctx.lim.maxP} prefiksy i ${ctx.lim.maxS} sufiksy`);
  el.innerHTML = itemCard({ name: b.n, cls: clsName(b.c), img: img(b), props, req: b.r, ilvl: S.targets.length ? ilvlInfo(ctx, S.targets).min : null, notes, skill, implicits: b.im, mods, lim: ctx.lim });
}
function renderBases() {
  const q = S.bq.trim().toLowerCase();
  const list = q ? D.bases.filter(b => b.n.toLowerCase().includes(q)).slice(0, 120) : D.bases.filter(b => b.c === S.cls);
  $('#bases').innerHTML = list.map(b => `<button class="base" data-base="${esc(b.id)}">${img(b)}<span>${esc(b.n)}<small>${q ? esc(clsName(b.c)) + ' · ' : ''}od poz. ${b.d}</small></span></button>`).join('') || '<div class="empty">Brak baz o takiej nazwie.</div>';
}
function setBase(id, push = true) {
  S.baseId = id; S.targets = []; S.q = ''; S.skill = null; S.catal = ''; S.qual = 20; S.runes = [];
  ctx = id ? makeCtx(D, base()) : null;
  touch();
  $('#sec-mods').hidden = !ctx; $('#sec-ref').hidden = !ctx;
  if (ctx) { renderMods(); renderRef(); }
  renderItem();
  if (push) { try { history.pushState({ base: id }, '', id ? '#przedmiot' : location.pathname); } catch {} }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
function goHome() { if (!S.baseId) return; if (history.state?.base) history.back(); else setBase(null, false); }
function touch() {
  S.results = null; S.snap = null; S.sel = null; S.ilvl = null; S.error = null;
  $('#sec-res').hidden = true; $('#sec-run').hidden = !ctx;
  if (ctx) renderRun();
}

// ---------- 2. mody ----------
const SYN = { lvl: 'level', lv: 'level', res: 'resistance', resist: 'resistance', ms: 'movement speed', as: 'attack speed', crit: 'critical', es: 'energy shield', dmg: 'damage', phys: 'physical', ele: 'elemental' };
const stem = w => w.replace(/(ed|es|s)$/, '');
const modQuery = q => q.toLowerCase().replace(/[#+%]/g, ' ').split(/\s+/).filter(Boolean).map(w => SYN[w] || w);
const modMatch = (hay, words) => words.every(w => hay.includes(w) || (w.length > 3 && hay.includes(stem(w))));
const famOf = t => ctx.families.find(f => f.key === t.key);
const count = g => S.targets.filter(t => famOf(t).g === g).length;
const boneLabel = f => (f.breach ? 'Altered Collarbone' : ctx.bone);

function badges(f) {
  if (f.kind === 'b') return '<span class="tag blood">Bloodforged</span>';
  if (f.kind === 'd') return `<span class="tag des">Desecrated</span>${f.lich ? `<span class="tag lich">${f.lich}</span>` : ''}${f.breach ? '<span class="tag lich">Breach</span>' : ''}`;
  if (f.kind === 'e') return `<span class="tag ess">tylko ${f.ess.some(e => /Alloy/.test(e.n)) ? 'alloy' : 'esencja'}</span>`;
  return (f.pool ? `<span class="tag lich">${esc(f.pool[0].toUpperCase() + f.pool.slice(1))}</span>` : '') + (f.ess.length ? '<span class="tag">esencja</span>' : '');
}
function renderMods() {
  $('#mods').innerHTML = `<div id="selbox"></div>
    <input type="search" id="mq" placeholder="Szukaj moda, np. life, attack speed, crit, spirit, level of all" value="${esc(S.q)}">
    <div class="cols"><div><h3>Prefiksy <span class="dim" id="cp"></span></h3><div class="list" id="lp"></div></div>
    <div><h3>Sufiksy <span class="dim" id="cs"></span></h3><div class="list" id="ls"></div></div></div>`;
  renderSelected(); renderLists();
}
function renderLists() {
  const q = modQuery(S.q);
  const { maxP, maxS } = ctx.lim;
  const full = [count(0) >= maxP, count(1) >= maxS];
  const hasDes = S.targets.some(t => famOf(t).kind === 'd'), hasBlood = S.targets.some(t => famOf(t).kind === 'b');
  $('#cp').textContent = `${count(0)}/${maxP}`; $('#cs').textContent = `${count(1)}/${maxS}`;
  const html = [[], []];
  for (const f of ctx.families) {
    const hay = f.hay || (f.hay = f.members.map(x => x.m.x).concat(f.tags, f.kind === 'd' ? ['desecrated', f.lich || ''] : f.kind === 'b' ? ['bloodforged', 'bloodmark'] : f.pool ? [f.pool] : [], f.ess.map(e => e.n)).join(' ').toLowerCase());
    if (!modMatch(hay, q)) continue;
    const ls = f.members.map(m => m.m.l), n = f.members.length;
    const taken = S.targets.some(t => t.key === f.key);
    const blocked = ((f.kind === 'd' && hasDes) || (f.kind === 'b' && hasBlood)) && !taken;
    const sub = f.kind === 'b' ? `Bloodmark: ${bloodVial(base().c)} · 1 z ${ctx.bf.length} możliwych${blocked ? ' · przedmiot mieści jeden Bloodmark' : ''}`
      : f.kind === 'd' ? `kość: ${boneLabel(f)} · poziom moda ${ls[0]}${blocked ? ' · przedmiot mieści jeden mod Desecrated' : ''}`
      : f.kind === 'e' ? f.ess.map(e => e.n).filter((x, i, a) => a.indexOf(x) === i).join(', ')
      : n > 1 ? `${n} tierów · poziom moda ${Math.min(...ls)}–${Math.max(...ls)}` : `poziom moda ${ls[0]}`;
    html[f.g].push(`<button data-add="${esc(f.key)}" ${taken || full[f.g] || blocked ? 'disabled' : ''}>${esc(one(f.text))}${badges(f)}<span class="sub">${esc(sub)}</span></button>`);
  }
  $('#lp').innerHTML = html[0].join('') || '<div class="empty" style="padding:14px">Brak pasujących prefiksów.</div>';
  $('#ls').innerHTML = html[1].join('') || '<div class="empty" style="padding:14px">Brak pasujących sufiksów.</div>';
}
function howText(f, t) {
  const T = resolveTargets(ctx, [t])[0];
  if (T.type === 'b') return `Mod Bloodforged (liga Conquerors): ${bloodVial(base().c)} w miejsce sufiksu, potem przekucie na Forgemaster's Bench. Losowy 1 z ${ctx.bf.length}, zostaje na stałe.`;
  if (T.type === 'd') return `Mod Desecrated: kość ${boneLabel(f)}, odkrywany w Well of Souls${f.lich ? ` (lich: ${f.lich})` : ''}.`;
  if (T.type === 's') return `Nie losuje się walutą – dodaje go ${T.swap.map(e => e.n).join(' albo ')} (usuwa losowy mod i dodaje ten).`;
  if (T.type === 'u') return `Nie losuje się walutą – daje go tylko ${T.up.map(e => e.n).join(' albo ')} przy zamianie Magic w Rare.`;
  const up = [...new Set(T.up.map(e => e.n))];
  return 'Losowy (Exalted / Chaos Orb)' + (up.length ? `; gwarantowany z: ${up.join(', ')}.` : '.');
}
function renderSelected() {
  $('#selbox').innerHTML = S.targets.length ? S.targets.map((t, i) => {
    const f = famOf(t);
    const opts = f.members.map((m, k) => `<option value="${k}"${k === t.minIdx ? ' selected' : ''}>${k ? 'ten lub lepszy' : 'tylko najlepszy'} · ${esc(one(m.m.x))} · poziom moda ${m.m.l}${m.src === 'e' ? ' · tylko z esencji' : ''}</option>`).join('');
    return `<div class="sel"><div class="row"><span class="mod grow">${esc(one(f.members[t.minIdx].m.x))}</span>${badges(f)}
      <span class="tag">${f.g ? 'sufiks' : 'prefiks'}</span><button data-rm="${i}">Usuń</button></div>
      ${f.members.length > 1 ? `<select data-tier="${i}" aria-label="Minimalny tier">${opts}</select>` : ''}
      <div class="how">${esc(howText(f, t))}${hasQuality() ? ' ' + esc(catNote(f.members[Math.min(t.minIdx, f.members.length - 1)].m)) : ''}</div></div>`;
  }).join('') : '<div class="empty" style="padding-top:0">Wybierz z list poniżej mody, które przedmiot ma mieć. Na listach są też mody Desecrated (z kości) i mody dostępne tylko z esencji albo alloyów.</div>';
}

// ---------- 3. item level + start ----------
function renderRun() {
  const el = $('#run');
  if (!S.targets.length) { el.innerHTML = '<div class="dim">Najpierw wybierz przynajmniej jeden mod.</div>'; return; }
  const { min, rec } = ilvlInfo(ctx, S.targets);
  const cur = Math.max(min, S.ilvl ?? rec);
  el.innerHTML = `<div class="row"><div class="grow">
      <div>Baza musi mieć <strong>item level co najmniej ${min}</strong>.</div>
      <div class="dim small">${rec > min ? `Polecany: ${rec} – dopiero wtedy mogą wypaść wszystkie tiery, które akceptujesz.` : 'To wystarcza na wszystkie tiery, które akceptujesz.'}</div></div>
      <label class="dim small">Licz dla ilvl <input type="number" id="ilvl" min="${min}" max="100" value="${cur}" style="width:76px"></label>
      <button class="btn" id="go" ${S.busy ? 'disabled' : ''}>Policz</button></div>
      ${S.busy ? `<div class="prog" style="margin-top:12px"><span class="spin"></span><span>${esc(S.prog || 'Liczę…')}</span></div>` : ''}
      ${S.error ? `<div class="warn" style="margin-top:12px">${esc(S.error)}</div>` : ''}`;
}
function run() {
  const { min, rec } = ilvlInfo(ctx, S.targets);
  const ilvl = Math.min(100, Math.max(min, S.ilvl ?? rec));
  S.busy = true; S.prog = ''; S.error = null; S.job++;
  S.snap = { job: S.job, ilvl, min, targets: S.targets.map(t => ({ ...t })) };
  worker.postMessage({ job: S.job, baseId: S.baseId, ilvl, targets: S.snap.targets, P: { ex: P.ex, names: P.names }, overrides: S.overrides, extra: runeExtra() });
  S.snap.runes = activeRunes();
  renderRun();
}
function onWorker(e) {
  const m = e.data;
  if (m.job !== S.job) return;
  if (m.prog) { S.prog = m.prog; const p = $('.prog span:last-child'); if (p) p.textContent = m.prog; return; }
  S.busy = false;
  if (m.error) { S.error = 'Błąd obliczeń: ' + m.error; renderRun(); return; }
  S.results = m.res; S.sel = null;
  renderRun(); renderRes();
  $('#sec-res').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ---------- 4. wyniki ----------
function costOf(r, price) {
  let total = 0, missing = 0;
  for (const [n, q] of r.mats) { const p = price(n); if (p == null) missing++; else total += p * q; }
  return { total, missing };
}
function renderRes() {
  $('#sec-res').hidden = false;
  const price = makePrice(P, S.overrides);
  const ok = S.results.filter(r => r.feasible).map(r => ({ r, ...costOf(r, price) })).sort((a, b) => a.total - b.total || a.r.uses - b.r.uses);
  const off = S.results.filter(r => !r.feasible);
  if (!S.sel || !ok.some(x => x.r.id === S.sel)) S.sel = ok[0]?.r.id || null;
  const div = P.divine;
  const card = (x, i) => {
    const r = x.r;
    return `<button class="method" data-sel="${r.id}" aria-pressed="${S.sel === r.id}">
      <span class="name">${esc(r.label)}${i === 0 && ok.length > 1 ? '<span class="best">najtaniej</span>' : ''}</span>
      <span class="cost">${fmt(x.total)} ex<small>${div && x.total >= div / 2 ? `≈ ${fmt(x.total / div)} div` : 'średni koszt'}${x.missing ? ` · bez ${x.missing} cen` : ''}</small></span>
      <span class="meta">Średnio ${fmt(r.uses)} użyć walut i omenów${r.okRate < 1 ? ` · ${Math.round(r.okRate * 100)}% prób kończy się sukcesem` : ''}${r.plan.up ? ` · start: ${esc(r.plan.up.ess)}` : ''}</span></button>`;
  };
  let html = ok.map(card).join('');
  if (!ok.length) html += '<div class="card warn">Żadna metoda nie pozwala zrobić tego przedmiotu – powód poniżej.</div>';
  html += off.map(r => `<div class="method off"><span class="name">${esc(r.label || 'Craft')}</span><span class="cost"><small>niedostępne</small></span><span class="meta">${esc(r.reason)}</span></div>`).join('');
  const cur = ok.find(x => x.r.id === S.sel);
  if (cur) html += detail(cur, price);
  $('#res').innerHTML = html;
}
function detail(x, price) {
  const r = x.r, b = base();
  const where = n => (n === EXTRA_BASE ? 'drop albo trade – wpisz cenę bazy' : S.overrides[n] != null ? 'cena wpisana ręcznie' : priceId(P, n) ? 'Currency Exchange' : '<span class="warn">brak ceny – wpisz własną</span>');
  const rows = r.mats.map(([n, q]) => {
    const p = price(n);
    return `<tr><td>${esc(n)}</td><td class="r">${fmt(q)}</td><td class="r"><input type="number" min="0" step="any" data-price="${esc(n)}" value="${p ?? ''}" placeholder="—" aria-label="Cena ${esc(n)}"></td>
      <td class="r">${p == null ? '—' : fmt(p * q) + ' ex'}</td><td class="dim">${where(n)}</td></tr>`;
  }).join('');
  const T = resolveTargets(ctx, S.snap.targets, S.snap.ilvl);
  const steps = buildSteps(r, { ctx, base: b, ilvl: S.snap.ilvl, minIlvl: S.snap.min, T, runes: S.snap.runes });
  return `<h2>Lista zakupów</h2><div class="card"><table>
    <tr><th>Przedmiot</th><th class="r">Średnio szt.</th><th class="r">Cena / szt. (Exalted)</th><th class="r">Razem</th><th>Skąd</th></tr>
    <tr><td>${esc(b.n)} <span class="dim">(biała, ilvl ${S.snap.ilvl}+)</span></td><td class="r">1</td><td class="r">—</td><td class="r">—</td><td class="dim">drop albo trade</td></tr>
    ${rows}
    <tr><td><strong>Razem</strong></td><td></td><td></td><td class="r"><strong>${fmt(x.total)} ex</strong></td><td class="dim">${P.divine ? `1 Divine = ${fmt(P.divine)} ex` : ''}</td></tr></table>
    <p class="dim small" style="margin:12px 0 0">Ilości to średnie z ${r.runs} symulacji – realnie możesz zużyć wyraźnie mniej albo więcej (połowa prób mieści się w ${fmt(r.med)} ex, 9 na 10 w ${fmt(r.p90)} ex). Szanse zakładają równe wagi modów, bo gra nie udostępnia prawdziwych. Ceny możesz poprawić ręcznie, a po zmianie kliknij „Policz” ponownie.</p></div>
    ${regexCard(T)}
    <h2>Krok po kroku</h2><ol class="steps">${steps.map(s => `<li><h3>${esc(s.title)}</h3>${s.html}</li>`).join('')}</ol>`;
}
function regexCard(T) {
  const rows = T.map(t => ({ t, rx: modRegex(t) })).filter(x => x.rx);
  if (!rows.length) return '';
  const line = (label, re, note = '') => `<div class="rx"><div class="grow"><div class="dim small">${label}${note}</div><code>${esc(re)}</code></div><button data-copy="${esc(re)}">Kopiuj</button></div>`;
  const all = rows.map(x => x.rx.re).join(' ');
  return `<h2>Regex do wyszukiwarki</h2><div class="card">
    ${rows.length > 1 ? line(`Wszystkie mody naraz · ${all.length} znaków`, all) : ''}
    ${rows.map(x => line(esc(one(x.t.acc[x.t.acc.length - 1].m.x)) + (x.t.acc.length > 1 ? ' lub lepszy' : ''), x.rx.re, x.rx.exact ? '' : ' <span class="warn">· bez sprawdzania wartości</span>')).join('')}
    <p class="dim small" style="margin:12px 0 0">Wklej w wyszukiwarkę skrzynki w grze: przedmiot podświetli się, gdy ma dany mod. Jeśli wersja „wszystkie naraz” się utnie, wklejaj regexy pojedynczo.</p></div>`;
}

// ---------- 5. wszystkie opcje craftu ----------
const firstMatch = (list, tags) => { for (const [tag, w] of list) if (tags.has(tag)) return w; return 0; };
function augCats(c) {
  const n = ['All'];
  if (ARMOUR.includes(c)) n.unshift(c, 'Armour');
  if (c === 'Buckler' || c === 'Targe') n.unshift('Buckler or Targe');
  if (c === 'TowerShield' || c === 'CrestShield') n.unshift('Non-parrying Shields');
  if (['TowerShield', 'CrestShield', 'Targe'].includes(c)) n.unshift('Shield');
  if (c === 'One Hand Sword' || c === 'Two Hand Sword') n.unshift('Sword');
  if (c === 'TrapTool') n.unshift('Trap');
  const extra = { Bow: ['Crossbow Bow or Spear'], Crossbow: ['Crossbow Bow or Spear'], Spear: ['Crossbow Bow or Spear', 'Quarterstaff or Spear'], Warstaff: ['Quarterstaff', 'Quarterstaff or Spear', 'One Hand Mace or Quarterstaff'],
    'One Hand Mace': ['One Hand Mace or Quarterstaff', 'Maces or Talisman'], 'Two Hand Mace': ['Maces or Talisman'], Talisman: ['Maces or Talisman'] };
  if (MARTIAL.includes(c)) n.unshift(c, ...(extra[c] || []), 'Martial Weapon', 'Martial Weapon Wand or Staff', 'Martial Or Caster Weapon');
  if (c === 'Wand' || c === 'Staff') n.unshift(c, 'Wand or Staff', 'Caster Weapon', 'Martial Weapon Wand or Staff', 'Martial Or Caster Weapon');
  if (c === 'Sceptre') n.unshift('Sceptre');
  return n;
}
const CAT_TAG = { Attack: 'attack', Attribute: 'attribute', Caster: 'caster', Chaos: 'chaos', Cold: 'cold', Fire: 'fire', Life: 'life', Lightning: 'lightning', Mana: 'mana', Minion: 'minion', Physical: 'physical', Speed: 'speed', Armour: 'defences' };
function renderRef() {
  const b = base(), c = b.c, cur = D.extras.currency;
  const jewellery = c === 'Ring' || c === 'Amulet', jewel = c === 'Jewel';
  const socketable = MARTIAL.includes(c) || ARMOUR.includes(c) || c === 'Wand' || c === 'Staff';
  const sec = (title, sub, body, open = false) => `<details class="ref"${open ? ' open' : ''}><summary>${esc(title)} <span class="dim">${sub}</span></summary><div>${body}</div></details>`;
  const tbl = rows => `<table>${rows.map(([a, x]) => `<tr><td class="nm">${a}</td><td>${x}</td></tr>`).join('')}</table>`;
  const minL = n => { const m = n.match(/^(Greater|Perfect) (Orb of Transmutation|Orb of Augmentation|Regal Orb|Exalted Orb|Chaos Orb)$/); if (!m) return ''; const k = { 'Orb of Transmutation': 'transmute', 'Orb of Augmentation': 'aug', 'Regal Orb': 'regal', 'Exalted Orb': 'exalt', 'Chaos Orb': 'chaos' }[m[2]]; return ` <span class="dim">· Minimum Modifier Level: ${RULES2.minLevel[m[1]][k]}</span>`; };
  const curRows = cat => cur.filter(x => x.cat === cat).map(x => [esc(x.n), esc(x.desc || '—') + minL(x.n)]);

  let h = '';
  // waluty
  let body = '';
  for (const cat of ['Podstawowe', 'Blokowanie i podgląd', 'Korupcja', 'Fluxy (odporności)']) body += `<h4>${cat}</h4>${tbl(curRows(cat))}`;
  body += `<p class="how">Fracturing Orb: od 1.0.0 wymaga co najmniej 4 modów, które da się zablokować; mody Desecrated nie mogą zostać zablokowane. Fluxy od 1.0.0 zamieniają jeden losowy mod odporności, nie wszystkie.</p>
`;
  body += `<h4>Świątynia Atziri (Vaal)</h4>${tbl(curRows('Świątynia Atziri (Vaal)'))}`;
  // liga
  {
    const kw = D.extras.keywords || {}, lc = cur.filter(x => x.cat === 'Liga Conquerors: Forgemark i Bloodmark');
    const mine = new Set([...forgeIron(c), bloodVial(c), ...(c === 'Amulet' ? ['Bloodvial of Sevira'] : [])]);
    let l = `<p class="how">Waluty ze skarbców zamków. Pogrubione pasują do tej klasy przedmiotu. Opisy i definicje pochodzą z plików gry.</p>` + tbl(lc.map(x => [mine.has(x.n) ? `<strong>${esc(x.n)}</strong>` : esc(x.n), esc(x.desc || '—')]));
    l += '<h4>Definicje z gry</h4>' + tbl(Object.values(kw).map(k => [esc(k.term), esc(k.def).replace(/\n+/g, '<br>')]));
    const bfs = ctx.families.filter(f => f.kind === 'b');
    l += `<h4>Mody Bloodforged na tej bazie (${bfs.length})</h4>` + (bfs.length ? tbl(bfs.map(f => ['sufiks', `<span class="mod">${esc(one(f.text))}</span>`])) : '<div class="dim">Brak modów Bloodforged dla tej klasy.</div>');
    l += '<p class="how">Aplikacja układa ścieżkę z Bloodmarkiem (wybierz mod Bloodforged z listy sufiksów). Forgemark jest opisany, ale nie liczony: pliki gry nie mówią, czy nowy mod trafia na tę samą stronę co zastąpiony, ani ile kosztuje przekucie. Upgrading Forgemark działa tylko do item level 35.</p>';
    h += sec('Liga Conquerors of Wraeclast: Forgemark i Bloodmark', `${lc.length} walut · ${bfs.length} modów Bloodforged`, l, true);
  }
  h += sec('Waluty', `${cur.filter(x => ['Podstawowe', 'Blokowanie i podgląd', 'Korupcja', 'Fluxy (odporności)'].includes(x.cat)).length} pozycji z opisami z gry`, body);
  // omeny
  h += sec('Omeny', `${cur.filter(x => x.cat === 'Omeny').length} omenów craftingowych`, tbl(curRows('Omeny')) + '<p class="how">W symulacji używane są: Sinistral/Dextral Exaltation, Whittling, Sinistral/Dextral Erasure, Crystallisation, Annulment, Necromancy, omeny lichów, Abyssal Echoes i Light. Pozostałe (Greater Exaltation, Homogenising, Catalysing, Sanctification, Putrefaction, Corruption, Recombination, Alchemy, Coronation) są opisane, ale aplikacja nie układa z nich ścieżki.</p>');
  // esencje
  const er = ctx.ess.map(e => [esc(e.n), `${e.kind === 'up' ? '<span class="tag">Magic → Rare</span>' : '<span class="tag ess">zamiana moda na Rare</span>'} ${[...new Set(e.ids.map(id => one(D.mods[id].x)))].map(x => `<span class="mod">${esc(x)}</span>`).join(' <span class="dim">albo</span> ')}${e.note ? `<div class="how">${esc(e.note)}</div>` : ''}`]);
  h += sec('Esencje i alloye dla tej klasy', `${er.length} pasujących`, er.length ? tbl(er) + '<p class="how">Przypisanie esencji do modów pochodzi z poe2db (stan 0.5) z poprawkami z patch notes 1.0.0 – pliki gry go nie zawierają.</p>' : '<div class="dim">Żadna esencja nie działa na tę klasę przedmiotu.</div>');
  // desecrated
  const des = ctx.families.filter(f => f.kind === 'd');
  if (des.length) {
    let d = '';
    for (const [label, pred] of [['Ulaman', f => f.lich === 'Ulaman'], ['Amanamu', f => f.lich === 'Amanamu'], ['Kurgal', f => f.lich === 'Kurgal'], ['Bez licha', f => !f.lich && !f.breach], ['Altered Collarbone (Breach)', f => f.breach]]) {
      const fs = des.filter(pred); if (!fs.length) continue;
      d += `<h4>${label}</h4>${tbl(fs.map(f => [f.g ? 'sufiks' : 'prefiks', `<span class="mod">${esc(one(f.text))}</span> <span class="dim">· poziom moda ${f.members[0].m.l}</span>`]))}`;
    }
    d += `<h4>Kości</h4>${tbl(cur.filter(x => x.cat === 'Kości (Desecration)' && (x.n.includes(ctx.bone) || (x.n === 'Altered Collarbone' && ctx.bone === 'Collarbone'))).map(x => [esc(x.n), esc(x.desc) + (/^Gnawed/.test(x.n) ? ` <span class="dim">· Maximum Item Level: ${RULES2.gnawedMaxIlvl}</span>` : /^Ancient/.test(x.n) ? ` <span class="dim">· Minimum Modifier Level: ${RULES2.ancientMinLevel}</span>` : '')]))}`;
    h += sec('Abyss: mody Desecrated', `${des.length} modów · kość: ${ctx.bone}`, d);
  }
  // augmenty
  if (socketable) {
    const names = augCats(c);
    const rows = D.extras.augments.map(a => { const k = names.find(n => a.cats[n]); return k ? [a, a.cats[k]] : null; }).filter(Boolean)
      .map(([a, v]) => [`${esc(a.n)}<div class="how">${esc(a.type)} · poz. ${a.l}${a.lim ? ' · limit: ' + esc(a.lim) : ''}</div>`, v.x.map(x => `<span class="mod">${esc(one(x))}</span>`).join('<br>') + (v.b.length ? `<div class="how">Bonded: ${v.b.map(x => esc(one(x))).join(' / ')}</div>` : '')]);
    h += sec('Gniazda i augmenty', `${rows.length} run, soul core'ów i idoli`, `<p class="how">${esc(cur.find(x => x.n === "Artificer's Orb")?.desc || '')}. Augment wkłada się do gniazda na stałe; efekt zależy od rodzaju przedmiotu – poniżej efekty dla tej klasy.</p>${tbl(rows)}`);
  }
  // jakość
  let q = '';
  const qn = MARTIAL.includes(c) ? "Blacksmith's Whetstone" : ARMOUR.includes(c) ? "Armourer's Scrap" : CASTER.includes(c) ? "Arcanist's Etcher" : null;
  if (qn) q += tbl([[esc(qn), esc(cur.find(x => x.n === qn)?.desc || '')]]);
  if (jewellery || jewel) {
    const cat = jewel ? 'Catalysty (jewele)' : 'Catalysty (biżuteria)';
    const mods = S.targets.map(t => { const f = famOf(t); return f.members[Math.min(t.minIdx, f.members.length - 1)].m; });
    q += tbl(cur.filter(x => x.cat === cat).map(x => {
      const key = Object.keys(CAT_TAG).find(k => x.desc.includes('enhances ' + k)); const tag = CAT_TAG[key];
      const hit = mods.filter(m => m.tg.includes(tag));
      return [esc(x.n), esc(x.desc) + (hit.length ? `<div class="how">Wzmacnia Twoje mody: ${hit.map(m => esc(one(m.x))).join(' · ')}</div>` : '')];
    }));
    if (!jewel) {
      const fams = ctx.families.filter(f => f.kind !== 'd' || true);
      q += '<h4>Które mody tej bazy podbija który catalyst</h4>' + tbl(catalysts().map(cc => [esc(cc.n), fams.filter(f => f.tags.includes(cc.tag)).map(f => `<span class="mod">${esc(one(f.text))}</span>`).join('<br>') || '<span class="dim">żaden mod tej bazy</span>']));
      const none = fams.filter(f => !catalysts().some(cc => f.tags.includes(cc.tag)));
      q += `<h4>Mody bez catalysta (${none.length})</h4><div class="how">${none.map(f => esc(one(f.text))).join(' · ')}</div>`;
    }
    q += '<p class="how">Essence of the Breach daje biżuterii +20% do maksymalnej jakości (od 1.0.0 jako mod Fractured). Omen of Catalysing Exaltation zużywa jakość z catalysta, żeby Exalted Orb chętniej dodał mod pasującego typu.</p>';
  }
  if (q) h += sec('Jakość' + (jewellery || jewel ? ' i catalysty' : ''), 'twardy limit jakości przedmiotu od 1.0.0: 50%', q);
  if (jewel) h += sec('Liquid Emotions', 'gwarantowane mody Crafted na jewelach', tbl(curRows('Liquid Emotions (jewele)')) + '<p class="how">Pliki gry nie mówią, który Liquid Emotion daje który mod, więc aplikacja ich nie liczy.</p>');
  // korupcja
  const cor = D.extras.corrupt.filter(x => firstMatch(x.sw, ctx.tags) > 0);
  h += sec('Korupcja (Vaal Orb)', `${cor.length} możliwych enchantów`, `<p class="how">Vaal Orb zmienia przedmiot nieprzewidywalnie i blokuje dalszy crafting. Jednym z wyników jest dodatkowy enchant z tej listy. Omen of Corruption gwarantuje, że coś się zmieni.</p>${tbl(cor.map(x => ['enchant', `<span class="mod">${esc(one(x.x))}</span>`]))}`);
  $('#ref').innerHTML = h;
}
function renderFoot() {
  $('#foot').innerHTML = `Dane modów: pliki gry PoE2, wersja ${esc(D.extras.version)} (repoe-fork). Ceny: poe.ninja, w Exalted Orb.<br>
    Gra nie udostępnia wag modów PoE2, więc szanse i koszty są liczone przy równych wagach – traktuj je jako orientacyjne.<br>
    Założenia spoza plików gry: Well of Souls pokazuje ${RULES2.revealOptions} opcje, przedmiot mieści jeden mod Desecrated, omen licha gwarantuje jedną z opcji, esencja atrybutów daje losowo jeden z trzech.<br>
    Jeszcze nieobsługiwane: flaszki i charmy, waystone'y i tablety, recombinator, Liquid Emotions, mody Crafted, Sanctification, Forgemark jako liczona metoda (Bloodmark jest liczony).`;
}

// ---------- aktualizacja z GitHuba ----------
let updReady = false;
async function onUpdate() {
  const btn = $('#upd');
  const say = (t, warn) => { btn.textContent = t; btn.classList.toggle('warn', !!warn); };
  btn.disabled = true;
  try {
    if (!updReady) {
      say('Sprawdzam…');
      const c = await fetch('/api/update/check').then(r => r.json());
      if (c.error) throw new Error(c.error);
      if (c.repo === false) { say('Ta kopia nie pochodzi z GitHuba (pobierz ją przez git clone)', true); btn.title = 'git clone https://github.com/hubert372/poe-craft'; return; }
      if (!c.behind) { say('Masz najnowszą wersję'); setTimeout(() => say('Sprawdź aktualizację'), 4000); return; }
      updReady = true; btn.title = c.changes.join('\n'); say(`Pobierz aktualizację (${c.behind})`);
    } else {
      say('Pobieram…');
      const u = await fetch('/api/update', { method: 'POST' }).then(r => r.json());
      if (u.error) throw new Error(u.error);
      say('Zaktualizowano, odświeżam…');
      for (let i = 0; i < 40; i++) { await new Promise(r => setTimeout(r, 700)); if (await fetch('/api/version').then(r => r.ok).catch(() => false)) break; }
      location.reload();
    }
  } catch (e) { say('Aktualizacja nieudana – najedź, by zobaczyć błąd', true); btn.title = String(e.message || e); updReady = false; }
  finally { btn.disabled = false; }
}

// ---------- zdarzenia ----------
function bind() {
  $('#upd').addEventListener('click', onUpdate);
  $('#home').addEventListener('click', goHome);
  window.addEventListener('popstate', e => setBase(e.state?.base || null, false));
  $('#league').addEventListener('change', e => { S.league = e.target.value; store.set('league2', S.league); loadPrices(); });
  $('#item').addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    const d = t.dataset;
    if (d.cat != null) { S.cat = +d.cat; S.cls = CATS[S.cat][1][0]; S.bq = ''; renderItem(); }
    else if (d.cls) { S.cls = d.cls; S.bq = ''; renderItem(); }
    else if (d.base) setBase(d.base);
    else if (d.rune) toggleRune(d.rune);
    else if (d.skill) { S.skill = S.skill === d.skill ? null : d.skill; renderItem(); }
    else if (d.act === 'change') goHome();
  });
  $('#item').addEventListener('input', e => { if (e.target.id === 'bq') { S.bq = e.target.value; renderBases(); } });
  $('#item').addEventListener('change', e => {
    if (e.target.id === 'cat') S.catal = e.target.value; else if (e.target.id === 'qual') S.qual = Math.max(0, Math.min(maxQuality(), +e.target.value || 0)); else return;
    renderCard();
  });
  $('#mods').addEventListener('input', e => { if (e.target.id === 'mq') { S.q = e.target.value; renderLists(); } });
  $('#mods').addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.add) { const f = ctx.families.find(x => x.key === t.dataset.add); S.targets.push({ key: f.key, minIdx: Math.max(0, Math.min(2, f.members.length - 1)) }); }
    else if (t.dataset.rm != null) S.targets.splice(+t.dataset.rm, 1);
    else return;
    renderSelected(); renderLists(); touch(); renderRef(); renderItem();
  });
  $('#mods').addEventListener('change', e => {
    if (e.target.dataset.tier == null) return;
    S.targets[+e.target.dataset.tier].minIdx = +e.target.value;
    renderSelected(); touch(); renderRef(); renderCard();
  });
  $('#run').addEventListener('click', e => { if (e.target.id === 'go' && !S.busy) run(); });
  $('#run').addEventListener('change', e => { if (e.target.id === 'ilvl') { S.ilvl = +e.target.value || null; S.results = null; $('#sec-res').hidden = true; } });
  $('#res').addEventListener('click', e => {
    const c = e.target.closest('[data-copy]');
    if (c) {
      const done = () => { c.textContent = 'Skopiowano'; setTimeout(() => { c.textContent = 'Kopiuj'; }, 1200); };
      (navigator.clipboard?.writeText(c.dataset.copy) || Promise.reject()).then(done, () => {
        const ta = Object.assign(document.createElement('textarea'), { value: c.dataset.copy });
        document.body.append(ta); ta.select(); try { document.execCommand('copy'); done(); } catch {} ta.remove();
      });
      return;
    }
    const t = e.target.closest('[data-sel]'); if (!t) return;
    S.sel = t.dataset.sel; renderRes();
  });
  $('#res').addEventListener('change', e => {
    const n = e.target.dataset.price; if (!n) return;
    if (e.target.value === '') delete S.overrides[n]; else S.overrides[n] = Math.max(0, +e.target.value);
    store.set('overrides2', S.overrides); renderRes();
  });
}
