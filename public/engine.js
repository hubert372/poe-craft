// Silnik craftu PoE1. Działa w przeglądarce, w Web Workerze i w Node (testy).
// Dane wejściowe pochodzą z public/data/*.json (budowane przez scripts/build-data.mjs).

// Założenia, których NIE ma w danych gry (wartości przyjęte przez społeczność, do zmiany w jednym miejscu):
export const RULES = {
  rareCount: [[4, 8 / 12], [5, 3 / 12], [6, 1 / 12]], // ile modów dostaje rare po chaosie/esencji/fossilu
  jewelCount: [[3, 0.65], [4, 0.35]],               // to samo dla jeweli
  magicTwoMods: 0.5,                                 // szansa, że alteration da 2 mody zamiast 1
};

export const LIMITS = {
  item: { maxP: 3, maxS: 3, rare: true },
  jewel: { maxP: 2, maxS: 2, rare: true },
  abyss_jewel: { maxP: 2, maxS: 2, rare: true },
  flask: { maxP: 1, maxS: 1, rare: false },
};

const firstMatch = (list, tags) => {
  if (!list) return null;
  for (const [tag, w] of list) if (tags.has(tag)) return w;
  return null;
};

// ---------- kontekst: baza + influence ----------
export function makeCtx(D, base, influences = []) {
  const cls = D.extras.classes[base.c] || { inf: {} };
  const tags = new Set(base.t);
  for (const i of influences) if (cls.inf[i]) tags.add(cls.inf[i]);
  const lim = LIMITS[base.dm];
  const pool = []; // mody, które mogą się wylosować zwykłą walutą
  for (const [id, m] of Object.entries(D.mods)) {
    if (m.dm !== base.dm || m.eo) continue;
    let w = firstMatch(m.sw, tags) || 0;
    if (w <= 0) continue;
    const gm = firstMatch(m.gw, tags);
    if (gm != null) w = w * gm / 100;
    if (w > 0) pool.push({ id, m, w });
  }
  const ctx = { D, base, influences, tags, lim, pool };
  ctx.families = buildFamilies(ctx);
  return ctx;
}

// Aspekty z beastcraftingu (Menagerie): sufiks dodawany przepisem, nie losowaniem.
const ASPECTS = { Cat: ['Aspect of the Cat', 'Farrul, First of the Plains'], Bird: ['Aspect of the Avian', 'Saqawal, First of the Sky'], Spider: ['Aspect of the Spider', 'Fenumus, First of the Night'], Crab: ['Aspect of the Crab', 'Craiceann, First of the Deep'] };

const famKey = m => m.g + '|' + m.st.map(s => s[0]).join(',');
const power = m => { const s = m.st.find(s => s[1] || s[2]) || [0, 0, 0]; return Math.abs((s[1] + s[2]) / 2); };

