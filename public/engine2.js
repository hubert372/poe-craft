// Silnik craftu PoE2. Działa w przeglądarce, w Web Workerze i w Node (testy).
// Dane: public/data2/*.json (scripts/build-data-poe2.mjs).
//
// WAŻNE: pliki gry PoE2 nie zawierają wag modów (każdy mod ma wagę 1). Szanse są więc liczone
// przy założeniu, że każdy dostępny mod (każdy tier osobno) wypada równie często. To przybliżenie.

// Reguły, których nie ma w plikach gry. Źródło podane przy każdej; do zmiany w jednym miejscu.
export const RULES2 = {
  // "Minimum Modifier Level" z opisów walut (poe2db.tw/us/Stackable_Currency)
  minLevel: {
    Greater: { transmute: 44, aug: 44, regal: 35, exalt: 35, chaos: 35 },
    Perfect: { transmute: 70, aug: 70, regal: 50, exalt: 50, chaos: 50 },
  },
  gnawedMaxIlvl: 64,      // "Maximum Item Level: 64" na kościach Gnawed
  ancientMinLevel: 40,    // "Minimum Modifier Level: 40" na kościach Ancient
  revealOptions: 3,       // Well of Souls pokazuje 3 mody do wyboru (założenie: stan z 0.3-0.5)
  maxDesecrated: 1,       // jeden mod Desecrated na przedmiot (założenie: stan z 0.3-0.5)
  attrEssenceAlts: true,  // esencje atrybutów dają losowo jeden z 3 atrybutów (założenie)
};

export const LIMITS2 = { item: { maxP: 3, maxS: 3 }, misc: { maxP: 2, maxS: 2 } };
const ORB = { transmute: 'Orb of Transmutation', aug: 'Orb of Augmentation', regal: 'Regal Orb', exalt: 'Exalted Orb', chaos: 'Chaos Orb' };
export const orbName = (kind, tier) => (tier ? tier + ' ' : '') + ORB[kind];

const WEAPON = new Set(['One Hand Mace', 'Two Hand Mace', 'Warstaff', 'Spear', 'Bow', 'Crossbow', 'One Hand Sword', 'Two Hand Sword', 'One Hand Axe', 'Two Hand Axe', 'Dagger', 'Claw', 'Flail', 'Talisman', 'TrapTool', 'Wand', 'Staff', 'Sceptre', 'Quiver']);
const JEWELLERY = new Set(['Ring', 'Amulet', 'Belt']);
export const boneKind = c => (c === 'Jewel' ? 'Cranium' : JEWELLERY.has(c) ? 'Collarbone' : WEAPON.has(c) ? 'Jawbone' : 'Rib');
// liga Conquerors of Wraeclast: Bloodvial nakłada Bloodmark w miejsce wybranego sufiksu (opisy walut z plików gry)
export const bloodVial = c => (c === 'Ring' || c === 'Amulet' ? 'Bloodvial of Rithva' : c === 'Belt' ? 'Bloodvial of Sevira' : WEAPON.has(c) && c !== 'Quiver' ? 'Bloodvial of Komaki' : 'Bloodvial of Eldra');
export const forgeIron = c => (c === 'Jewel' ? ['Raw Bloodstone'] : c === 'Ring' || c === 'Amulet' ? ['Vermilion Gold', 'Auric Gold', 'Eternal Gold'] : WEAPON.has(c) ? ['Crimson Iron', 'Sanguine Iron', 'Sovereign Iron'] : ['Scarlet Hide', 'Incurable Hide', 'Undying Hide']);
export const EXTRA_BASE = 'Dodatkowa biała baza';
export const lichOmen = { Ulaman: 'Omen of the Sovereign', Amanamu: 'Omen of the Liege', Kurgal: 'Omen of the Blackblooded' };

const firstMatch = (list, tags) => { for (const [tag, w] of list) if (tags.has(tag)) return w; return 0; };
const power = m => { const s = m.st.find(s => s[1] || s[2]) || [0, 0, 0]; return Math.abs((s[1] + s[2]) / 2); };
const famKey = m => m.g + '|' + m.st.map(s => s[0]).join(',');

