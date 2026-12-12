// Buduje dane trybu PoE2 z repozytorium repoe-fork/poe2 (pliki klienta gry) + ręcznej tabeli esencji.
// Użycie:  node scripts/build-data-poe2.mjs [ścieżka_do_folderu_data]   (bez argumentu pobiera dane gitem do .cache/)
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ESSENCES, classesOf } from './poe2-essences.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public', 'data2');
const FILES = ['base_items', 'mods', 'augments', 'item_classes', 'keywords'];

function fetchData() {
  const dir = path.join(ROOT, '.cache', 'poe2');
  const git = (args, cwd) => execFileSync('git', args, { cwd, stdio: 'inherit' });
  if (!fs.existsSync(path.join(dir, '.git'))) {
    fs.mkdirSync(path.dirname(dir), { recursive: true });
    git(['clone', '--depth', '1', '--filter=blob:none', '--no-checkout', 'https://github.com/repoe-fork/poe2.git', dir]);
  }
  git(['fetch', '--depth', '1', 'origin', 'master'], dir);
  git(['sparse-checkout', 'set', '--no-cone', ...FILES.map(f => `/data/${f}.json`), '/version.txt'], dir);
  git(['checkout', '-f', '--detach', 'FETCH_HEAD'], dir);
  return path.join(dir, 'data');
}
const SRC = process.argv[2] || fetchData();
const load = n => JSON.parse(fs.readFileSync(path.join(SRC, n + '.json'), 'utf8'));
const [bases, mods, augments, itemClasses, keywords] = FILES.map(load);
// przypisanie esencja -> id moda z poprzedniej wersji danych: gdy patch zmienia wartości moda, tekst z tabeli przestaje pasować, a id zostaje
const ESS_IDS = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts', 'poe2-essence-ids.json'), 'utf8'));
let version = 'nieznana';
try { version = fs.readFileSync(path.join(SRC, '..', 'version.txt'), 'utf8').trim(); } catch {}

const clean = s => (s || '').replace(/\[(?:[^\]|]*\|)?([^\]]*)\]/g, '$1').replace(/\r/g, '');
const norm = s => clean(s).replace(/—/g, '-').replace(/\s*\n\s*/g, ' / ').replace(/\s+/g, ' ').trim().toLowerCase();

// ---------- bazy ----------
const EQUIP = ['One Hand Mace', 'Two Hand Mace', 'Warstaff', 'Spear', 'Bow', 'Crossbow', 'One Hand Sword', 'Two Hand Sword', 'One Hand Axe', 'Two Hand Axe',
  'Dagger', 'Claw', 'Flail', 'Talisman', 'TrapTool', 'Wand', 'Staff', 'Sceptre', 'Body Armour', 'Helmet', 'Gloves', 'Boots', 'TowerShield', 'CrestShield', 'Targe', 'Buckler', 'Focus',
  'Ring', 'Amulet', 'Belt', 'Quiver', 'Jewel'];