function buildFamilies(ctx) {
  const { D, base } = ctx;
  const fams = new Map();
  const add = (id, w, src, extra) => {
    const m = D.mods[id];
    if (!m) return;
    const k = famKey(m);
    if (!fams.has(k)) fams.set(k, { key: k, g: m.g, members: [], bench: [] });
    const f = fams.get(k);
    if (!f.members.some(x => x.id === id)) f.members.push({ id, m, w, src, ...extra });
  };
  for (const p of ctx.pool) add(p.id, p.w, 'n');
  if (base.dm === 'item') {
    for (const e of D.extras.essences) {
      const id = e.m[base.c];
      if (id && D.mods[id] && e.l >= 7) {
        const inPool = ctx.pool.find(p => p.id === id);
        add(id, inPool ? inPool.w : 0, inPool ? 'n' : 'e');
      }
    }
    for (const f of D.extras.fossils) {
      if (f.special) continue;
      for (const id of f.add) {
        const m = D.mods[id];
        const w = m ? firstMatch(m.sw, ctx.tags) || 0 : 0;
        if (w > 0) add(id, w, 'f', { fossil: f.n });
      }
    }
  }
  // craft z bencha: ten sam zestaw statów i ten sam typ (prefiks/sufiks)
  for (const b of D.extras.bench) {
    if (!b.cl.includes(base.c)) continue;
    const m = D.mods[b.m];
    const k = famKey(m);
    // mody dostępne wyłącznie na benchu też są do wyboru (rodzina bez losowych tierów)
    if (!fams.has(k)) fams.set(k, { key: k, g: m.g, members: [], bench: [] });
    fams.get(k).bench.push({ id: b.m, m, cost: b.cost, master: b.master, kind: 'bench' });
  }
  if (base.dm === 'item') {
    const ids = Object.keys(D.mods);
    for (const [code, [skill, boss]] of Object.entries(ASPECTS)) for (const lvl of ['30', '']) {
      const id = ids.find(x => new RegExp(`^Grants${code}AspectCrafted${lvl}_*$`).test(x));
      if (!id) continue;
      const m = D.mods[id], k = famKey(m);
      if (!fams.has(k)) fams.set(k, { key: k, g: m.g, members: [], bench: [] });
      fams.get(k).bench.push({ id, m, kind: 'beast', master: 'Menagerie',
        cost: lvl ? [[boss, 1], ['The Black Mórrigan', 1]] : [[boss, 1]], rares: lvl ? 2 : null,
        recipe: `Craft an Aspect Skill onto an Item: ${lvl ? 'Level 30 ' : ''}${skill} skill` });
    }
  }
  const out = [];
  for (const f of fams.values()) {
    f.members.sort((a, b) => power(b.m) - power(a.m) || b.m.l - a.m.l);
    f.bench.sort((a, b) => power(b.m) - power(a.m));
    f.text = (f.members[0] || f.bench[0]).m.x;
    f.tags = [...new Set((f.members.length ? f.members : f.bench).flatMap(x => x.m.tg))];
    f.onlySrc = !f.members.length ? (f.bench[0].kind === 'beast' ? 'c' : 'b') : f.members.every(x => x.src === 'e') ? 'e' : f.members.every(x => x.src === 'f') ? 'f' : null;
    f.inf = f.members.length ? influenceOf(f.members[0].m, ctx) : null;
    out.push(f);
  }
  out.sort((a, b) => a.g - b.g || a.text.localeCompare(b.text));
  return out;
}

function influenceOf(m, ctx) {
  const inf = (ctx.D.extras.classes[ctx.base.c] || {}).inf || {};
  for (const [name, tag] of Object.entries(inf)) if (m.sw.some(([t, w]) => t === tag && w > 0)) return name;
  return null;
}

// ---------- cele ----------
// target = { key, minIdx, bench: bool }   (minIdx = najgorszy akceptowany tier, licząc od 0 = najlepszy)
export function resolveTargets(ctx, targets) {
  return targets.map((t, i) => {
    const f = ctx.families.find(x => x.key === t.key);
    const acc = f.members.slice(0, t.minIdx + 1);
    return { i, f, g: f.g, accept: new Set(acc.map(x => x.id)), acc, bench: (t.bench || !f.members.length) ? f.bench[t.benchIdx || 0] : null };
  });
}

export function ilvlInfo(ctx, targets) {
  const T = resolveTargets(ctx, targets);
  let min = 1, rec = 1;
  for (const t of T) {
    if (t.bench) { min = Math.max(min, t.bench.m.l); rec = Math.max(rec, t.bench.m.l); continue; }
    const norm = t.acc.filter(x => x.src !== 'e');
    if (!norm.length) continue;
    min = Math.max(min, Math.min(...norm.map(x => x.m.l)));
    rec = Math.max(rec, Math.max(...norm.map(x => x.m.l)));
  }
  return { min, rec };
}

// ---------- pula wpisów do symulacji ----------
function fossilMult(m, fossils) {
  let k = 1;
  for (const f of fossils) {
    for (const [tag, w] of f.pos) if (m.tg.includes(tag)) k *= w / 100;
    for (const [tag, w] of f.neg) if (m.tg.includes(tag)) k *= w / 100;
  }
  return k;
}