// Runy Aldur's Legacy, które zmieniają pulę modów przedmiotu ("Can roll X modifiers", "+1 Suffix Modifier allowed").
// Lista powstaje z opisów augmentów w plikach gry. cat = kategoria przedmiotu, do której runa pasuje.
export function poolRunes(D) {
  const out = [];
  for (const a of D.extras.augments) for (const [cat, v] of Object.entries(a.cats)) for (const x of v.x) {
    const m = x.match(/^Can roll (\w+) modifiers$/i), s = x.match(/^([+-]\d+) (Prefix|Suffix) Modifiers? allowed$/i);
    if (m) out.push({ n: a.n, cat, text: x, tag: m[1].toLowerCase() });
    else if (s) out.push({ n: a.n, cat, text: x, [s[2] === 'Prefix' ? 'dP' : 'dS']: +s[1] });
  }
  return out;
}

// ---------- kontekst: baza ----------
// extra = { tags: [dodatkowe tagi puli], dP, dS } - efekt wybranych run
export function makeCtx(D, base, extra = {}) {
  const tags = new Set(base.t);
  if (tags.has('sceptre')) tags.add('scepter'); // część modów berłowych używa w plikach gry pisowni "scepter"
  for (const x of base.im || []) if (/Can roll Ring Modifiers/i.test(x)) tags.add('ring');
  const xt = new Set(extra.tags || []); for (const t of xt) tags.add(t);
  const lim = { ...(LIMITS2[base.dm] || LIMITS2.item) };
  for (const x of base.im || []) {
    const p = x.match(/([+-]\d+) Prefix Modifiers? allowed/i), s = x.match(/([+-]\d+) Suffix Modifiers? allowed/i);
    if (p) lim.maxP = Math.max(0, lim.maxP + +p[1]); if (s) lim.maxS = Math.max(0, lim.maxS + +s[1]);
  }
  lim.maxP += extra.dP || 0; lim.maxS += extra.dS || 0;
  const pool = [], des = [], bf = [];
  for (const [id, m] of Object.entries(D.mods)) {
    if (m.k === 'n' && m.dm === base.dm && firstMatch(m.sw, tags) > 0) pool.push({ id, m });
    else if (m.k === 'd' && m.sw.some(([t]) => tags.has(t))) des.push({ id, m });
    else if (m.k === 'b' && base.c !== 'Jewel' && m.sw.some(([t]) => tags.has(t))) bf.push({ id, m });
  }
  const inPool = new Set(pool.map(p => p.id));
  const ess = D.extras.essences.filter(e => e.by[base.c]).map(e => ({ n: e.n, kind: e.kind, ids: e.by[base.c], note: e.note, alloy: e.alloy }));
  const groupIds = new Map();
  const gid = name => { if (!groupIds.has(name)) groupIds.set(name, groupIds.size); return groupIds.get(name); };

  const fams = new Map();
  const fam = (key, m, kind) => { if (!fams.has(key)) fams.set(key, { key, g: m.g, kind, members: [], ess: [] }); return fams.get(key); };
  for (const p of pool) fam(famKey(p.m), p.m, 'n').members.push({ id: p.id, m: p.m, src: 'n' });
  for (const e of ess) for (const id of e.ids) {
    const m = D.mods[id]; if (!m) continue;
    const f = fam(famKey(m), m, 'n');
    if (!f.members.some(x => x.id === id)) f.members.push({ id, m, src: inPool.has(id) ? 'n' : 'e' });
    f.ess.push({ n: e.n, kind: e.kind, id, alts: e.ids.length, note: e.note });
  }
  for (const d of des) fam('d:' + famKey(d.m), d.m, 'd').members.push({ id: d.id, m: d.m, src: 'd' });
  for (const d of bf) fam('b:' + d.id, d.m, 'b').members.push({ id: d.id, m: d.m, src: 'b' });

  const families = [];
  for (const f of fams.values()) {
    f.members.sort((a, b) => power(b.m) - power(a.m) || b.m.l - a.m.l);
    f.text = f.members[0].m.x;
    f.pool = f.kind === 'n' ? [...xt].find(t => f.members.some(x => (x.m.sw.find(w => tags.has(w[0])) || [])[0] === t)) || null : null;
    f.tags = [...new Set(f.members.flatMap(x => x.m.tg))];
    if (f.kind === 'd') { f.lich = f.members[0].m.lich || null; f.breach = !!f.members[0].m.breach; }
    else if (f.members.every(x => x.src === 'e')) f.kind = 'e';
    families.push(f);
  }
  const ord = { n: 0, e: 0, d: 1, b: 2 };
  families.sort((a, b) => a.g - b.g || ord[a.kind] - ord[b.kind] || a.text.localeCompare(b.text));
  return { D, base, tags, lim, pool, des, bf, ess, families, gid, bone: boneKind(base.c) };
}

