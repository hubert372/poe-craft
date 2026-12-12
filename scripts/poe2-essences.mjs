// Esencje i alloye PoE2: który przedmiot dostaje jaki gwarantowany mod.
// Tego przypisania NIE ma w plikach gry z repoe-fork/poe2, więc jest spisane ręcznie z poe2db.tw/us/Essence
// (stan 0.5) i poprawione o zmiany z patch notes 1.0.0. Po dużym patchu trzeba tę tabelę przejrzeć.
// Format wpisu: [nazwa, rodzaj, { 'Grupa przedmiotów': 'tekst moda' | [tekst, tekst] }]
//   rodzaj 'up'   = "Upgrades a Magic item to a Rare item, adding a guaranteed modifier"
//   rodzaj 'swap' = "Removes a random modifier and augments a Rare item with a new guaranteed modifier"

const ONE = ['One Hand Mace', 'Spear', 'One Hand Sword', 'One Hand Axe', 'Dagger', 'Claw', 'Flail'];
const TWO = ['Two Hand Mace', 'Warstaff', 'Two Hand Sword', 'Two Hand Axe', 'Talisman'];
const SHIELDS = ['TowerShield', 'CrestShield', 'Targe', 'Buckler']; // 1.0.0 rozbiło tarcze na trzy klasy; wszystkie nadal są tarczami
const ARMOUR = ['Body Armour', 'Helmet', 'Gloves', 'Boots', ...SHIELDS, 'Focus'];
const MARTIAL = [...ONE, ...TWO, 'Bow', 'Crossbow'];
export const GROUPS = {
  Armour: ARMOUR, Jewellery: ['Ring', 'Amulet'], Belt: ['Belt'], Ring: ['Ring'], Amulet: ['Amulet'],
  'Body Armour': ['Body Armour'], Helmet: ['Helmet'], Gloves: ['Gloves'], Boots: ['Boots'], Shield: SHIELDS,
  Focus: ['Focus'], Wand: ['Wand'], Staff: ['Staff'], Sceptre: ['Sceptre'], Quiver: ['Quiver'], Bow: ['Bow'], Crossbow: ['Crossbow'],
  Mace: ['One Hand Mace', 'Two Hand Mace'], Quarterstaff: ['Warstaff'], Spear: ['Spear'], Talisman: ['Talisman'],
  OneMeleeOrBow: [...ONE, 'Bow'], TwoMeleeOrCrossbow: [...TWO, 'Crossbow'], Melee: [...ONE, ...TWO], Ranged: ['Bow', 'Crossbow'],
  Martial: MARTIAL, Weapons: [...MARTIAL, 'Wand', 'Staff', 'Sceptre'], Caster: ['Wand', 'Staff'],
  Equipment: [...ARMOUR, ...MARTIAL, 'Wand', 'Staff', 'Sceptre', 'Ring', 'Amulet', 'Belt', 'Quiver'],
};
const g = (...names) => names.join('+'); // suma grup
const attr = r => ['Strength', 'Dexterity', 'Intelligence'].map(a => `+(${r}) to ${a}`);
const pattr = r => ['Strength', 'Dexterity', 'Intelligence'].map(a => `(${r})% increased ${a}`);

// trzy zwykłe poziomy: [Lesser, zwykła, Greater]
const tiers = (name, rows) => ['Lesser ', '', 'Greater '].map((p, i) =>
  [`${p}Essence of ${name}`, 'up', Object.fromEntries(rows.filter(([grp]) => grp[i]).map(([grp, f, vals]) => [grp[i], f(vals[i])]))]);
const same = grp => [grp, grp, grp];