function buildEntries(ctx, ilvl, T, opts = {}) {
  const fossils = opts.fossils || [];
  const groupIds = new Map();
  const gid = name => { if (!groupIds.has(name)) groupIds.set(name, groupIds.size); return groupIds.get(name); };
  const map = new Map();
  const tIdx = id => { for (const t of T) if (!t.bench && t.accept.has(id)) return t.i; return -1; };
  const push = (id, m, w) => {
    const t = tIdx(id);
    const key = m.gr.join(',') + '|' + m.g + '|' + t;
    let e = map.get(key);
    if (!e) { e = { w: 0, g: m.g, grp: m.gr.map(gid), t }; map.set(key, e); }
    e.w += w;
  };
  for (const p of ctx.pool) {
    if (p.m.l > ilvl) continue;
    const w = fossils.length ? p.w * fossilMult(p.m, fossils) : p.w;
    if (w > 0) push(p.id, p.m, w);
  }
  for (const f of fossils) for (const id of f.add) {
    const m = ctx.D.mods[id];
    if (!m || m.l > ilvl) continue;
    const w = (firstMatch(m.sw, ctx.tags) || 0) * fossilMult(m, fossils);
    if (w > 0) push(id, m, w);
  }
  const entries = [...map.values()];
  const mk = m => ({ g: m.g, grp: m.gr.map(gid) });
  return { entries, nGroups: () => groupIds.size, mk };
}

// ---------- symulacja losowania rare ----------
function simulate(E, cfg, maxTrials, minHits) {
  const es = E.entries, n = es.length;
  const W = new Float64Array(n), G = new Uint8Array(n), TT = new Int8Array(n);
  const GS = new Int32Array(n + 1); const GL = [];
  es.forEach((e, i) => { W[i] = e.w; G[i] = e.g; TT[i] = e.t; GS[i] = GL.length; for (const g of e.grp) GL.push(g); });
  GS[n] = GL.length;
  const nG = E.nGroups();
  const used = new Uint8Array(nG);
  const eIdx = new Int32Array(n), eCum = new Float64Array(n);
  const { maxP, maxS, counts, forced, need, reserve } = cfg;
  let hits = 0, trials = 0;
  const touched = new Int32Array(64);
  while (trials < maxTrials && hits < minHits) {
    trials++;
    let nt = 0, cP = 0, cS = 0, mask = 0, placed = 0;
    let r = Math.random(), k = counts[counts.length - 1][0];
    for (const [c, p] of counts) { if (r < p) { k = c; break; } r -= p; }
    if (forced) {
      for (const g of forced.grp) { used[g] = 1; touched[nt++] = g; }
      if (forced.g) cS++; else cP++;
      if (forced.t >= 0) mask |= 1 << forced.t;
      placed = 1;
    }
    while (placed < k) {
      let acc = 0, ne = 0;
      const pOk = cP < maxP, sOk = cS < maxS;
      for (let i = 0; i < n; i++) {
        if (G[i] ? !sOk : !pOk) continue;
        let free = true;
        for (let j = GS[i]; j < GS[i + 1]; j++) if (used[GL[j]]) { free = false; break; }
        if (!free) continue;
        acc += W[i]; eIdx[ne] = i; eCum[ne++] = acc;
      }
      if (!ne) break;
      const x = Math.random() * acc;
      let c = 0;
      while (c < ne - 1 && eCum[c] <= x) c++;
      const i = eIdx[c];
      for (let j = GS[i]; j < GS[i + 1]; j++) { used[GL[j]] = 1; touched[nt++] = GL[j]; }
      if (G[i]) cS++; else cP++;
      if (TT[i] >= 0) mask |= 1 << TT[i];
      placed++;
    }
    let ok = (mask & need) === need;
    if (ok && reserve) {
      // miejsce na crafty dodawane na końcu (bench, beastcraft): wolny slot i brak moda z tej samej grupy
      let nP = 0, nS = 0;
      for (const r of reserve) { if (r.g) nS++; else nP++; for (const g of r.grp) if (used[g]) ok = false; }
      if (cP + nP > maxP || cS + nS > maxS) ok = false;
    }
    if (ok) hits++;
    for (let j = 0; j < nt; j++) used[touched[j]] = 0;
  }
  return { hits, trials, p: hits / trials };
}

function simCfg(ctx, E, T, forcedMod) {
  let need = 0;
  for (const t of T) if (!t.bench) need |= 1 << t.i;
  const fx = T.filter(t => t.bench);
  const cfg = {
    maxP: ctx.lim.maxP, maxS: ctx.lim.maxS,
    counts: ctx.base.dm === 'item' ? RULES.rareCount : RULES.jewelCount,
    need, forced: null, reserve: fx.length ? fx.map(t => E.mk(t.bench.m)) : null,
  };
  if (forcedMod) {
    const t = T.find(t => !t.bench && t.accept.has(forcedMod.id));
    cfg.forced = { ...E.mk(forcedMod.m), t: t ? t.i : -1 };
  }
  return cfg;
}

