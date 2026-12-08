import { makeCtx, ilvlInfo, resolveTargets, materials } from './engine.js';
import { makePrice, basePrice, priceId } from './prices.js';
import { buildSteps, fmtPct } from './guide.js';
import { modRegex } from './regex.js';
import { itemCard, baseProps } from './itemcard.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const icon = b => (b.i ? `https://web.poecdn.com/image/${b.i}.png` : '');
const img = (b, cls = '') => `<img class="${cls}" src="${icon(b)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">`;
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
const fmt = x => (x < 10 ? (Math.round(x * 10) / 10).toLocaleString('pl') : Math.round(x).toLocaleString('pl'));

const CATS = [
  ['Bronie', ['Claw', 'Dagger', 'Rune Dagger', 'Wand', 'Sceptre', 'One Hand Sword', 'Thrusting One Hand Sword', 'One Hand Axe', 'One Hand Mace', 'Bow', 'Staff', 'Warstaff', 'Two Hand Sword', 'Two Hand Axe', 'Two Hand Mace']],
  ['Pancerze', ['Body Armour', 'Helmet', 'Gloves', 'Boots', 'Shield']],
  ['Biżuteria', ['Amulet', 'Ring', 'Belt', 'Quiver']],
  ['Jewele i flaszki', null],
];
const METHOD = {
  chaos: () => 'Chaos Orb – losowanie całości',
  essence: r => 'Esencja – ' + (r.essence || 'gwarantowany mod'),
  fossil: r => 'Fossile' + (r.fossils ? ' – ' + r.fossils.map(f => f.n.replace(' Fossil', '')).join(' + ') : ''),
  alt: r => (r.canRare === false ? 'Orb of Alteration' : 'Alteration + Regal'),
  bench: () => 'Bez losowania – same crafty',
};

let D = null, ctx = null, worker = null;
let P = { ex: {}, src: {}, bases: {}, divine: null, errors: [], fetchedAt: null };
const S = {
  cat: 0, cls: 'Claw', baseId: null, inf: [], targets: [], ilvl: null, q: '', bq: '',
  results: null, snap: null, sel: null, busy: false, prog: '', job: 0, error: null,
  overrides: store.get('overrides', {}), league: store.get('league', null),
};
const base = () => D.bases.find(b => b.id === S.baseId);
const clsName = c => D.extras.classes[c]?.name || c;

// ---------- start ----------
init();
async function init() {
  const [bases, mods, extras] = await Promise.all(['bases', 'mods', 'extras'].map(n => fetch(`data/${n}.json`).then(r => r.json())));
  D = { bases, mods, extras };
  const known = new Set(CATS.flatMap(c => c[1] || []));
  CATS[3][1] = [...new Set(bases.map(b => b.c))].filter(c => !known.has(c));
  worker = new Worker('worker.js', { type: 'module' });
  worker.onmessage = onWorker;
  worker.onerror = e => { S.busy = false; S.error = 'Błąd obliczeń: ' + (e.message || 'nieznany'); renderRun(); };
  bind();
  renderItem();
  renderFoot();
  fetch('/api/version').then(r => r.json()).then(v => { if (v.commit) $('#foot').insertAdjacentHTML('afterbegin', `Wersja aplikacji: ${esc(v.commit)} z ${esc(v.date)}.<br>`); }).catch(() => {});
  await loadLeagues();
}

async function loadLeagues() {
  const sel = $('#league');
  try {
    const leagues = await fetch('/api/leagues').then(r => r.json());
    if (!Array.isArray(leagues)) throw new Error(leagues.error || 'zła odpowiedź');
    if (!leagues.some(l => l.id === S.league)) S.league = leagues[0].id;
    sel.innerHTML = leagues.map(l => `<option value="${esc(l.id)}"${l.id === S.league ? ' selected' : ''}>${esc(l.name)}</option>`).join('');
    await loadPrices();
  } catch (e) {
    sel.innerHTML = '<option>brak lig</option>';
    $('#pstat').innerHTML = '<span class="warn">Brak cen – serwer nie połączył się z poe.ninja</span>';
    $('#pstat').title = String(e.message || e);
  }
}
async function loadPrices() {
  $('#pstat').textContent = 'Pobieram ceny…';
  try {
    const d = await fetch('/api/prices?league=' + encodeURIComponent(S.league)).then(r => r.json());
    if (d.error) throw new Error(d.error);
    P = d;
    const n = Object.keys(P.ex).length;
    const t = P.fetchedAt ? new Date(P.fetchedAt).toLocaleTimeString('pl', { hour: '2-digit', minute: '2-digit' }) : '';
    $('#pstat').innerHTML = n > 1 ? `Ceny z poe.ninja · ${t}${P.errors.length ? ' <span class="warn">(nieaktualne)</span>' : ''}` : '<span class="warn">Brak cen</span>';
    $('#pstat').title = P.errors.join('\n');
  } catch (e) {
    $('#pstat').innerHTML = '<span class="warn">Brak cen</span>'; $('#pstat').title = String(e.message || e);
  }
  if (S.results) renderRes();
}