// target = { key, minIdx }  (minIdx = najgorszy akceptowany tier, 0 = najlepszy)
export function resolveTargets(ctx, targets, ilvl = 100) {
  return targets.map((t, i) => {
    const f = ctx.families.find(x => x.key === t.key);
    const acc = f.members.slice(0, Math.min(t.minIdx, f.members.length - 1) + 1);
    const accept = new Set(acc.map(x => x.id));
    const rnd = acc.filter(x => x.src === 'n' && x.m.l <= ilvl);
    const up = f.ess.filter(e => e.kind === 'up' && accept.has(e.id));
    const swap = f.ess.filter(e => e.kind === 'swap' && accept.has(e.id));
    const type = f.kind === 'b' ? 'b' : f.kind === 'd' ? 'd' : rnd.length ? 'r' : swap.length ? 's' : up.length ? 'u' : 'x';
    return { i, f, g: f.g, acc, accept, rnd, up, swap, type };
  });
}

export function ilvlInfo(ctx, targets) {
  const T = resolveTargets(ctx, targets);
  let min = 1, rec = 1;
  for (const t of T) {
    const lv = t.acc.filter(x => x.src !== 'e').map(x => x.m.l);
    if (!lv.length) continue;
    min = Math.max(min, Math.min(...lv)); rec = Math.max(rec, Math.max(...lv));
  }
  return { min, rec };
}

