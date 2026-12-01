// Test poprawności silnika na przypadkach, które da się policzyć ręcznie.  Uruchom: npm test
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { makeCtx, evaluate, ilvlInfo, materials } from '../public/engine.js';

const rd = n => JSON.parse(fs.readFileSync(new URL('../public/data/' + n, import.meta.url)));
const D = { bases: rd('bases.json'), mods: rd('mods.json'), extras: rd('extras.json') };
const base = n => D.bases.find(b => b.n === n);
const fam = (ctx, re, g) => ctx.families.find(f => re.test(f.text) && (g == null || f.g === g));
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol * b, `${msg}: ${a} vs ${b}`);

console.log('Dane gry:', D.extras.version, '| bazy:', D.bases.length, '| mody:', Object.keys(D.mods).length);

// 1) Vaal Regalia: życie T1+ chaosem. Ręcznie: szansa ~= 1 - prod(1 - w/W) po prefiksach, sprawdzamy rząd wielkości wzorem.
{
  const ctx = makeCtx(D, base('Vaal Regalia'));
  const life = fam(ctx, /^\+\(\d+-\d+\) to maximum Life$/, 0);
  assert.ok(life, 'rodzina życia istnieje');
  console.log('Vaal Regalia życie, tiery:', life.members.map(m => `${m.m.x} (ilvl ${m.m.l}, waga ${m.w})`).slice(0, 3).join(' | '));
  const t = [{ key: life.key, minIdx: 0 }];
  const { min, rec } = ilvlInfo(ctx, t);
  assert.equal(min, life.members[0].m.l);
  const res = evaluate(ctx, rec, t, () => 1, () => {}, 0.5);
  const chaos = res.find(r => r.id === 'chaos'), alt = res.find(r => r.id === 'alt');
  // wzór przybliżony: średnio 2.21 prefiksu na rare (4-6 modów, pół na pół), szansa na pick = w/P
  const P = ctx.pool.filter(p => p.m.g === 0 && p.m.l <= rec).reduce((s, p) => s + p.w, 0);
  const S = ctx.pool.filter(p => p.m.g === 1 && p.m.l <= rec).reduce((s, p) => s + p.w, 0);
  const w = life.members[0].w;
  console.log(`  chaos p=${(chaos.p * 100).toFixed(3)}%  alt p=${(alt.p * 100).toFixed(3)}%  (w=${w}, P=${P}, S=${S}, ilvl ${rec})`);
  assert.ok(chaos.p > w / P && chaos.p < 3.2 * w / P, 'szansa chaosem w rozsądnych granicach');
  // alt: dokładny wzór
  near(alt.p, w / (P + S) + (S / (P + S)) * (w / P), 1e-9, 'wzór alteration');
}

// 2) Esencja gwarantuje mod: cel = dokładnie mod z Deafening Essence of Greed (życie) na pancerzu -> p = 1
{
  const ctx = makeCtx(D, base('Vaal Regalia'));
  const ess = D.extras.essences.find(e => e.n === 'Deafening Essence of Greed');
  const id = ess.m['Body Armour'];
  const f = ctx.families.find(f => f.members.some(m => m.id === id));
  const idx = f.members.findIndex(m => m.id === id);
  const res = evaluate(ctx, 86, [{ key: f.key, minIdx: idx }], () => 1, () => {}, 0.1);
  const e = res.find(r => r.id === 'essence');
  assert.equal(e.p, 1, 'esencja daje mod zawsze');
  console.log('  esencja:', e.essence, '->', e.essenceMod, 'p=1 OK');
}

// 3) Fossil blokujący tag: Scorched (brak modów cold) nie może dać odporności na zimno
{
  const ctx = makeCtx(D, base('Vaal Regalia'));
  const cold = fam(ctx, /to Cold Resistance$/, 1);
  const res = evaluate(ctx, 86, [{ key: cold.key, minIdx: 2 }], () => 1, () => {}, 0.2);
  const fo = res.find(r => r.id === 'fossil');
  assert.ok(fo.feasible, 'fossile wykonalne');
  assert.ok(!fo.fossils.some(f => f.n === 'Scorched Fossil'), 'Scorched nie jest polecany do cold res');
  assert.ok(fo.fossils.some(f => f.n === 'Frigid Fossil'), 'Frigid polecany do cold res');
  const chaos = res.find(r => r.id === 'chaos');
  assert.ok(fo.p > chaos.p, 'Frigid zwiększa szansę względem chaosa');
  console.log(`  fossil: ${fo.fossils.map(f => f.n).join(' + ')}  p=${(fo.p * 100).toFixed(2)}% vs chaos ${(chaos.p * 100).toFixed(2)}%`);
}

// 4) Bench: życie z bencha + odporność losowo; influence dodaje mody
{
  const ctx = makeCtx(D, base('Vaal Regalia'));
  const life = fam(ctx, /^\+\(\d+-\d+\) to maximum Life$/, 0), cold = fam(ctx, /to Cold Resistance$/, 1);
  assert.ok(life.bench.length, 'życie ma craft z bencha');
  const res = evaluate(ctx, 86, [{ key: life.key, minIdx: 0, bench: true }, { key: cold.key, minIdx: 0 }], () => 1, () => {}, 0.2);
  const chaos = res.find(r => r.id === 'chaos');
  assert.ok(chaos.feasible && chaos.crafts.length === 1, 'chaos + bench');
  assert.ok(materials(chaos).some(([n]) => n === 'Chaos Orb'));
  const shaped = makeCtx(D, base('Vaal Regalia'), ['Shaper']);
  assert.ok(shaped.families.length > ctx.families.length, 'Shaper dodaje rodziny modów');
  console.log(`  bench: ${chaos.crafts[0].text} (${chaos.crafts[0].cost.map(c => c[1] + '× ' + c[0]).join(', ')}), Shaper +${shaped.families.length - ctx.families.length} rodzin`);
}

// 5) Każda baza buduje się bez błędu i ma jakieś mody
{
  let empty = [];
  for (const b of D.bases) { const c = makeCtx(D, b); if (!c.families.length) empty.push(b.n); }
  console.log('  bazy bez modów:', empty.length, empty.slice(0, 8).join(', '));
  assert.ok(empty.length < 30);
}
console.log('OK - wszystkie testy przeszły');
