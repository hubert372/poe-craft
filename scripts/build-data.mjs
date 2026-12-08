// Buduje kompaktowe dane aplikacji z repozytorium repoe-fork/poe1 (dane z klienta gry).
// Użycie:  node scripts/build-data.mjs [ścieżka_do_folderu_z_danymi_RePoE]
// Bez argumentu skrypt sam pobiera aktualne dane przez git do folderu .cache/
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public', 'data');
const FILES = ['base_items', 'mods', 'essences', 'fossils', 'crafting_bench_options', 'item_classes'];

function fetchData() {
  const dir = path.join(ROOT, '.cache', 'poe1');
  const git = (args, cwd) => execFileSync('git', args, { cwd, stdio: 'inherit' });
  if (!fs.existsSync(path.join(dir, '.git'))) {
    fs.mkdirSync(path.dirname(dir), { recursive: true });
    git(['clone', '--depth', '1', '--filter=blob:none', '--no-checkout', 'https://github.com/repoe-fork/poe1.git', dir]);
  }
  git(['fetch', '--depth', '1', 'origin', 'master'], dir);
  git(['sparse-checkout', 'set', '--no-cone', ...FILES.map(f => `/data/${f}.json`), '/version.txt'], dir);
  git(['checkout', '-f', '--detach', 'FETCH_HEAD'], dir);
  return path.join(dir, 'data');
}

const SRC = process.argv[2] || fetchData();
const load = n => JSON.parse(fs.readFileSync(path.join(SRC, n + '.json'), 'utf8'));
const [bases, mods, essences, fossils, bench, itemClasses] = FILES.map(load);
let version = 'nieznana';
try { version = fs.readFileSync(path.join(SRC, '..', 'version.txt'), 'utf8').trim(); } catch {}

// ---------- bazy ----------
const DOMAINS = new Set(['item', 'flask', 'jewel', 'abyss_jewel']);
const SKIP_CLASS = new Set(['HiddenItem', 'FishingRod']);
const outBases = [];
for (const [id, b] of Object.entries(bases)) {
  if (!DOMAINS.has(b.domain) || b.release_state !== 'released' || SKIP_CLASS.has(b.item_class)) continue;
  if (!b.name) continue;
  const dds = b.visual_identity?.dds_file || '';
  outBases.push({
    id, n: b.name, c: b.item_class, dm: b.domain, t: b.tags, d: b.drop_level,
    i: dds.replace(/\.dds$/, ''),
    p: pickProps(b.properties),
    im: (b.implicits || []).map(x => (mods[x]?.text || '').replace(/\[(?:[^\]|]*\|)?([^\]]*)\]/g, '$1')).filter(Boolean),
    r: b.requirements ? [b.requirements.level || 0, b.requirements.strength || 0, b.requirements.dexterity || 0, b.requirements.intelligence || 0] : null,
  });
}
function pickProps(p) {
  if (!p) return null;
  const o = {};
  for (const k of ['armour', 'evasion', 'energy_shield', 'ward', 'block', 'attack_time', 'critical_strike_chance', 'physical_damage_min', 'physical_damage_max']) {
    const v = p[k];
    if (v == null) continue;
    o[k] = typeof v === 'object' ? [v.min, v.max] : v;
  }
  return Object.keys(o).length ? o : null;
}
outBases.sort((a, b) => a.c.localeCompare(b.c) || a.d - b.d || a.n.localeCompare(b.n));

// ---------- esencje ----------
const outEss = Object.entries(essences).map(([id, e]) => ({
  id, n: e.name, l: e.level, ilr: e.item_level_restriction, m: e.mods,
  cor: !!e.type?.is_corruption_only,
}));
const essMods = new Set(outEss.flatMap(e => Object.values(e.m)));

