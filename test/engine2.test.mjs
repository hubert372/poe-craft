// Test silnika PoE2.  Uruchom: npm test
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { makeCtx, evaluate, ilvlInfo, resolveTargets, slamOdds, revealOdds } from '../public/engine2.js';

const rd = n => JSON.parse(fs.readFileSync(new URL('../public/data2/' + n, import.meta.url)));
const D = { bases: rd('bases.json'), mods: rd('mods.json'), extras: rd('extras.json') };
const base = n => D.bases.find(b => b.n === n);
const fam = (ctx, re, g, kind) => ctx.families.find(f => re.test(f.text) && (g == null || f.g === g) && (!kind || f.kind === kind));
console.log('PoE2 dane gry:', D.extras.version, '| bazy:', D.bases.length, '| mody:', Object.keys(D.mods).length);

// 1) Łuk: pula, esencje, desecrated
{
  const ctx = makeCtx(D, base('Crude Bow'));
  const phys = fam(ctx, /increased Physical Damage$/, 0), as = fam(ctx, /increased Attack Speed$/, 1);
  assert.ok(phys && as, 'podstawowe rodziny modów łuku');
  assert.ok(as.ess.some(e => e.n === 'Greater Essence of Haste'), 'Essence of Haste daje attack speed na łuku');
  const des = ctx.families.filter(f => f.kind === 'd');
  assert.ok(des.length > 5 && des.some(f => f.lich), 'łuk ma mody Desecrated z lichami');
  const perf = fam(ctx, /Level of all Attack Skills/, null, 'e');
  assert.ok(perf, 'mod tylko z Perfect Essence of Battle jest do wyboru');
  console.log(`  łuk: ${ctx.families.filter(f => f.kind === 'n').length} rodzin losowych, ${des.length} desecrated, ${ctx.families.filter(f => f.kind === 'e').length} tylko z esencji/alloya`);

  const t = [{ key: phys.key, minIdx: 2 }, { key: as.key, minIdx: 2 }];
  const { min, rec } = ilvlInfo(ctx, t); assert.ok(rec >= min && min > 1);
  const T = resolveTargets(ctx, t, rec); const o = slamOdds(ctx, rec, T[0]);
  assert.ok(o.hit === 3 && o.of > 10, 'szansa slamu liczona z puli');
  const res = evaluate(ctx, rec, t, () => 1, () => {}, 0.3);
  const by = Object.fromEntries(res.map(r => [r.id, r]));
  assert.ok(by.basic.feasible && by.omens.feasible && by['essence-omens'].feasible, 'metody wykonalne');
  assert.ok(by.omens.uses < by.basic.uses, 'omeny zmniejszają liczbę użyć walut');
  assert.equal(by['essence-omens'].plan.up.target, 1, 'esencja startowa bierze attack speed');
  console.log('  ' + res.map(r => `${r.label}: śr. ${r.uses.toFixed(1)} użyć`).join(' | '));

  // 2) mod z Perfect Essence + Desecrated
  const d = des.find(f => f.lich && f.g === 1) || des[0];
  const t2 = [{ key: phys.key, minIdx: 3 }, { key: perf.key, minIdx: perf.members.length - 1 }, { key: d.key, minIdx: 0 }];
  const r2 = evaluate(ctx, 82, t2, () => 1, () => {}, 0.3).find(r => r.id === 'omens');
  assert.ok(r2.feasible && r2.plan.swaps.length === 1 && r2.plan.des, 'plan zawiera esencję Perfect i Desecration');
  assert.ok(r2.mats.some(([n]) => /Jawbone/.test(n)) && r2.mats.some(([n]) => n === 'Perfect Essence of Battle'));
  const ro = revealOdds(ctx, 82, resolveTargets(ctx, t2, 82)[2], null); assert.ok(ro.p > 0 && ro.p <= 1);
  console.log(`  perfect + desecrated: ${r2.plan.swaps[0].ess}, ${r2.plan.des.bone}, śr. ${r2.uses.toFixed(1)} użyć`);
}

// 3) limity i konflikty
{
  const ctx = makeCtx(D, base('Crude Bow'));
  const pre = ctx.families.filter(f => f.g === 0 && f.kind === 'n').slice(0, 4).map(f => ({ key: f.key, minIdx: 0 }));
  assert.equal(evaluate(ctx, 82, pre)[0].feasible, false, '4 prefiksy się nie mieszczą');
}

// 4) biżuteria, jewele i każda baza
{
  const ring = makeCtx(D, D.bases.find(b => b.c === 'Ring'));
  assert.ok(ring.bone === 'Collarbone' && ring.families.some(f => f.kind === 'd' && f.breach), 'pierścień: Collarbone i mody z Altered Collarbone');
  const jw = makeCtx(D, base('Ruby')); assert.ok(jw.lim.maxP === 2 && jw.families.length > 20, 'jewel: 2+2 i własna pula');
  let empty = [];
  for (const b of D.bases) { const c = makeCtx(D, b); if (!c.families.some(f => f.kind === 'n')) empty.push(b.n); }
  console.log('  bazy bez modów losowych:', empty.length, empty.slice(0, 6).join(', '));
  assert.ok(empty.length < 40);
}
// 5) liga Conquerors: mod Bloodforged z Bloodmarka
{
  const ctx = makeCtx(D, base('Crude Bow'));
  const bf = ctx.families.filter(f => f.kind === 'b');
  assert.ok(bf.length >= 3 && bf.every(f => f.g === 1), 'łuk ma sufiksy Bloodforged');
  const as = fam(ctx, /increased Attack Speed$/, 1);
  const res = evaluate(ctx, 82, [{ key: bf[0].key, minIdx: 0 }, { key: as.key, minIdx: 3 }], () => 1, () => {}, 0.5).find(r => r.id === 'omens');
  assert.ok(res.feasible && res.plan.blood && res.plan.blood.n === bf.length, 'plan zawiera Bloodmark');
  const vial = res.mats.find(([n]) => n === res.plan.blood.vial)[1];
  assert.ok(Math.abs(vial - bf.length) < bf.length * 0.5, 'średnia liczba Bloodviali ~ liczba możliwych modów');
  assert.equal(evaluate(ctx, 82, bf.slice(0, 2).map(f => ({ key: f.key, minIdx: 0 })))[0].feasible, false, 'tylko jeden Bloodmark');
  console.log(`  bloodforged: ${bf.length} modów na łuku, ${res.plan.blood.vial} śr. ${vial.toFixed(1)} szt.`);
}
console.log('OK - testy PoE2 przeszły');