// ---------- symulacja jednego przedmiotu ----------
function makeSim(ctx, ilvl, T, method, price) {
  const { lim, gid } = ctx;
  const tOf = id => { for (const t of T) if (t.accept.has(id)) return t.i; return -1; };
  const ent = (id, m) => ({ id, g: m.g, grp: m.gr.map(gid), l: m.l, t: tOf(id) });
  const all = ctx.pool.filter(p => p.m.l <= ilvl).map(p => ent(p.id, p.m));
  const pools = new Map();
  const poolFor = minL => { if (!pools.has(minL)) pools.set(minL, all.filter(e => e.l >= minL)); return pools.get(minL); };
  const desAll = ctx.des.filter(d => d.m.l <= ilvl).map(d => ({ ...ent(d.id, d.m), lich: d.m.lich, breach: !!d.m.breach, des: true }));

  const rT = T.filter(t => t.type === 'r'), sT = T.filter(t => t.type === 's'), dT = T.filter(t => t.type === 'd'), uT = T.filter(t => t.type === 'u');
  // który cel bierzemy z esencji "up" (jedna na przedmiot): wymuszony typ 'u', albo - w metodach z esencją - najtrudniejszy losowy
  let upT = uT[0] || null;
  if (!upT && method.up) {
    const cand = rT.filter(t => t.up.length);
    const base = poolFor(0);
    const diff = t => base.filter(e => e.t === t.i).length / Math.max(1, base.filter(e => e.g === t.g).length);
    cand.sort((a, b) => diff(a) - diff(b));
    upT = cand[0] || null;
  }
  // najlepsza akceptowana esencja "up": ta, która daje najwyższy tier
  const upEss = upT ? upT.up.slice().sort((a, b) => upT.acc.findIndex(x => x.id === a.id) - upT.acc.findIndex(x => x.id === b.id))[0] : null;
  const upIds = upEss ? ctx.ess.find(e => e.n === upEss.n).ids : null;

  // wariant waluty (zwykła / Greater / Perfect): najwyższy, który nie wycina żadnego akceptowanego tieru
  const lowest = Math.min(...rT.flatMap(t => t.rnd.map(x => x.m.l)), 999);
  const tierOf = kind => { if (!method.best) return ''; for (const k of ['Perfect', 'Greater']) if (lowest >= RULES2.minLevel[k][kind]) return k; return ''; };
  const tiers = { transmute: tierOf('transmute'), aug: tierOf('aug'), regal: tierOf('regal'), exalt: tierOf('exalt'), chaos: tierOf('chaos') };
  const minL = kind => (tiers[kind] ? RULES2.minLevel[tiers[kind]][kind] : 0);

  const bTarget = T.find(t => t.type === 'b') || null;
  const bN = ctx.bf.length, vial = bloodVial(ctx.base.c);
  const bEnt = bTarget ? { ...ent(bTarget.acc[0].id, bTarget.acc[0].m), fr: true } : null;
  const dTarget = dT[0] || null;
  const ancient = dTarget && ctx.bone !== 'Cranium' && !dTarget.f.breach && method.best && dTarget.acc.every(x => x.m.l >= RULES2.ancientMinLevel);
  const boneName = !dTarget ? null : dTarget.f.breach ? 'Altered Collarbone' : (ancient ? 'Ancient ' : 'Preserved ') + ctx.bone;
  const lichOk = dTarget && dTarget.f.lich && ctx.bone !== 'Rib' && ctx.bone !== 'Cranium';

  const plan = { tiers, up: upEss ? { ess: upEss.n, text: ctx.D.mods[upEss.id].x, alts: upEss.alts, target: upT.i } : null,
    swaps: sT.map(t => ({ ess: t.swap[0].n, text: ctx.D.mods[t.swap[0].id].x, g: t.g, note: t.swap[0].note, target: t.i })),
    des: dTarget ? { bone: boneName, lich: lichOk ? dTarget.f.lich : null, g: dTarget.g, text: dTarget.f.text, target: dTarget.i } : null,
    blood: bTarget ? { vial, n: bN, text: bTarget.f.text, target: bTarget.i } : null,
    omens: !!method.omens };

  const nG = 4096; const used = new Uint16Array(nG);
  function run(cap) {
    used.fill(0);
    const use = {}; const u = (n, q = 1) => { use[n] = (use[n] || 0) + q; };
    const mods = []; const cnt = [0, 0]; let acts = 0;
    const max = [lim.maxP, lim.maxS];
    const has = t => mods.some(m => m.t === t.i);
    const add = e => { mods.push(e); cnt[e.g]++; for (const g of e.grp) used[g]++; };
    const rem = i => { const e = mods[i]; mods.splice(i, 1); cnt[e.g]--; for (const g of e.grp) used[g]--; return e; };
    const free = e => { for (const g of e.grp) if (used[g]) return false; return true; };
    const rollFrom = (list, side, capP = max[0], capS = max[1]) => {
      const ok = e => (side == null || e.g === side) && cnt[e.g] < (e.g ? capS : capP) && free(e);
      for (let k = 0; k < 40; k++) { const e = list[(Math.random() * list.length) | 0]; if (e && ok(e)) return e; }
      const f = list.filter(ok); return f.length ? f[(Math.random() * f.length) | 0] : null;
    };
    const addRandom = (kind, side, capP, capS) => { const e = rollFrom(poolFor(minL(kind)), side, capP, capS); if (e) add(e); return !!e; };
    const nonTarget = m => m.t < 0;
    const pickIdx = pred => { const ix = []; mods.forEach((m, i) => { if (!m.fr && pred(m)) ix.push(i); }); return ix.length ? ix[(Math.random() * ix.length) | 0] : -1; }; // mody Fractured są nietykalne
    const forced = (id, t) => { const m = ctx.D.mods[id]; return { id, g: m.g, grp: m.gr.map(gid), l: m.l, t: t.accept.has(id) ? t.i : -1, ess: true }; };
    const clearConflict = e => { for (let i = mods.length - 1; i >= 0; i--) if (mods[i].grp.some(g => e.grp.includes(g))) rem(i); };

    // --- magic ---
    u(orbName('transmute', tiers.transmute)); addRandom('transmute', null, 1, 1);
    u(orbName('aug', tiers.aug)); addRandom('aug', null, 1, 1);
    // --- rare ---
    if (upEss) {
      const id = upIds[(Math.random() * upIds.length) | 0]; const e = forced(id, upT);
      clearConflict(e); if (cnt[e.g] >= max[e.g]) rem(pickIdx(m => m.g === e.g)); add(e); u(upEss.n);
    } else { u(orbName('regal', tiers.regal)); addRandom('regal', null); }
    // --- Bloodmark: w miejsce wybranego sufiksu, po przekuciu losowy mod Bloodforged (Fractured, jeden na przedmiot) ---
    if (bEnt) {
      // nietrafiony mod zostaje na stałe, więc każda nieudana próba to nowa baza doprowadzona do tego samego etapu
      let fails = 0; while (Math.random() >= 1 / bN && fails < 500) fails++;
      if (fails) { for (const n of Object.keys(use)) use[n] *= fails + 1; u(vial, fails); u(EXTRA_BASE, fails); }
      while (!cnt[1]) { u(orbName('exalt', tiers.exalt)); if (!addRandom('exalt', 1)) break; }
      let i = pickIdx(m => m.g === 1 && m.t < 0); if (i < 0) i = pickIdx(m => m.g === 1);
      if (i >= 0) rem(i);
      u(vial); add(bEnt);
    }

    while (acts++ < cap) {
      // a) mody tylko z esencji Perfect / skorumpowanych / alloyów
      const s = sT.find(t => !has(t));
      if (s) {
        const es = s.swap[0]; const e = forced(es.id, s); u(es.n);
        clearConflict(e);
        if (mods.length) {
          let side = null;
          if (cnt[e.g] >= max[e.g]) side = e.g;
          else if (method.omens && cnt[0] && cnt[1]) {
            const frac = g => mods.filter(m => m.g === g && nonTarget(m)).length / cnt[g];
            if (frac(0) !== frac(1)) { side = frac(0) > frac(1) ? 0 : 1; u(side ? 'Omen of Dextral Crystallisation' : 'Omen of Sinistral Crystallisation'); }
          }
          const i = pickIdx(m => side == null || m.g === side); if (i >= 0) rem(i);
        }
        add(e); continue;
      }
      // b) esencja "up" zgubiona przez chaos: nie da się jej użyć ponownie na rare -> cel musi się wylosować (albo jest nieosiągalny)
      // c) mody losowe
      const missR = rT.filter(t => !has(t)).concat(upT && upT.type === 'r' && !has(upT) && !rT.includes(upT) ? [upT] : []);
      if (upT && upT.type === 'u' && !has(upT)) return { ok: false, use, lostUp: true };
      if (missR.length) {
        const needs = [missR.some(t => t.g === 0), missR.some(t => t.g === 1)];
        const open = [cnt[0] < max[0], cnt[1] < max[1]];
        if ((needs[0] && open[0]) || (needs[1] && open[1])) {
          let side = null;
          if (method.omens && open[0] && open[1] && needs[0] !== needs[1]) { side = needs[0] ? 0 : 1; u(side ? 'Omen of Dextral Exaltation' : 'Omen of Sinistral Exaltation'); }
          u(orbName('exalt', tiers.exalt)); addRandom('exalt', side); continue;
        }
        // brak miejsca po potrzebnej stronie. Zanim zaczniesz Chaos: zapełnij drugą stronę (blokada),
        // żeby nowy mod z Chaosa zawsze trafiał po stronie, której brakuje (Chaos dodaje mod tylko tam, gdzie jest miejsce)
        if (method.omens && needs[0] !== needs[1]) {
          const other = needs[0] ? 1 : 0;
          if (open[other] && !(dTarget && !has(dTarget) && dTarget.g === other && cnt[other] + 1 >= max[other])) {
            u(other ? 'Omen of Dextral Exaltation' : 'Omen of Sinistral Exaltation'); u(orbName('exalt', tiers.exalt));
            addRandom('exalt', other); continue;
          }
        }
        // Chaos Orb (usuwa mod i dodaje nowy)
        const opts = [{ o: null, pred: () => true }];
        if (method.omens) {
          opts.push({ o: 'Omen of Sinistral Erasure', pred: m => m.g === 0 }, { o: 'Omen of Dextral Erasure', pred: m => m.g === 1 });
          const lo = Math.min(...mods.filter(m => !m.fr).map(m => m.l)); opts.push({ o: 'Omen of Whittling', pred: m => m.l === lo });
        }
        let best = null;
        for (const op of opts) {
          const set = mods.filter(m => !m.fr && op.pred(m)); if (!set.length) continue;
          const safe = set.filter(nonTarget).length / set.length;
          const useful = set.filter(m => needs[m.g] && nonTarget(m)).length / set.length;
          const score = useful + safe * 0.01 - (op.o ? 0.001 : 0);
          if (!best || score > best.score) best = { ...op, score };
        }
        if (best.o) u(best.o);
        u(orbName('chaos', tiers.chaos));
        const i = pickIdx(best.pred); if (i >= 0) rem(i);
        addRandom('chaos', null); continue;
      }
      // d) Desecration
      if (dTarget && !has(dTarget)) {
        const g = dTarget.g;
        if (cnt[g] >= max[g]) {
          if (method.omens) u(g ? 'Omen of Dextral Annulment' : 'Omen of Sinistral Annulment');
          u('Orb of Annulment');
          const i = pickIdx(m => (method.omens ? m.g === g : true)); if (i >= 0) rem(i);
          continue;
        }
        u(boneName);
        let side = null;
        if (cnt[0] < max[0] && cnt[1] < max[1]) {
          if (method.omens) { side = g; u(g ? 'Omen of Dextral Necromancy' : 'Omen of Sinistral Necromancy'); }
        } else side = g;
        if (method.omens && lichOk) u(lichOmen[dTarget.f.lich]);
        const dpool = desAll.filter(e => (dTarget.f.breach || !e.breach) && (!ancient || e.l >= RULES2.ancientMinLevel));
        const reveal = () => {
          const ok = e => (side == null ? cnt[e.g] < max[e.g] : e.g === side) && free(e);
          const cands = dpool.filter(ok); const opt = [];
          if (method.omens && lichOk) { const lc = cands.filter(e => e.lich === dTarget.f.lich); if (lc.length) opt.push(lc[(Math.random() * lc.length) | 0]); }
          while (opt.length < RULES2.revealOptions && opt.length < cands.length) { const e = cands[(Math.random() * cands.length) | 0]; if (!opt.includes(e)) opt.push(e); }
          return opt;
        };
        let opt = reveal();
        if (!opt.some(e => e.t === dTarget.i) && method.omens) { u('Omen of Abyssal Echoes'); opt = reveal(); }
        const hit = opt.find(e => e.t === dTarget.i);
        if (hit) { add(hit); continue; }
        u('Omen of Light'); u('Orb of Annulment'); // nietrafiony mod Desecrated zdejmujemy i próbujemy ponownie
        continue;
      }
      return { ok: true, use, mods: mods.length };
    }
    return { ok: false, use };
  }
  return { run, plan };
}