// ---------- 1. przedmiot ----------
function renderItem() {
  const el = $('#item');
  if (S.baseId) {
    const b = base(), inf = D.extras.classes[b.c]?.inf || {};
    const req = b.r ? [b.r[0] > 1 ? `poziom ${b.r[0]}` : '', b.r[1] ? `${b.r[1]} Str` : '', b.r[2] ? `${b.r[2]} Dex` : '', b.r[3] ? `${b.r[3]} Int` : ''].filter(Boolean).join(' · ') : '';
    el.innerHTML = `<button class="back" data-act="change">‹ Wróć do wyboru przedmiotu</button>
      <div id="pcard"></div>
      ${Object.keys(inf).length ? `<div style="margin-top:14px"><div class="dim small">Influence (opcjonalnie, max 2) – odblokowuje dodatkowe mody</div>
      <div class="chips" style="margin-bottom:0">${Object.keys(inf).map(i => `<button class="chip" data-inf="${i}" aria-pressed="${S.inf.includes(i)}">${i}</button>`).join('')}</div></div>` : ''}`;
    renderCard();
    return;
  }
  el.innerHTML = `<div class="seg">${CATS.map((c, i) => `<button data-cat="${i}" aria-pressed="${i === S.cat}">${c[0]}</button>`).join('')}</div>
    <div class="chips">${CATS[S.cat][1].map(c => `<button class="chip" data-cls="${esc(c)}" aria-pressed="${c === S.cls}">${esc(clsName(c))}</button>`).join('')}</div>
    <input type="search" id="bq" placeholder="Szukaj bazy po nazwie (we wszystkich kategoriach)" value="${esc(S.bq)}">
    <div class="bases" id="bases"></div>`;
  renderBases();
}
function renderBases() {
  const q = S.bq.trim().toLowerCase();
  const list = q ? D.bases.filter(b => b.n.toLowerCase().includes(q)).slice(0, 120) : D.bases.filter(b => b.c === S.cls);
  $('#bases').innerHTML = list.map(b => `<button class="base" data-base="${esc(b.id)}">${img(b)}<span>${esc(b.n)}<small>${q ? esc(clsName(b.c)) + ' · ' : ''}od poz. ${b.d}</small></span></button>`).join('') || '<div class="empty">Brak baz o takiej nazwie.</div>';
}
function setBase(id, push = true) {
  S.baseId = id; S.inf = []; S.targets = []; S.q = '';
  rebuild();
  renderItem();
  // wpis w historii: przycisk "wstecz" przeglądarki wraca do listy przedmiotów
  if (push) { try { history.pushState({ base: id }, '', id ? '#przedmiot' : location.pathname); } catch {} }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
function goHome() {
  if (!S.baseId) return;
  if (history.state?.base) history.back(); else setBase(null, false);
}
function rebuild() {
  ctx = S.baseId ? makeCtx(D, base(), S.inf) : null;
  if (ctx) S.targets = S.targets.filter(t => ctx.families.some(f => f.key === t.key));
  touch();
  $('#sec-mods').hidden = !ctx;
  if (ctx) renderMods();
}
// każda zmiana wyboru unieważnia poprzednie wyniki
function touch() {
  S.results = null; S.snap = null; S.sel = null; S.ilvl = null; S.error = null;
  $('#sec-res').hidden = true;
  $('#sec-run').hidden = !ctx;
  if (ctx) renderRun();
}

// ---------- 2. mody ----------
const count = g => S.targets.filter(t => ctx.families.find(f => f.key === t.key).g === g).length;
function renderMods() {
  $('#mods').innerHTML = `<div id="selbox"></div>
    <input type="search" id="mq" placeholder="Szukaj moda, np. life, lvl socketed gems, aspect spider, crit multi" value="${esc(S.q)}">
    <div class="cols"><div><h3>Prefiksy <span class="dim" id="cp"></span></h3><div class="list" id="lp"></div></div>
    <div><h3>Sufiksy <span class="dim" id="cs"></span></h3><div class="list" id="ls"></div></div></div>`;
  renderSelected(); renderLists();
}
function renderLists() {
  const q = modQuery(S.q);
  const { maxP, maxS } = ctx.lim;
  const full = [count(0) >= maxP, count(1) >= maxS];
  const kindOf = t => { const f = ctx.families.find(x => x.key === t.key); return (f.bench[t.benchIdx || 0] || f.bench[0])?.kind; };
  const kindsUsed = new Set(S.targets.filter(t => t.bench).map(kindOf));
  $('#cp').textContent = `${count(0)}/${maxP}`; $('#cs').textContent = `${count(1)}/${maxS}`;
  const html = [[], []];
  for (const f of ctx.families) {
    const hay = f.hay || (f.hay = [...f.members, ...f.bench].map(x => x.m.x).concat(f.tags).join(' ').toLowerCase());
    if (!modMatch(hay, q)) continue;
    const ls = f.members.map(m => m.m.l), n = f.members.length;
    const taken = S.targets.some(t => t.key === f.key);
    const badges = (f.inf ? `<span class="tag inf">${f.inf}</span>` : '') +
      (f.onlySrc === 'e' ? '<span class="tag ess">tylko esencja</span>' : f.onlySrc === 'f' ? `<span class="tag ess">tylko ${esc(f.members[0].fossil)}</span>` : '') +
      (f.onlySrc === 'b' ? '<span class="tag ess">tylko bench</span>' : f.onlySrc === 'c' ? '<span class="tag ess">beastcraft</span>' : f.bench.length ? '<span class="tag">bench</span>' : '');
    const blocked = !n && kindsUsed.has(f.bench[0].kind);
    const sub = !n ? (f.onlySrc === 'c' ? 'przepis w Menagerie · bez losowania' : `craft z Crafting Bencha · ilvl ${f.bench[0].m.l}`) + (blocked && !taken ? ' · na przedmiocie mieści się tylko jeden taki mod' : '') : n > 1 ? `${n} tiery · ilvl ${Math.min(...ls)}–${Math.max(...ls)}` : `ilvl ${ls[0]}`;
    html[f.g].push(`<button data-add="${esc(f.key)}" ${taken || full[f.g] || blocked ? 'disabled' : ''}>${esc(f.text)}${badges}
      <span class="sub">${sub}</span></button>`);
  }
  $('#lp').innerHTML = html[0].join('') || '<div class="empty" style="padding:14px">Brak pasujących prefiksów.</div>';
  $('#ls').innerHTML = html[1].join('') || '<div class="empty" style="padding:14px">Brak pasujących sufiksów.</div>';
}
function renderCard() {
  const el = $('#pcard'); if (!el || !ctx || !S.baseId) return;
  const b = base();
  const mods = S.targets.map(t => {
    const f = ctx.families.find(x => x.key === t.key), bo = f.bench[t.benchIdx || 0] || f.bench[0];
    const viaBench = (t.bench || !f.members.length) && bo;
    return { x: viaBench ? bo.m.x : f.members[Math.min(t.minIdx, f.members.length - 1)].m.x, g: f.g, kind: viaBench ? (bo.kind === 'beast' ? 'beast' : 'craft') : '' };
  });
  el.innerHTML = itemCard({ name: b.n, cls: clsName(b.c), img: img(b), props: baseProps(b.p, 1), req: b.r, ilvl: null, notes: S.inf.length ? ['Influence: ' + S.inf.join(', ')] : [], implicits: b.im || [], mods, lim: ctx.lim });
}
function renderSelected() {
  renderCard();
  const anyBench = S.targets.findIndex(t => t.bench && ctx.families.find(x => x.key === t.key).bench[0]?.kind === 'bench');
  $('#selbox').innerHTML = S.targets.length ? S.targets.map((t, i) => {
    const f = ctx.families.find(x => x.key === t.key);
    const opts = f.members.map((m, k) => `<option value="${k}"${k === t.minIdx ? ' selected' : ''}>${k ? `T${k + 1} lub lepszy` : 'tylko T1'} · ${esc(m.m.x)} · ilvl ${m.m.l}${m.src === 'e' ? ' · tylko z esencji' : m.src === 'f' ? ' · tylko z fossila' : ''}</option>`).join('');
    const bo = f.bench[t.benchIdx || 0] || f.bench[0];
    const bsel = t.bench && f.bench.length > 1 ? `<select data-btier="${i}" aria-label="Wersja craftu">${f.bench.map((x, k) => `<option value="${k}"${k === (t.benchIdx || 0) ? ' selected' : ''}>${esc(x.m.x)} · ${x.kind === 'beast' ? x.cost.map(c => esc(c[0])).join(' + ') : 'koszt ' + x.cost.map(c => c[1] + '× ' + esc(c[0])).join(', ') + ' · ilvl ' + x.m.l}</option>`).join('')}</select>` : '';
    return `<div class="sel"><div class="row"><span class="mod grow">${esc(t.bench ? bo.m.x : f.members[t.minIdx].m.x)}</span>
      <span class="tag">${f.g ? 'sufiks' : 'prefiks'}</span><button data-rm="${i}">Usuń</button></div>
      ${t.bench ? bsel : `<select data-tier="${i}" aria-label="Minimalny tier">${opts}</select>`}
      ${bo && !f.members.length ? `<div class="dim small" style="margin-top:6px">${bo.kind === 'beast' ? `Ten mod dodaje się przepisem w Menagerie (${bo.cost.map(c => esc(c[0])).join(' + ')}${bo.rares ? ` + ${bo.rares} dowolne rzadkie bestie` : ''}).` : `Ten mod istnieje tylko jako craft z Crafting Bencha (${bo.cost.map(c => c[1] + '× ' + esc(c[0])).join(', ')}).`} Aplikacja zostawi na niego wolny ${f.g ? 'sufiks' : 'prefiks'} przy losowaniu pozostałych modów.</div>` : ''}
      ${bo && f.members.length ? `<label class="chk"><input type="checkbox" data-bench="${i}" ${t.bench ? 'checked' : ''} ${anyBench >= 0 && anyBench !== i ? 'disabled' : ''}>
      <span>Wystarczy mi wersja z Crafting Bencha: <strong>${esc(bo.m.x)}</strong> <span class="dim">(${bo.cost.map(c => c[1] + '× ' + esc(c[0])).join(', ')}) – pewna, bez losowania${anyBench >= 0 && anyBench !== i ? '; na przedmiocie mieści się tylko jeden taki craft' : ''}</span></span></label>` : ''}</div>`;
  }).join('') : '<div class="empty" style="padding-top:0">Wybierz z list poniżej mody, które przedmiot ma mieć. Tier (jak mocny ma być mod) ustawisz po dodaniu.</div>';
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
  S.snap = { job: S.job, ilvl, min, targets: S.targets.map(t => ({ ...t })), inf: [...S.inf] };
  worker.postMessage({ job: S.job, baseId: S.baseId, influences: S.inf, ilvl, targets: S.snap.targets, ex: P.ex, overrides: S.overrides });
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
function costOf(r, price, bp) {
  const mats = materials(r);
  let total = bp ? bp.chaos : 0, missing = 0;
  for (const [n, q] of mats) { const p = price(n); if (p == null) missing++; else total += p * q; }
  return { mats, total, missing };
}
function renderRes() {
  const sec = $('#sec-res'); sec.hidden = false;
  const price = makePrice(P.ex, S.overrides);
  const bp = basePrice(P.bases, base().n, S.snap.ilvl, S.snap.inf);
  const ok = S.results.filter(r => r.feasible).map(r => ({ r, ...costOf(r, price, bp) })).sort((a, b) => a.total - b.total);
  const off = S.results.filter(r => !r.feasible);
  if (!S.sel || !ok.some(x => x.r.id === S.sel)) S.sel = ok[0]?.r.id || null;
  const div = P.divine;
  const card = (x, i) => {
    const r = x.r;
    const meta = r.id === 'alt'
      ? `Średnio ${fmt(r.tries)} Orb of Alteration${r.pRegal ? `, potem Regal z szansą ${fmtPct(r.pRegal)} (średnio ${fmt(r.cycles)} podejść)` : ''}`
      : r.id === 'bench' ? 'Bez losowania – wystarczy sam craft'
      : r.p >= 1 ? 'Udaje się za pierwszym razem' : `Szansa na próbę ${fmtPct(r.p)} · średnio ${fmt(r.tries)} prób${r.rough ? ' · wynik orientacyjny (bardzo rzadkie trafienie)' : ''}`;
    return `<button class="method" data-sel="${r.id}" aria-pressed="${S.sel === r.id}">
      <span class="name">${esc(METHOD[r.id](r))}${i === 0 && ok.length > 1 ? '<span class="best">najtaniej</span>' : ''}</span>
      <span class="cost">${fmt(x.total)} c<small>${div && x.total >= div / 2 ? `≈ ${fmt(x.total / div)} div` : 'średni koszt'}${x.missing ? ` · bez ${x.missing} cen` : ''}</small></span>
      <span class="meta">${meta}${r.crafts?.length && r.id !== 'bench' ? ' · + ' + [...new Set(r.crafts.map(c => (c.kind === 'beast' ? 'beastcraft' : 'craft z bencha')))].join(' i ') : ''}</span></button>`;
  };
  let html = ok.map(card).join('');
  if (!ok.length) html += '<div class="card warn">Żadna z obsługiwanych metod nie pozwala zrobić tego przedmiotu. Sprawdź powody poniżej – zwykle pomaga obniżenie wymaganego tieru albo zaznaczenie craftu z bencha.</div>';
  html += off.map(r => `<div class="method off"><span class="name">${esc(METHOD[r.id](r))}</span><span class="cost"><small>niedostępne</small></span><span class="meta">${esc(r.reason)}</span></div>`).join('');
  const cur = ok.find(x => x.r.id === S.sel);
  if (cur) html += detail(cur, price, bp);
  $('#res').innerHTML = html;
}
function detail(x, price, bp) {
  const r = x.r, b = base();
  const where = n => (S.overrides[n] != null ? 'cena wpisana ręcznie' : P.src[priceId(n)] === 'Beast' ? 'trade (bestia)' : P.src[priceId(n)] ? 'Currency Exchange' : '<span class="warn">brak ceny – wpisz własną</span>');
  const rows = x.mats.map(([n, q]) => {
    const p = price(n);
    return `<tr><td>${esc(n)}</td><td class="r">${fmt(q)}</td><td class="r"><input type="number" min="0" step="any" data-price="${esc(n)}" value="${p ?? ''}" placeholder="—" aria-label="Cena ${esc(n)}"></td>
      <td class="r">${p == null ? '—' : fmt(p * q) + ' c'}</td><td class="dim">${where(n)}</td></tr>`;
  }).join('');
  const T = resolveTargets(ctx, S.snap.targets);
  const steps = buildSteps(r, { base: b, ilvl: S.snap.ilvl, minIlvl: S.snap.min, influences: S.snap.inf, league: S.league, basePrice: bp, T, maxAff: ctx.lim.maxP });
  return `<h2>Lista zakupów</h2><div class="card"><table>
    <tr><th>Przedmiot</th><th class="r">Średnio szt.</th><th class="r">Cena / szt. (chaos)</th><th class="r">Razem</th><th>Skąd</th></tr>
    <tr><td>${esc(b.n)} <span class="dim">(ilvl ${S.snap.ilvl}+${S.snap.inf.length ? ', ' + S.snap.inf.join(' + ') : ''})</span></td><td class="r">1</td><td class="r">${bp ? fmt(bp.chaos) : '—'}</td><td class="r">${bp ? fmt(bp.chaos) + ' c' : '—'}</td><td class="dim">trade</td></tr>
    ${rows}
    <tr><td><strong>Razem</strong></td><td></td><td></td><td class="r"><strong>${fmt(x.total)} c</strong></td><td class="dim">${P.divine ? `1 Divine = ${fmt(P.divine)} c` : ''}</td></tr></table>
    <p class="dim small" style="margin:12px 0 0">Ilości to średnie – przy losowaniu możesz zużyć wyraźnie mniej albo więcej. Ceny możesz poprawić ręcznie; koszt przeliczy się od razu.</p></div>
    ${regexCard(T, r)}${catalystCard(T, b, price)}
    <h2>Krok po kroku</h2><ol class="steps">${steps.map(s => `<li><h3>${esc(s.title)}</h3>${s.html}</li>`).join('')}</ol>`;
}
// Catalysty: jakość na pierścieniach, amuletach i pasach wzmacnia wartości modów o danym tagu (nie zmienia szans losowania).
const CATALYSTS = [['Turbulent Catalyst', ['elemental_damage']], ['Imbued Catalyst', ['caster']], ['Abrasive Catalyst', ['attack']], ['Tempering Catalyst', ['defences']],
  ['Fertile Catalyst', ['resource']], ['Prismatic Catalyst', ['resistance']], ['Intrinsic Catalyst', ['attribute']], ['Noxious Catalyst', ['physical_damage', 'chaos_damage']],
  ['Accelerating Catalyst', ['speed']], ['Unstable Catalyst', ['critical']]];
function catalystCard(T, b, price) {
  if (!['Ring', 'Amulet', 'Belt'].includes(b.c)) return '';
  const mods = T.map(t => (t.bench ? t.bench.m : t.acc[t.acc.length - 1].m));
  const rows = CATALYSTS.map(([n, tags]) => ({ n, hit: mods.filter(m => m.tg.some(x => tags.includes(x))) })).filter(x => x.hit.length).sort((a, c) => c.hit.length - a.hit.length);
  return `<h2>Catalysty</h2><div class="card">${rows.length ? `<table><tr><th>Catalyst</th><th>Wzmacnia Twoje mody</th><th class="r">Cena / szt.</th></tr>
    ${rows.map(x => `<tr><td>${esc(x.n)}</td><td>${x.hit.map(m => `<span class="mod">${esc(m.x.split('\n')[0])}</span>`).join('<br>')}</td><td class="r">${price(x.n) == null ? '—' : fmt(price(x.n)) + ' c'}</td></tr>`).join('')}</table>` : '<div class="dim">Żaden catalyst nie wzmacnia wybranych modów.</div>'}
    <p class="dim small" style="margin:12px 0 0">Catalyst dodaje przedmiotowi jakość (maks. 20%), która podnosi wartości modów z pasującym tagiem. Nie zmienia szans na wylosowanie modów i nie znika przy crafcie, więc nakładasz go na gotowy przedmiot. Jeden przedmiot może mieć tylko jeden rodzaj jakości – nowy catalyst zastępuje poprzedni.</p></div>`;
}
function regexCard(T, r) {
  const rows = T.filter(t => !t.bench).map(t => ({ t, rx: modRegex(t) })).filter(x => x.rx);
  if (!rows.length) return '';
  const line = (label, re, note = '') => `<div class="rx"><div class="grow"><div class="dim small">${label}${note}</div><code>${esc(re)}</code></div><button data-copy="${esc(re)}">Kopiuj</button></div>`;
  const all = rows.map(x => x.rx.re).join(' ');
  return `<h2>Regex do wyszukiwarki</h2><div class="card">
    ${rows.length > 1 ? line(`Wszystkie mody naraz · ${all.length} znaków`, all) : ''}
    ${rows.map(x => line(esc(x.t.acc[x.t.acc.length - 1].m.x.split('\n')[0]) + (x.t.acc.length > 1 ? ' lub lepszy' : ''), x.rx.re, x.rx.exact ? '' : ' <span class="warn">· bez sprawdzania wartości (ułamki)</span>')).join('')}
    <p class="dim small" style="margin:12px 0 0">Wklej w wyszukiwarkę skrzynki w grze: przedmiot podświetli się, gdy ma mod o wartości co najmniej z najniższego tieru, który akceptujesz. Gra ogranicza długość wyszukiwania – jeśli wersja „wszystkie naraz” się utnie, wklejaj regexy pojedynczo.${r.id === 'alt' ? ' Przy Orb of Alteration używaj regexów tych modów, których szukasz w danym kroku.' : ''}</p></div>`;
}
function renderFoot() {
  $('#foot').innerHTML = `Dane modów i wag: pliki gry, wersja ${esc(D.extras.version)} (repoe-fork). Ceny: poe.ninja.<br>
    Dwie liczby nie pochodzą z plików gry, tylko z ustaleń społeczności: rozkład liczby modów na rare (4/5/6 modów w proporcji 8:3:1) i 50% szans na dwa mody po Orb of Alteration.<br>
    Jeszcze nieobsługiwane: harvest, mody veiled (także te odkrywane u Jun), pozostałe przepisy beastcraftingu, eldritch, recombinatory, metacraft (np. „Prefixes Cannot Be Changed”), cluster jewele i mody dostępne wyłącznie z fossili innych niż Faceted.`;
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
      updReady = true; btn.title = c.changes.join('\n');
      say(`Pobierz aktualizację (${c.behind})`);
    } else {
      say('Pobieram…');
      const u = await fetch('/api/update', { method: 'POST' }).then(r => r.json());
      if (u.error) throw new Error(u.error);
      say('Zaktualizowano, odświeżam…');
      // po restarcie serwera czekamy, aż znów odpowiada
      for (let i = 0; i < 40; i++) {
        await new Promise(r => setTimeout(r, 700));
        if (await fetch('/api/version').then(r => r.ok).catch(() => false)) break;
      }
      location.reload();
    }
  } catch (e) {
    say('Aktualizacja nieudana – najedź, by zobaczyć błąd', true); btn.title = String(e.message || e); updReady = false;
  } finally { btn.disabled = false; }
}

