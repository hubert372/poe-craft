// Mapowanie nazw przedmiotów z gry na identyfikatory poe.ninja (waluta ma krótkie id z trade, reszta to "slug" nazwy).
const ALIAS = {
  'Chaos Orb': 'chaos', 'Divine Orb': 'divine', 'Orb of Alteration': 'alt', 'Orb of Augmentation': 'aug',
  'Orb of Transmutation': 'transmute', 'Regal Orb': 'regal', 'Orb of Scouring': 'scour', 'Orb of Alchemy': 'alch',
  'Exalted Orb': 'exalted', 'Orb of Annulment': 'annul', 'Vaal Orb': 'vaal', 'Blessed Orb': 'blessed',
  'Orb of Chance': 'chance', "Glassblower's Bauble": 'bauble', "Jeweller's Orb": 'jewellers', 'Orb of Fusing': 'fusing',
  'Chromatic Orb': 'chrome', "Armourer's Scrap": 'scrap', "Blacksmith's Whetstone": 'whetstone',
  "Gemcutter's Prism": 'gcp', 'Orb of Regret': 'regret',
};
export const slug = n => n.toLowerCase().replace(/'/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const priceId = n => ALIAS[n] || slug(n);
// zwraca funkcję: nazwa -> cena w chaosach (albo null, gdy poe.ninja jej nie ma). Ceny wpisane ręcznie mają pierwszeństwo.
export function makePrice(ex = {}, overrides = {}) {
  return n => overrides[n] ?? ex[priceId(n)] ?? ex[slug(n)] ?? null;
}
// cena bazy z poe.ninja (lista tylko dla ilvl 82+): najtańsza pasująca do influence i item levelu
export function basePrice(bases, name, ilvl, influences) {
  const want = [...influences].sort().join('/');
  const rows = (bases?.[name] || []).filter(r => r[0] >= ilvl && r[1].split('/').filter(Boolean).sort().join('/') === want);
  if (!rows.length) return null;
  rows.sort((a, b) => a[2] - b[2]);
  return { ilvl: rows[0][0], chaos: rows[0][2], listings: rows[0][3] };
}