const outBases = [];
for (const [id, b] of Object.entries(bases)) {
  if (!EQUIP.includes(b.item_class) || b.release_state !== 'released' || !b.name) continue;
  if (/\[DNT\]/.test(b.name) || b.tags.includes('demigods') || id.endsWith('JewelTimeless')) continue;
  if (b.item_class !== 'Jewel' && b.tags.includes('not_for_sale')) continue;
  const p = b.properties || {}, props = {};
  for (const k of ['armour', 'evasion', 'energy_shield', 'ward', 'block', 'attack_time', 'critical_strike_chance', 'physical_damage_min', 'physical_damage_max']) {
    const v = p[k]; if (v != null) props[k] = typeof v === 'object' ? [v.min, v.max] : v;
  }
  outBases.push({
    id, n: b.name, c: b.item_class, dm: b.item_class === 'Jewel' ? 'misc' : 'item', t: b.tags, d: b.drop_level,
    i: (b.visual_identity?.dds_file || '').replace(/\.dds$/, ''),
    im: (b.implicits || []).map(x => clean(mods[x]?.text)).filter(Boolean),
    sk: (b.skills_granted || []).map(x => bases[x]?.name).filter(Boolean),
    ski: (b.skills_granted || []).filter(x => bases[x]?.name).map(x => { const d = bases[x].visual_identity?.dds_file || ''; return /BlankGem/.test(d) ? '' : d.replace(/\.dds$/, ''); }),
    p: Object.keys(props).length ? props : null,
    r: b.requirements ? [b.requirements.level || 0, b.requirements.strength || 0, b.requirements.dexterity || 0, b.requirements.intelligence || 0] : null,
  });
}
outBases.sort((a, b) => EQUIP.indexOf(a.c) - EQUIP.indexOf(b.c) || a.d - b.d || a.n.localeCompare(b.n));
const classTags = {}; // klasa -> zbiór tagów jej baz (do dopasowań)
for (const b of outBases) { const s = (classTags[b.c] ||= new Set()); for (const t of b.t) s.add(t); }

// ---------- mody ----------
const firstMatch = (sw, tags) => { for (const w of sw) if (tags.has(w.tag)) return w.weight; return 0; };
const outMods = {};
const put = (id, m, k, extra = {}) => {
  outMods[id] = {
    g: m.generation_type === 'prefix' ? 0 : 1, nm: m.name || '', x: clean(m.text), gr: m.groups, l: m.required_level, dm: m.domain, k,
    sw: m.spawn_weights.map(w => [w.tag, w.weight]), tg: m.implicit_tags, st: m.stats.map(s => [s.id, s.min, s.max]), ...extra,
  };
};
const isAffix = m => m.generation_type === 'prefix' || m.generation_type === 'suffix';
for (const [id, m] of Object.entries(mods)) {
  if (!isAffix(m) || !m.text) continue;
  if ((m.domain === 'item' || m.domain === 'misc') && m.spawn_weights.some(w => w.weight > 0) && !/^Essence/.test(id)) put(id, m, 'n');
  else if (m.domain === 'conquerors') {
    // mody Bloodforged (liga Conquerors of Wraeclast): powstają z Bloodmarka po przekuciu
    const tags = m.spawn_weights.filter(w => w.weight > 0).map(w => w.tag);
    if (tags.length) put(id, m, 'b', { sw: tags.map(t => [t, 1]) });
  }
  else if (m.domain === 'desecrated') {
    const tags = m.spawn_weights.filter(w => w.weight > 0).map(w => w.tag);
    if (tags.some(t => /^(map|heart_unique|historic_abyss|watcher_abyss|kulemak)/.test(t)) || !tags.length) continue;
    const lich = tags.includes('ulaman_mod') ? 'Ulaman' : tags.includes('amanamu_mod') ? 'Amanamu' : tags.includes('kurgal_mod') ? 'Kurgal' : null;
    const breach = tags.includes('breach_desecration');
    const bc = breach ? (id.match(/GenesisTree(Belt|Ring|Amulet)/) || [])[1] : null;
    if (breach && !bc) continue;
    put(id, m, 'd', { lich, ...(breach ? { breach: 1, sw: [[bc.toLowerCase(), 1]] } : { sw: tags.filter(t => !t.endsWith('_mod')).map(t => [t, 1]) }) });
  }
}

