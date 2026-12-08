// PoE2: nazwa przedmiotu z gry -> cena w Exalted Orb (z odpowiedzi /api/prices2).
const ALIAS = {
  'Exalted Orb': 'exalted', 'Divine Orb': 'divine', 'Chaos Orb': 'chaos', 'Regal Orb': 'regal', 'Orb of Transmutation': 'transmute',
  'Orb of Augmentation': 'aug', 'Orb of Annulment': 'annul', 'Vaal Orb': 'vaal', 'Orb of Alchemy': 'alch', 'Orb of Chance': 'chance',
  "Artificer's Orb": 'artificers', "Armourer's Scrap": 'scrap', "Blacksmith's Whetstone": 'whetstone', "Arcanist's Etcher": 'etcher',
  'Fracturing Orb': 'fracturing-orb', "Hinekora's Lock": 'hinekoras-lock', 'Mirror of Kalandra': 'mirror',
};
export const slug = n => n.toLowerCase().replace(/'/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export function priceId(P, n) {
  const byName = P.names?.[n.toLowerCase()];
  for (const id of [byName, ALIAS[n], slug(n)]) if (id && P.ex[id] != null) return id;
  return null;
}
export function makePrice(P = { ex: {} }, overrides = {}) {
  return n => { if (overrides[n] != null) return overrides[n]; const id = priceId(P, n); return id ? P.ex[id] : null; };
}