// ---------- fossile ----------
const outFos = [];
for (const [id, f] of Object.entries(fossils)) {
  if (!/Fossil$/.test(f.name || '')) continue;
  const special = !!(f.forced_mods.length || f.mirrors || f.rolls_lucky || f.changes_quality || f.rolls_white_sockets ||
    f.corrupted_essence_chance || (!f.positive_mod_weights.length && !f.negative_mod_weights.length && !f.added_mods.length));
  outFos.push({
    id, n: f.name, special,
    pos: f.positive_mod_weights.map(x => [x.tag, x.weight]),
    neg: f.negative_mod_weights.map(x => [x.tag, x.weight]),
    add: f.added_mods, allow: f.allowed_tags, forbid: f.forbidden_tags,
    desc: Object.values(f.descriptions || {}),
  });
}
const fosMods = new Set(outFos.flatMap(f => f.add));

// ---------- bench ----------
const curName = id => bases[id]?.name || id.split('/').pop();
const outBench = [];
for (const o of bench) {
  const mid = o.actions?.add_explicit_mod;
  if (!mid || !mods[mid]) continue;
  outBench.push({ m: mid, cl: o.item_classes, cost: Object.entries(o.cost).map(([k, v]) => [curName(k), v]), master: o.master, tier: o.bench_tier });
}
const benchMods = new Set(outBench.map(b => b.m));

// ---------- mody ----------
const MOD_DOMAINS = new Set(['item', 'flask', 'jewel', 'abyss_jewel', 'delve', 'crafted']);
const outMods = {};
for (const [id, m] of Object.entries(mods)) {
  if (m.generation_type !== 'prefix' && m.generation_type !== 'suffix') continue;
  if (!MOD_DOMAINS.has(m.domain)) continue;
  const aspect = /^Grants(Cat|Bird|Spider|Crab)AspectCrafted(30)?_*$/.test(id);
  const referenced = essMods.has(id) || fosMods.has(id) || benchMods.has(id) || aspect;
  const spawnable = m.spawn_weights.some(w => w.weight > 0);
  if (m.domain === 'crafted' && !benchMods.has(id)) continue;
  if (!referenced && !spawnable) continue;
  const o = {
    g: m.generation_type === 'prefix' ? 0 : 1,
    nm: m.name, x: (m.text || '').replace(/\[(?:[^\]|]*\|)?([^\]]*)\]/g, '$1'), gr: m.groups, l: m.required_level, dm: m.domain,
    sw: m.spawn_weights.map(w => [w.tag, w.weight]),
    tg: m.implicit_tags,
    st: m.stats.map(s => [s.id, s.min, s.max]),
  };
  if (m.generation_weights.length) o.gw = m.generation_weights.map(w => [w.tag, w.weight]);
  if (m.is_essence_only) o.eo = 1;
  outMods[id] = o;
}

// ---------- klasy / influence ----------
const INF = { shaper: 'Shaper', elder: 'Elder', crusader: 'Crusader', eyrie: 'Redeemer', basilisk: 'Hunter', adjudicator: 'Warlord' };
const outClasses = {};
for (const c of new Set(outBases.map(b => b.c))) {
  const ic = itemClasses[c] || {};
  const inf = {};
  for (const t of ic.influence_tags || []) {
    const key = Object.keys(INF).find(k => t.endsWith('_' + k));
    if (key) inf[INF[key]] = t;
  }
  outClasses[c] = { name: ic.name || c, inf };
}

fs.mkdirSync(OUT, { recursive: true });
const write = (n, d) => { fs.writeFileSync(path.join(OUT, n), JSON.stringify(d)); return (fs.statSync(path.join(OUT, n)).size / 1024).toFixed(0) + ' KB'; };
console.log('bases   ', outBases.length, write('bases.json', outBases));
console.log('mods    ', Object.keys(outMods).length, write('mods.json', outMods));
console.log('extras  ', write('extras.json', { version, built: new Date().toISOString(), classes: outClasses, essences: outEss, fossils: outFos, bench: outBench }));
console.log('Wersja danych gry:', version);