function slotsReason(ctx, T) {
  const p = T.filter(t => t.g === 0).length, s = T.filter(t => t.g === 1).length;
  if (p > ctx.lim.maxP || s > ctx.lim.maxS) return `Za dużo modów jednego typu: przedmiot mieści ${ctx.lim.maxP} prefiksy i ${ctx.lim.maxS} sufiksy.`;
  if (T.filter(t => t.type === 'd').length > RULES2.maxDesecrated) return 'Przedmiot może mieć tylko jeden mod Desecrated.';
  if (T.filter(t => t.type === 'b').length > 1) return 'Przedmiot może mieć tylko jeden Bloodmark, czyli jeden mod Bloodforged.';
  if (T.filter(t => t.type === 'u').length > 1) return 'Dwa wybrane mody da się zdobyć wyłącznie esencją zamieniającą Magic w Rare, a na przedmiot wchodzi tylko jedna taka esencja.';
  const x = T.find(t => t.type === 'x'); if (x) return `Mod „${x.f.text}” nie jest dostępny na tym item levelu żadną obsługiwaną metodą.`;
  const groups = new Map();
  for (const t of T) for (const g of t.acc[0].m.gr) { if (groups.has(g)) return `Mody „${groups.get(g)}” i „${t.f.text}” wykluczają się (ta sama grupa modów).`; groups.set(g, t.f.text); }
  return null;
}