const targetWeights = (E, T) => T.map(t => t.bench ? null : E.entries.filter(e => e.t === t.i).reduce((s, e) => s + e.w, 0));
const totals = E => { let P = 0, S = 0; for (const e of E.entries) if (e.g) S += e.w; else P += e.w; return { P, S }; };

// ---------- metody ----------
// price(name) -> cena w chaosach albo null.  onProgress(tekst)
export function evaluate(ctx, ilvl, targets, price = () => null, onProgress = () => {}, quality = 1) {
  const T = resolveTargets(ctx, targets);
  const rnd = T.filter(t => !t.bench);
  const fixedT = T.filter(t => t.bench);
  const bench = fixedT[0] || null;
  const crafts = fixedT.map(t => ({ text: t.bench.m.x, cost: t.bench.cost, master: t.bench.master, kind: t.bench.kind }));
  const res = [];
  const benchFixed = fixedT.flatMap(t => t.bench.cost.map(([n, q]) => [n, q]));
  const TR = Math.round(400000 * quality), HITS = 1500;
  if (!slotsOk(ctx, T)) return [{ id: 'chaos', feasible: false, reason: 'Za dużo modów jednego typu (prefiksów albo sufiksów).' }];
  // same mody z bencha: nic nie trzeba losować
  if (!rnd.length) return [{ id: 'bench', feasible: true, p: 1, tries: 1, perTry: [], start: [], fixed: benchFixed, crafts }];

  // --- Chaos Orb ---
  if (ctx.lim.rare) {
    onProgress('Liczę: Chaos Orb');
    const E = buildEntries(ctx, ilvl, T);
    const tw = targetWeights(E, T);
    if (rnd.some(t => !tw[t.i])) res.push({ id: 'chaos', feasible: false, reason: noWeightReason(rnd, tw) });
    else if (!slotsOk(ctx, T)) res.push({ id: 'chaos', feasible: false, reason: 'Za dużo modów jednego typu (prefiksów albo sufiksów).' });
    else {
      const s = rnd.length ? simulate(E, simCfg(ctx, E, T), TR, HITS) : { p: 1, hits: 1, trials: 1 };
      res.push(finish({ id: 'chaos', perTry: [['Chaos Orb', 1]], start: [['Orb of Alchemy', 1]], fixed: benchFixed }, s));
    }
  }

  // --- Esencje ---
  if (ctx.base.dm === 'item') {
    let best = null; const tried = [];
    for (const e of ctx.D.extras.essences) {
      if (e.l < 7) continue;
      const id = e.m[ctx.base.c];
      const m = id && ctx.D.mods[id];
      if (!m || !rnd.some(t => t.accept.has(id))) continue;
      onProgress('Liczę: ' + e.n);
      const E = buildEntries(ctx, e.ilr ? Math.min(ilvl, e.ilr) : ilvl, T);
      // mody z tej samej grupy co mod esencji nie mogą się już wylosować - pilnuje tego symulacja
      const others = rnd.filter(t => !t.accept.has(id));
      const tw = targetWeights(E, T);
      if (others.some(t => !tw[t.i])) continue;
      const s = simulate(E, simCfg(ctx, E, T, { id, m }), TR, HITS);
      const r = finish({ id: 'essence', essence: e.n, essenceMod: m.x, perTry: [[e.n, 1]], start: [], fixed: benchFixed }, s);
      r.estCost = r.tries * (price(e.n) ?? 5);
      tried.push(r);
      if (r.p > 0 && (!best || r.estCost < best.estCost)) best = r;
    }
    if (best) res.push(best);
    else res.push({ id: 'essence', feasible: false, reason: tried.length ? 'Żadna próba w symulacji nie trafiła kompletu modów.' : 'Żadna esencja (Deafening lub lepsza) nie daje żadnego z wybranych modów na tej klasie przedmiotu.' });
  }

  // --- Fossile ---
  if (ctx.base.dm === 'item') res.push(evalFossils(ctx, ilvl, T, rnd, benchFixed, price, onProgress, TR, HITS));

  // --- Alteration + Regal ---
  res.push(evalAlt(ctx, ilvl, T, rnd, bench, benchFixed, price));

  for (const r of res) if (r.feasible !== false) { r.feasible = true; r.crafts = crafts; }
  return res;
}

