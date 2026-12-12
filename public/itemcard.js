// Karta przedmiotu w stylu tooltipa z gry: baza, właściwości, wymagania, implicity i wybrane mody.
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const num = s => esc(s).replace(/([+-]?\(?\d[\d.,]*(?:[-–]\d[\d.,]*)?\)?%?)/g, '<b>$1</b>');
const rng = v => (Array.isArray(v) ? (v[0] === v[1] ? v[0] : `${v[0]}-${v[1]}`) : v);

// właściwości bazy z plików gry -> wiersze jak w grze
export function baseProps(p, game) {
  if (!p) return [];
  const out = [], crit = game === 2 ? 'Critical Hit Chance' : 'Critical Strike Chance';
  if (p.physical_damage_max) out.push(['Physical Damage', `${p.physical_damage_min}-${p.physical_damage_max}`]);
  if (p.critical_strike_chance) out.push([crit, (p.critical_strike_chance / 100).toFixed(2) + '%']);
  if (p.attack_time) out.push(['Attacks per Second', (1000 / p.attack_time).toFixed(2)]);
  if (p.block) out.push(['Block chance', p.block + '%']);
  if (p.armour) out.push(['Armour', rng(p.armour)]);
  if (p.evasion) out.push([game === 2 ? 'Evasion Rating' : 'Evasion Rating', rng(p.evasion)]);
  if (p.energy_shield) out.push(['Energy Shield', rng(p.energy_shield)]);
  if (p.ward) out.push([game === 2 ? 'Runic Ward' : 'Ward', rng(p.ward)]);
  return out;
}

// o = { name, cls, img, props:[[label,value]], req:[lvl,str,dex,int]|null, ilvl, notes:[..], implicits:[..],
//       mods:[{ x, g, kind, better }], lim:{maxP,maxS} }
export function itemCard(o) {
  const nP = o.mods.filter(m => !m.g).length, nS = o.mods.filter(m => m.g).length;
  const rarity = !o.mods.length ? 'normal' : nP <= 1 && nS <= 1 ? 'magic' : 'rare';
  const label = { normal: 'Normal', magic: 'Magic', rare: 'Rare' }[rarity];
  const sep = '<div class="pi-sep"></div>';
  const blocks = [];
  blocks.push(`<div class="pi-dim">${esc(o.cls)}</div>` + o.props.map(([k, v]) => `<div class="pi-prop">${esc(k)}: <b>${esc(v)}</b></div>`).join(''));
  const r = o.req;
  const reqs = r ? [r[0] > 1 ? `Level <b>${r[0]}</b>` : '', r[1] ? `<b>${r[1]}</b> Str` : '', r[2] ? `<b>${r[2]}</b> Dex` : '', r[3] ? `<b>${r[3]}</b> Int` : ''].filter(Boolean) : [];
  const meta = (reqs.length ? `<div class="pi-prop">Requires: ${reqs.join(', ')}</div>` : '') + (o.ilvl ? `<div class="pi-prop">Item Level: <b>${o.ilvl}</b>+</div>` : '');
  if (meta) blocks.push(meta);
  if (o.skill) blocks.push(`<div class="pi-skill">${o.skill.img || ''}<span>Grants Skill: <b>${esc(o.skill.name)}</b></span></div>`);
  if (o.notes?.length) blocks.push(o.notes.map(x => `<div class="pi-note">${esc(x)}</div>`).join(''));
  if (o.implicits?.length) blocks.push(o.implicits.flatMap(x => String(x).split('\n')).map(x => `<div class="pi-impl">${num(x)}</div>`).join(''));
  const line = m => `<div class="pi-mod ${m.kind || ''}"><span class="pi-side">${m.g ? 'S' : 'P'}</span>${String(m.x).split('\n').map(num).join('<br>')}${m.kind && KIND[m.kind] ? `<span class="pi-kind">${KIND[m.kind]}</span>` : ''}</div>`;
  const free = (n, g) => Array.from({ length: Math.max(0, n) }, () => `<div class="pi-free"><span class="pi-side">${g ? 'S' : 'P'}</span>wolny ${g ? 'sufiks' : 'prefiks'}</div>`).join('');
  blocks.push(o.mods.filter(m => !m.g).map(line).join('') + free(o.lim.maxP - nP, 0) + o.mods.filter(m => m.g).map(line).join('') + free(o.lim.maxS - nS, 1));
  return `<div class="poe-item ${rarity}"><div class="pi-head"><span>${esc(o.name)}</span><small>${label}</small></div>
    <div class="pi-body">${o.img ? `<div class="pi-img">${o.img}</div>` : ''}<div class="pi-txt">${blocks.filter(Boolean).join(sep)}</div></div></div>`;
}
const KIND = { des: 'desecrated', ess: 'esencja', craft: 'crafted', beast: 'beastcraft', cat: 'z catalystem', blood: 'bloodforged' };