// ---------- esencje i alloye: dopasowanie tekstu z tabeli do modów z plików gry ----------
const byText = new Map();
for (const [id, m] of Object.entries(mods)) {
  if (!isAffix(m) || !m.text || !['item', 'misc'].includes(m.domain)) continue;
  const k = norm(m.text); (byText.get(k) || byText.set(k, []).get(k)).push(id);
}
const tagsOfClass = c => classTags[c] || new Set();
// mody tekstowe (nie ma ich w plikach gry): czy to prefiks (0) czy sufiks (1). Celestial: jak dawna wersja z Attack Speed (prefiks).
const PSEUDO_G = { 'Allocates a random Notable Passive Skill': 0, '+(327-427) to Accuracy Rating / (5-8)% increased Critical Hit Chance': 0 };
const outEss = []; const misses = []; const byId = [];
for (const [name, kind, rows, note] of ESSENCES) {
  const by = {};
  for (const [grp, texts] of Object.entries(rows)) for (const cls of classesOf(grp)) {
    const alts = [];
    for (const text of [].concat(texts)) {
      // 1) to samo id moda co w poprzedniej wersji danych (id są stabilne, patche zmieniają tylko wartości)
      const prev = (ESS_IDS[name] || {})[cls] || (['TowerShield', 'CrestShield', 'Targe'].includes(cls) ? (ESS_IDS[name] || {}).Shield : null);
      const k = [].concat(texts).indexOf(text);
      let id = prev && prev[k] && mods[prev[k]]?.text ? prev[k] : null;
      if (id && norm(mods[id].text) !== norm(text)) byId.push(`${name} | ${cls} | ${text}  ->  ${clean(mods[id].text).replace(/\n/g, ' / ')}`);
      // 2) inaczej dopasowanie po tekście z tabeli
      if (!id) {
        const cands = byText.get(norm(text)) || [];
        id = cands.find(c => firstMatch(mods[c].spawn_weights, tagsOfClass(cls)) > 0) || cands.find(c => /Essence|Alloy|Verisium/i.test(c)) || cands[0];
      }
      if (id) { if (!outMods[id]) put(id, mods[id], 'e'); }
      else {
        // tekstu nie ma w plikach gry (np. zmiana z patcha nowszego niż dane) - mod "tekstowy"
        id = `x:${name}:${text}`;
        if (!outMods[id]) { outMods[id] = { g: PSEUDO_G[text] ?? 1, nm: '', x: text, gr: ['x:' + norm(text).replace(/[\d().+%-]+/g, '#')], l: 1, dm: 'item', k: 'e', sw: [], tg: [], st: [['x:' + norm(text).replace(/[\d().+%-]+/g, '#'), 0, 0]] }; misses.push(`${name} | ${cls} | ${text}`); }
      }
      alts.push(id);
    }
    by[cls] = alts;
  }
  const b = Object.values(bases).find(x => x.name === name);
  outEss.push({ n: name, kind, by, note: note || null, desc: clean(b?.properties?.description), alloy: /Alloy/.test(name) ? 1 : 0, known: !!b });
}

// ---------- korupcja (Vaal Orb): enchanty ----------
const outCorrupt = Object.entries(mods).filter(([, m]) => m.domain === 'item' && m.generation_type === 'corrupted' && m.text)
  .map(([, m]) => ({ x: clean(m.text), sw: m.spawn_weights.map(w => [w.tag, w.weight]) }));