function slotsOk(ctx, T) {
  const p = T.filter(t => t.g === 0).length, s = T.filter(t => t.g === 1).length;
  return p <= ctx.lim.maxP && s <= ctx.lim.maxS;
}
function noWeightReason(rnd, tw) {
  const t = rnd.find(t => !tw[t.i]);
  const src = t.acc.some(x => x.src === 'e') ? 'esencją' : t.acc.some(x => x.src === 'f') ? 'fossilem' : 'inną metodą lub na wyższym item levelu';
  return `Mod „${t.f.text}” nie może się tu wylosować zwykłą walutą (da się go zdobyć tylko ${src}).`;
}
function finish(r, s) {
  r.p = s.p; r.hits = s.hits; r.trials = s.trials;
  r.tries = s.p > 0 ? 1 / s.p : Infinity;
  r.rough = s.hits < 30; // mało trafień = wynik orientacyjny
  if (s.p <= 0) { r.feasible = false; r.reason = `W ${s.trials.toLocaleString('pl')} symulowanych próbach nie trafił się ani jeden komplet - szansa jest mniejsza niż 1 na ${s.trials.toLocaleString('pl')}.`; }
  return r;
}

const RESONATORS = [null, 'Primitive Chaotic Resonator', 'Potent Chaotic Resonator', 'Powerful Chaotic Resonator', 'Prime Chaotic Resonator'];

function evalFossils(ctx, ilvl, T, rnd, benchFixed, price, onProgress, TR, HITS) {
  if (!rnd.length) return { id: 'fossil', feasible: false, reason: 'Wszystkie wybrane mody są z bencha - fossile nie są potrzebne.' };
  if (!slotsOk(ctx, T)) return { id: 'fossil', feasible: false, reason: 'Za dużo modów jednego typu (prefiksów albo sufiksów).' };
  const usable = ctx.D.extras.fossils.filter(f => !f.special &&
    (!f.allow.length || f.allow.some(t => ctx.tags.has(t))) && !f.forbid.some(t => ctx.tags.has(t)));
  // tylko fossile, które cokolwiek zmieniają w puli tej bazy
  const relevant = usable.filter(f => ctx.pool.some(p => p.m.l <= ilvl && fossilMult(p.m, [f]) !== 1) || f.add.some(id => rnd.some(t => t.accept.has(id))));
  const combos = [];
  const rec = (start, cur) => {
    if (cur.length) combos.push(cur.slice());
    if (cur.length === 3) return;
    for (let i = start; i < relevant.length; i++) { cur.push(relevant[i]); rec(i + 1, cur); cur.pop(); }
  };
  rec(0, []);
  const scored = [];
  for (const c of combos) {
    const E = buildEntries(ctx, ilvl, T, { fossils: c });
    const tw = targetWeights(E, T);
    if (rnd.some(t => !tw[t.i])) continue;
    const { P, S } = totals(E);
    let score = 1;
    for (const t of rnd) score *= tw[t.i] / (t.g ? S : P);
    const perTry = [...c.map(f => [f.n, 1]), [RESONATORS[c.length], 1]];
    const c1 = perTry.reduce((s, [n, q]) => s + q * (price(n) ?? 5), 0);
    scored.push({ c, E, perTry, est: c1 / score });
  }
  if (!scored.length) return { id: 'fossil', feasible: false, reason: 'Żadna kombinacja do 3 fossili nie pozwala wylosować wszystkich wybranych modów.' };
  scored.sort((a, b) => a.est - b.est);
  let best = null;
  for (const sc of scored.slice(0, 6)) {
    onProgress('Liczę fossile: ' + sc.c.map(f => f.n.replace(' Fossil', '')).join(' + '));
    const s = simulate(sc.E, simCfg(ctx, sc.E, T), Math.round(TR / 2), HITS);
    const r = finish({ id: 'fossil', fossils: sc.c.map(f => ({ n: f.n, desc: f.desc })), resonator: RESONATORS[sc.c.length], perTry: sc.perTry, start: [['Orb of Alchemy', 1]], fixed: benchFixed }, s);
    r.estCost = r.tries * sc.perTry.reduce((a, [n, q]) => a + q * (price(n) ?? 5), 0);
    if (r.p > 0 && (!best || r.estCost < best.estCost)) best = r;
  }
  return best || { id: 'fossil', feasible: false, reason: 'Żadna z najlepszych kombinacji fossili nie trafiła kompletu w symulacji.' };
}