export const ESSENCES = [
  ...tiers('the Body', [
    [[g('Armour', 'Belt'), g('Belt', 'Body Armour', 'Helmet', 'Shield'), g('Belt', 'Body Armour', 'Helmet', 'Shield')], v => `+(${v}) to maximum Life`, ['30-39', '85-99', '100-119']],
    [['Jewellery', g('Amulet', 'Boots', 'Gloves', 'Ring'), g('Amulet', 'Boots', 'Gloves')], v => `+(${v}) to maximum Life`, ['20-29', '70-84', '85-99']],
  ]),
  ...tiers('the Mind', [
    [[g('Belt', 'Boots', 'Gloves', 'Helmet', 'Jewellery'), g('Belt', 'Boots', 'Gloves', 'Helmet'), g('Belt', 'Boots', 'Gloves', 'Helmet')], v => `+(${v}) to maximum Mana`, ['25-34', '65-79', '80-89']],
    [[null, 'Jewellery', 'Jewellery'], v => `+(${v}) to maximum Mana`, [null, '80-89', '90-104']],
  ]),
  ...tiers('Enhancement', [[same('Armour'), v => `(${v})% increased Armour, Evasion and Energy Shield`, ['27-42', '56-67', '68-79']]]),
  ...tiers('Abrasion', [
    [same('OneMeleeOrBow'), v => `Adds (${v[0]}) to (${v[1]}) Physical Damage`, [['4-6', '7-11'], ['10-15', '18-26'], ['16-24', '28-42']]],
    [same('TwoMeleeOrCrossbow'), v => `Adds (${v[0]}) to (${v[1]}) Physical Damage`, [['5-8', '10-15'], ['14-21', '25-37'], ['23-35', '39-59']]],
  ]),
  ...tiers('Flames', [
    [same('OneMeleeOrBow'), v => `Adds (${v[0]}) to (${v[1]}) Fire Damage`, [['4-6', '7-10'], ['20-24', '32-37'], ['35-44', '56-71']]],
    [same('TwoMeleeOrCrossbow'), v => `Adds (${v[0]}) to (${v[1]}) Fire Damage`, [['6-9', '10-16'], ['30-37', '45-56'], ['56-70', '84-107']]],
  ]),
  ...tiers('Ice', [
    [same('OneMeleeOrBow'), v => `Adds (${v[0]}) to (${v[1]}) Cold Damage`, [['3-5', '6-9'], ['17-20', '26-32'], ['31-38', '47-59']]],
    [same('TwoMeleeOrCrossbow'), v => `Adds (${v[0]}) to (${v[1]}) Cold Damage`, [['5-8', '9-14'], ['25-30', '38-46'], ['46-57', '70-88']]],
  ]),
  ...tiers('Electricity', [
    [same('OneMeleeOrBow'), v => `Adds ${v[0]} to (${v[1]}) Lightning Damage`, [['1', '13-19'], ['(1-3)', '55-60'], ['(1-6)', '85-107']]],
    [same('TwoMeleeOrCrossbow'), v => `Adds ${v[0]} to (${v[1]}) Lightning Damage`, [['(1-2)', '19-27'], ['(1-4)', '80-88'], ['(1-8)', '128-162']]],
  ]),
  ...tiers('Ruin', [[same(g('Armour', 'Belt', 'Jewellery')), v => `+(${v})% to Chaos Resistance`, ['4-7', '8-11', '16-19']]]),
  ...tiers('Battle', [[['Martial', 'Martial', g('Martial', 'Gloves', 'Quiver')], v => `+(${v}) to Accuracy Rating`, ['61-84', '124-167', '237-346']]]),
  ...tiers('Sorcery', [
    [same(g('Focus', 'Wand')), v => `(${v})% increased Spell Damage`, ['35-44', '55-64', '75-89']],
    [same('Staff'), v => `(${v})% increased Spell Damage`, ['69-88', '109-128', '149-188']],
  ]),
  ...tiers('Haste', [
    [same('Melee'), v => `(${v})% increased Attack Speed`, ['11-13', '17-19', '23-25']],
    [same('Ranged'), v => `(${v})% increased Attack Speed`, ['8-10', '11-13', '14-16']],
  ]),
  ...tiers('the Infinite', [[same('Equipment'), attr, ['9-12', '17-20', '25-27']]]),
  ...tiers('Seeking', [
    [same('Martial'), v => `+(${v})% to Critical Hit Chance`, ['1.51-2.1', '2.11-2.7', '3.11-3.8']],
    [same(g('Focus', 'Wand')), v => `(${v})% increased Critical Hit Chance for Spells`, ['34-39', '40-46', '47-53']],
    [same('Staff'), v => `(${v})% increased Critical Hit Chance for Spells`, ['50-59', '60-69', '70-79']],
  ]),
  ...tiers('Insulation', [[same(g('Armour', 'Belt', 'Jewellery')), v => `+(${v})% to Fire Resistance`, ['11-15', '21-25', '31-35']]]),
  ...tiers('Thawing', [[same(g('Armour', 'Belt', 'Jewellery')), v => `+(${v})% to Cold Resistance`, ['11-15', '21-25', '31-35']]]),
  ...tiers('Grounding', [[same(g('Armour', 'Belt', 'Jewellery')), v => `+(${v})% to Lightning Resistance`, ['11-15', '21-25', '31-35']]]),
  ...tiers('Alacrity', [
    [same(g('Focus', 'Wand')), v => `(${v})% increased Cast Speed`, ['13-16', '17-20', '25-28']],
    [same('Staff'), v => `(${v})% increased Cast Speed`, ['20-25', '26-31', '38-43']],
  ]),
  ...tiers('Opulence', [[same(g('Boots', 'Gloves', 'Helmet', 'Jewellery')), v => `(${v})% increased Rarity of Items found`, ['6-10', '11-14', '15-18']]]),
  ...tiers('Command', [[same('Sceptre'), v => `Allies in your Presence deal (${v})% increased Damage`, ['35-44', '55-64', '75-89']]]),

  // Perfect
  ['Perfect Essence of the Body', 'swap', { 'Body Armour': '(8-10)% increased maximum Life' }],
  ['Perfect Essence of the Mind', 'swap', { Ring: '(4-6)% increased maximum Mana' }],
  ['Perfect Essence of Enhancement', 'swap', { Amulet: '(20-30)% increased Global Armour, Evasion and Energy Shield' }],
  ['Perfect Essence of Abrasion', 'swap', { OneMeleeOrBow: 'Gain (15-20)% of Damage as Extra Physical Damage', TwoMeleeOrCrossbow: 'Gain (25-33)% of Damage as Extra Physical Damage' }],
  ['Perfect Essence of Flames', 'swap', { OneMeleeOrBow: 'Gain (15-20)% of Damage as Extra Fire Damage', TwoMeleeOrCrossbow: 'Gain (25-33)% of Damage as Extra Fire Damage' }],
  ['Perfect Essence of Ice', 'swap', { OneMeleeOrBow: 'Gain (15-20)% of Damage as Extra Cold Damage', TwoMeleeOrCrossbow: 'Gain (25-33)% of Damage as Extra Cold Damage' }],
  ['Perfect Essence of Electricity', 'swap', { OneMeleeOrBow: 'Gain (15-20)% of Damage as Extra Lightning Damage', TwoMeleeOrCrossbow: 'Gain (25-33)% of Damage as Extra Lightning Damage' }],
  ['Perfect Essence of Ruin', 'swap', { 'Body Armour': '(10-15)% of Physical Damage from Hits taken as Chaos Damage' }],
  ['Perfect Essence of Battle', 'swap', { OneMeleeOrBow: '+2 to Level of all Attack Skills', TwoMeleeOrCrossbow: '+3 to Level of all Attack Skills' }],
  ['Perfect Essence of Sorcery', 'swap', { Wand: '+3 to Level of all Spell Skills', Staff: '+5 to Level of all Spell Skills' }],
  ['Perfect Essence of Haste', 'swap', { Martial: '(20-25)% chance to gain Onslaught on Killing Hits with this Weapon' }],
  ['Perfect Essence of the Infinite', 'swap', { Amulet: pattr('7-10') }],
  ['Perfect Essence of Seeking', 'swap', { 'Body Armour': 'Hits against you have (40-50)% reduced Critical Damage Bonus' }],
  ['Perfect Essence of Insulation', 'swap', { Belt: '(26-30)% of Fire Damage taken Recouped as Life' }],
  ['Perfect Essence of Thawing', 'swap', { Helmet: '(26-30)% of Cold Damage taken Recouped as Life' }],
  ['Perfect Essence of Grounding', 'swap', { Gloves: '(26-30)% of Lightning Damage taken Recouped as Life' }],
  ['Perfect Essence of Alacrity', 'swap', { [g('Focus', 'Wand')]: '(18-20)% increased Mana Cost Efficiency', Staff: '(28-32)% increased Mana Cost Efficiency' }],
  ['Perfect Essence of Opulence', 'swap', { Gloves: '(10-15)% increased Quantity of Gold Dropped by Slain Enemies' }],
  ['Perfect Essence of Command', 'swap', { Sceptre: 'Aura Skills have (15-20)% increased Magnitudes' }],

  // skorumpowane i specjalne
  ['Essence of Hysteria', 'swap', {
    Helmet: '+1 to Level of all Minion Skills', 'Body Armour': '(64-97) to (98-145) Physical Thorns damage', Gloves: '(25-29)% increased Critical Damage Bonus',
    Boots: '30% increased Movement Speed', Ring: '(50-59)% increased Mana Regeneration Rate', Amulet: '(19-21)% of Damage taken Recouped as Life',
    Belt: '+(254-304) to Stun Threshold', Shield: '(20-24)% increased Block chance', Quiver: '(43-50)% increased Damage with Bow Skills',
    Focus: '(20-23)% increased Energy Shield Recharge Rate',
  }],
  ['Essence of Delirium', 'swap', { 'Body Armour': 'Allocates a random Notable Passive Skill' }],
  ['Essence of Horror', 'swap', { [g('Gloves', 'Boots')]: '60% increased effect of Socketed Augment Items' }],
  ['Essence of Insanity', 'swap', { Belt: 'On Corruption, Item gains two Enchantments' }],
  ['Essence of the Abyss', 'swap', { Equipment: 'Bears the Mark of the Abyssal Lord' }],
  // 1.0.0: "Essence of the Breach now applies +20% to Maximum Quality as a Fractured Modifier"
  ['Essence of the Breach', 'swap', { [g('Jewellery', 'Belt')]: '+20% to Maximum Quality' }, 'Od 1.0.0 mod jest dodawany jako Fractured (nie da się go już usunąć ani przelosować).'],

  // Alloye (liga Runes of Aldur, 0.5). 1.0.0 zmieniło Celestial i Swift.
  ['Runic Alloy', 'swap', { Ring: '+(37-49) to maximum Runic Ward', Amulet: '(6-10)% increased maximum Runic Ward', Belt: '(15-20)% increased Runic Ward Regeneration Rate' }],
  ['Adaptive Alloy', 'swap', { Staff: 'Gain (42-52)% of Damage as Extra Fire Damage while you are missing Runic Ward', Wand: 'Gain (21-26)% of Damage as Extra Fire Damage while you are missing Runic Ward', Sceptre: '(30-50)% Surpassing Chance to gain a Puppet Master stack whenever you use a Command Skill', Gloves: '(10-15)% increased Attack Speed while missing Runic Ward' }],
  ['Protective Alloy', 'swap', { Belt: 'Recover (32-45) Runic Ward when a Charm is used', Weapons: '+(51-74) to maximum Runic Ward', Shield: 'Recover (10-15) Runic Ward when you Block' }],
  ['Expansive Alloy', 'swap', { Gloves: 'Remnants can be collected from (35-50)% further away', 'Body Armour': '(35-50)% increased Presence Area of Effect', Helmet: '(18-29)% increased Mana Cost Efficiency', Boots: 'Temporary Minion Skills have +(1-2) to Limit of Minions summoned' }],
  ['Swift Alloy', 'swap', { Gloves: '(9-12)% increased Cast Speed', Ring: '(7-9)% increased Attack Speed', [g('Shield', 'Focus')]: '(30-49)% increased Totem Placement speed' }, '1.0.0 usunęło wariant na pasy (Flasks gain charges per Second).'],
  ['Cyclonic Alloy', 'swap', { 'Body Armour': '(30-15)% reduced Slowing Potency of Debuffs on You', Boots: '(15-19)% increased Skill Effect Duration', Gloves: '(20-25)% increased Duration of Damaging Ailments on Enemies', Helmet: '(35-42)% increased Archon Buff duration' }],
  ['Prismatic Alloy', 'swap', { Gloves: 'Damage Penetrates (9-15)% Elemental Resistances', Martial: '(20-30)% increased Magnitude of Ailments you inflict', [g('Focus', 'Staff', 'Wand')]: '(40-50)% increased Exposure Effect', Sceptre: 'Minions have (40-49)% increased Magnitude of Damaging Ailments' }],
  ['Mystic Alloy', 'swap', { Helmet: 'Spell Skills have (10-15)% increased Area of Effect', Gloves: '(10-15)% increased Area of Effect for Attacks', Boots: '+(10-15) to Spirit', Quiver: '(25-35)% chance to Chain an additional time', Caster: '+1 to maximum number of Elemental Infusions' }],
  ['Sovereign Alloy', 'swap', { Weapons: '(20-30)% increased effect of Socketed Augment Items', Armour: '(24-30)% increased Runic Ward', [g('Jewellery', 'Belt')]: '(20-30)% increased Explicit Resistance Modifier magnitudes' }],
  ['Celestial Alloy', 'swap', { Caster: '+(142-188) to maximum Mana / +1 to Level of all Spell Skills', Martial: '+(327-427) to Accuracy Rating / (5-8)% increased Critical Hit Chance' }, '1.0.0: na broni martial daje Critical Hit Chance zamiast Attack Speed.'],
  ['Transcendent Alloy', 'swap', { Staff: '(39-47)% increased Cast Speed / Gain (11-16)% of Elemental Damage as Extra Cold Damage', [g('Focus', 'Wand')]: '(26-31)% increased Cast Speed / Gain (7-11)% of Elemental Damage as Extra Cold Damage', Martial: '+(7-10) to all Attributes / (15-20)% increased Physical Damage' }],
  ["The Runebinder's Alloy", 'swap', { Staff: "(25-50)% chance to gain Nature's Archon when your Plants Overgrow", Wand: '+1 to Limit for Elemental Skills', Sceptre: '+(4-5) maximum stacks of Puppet Master', Crossbow: '+2 to maximum number of Summoned Ballista Totems', Bow: '(40-50)% increased Effect of your Mark Skills' }],
  ["The Runefather's Alloy", 'swap', { Mace: '(60-75)% chance for Skills to retain 40% of Glory on use', Quarterstaff: 'Tempest Bells are destroyed after an additional (4-5) Hits', Spear: '+(8-10) to Weapon Range', Talisman: 'Lightning Damage from Hits also Contributes to Flammability and Ignite Magnitudes' }],
];

// rozwinięcie grup do listy klas przedmiotów
export function classesOf(key) {
  const out = new Set();
  for (const part of key.split('+')) for (const c of GROUPS[part] || []) out.add(c);
  return [...out];
}