// wyszukiwarka modów: "lvl" = "level", pomija znaki # + %, toleruje końcówki -s/-ed (support/supported)
const SYN = { lvl: 'level', lv: 'level', res: 'resistance', resist: 'resistance', ms: 'movement speed', as: 'attack speed', crit: 'critical', multi: 'multiplier', es: 'energy shield', dmg: 'damage', phys: 'physical', ele: 'elemental' };
const stem = w => w.replace(/(ed|es|s)$/, '');
function modQuery(q) {
  return q.toLowerCase().replace(/[#+%]/g, ' ').split(/\s+/).filter(Boolean).map(w => SYN[w] || w);
}
const modMatch = (hay, words) => words.every(w => hay.includes(w) || (w.length > 3 && hay.includes(stem(w))));

// ---------- zdarzenia ----------
function bind() {
  $('#upd').addEventListener('click', onUpdate);
  $('#home').addEventListener('click', goHome);
  window.addEventListener('popstate', e => setBase(e.state?.base || null, false));
  $('#league').addEventListener('change', e => { S.league = e.target.value; store.set('league', S.league); loadPrices(); });
  $('#item').addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    const d = t.dataset;
    if (d.cat != null) { S.cat = +d.cat; S.cls = CATS[S.cat][1][0]; S.bq = ''; renderItem(); }
    else if (d.cls) { S.cls = d.cls; S.bq = ''; renderItem(); }
    else if (d.base) setBase(d.base);
    else if (d.act === 'change') goHome();
    else if (d.inf) {
      S.inf = S.inf.includes(d.inf) ? S.inf.filter(i => i !== d.inf) : [...S.inf, d.inf].slice(-2);
      rebuild(); renderItem();
    }
  });
  $('#item').addEventListener('input', e => { if (e.target.id === 'bq') { S.bq = e.target.value; renderBases(); } });
  $('#mods').addEventListener('input', e => { if (e.target.id === 'mq') { S.q = e.target.value; renderLists(); } });
  $('#mods').addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.add) {
      const f = ctx.families.find(x => x.key === t.dataset.add);
      S.targets.push({ key: f.key, minIdx: Math.max(0, Math.min(2, f.members.length - 1)), bench: !f.members.length });
    } else if (t.dataset.rm != null) S.targets.splice(+t.dataset.rm, 1);
    else return;
    renderSelected(); renderLists(); touch();
  });
  $('#mods').addEventListener('change', e => {
    const d = e.target.dataset;
    if (d.tier != null) S.targets[+d.tier].minIdx = +e.target.value;
    else if (d.btier != null) S.targets[+d.btier].benchIdx = +e.target.value;
    else if (d.bench != null) S.targets[+d.bench].bench = e.target.checked;
    else return;
    renderSelected(); renderLists(); touch();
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
    store.set('overrides', S.overrides); renderRes();
  });
}