// Alteration/Augmentation na magicznym przedmiocie, potem Regal. Liczone wzorem, bez symulacji.
function evalAlt(ctx, ilvl, T, rnd, bench, benchFixed, price) {
  const E = buildEntries(ctx, ilvl, T);
  const tw = targetWeights(E, T);
  const { P, S } = totals(E);
  const W = P + S;
  if (!rnd.length) return { id: 'alt', feasible: false, reason: 'Wszystkie wybrane mody są z bencha - wystarczy sam Crafting Bench.' };
  if (rnd.some(t => !tw[t.i])) return { id: 'alt', feasible: false, reason: noWeightReason(rnd, tw) };
  const canRare = ctx.lim.rare;
  if (rnd.length > (canRare ? 3 : 2)) return { id: 'alt', feasible: false, reason: 'Ta metoda ma sens najwyżej dla 3 losowych modów (2 z alteration + 1 z regala). Przy większej liczbie użyj chaosów, esencji lub fossili.' };
  const two = RULES.magicTwoMods;
  const pool = g => (g ? S : P);
  let best = null;
  // wybór, które mody łapiemy na magicznym przedmiocie, a który (najwyżej jeden) z regala
  const n = rnd.length;
  for (let mask = 1; mask < (1 << n); mask++) {
    const M = rnd.filter((_, i) => mask & (1 << i)), R = rnd.filter((_, i) => !(mask & (1 << i)));
    if (M.length > 2 || R.length > 1) continue;
    if (M.length === 2 && M[0].g === M[1].g) continue;
    if (R.length && !canRare) continue;
    let p, augs;
    if (M.length === 1) {
      const a = tw[M[0].i], own = pool(M[0].g), other = W - own;
      p = a / W + (other / W) * (a / own);       // trafienie od razu, albo jako drugi mod / po augmentation
      augs = (other / W) * (1 - two);             // jak często dokładamy Orb of Augmentation
    } else {
      const [x, y] = M, a = tw[x.i], b = tw[y.i];
      p = (a / W) * (b / pool(y.g)) + (b / W) * (a / pool(x.g));
      augs = (1 - two) * (a / W + b / W);
    }
    const alts = 1 / p;
    const mats = { 'Orb of Alteration': alts, 'Orb of Augmentation': augs * alts, 'Orb of Transmutation': 1 };
    let cycles = 1, pRegal = null;
    if (R.length) {
      // regal dokłada 1 losowy mod spośród wszystkich pasujących
      const blocked = E.entries.filter(e => M.some(t => e.t === t.i)).reduce((s, e) => s + e.w, 0);
      pRegal = tw[R[0].i] / Math.max(1e-9, W - blocked);
      cycles = 1 / pRegal;
      for (const k in mats) mats[k] *= cycles;
      mats['Regal Orb'] = cycles;
      mats['Orb of Scouring'] = cycles - 1;
    } else if (canRare && (bench || true)) {
      mats['Regal Orb'] = 1;
    }
    const list = Object.entries(mats).filter(([, q]) => q > 0);
    const est = list.reduce((s, [nm, q]) => s + q * (price(nm) ?? 1), 0);
    if (!best || est < best.est) best = { est, list, M, R, p, alts, pRegal, cycles };
  }
  if (!best) return { id: 'alt', feasible: false, reason: 'Wybrane mody nie mieszczą się na magicznym przedmiocie (max 1 prefiks i 1 sufiks) plus jeden mod z regala.' };
  return {
    id: 'alt', expected: best.list, fixed: benchFixed, start: [],
    p: best.p, tries: best.alts, pRegal: best.pRegal, cycles: best.cycles, exact: true,
    magic: best.M.map(t => t.f.text), regal: best.R.map(t => t.f.text), canRare,
  };
}

// lista potrzebnych materiałów (średnio) i koszt
export function materials(r) {
  const out = new Map();
  const add = (n, q) => out.set(n, (out.get(n) || 0) + q);
  if (r.expected) for (const [n, q] of r.expected) add(n, q);
  if (r.perTry) for (const [n, q] of r.perTry) add(n, q * r.tries);
  for (const [n, q] of r.start || []) add(n, q);
  for (const [n, q] of r.fixed || []) add(n, q);
  return [...out.entries()];
}

// ile prób, żeby mieć daną pewność sukcesu
export const triesFor = (p, conf) => (p >= 1 ? 1 : Math.ceil(Math.log(1 - conf) / Math.log(1 - p)));