export const METHODS2 = [
  { id: 'basic', label: 'Same orby', omens: false, up: false, best: false },
  { id: 'omens', label: 'Orby + omeny', omens: true, up: false, best: true },
  { id: 'essence', label: 'Esencja na start', omens: false, up: true, best: false },
  { id: 'essence-omens', label: 'Esencja na start + omeny', omens: true, up: true, best: true },
];

// price(name) -> cena w Exalted Orb albo null
export function evaluate(ctx, ilvl, targets, price = () => null, onProgress = () => {}, quality = 1) {
  const T = resolveTargets(ctx, targets, ilvl);
  const bad = slotsReason(ctx, T);
  if (bad) return [{ id: 'basic', feasible: false, reason: bad }];
  const RUNS = Math.max(40, Math.round(400 * quality)), CAP = 4000;
  const res = [];
  const forcedUp = T.some(t => t.type === 'u');
  const anyUp = T.some(t => t.type === 'r' && t.up.length);
  for (const method of METHODS2) {
    if (method.up && !anyUp) continue;
    onProgress('Liczę: ' + method.label);
    const sim = makeSim(ctx, ilvl, T, method, price);
    const tot = {}; let ok = 0; const costs = []; let acts = 0;
    for (let r = 0; r < RUNS; r++) {
      const out = sim.run(CAP);
      if (!out.ok) continue;
      ok++; let c = 0;
      for (const [n, q] of Object.entries(out.use)) { tot[n] = (tot[n] || 0) + q; c += q * (price(n) ?? 0); acts += q; }
      costs.push(c);
    }
    if (!ok) { res.push({ id: method.id, label: method.label, feasible: false, plan: sim.plan, reason: forcedUp ? 'Mod z esencji startowej ginie przy poprawkach Chaos Orbem i nie da się go przywrócić - przy tym zestawie ta metoda się nie domyka.' : `Żadna z ${RUNS} symulacji nie skończyła się w ${CAP} użyciach walut.` }); continue; }
    costs.sort((a, b) => a - b);
    res.push({
      id: method.id, label: method.label, feasible: true, plan: sim.plan, runs: RUNS, okRate: ok / RUNS,
      mats: Object.entries(tot).map(([n, q]) => [n, q / ok]).sort((a, b) => b[1] - a[1]),
      uses: acts / ok, med: costs[costs.length >> 1], p90: costs[Math.min(costs.length - 1, Math.floor(costs.length * 0.9))],
    });
  }
  return res;
}

// szansa trafienia konkretnego celu jednym losowym modem danej strony (przy równych wagach) - do opisu w instrukcji
export function slamOdds(ctx, ilvl, t, minL = 0) {
  const side = ctx.pool.filter(p => p.m.g === t.g && p.m.l <= ilvl && p.m.l >= minL);
  const hit = side.filter(p => t.accept.has(p.id));
  return { hit: hit.length, of: side.length, p: side.length ? hit.length / side.length : 0 };
}
export function revealOdds(ctx, ilvl, t, lich) {
  const pool = ctx.des.filter(d => d.m.g === t.g && d.m.l <= ilvl && (t.f.breach || !d.m.breach));
  const n = pool.length, k = Math.min(RULES2.revealOptions, n);
  let p = n ? k / n : 0;
  if (lich) { const nl = pool.filter(d => d.m.lich === lich).length; if (nl) p = 1 / nl + (1 - 1 / nl) * Math.min(1, (k - 1) / Math.max(1, n - 1)); }
  return { of: n, p };
}