// ---------- waluty do opisu opcji ----------
const CUR = [
  ['Podstawowe', /^Currency(UpgradeToMagic\d?|AddModToMagic\d?|UpgradeMagicToRare\d?|AddModToRare\d?|RerollRare\d?|RemoveMod|UpgradeToRare|ModValues|UpgradeRandomly|Duplicate)$/],
  ['Blokowanie i podgląd', /^Currency(FractureRare|HinekorasLock)$/],
  ['Korupcja', /^CurrencyCorrupt$/],
  ['Jakość', /^Currency(WeaponQuality|ArmourQuality|MagicQuality)$/],
  ['Gniazda', /^CurrencyAddEquipmentSocket$/],
  ['Fluxy (odporności)', /^CurrencyArcaneFlux/],
  ['Catalysty (biżuteria)', /^CurrencyJewelleryQuality/],
  ['Catalysty (jewele)', /^CurrencyJewelQuality/],
  ['Kości (Desecration)', /^AbyssalBenchTicket/],
  ['Omeny', /^Omen(On(Abyss|Alchemy|Annul|Chaos(LowestLevelMod|Prefix|Suffix)|Divine|Exalt|PerfectEssence|Regal|Vaal)|Recombination)/],
  ['Liquid Emotions (jewele)', /^(Endgame)?DistilledEmotion/],
  ['Liga Conquerors: Forgemark i Bloodmark', /^ConquerorsReforge(?!.*Quest$)/],
  ['Świątynia Atziri (Vaal)', /^Currency(Incursion(DoubleCorrupt|MutateCorruptionEnchant\w+|WeaponOrArmourQualityHigh|MartialWeaponQuality|CasterWeaponQuality|JewelleryQuality|ExtractAllSocketablesCurrency)|UpgradeInherentTo20)$/],
];
const outCur = [];
for (const [id, b] of Object.entries(bases)) {
  if (b.release_state !== 'released' || !['StackableCurrency', 'Omen'].includes(b.item_class)) continue;
  const s = id.split('/').pop(); const cat = CUR.find(([, re]) => re.test(s));
  if (cat && b.name && !/\[DNT/.test(b.name)) outCur.push({ n: b.name, cat: cat[0], desc: clean(b.properties?.description).replace(/\n/g, ' '), id: s });
}
outCur.sort((a, b) => CUR.findIndex(c => c[0] === a.cat) - CUR.findIndex(c => c[0] === b.cat) || a.id.localeCompare(b.id, 'en', { numeric: true }));

// ---------- augmenty (runy, soul core, idole) ----------
const outAug = [];
for (const [id, a] of Object.entries(augments)) {
  const b = bases[id]; if (!b || !b.name || b.release_state !== 'released') continue;
  const cats = {};
  for (const [c, v] of Object.entries(a.categories || {})) cats[c] = { x: (v.stat_text || []).map(clean), b: (v.bonded_stat_text || []).map(clean) };
  outAug.push({ n: b.name, type: clean(a.type_name), l: a.required_level, lim: clean(a.limit || ''), cats });
}
outAug.sort((a, b) => a.type.localeCompare(b.type) || a.l - b.l || a.n.localeCompare(b.n));

const classes = {}; for (const c of EQUIP) if (outBases.some(b => b.c === c)) classes[c] = itemClasses[c]?.name || c;

fs.mkdirSync(OUT, { recursive: true });
const write = (n, d) => { fs.writeFileSync(path.join(OUT, n), JSON.stringify(d)); return (fs.statSync(path.join(OUT, n)).size / 1024).toFixed(0) + ' KB'; };
console.log('bazy    ', outBases.length, write('bases.json', outBases));
console.log('mody    ', Object.keys(outMods).length, write('mods.json', outMods), '| zwykłe', Object.values(outMods).filter(m => m.k === 'n').length, '| desecrated', Object.values(outMods).filter(m => m.k === 'd').length, '| tylko esencja', Object.values(outMods).filter(m => m.k === 'e').length, '| bloodforged', Object.values(outMods).filter(m => m.k === 'b').length);
console.log('extras  ', write('extras.json', { version, built: new Date().toISOString(), classes, essences: outEss, corrupt: outCorrupt, currency: outCur, augments: outAug,
  keywords: Object.fromEntries(['Forgemark', 'UpgradingForgemark', 'Bloodmark'].filter(k => keywords[k]).map(k => [k, { term: keywords[k].term, def: clean(keywords[k].definition) }])) }));
console.log('esencje:', outEss.length, '| nieznane w plikach gry:', outEss.filter(e => !e.known).map(e => e.n).join(', ') || 'brak');
console.log('esencje dopasowane po id moda (zmienione wartości):', byId.length); for (const m of byId) console.log('   ', m);
console.log('teksty esencji bez moda w plikach gry:', misses.length); for (const m of misses) console.log('   ', m);
console.log('kategorie augmentów:', [...new Set(outAug.flatMap(a => Object.keys(a.cats)))].join(' | '));
console.log('waluty:', outCur.length, '| augmenty:', outAug.length, '| wersja danych gry:', version);
