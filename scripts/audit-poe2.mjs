// Kontrola kompletności trybu PoE2: czy każdy mod z plików gry da się wybrać i czy symulacja potrafi go zrobić.
// Uruchom: node scripts/audit-poe2.mjs
import fs from 'node:fs';
import { makeCtx, evaluate, resolveTargets, poolRunes } from '../public/engine2.js';
const rd = n => JSON.parse(fs.readFileSync(new URL('../public/data2/' + n, import.meta.url)));
const D = { bases: rd('bases.json'), mods: rd('mods.json'), extras: rd('extras.json') };
const RUNE_TAGS = [...new Set(poolRunes(D).filter(r => r.tag).map(r => r.tag))];
console.log('pule z run:', poolRunes(D).map(r => `${r.n} (${r.cat}): ${r.text}`).join(' | '));
const seen = new Set(); let fams = 0, unreachable = [], infeasible = [], sims = 0;
const byClass = {};
for (const b of D.bases) {
  const ctx = makeCtx(D, b);
  for (const f of makeCtx(D, b, { tags: RUNE_TAGS }).families) for (const m of f.members) seen.add(m.id); // pule odblokowywane runami
  for (const f of ctx.families) { fams++; for (const m of f.members) seen.add(m.id); const t = resolveTargets(ctx, [{ key: f.key, minIdx: f.members.length - 1 }], 100)[0]; if (t.type === 'x') unreachable.push(b.n + ' | ' + f.text); }
  (byClass[b.c] ||= []).push(ctx);
}
const notSeen = Object.entries(D.mods).filter(([id]) => !seen.has(id));
console.log(`bazy: ${D.bases.length} | rodziny modów (baza × mod): ${fams} | bez żadnej metody: ${unreachable.length}`);
for (const k of ['n', 'd', 'e', 'b']) console.log(`  mody typu ${k}: ${Object.values(D.mods).filter(m => m.k === k).length}, niedostępne na żadnej bazie: ${notSeen.filter(([, m]) => m.k === k).length}`);
console.log('  przykłady niedostępnych:', notSeen.slice(0, 12).map(([id, m]) => `${id} [${m.sw.filter(w => w[1]).map(w => w[0]).join(',')}]`).join(' ; '));
// symulacja: na jednej bazie z każdej klasy każdy mod specjalny osobno (Desecrated, tylko esencja/alloy, Bloodforged) + 3 zestawy mieszane
for (const [cls, list] of Object.entries(byClass)) {
  const ctx = list[list.length - 1]; let ok = 0, bad = 0;
  const run = targets => { sims++; const r = evaluate(ctx, 100, targets, () => 1, () => {}, 0.1); if (r.some(x => x.feasible)) ok++; else { bad++; infeasible.push(`${cls} / ${ctx.base.n}: ${targets.map(t => ctx.families.find(f => f.key === t.key).text.split('\n')[0]).join(' + ')} -> ${r[0].reason}`); } };
  for (const f of ctx.families.filter(f => f.kind !== 'n')) run([{ key: f.key, minIdx: f.members.length - 1 }]);
  const P = ctx.families.filter(f => f.kind === 'n' && f.g === 0), S = ctx.families.filter(f => f.kind === 'n' && f.g === 1);
  const pick = (a, i) => a.length ? [{ key: a[i % a.length].key, minIdx: 1 }] : [];
  for (let i = 0; i < 3; i++) run([...pick(P, i * 3), ...pick(S, i * 5 + 1)]);
  console.log(`  ${cls.padEnd(15)} baz ${String(list.length).padStart(3)} | losowe ${String(P.length + S.length).padStart(3)} | desecrated ${String(ctx.families.filter(f => f.kind === 'd').length).padStart(2)} | esencja/alloy ${String(ctx.families.filter(f => f.kind === 'e').length).padStart(2)} | bloodforged ${String(ctx.families.filter(f => f.kind === 'b').length).padStart(2)} | symulacje ok ${ok}, nieudane ${bad}`);
}
console.log(`symulacji: ${sims} | nieudanych: ${infeasible.length}`); for (const x of infeasible.slice(0, 25)) console.log('   ', x);
console.log('bez metody:', unreachable.slice(0, 10).join(' ; '));
