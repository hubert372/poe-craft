// PoE2: instrukcje krok po kroku (poziom: początkujący). Zwraca listę kroków { title, html }.
import { RULES2, orbName, slamOdds, revealOdds, lichOmen, forgeIron } from './engine2.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const b = s => `<strong>${esc(s)}</strong>`;
const mod = s => `<span class="mod">${esc(String(s).split('\n').join(' / '))}</span>`;
const pct = p => (p >= 0.1 ? (p * 100).toFixed(0) : p >= 0.01 ? (p * 100).toFixed(1) : (p * 100).toFixed(2)) + '%';
const side = g => (g ? 'sufiks' : 'prefiks');
const USE = 'Kliknij <em>prawym</em> przyciskiem myszy na walutę, potem <em>lewym</em> na przedmiot.';
const OMEN = 'Omen działa tylko wtedy, gdy leży w ekwipunku i jest <em>aktywny</em>: kliknij go prawym przyciskiem, żeby się podświetlił. Zużywa się przy najbliższym użyciu pasującej waluty, więc aktywuj go tuż przed tym użyciem i miej aktywny tylko ten jeden.';
const ALT_KEY = 'Przytrzymaj <kbd>Alt</kbd> nad przedmiotem – gra pokaże przy każdym modzie, czy to prefiks czy sufiks i jaki ma tier.';

function wantList(T) {
  return '<ul class="want">' + T.map(t => {
    const worst = t.acc[t.acc.length - 1].m.x, best = t.acc[0].m.x;
    return `<li>${mod(worst)}${t.acc.length > 1 ? ` <span class="dim">albo lepszy, aż do: ${esc(best.split('\n').join(' / '))}</span>` : ''} <span class="tag">${side(t.g)}</span></li>`;
  }).join('') + '</ul>';
}
const tierNote = (kind, tier) => (tier
  ? ` Używasz wersji ${b(tier)}, bo losuje tylko mody o poziomie co najmniej ${RULES2.minLevel[tier][kind]} – odpadają słabe tiery, a wszystkie akceptowane przez Ciebie nadal mogą wypaść.`
  : '');

// info = { ctx, base, ilvl, minIlvl, T }
export function buildSteps(r, info) {
  const { ctx, base, ilvl, T } = info;
  const P = r.plan, steps = [];
  const rT = T.filter(t => t.type === 'r' && !(P.up && P.up.target === t.i));
  const upT = P.up ? T[P.up.target] : null;
  const max = ctx.lim.maxP;

  steps.push({
    title: 'Zdobądź białą bazę',
    html: `<p>Potrzebujesz: ${b(base.n)}, <strong>item level ${ilvl} lub wyższy</strong>, rzadkość <strong>Normal (biała)</strong>.</p>
<p>Item level decyduje, jak mocne mody mogą się wylosować. ${info.minIlvl < ilvl ? `Absolutne minimum dla Twoich modów to ${info.minIlvl}, ale wtedy nie wypadną najlepsze tiery, które akceptujesz.` : ''}</p>
${(info.runes || []).length ? `<p>Zanim zaczniesz losować mody, dodaj gniazdo (${b("Artificer's Orb")}) i włóż: ${info.runes.map(r => `${b(r.n)} <span class="dim">(${esc(r.text)})</span>`).join(', ')}. Bez tego wybrane mody z dodatkowej puli nie mogą się pojawić.</p>` : ''}
<p class="note">W PoE 2 nie ma Orb of Scouring – przedmiotu nie da się wyczyścić do białego. Dlatego zaczynasz od białej bazy, a nietrafione mody wymieniasz później Chaos Orbem.</p>`,
  });
  steps.push({
    title: 'Zrób przedmiot Magic (niebieski)',
    html: `<p>Użyj ${b(orbName('transmute', P.tiers.transmute))} – biały przedmiot staje się niebieski i dostaje 1 losowy mod. ${USE}${tierNote('transmute', P.tiers.transmute)}</p>
<p>Potem użyj ${b(orbName('aug', P.tiers.aug))} – dokłada drugi mod (niebieski przedmiot ma najwyżej 1 prefiks i 1 sufiks).</p>
<p>Jeśli przy okazji wypadnie któryś z Twoich modów – świetnie, ale nie jest to wymagane. Tych dwóch modów nie da się przelosować, idziesz dalej.</p>`,
  });
  if (P.up) steps.push({
    title: `Zamień w Rare esencją: ${P.up.ess}`,
    html: `<p>${b(P.up.ess)} zmienia niebieski przedmiot w żółty (Rare) i dodaje <strong>gwarantowany mod</strong>: ${mod(P.up.text)}. ${USE}</p>
${P.up.alts > 1 ? '<p class="note">Ta esencja daje jeden z trzech atrybutów (Strength, Dexterity albo Intelligence). Aplikacja zakłada, że każdy wypada z szansą 1/3 – jeśli trafi się nie ten, mod wymienisz później jak każdy inny.</p>' : ''}
<p>Esencji tego typu można użyć tylko raz, właśnie w tym momencie (na przedmiocie Magic). Dlatego bierzesz nią mod, który najtrudniej wylosować.</p>`,
  });
  else steps.push({
    title: 'Zamień w Rare (żółty)',
    html: `<p>Użyj ${b(orbName('regal', P.tiers.regal))} – przedmiot staje się żółty i dostaje 1 dodatkowy losowy mod.${tierNote('regal', P.tiers.regal)}</p>
<p>Przedmiot Rare mieści ${max} prefiksy i ${ctx.lim.maxS} sufiksy. Teraz ma 3 mody.</p>`,
  });

  if (P.blood) steps.push({
    title: `Bloodmark: ${P.blood.vial}`,
    html: `<p>Mod ${mod(P.blood.text)} to mod <strong>Bloodforged</strong> z ligi Conquerors of Wraeclast. Nie losuje się walutą: powstaje z Bloodmarka.</p>
<ol class="sub"><li>Na przedmiocie musi być sufiks, którego nie potrzebujesz (z wciśniętym <kbd>Alt</kbd> widać, który mod jest sufiksem).</li>
<li>Użyj ${b(P.blood.vial)} i wskaż ten sufiks – w jego miejscu pojawi się Bloodmark.${ctx.base.c === 'Amulet' ? ' Na amulety działa też Bloodvial of Sevira; pliki gry nie mówią, czy jego pula modów różni się od Rithvy.' : ''}</li>
<li>Przekuj przedmiot na <strong>Forgemaster's Bench</strong> (dawny Reforging Bench). Bloodmark zamieni się w losowy mod Bloodforged i zostanie na stałe jako Fractured.</li></ol>
<p>Na tej bazie jest ${P.blood.n} możliwych modów Bloodforged, więc szansa na Twój to ok. ${pct(1 / P.blood.n)} (przy równych wagach).</p>
<p class="note">Nietrafionego moda nie da się usunąć, a przedmiot może mieć tylko jeden Bloodmark. Dlatego robisz to <strong>teraz, na samym początku</strong>: jeśli nie trafisz, tracisz tylko tanią bazę z trzema modami i próbujesz na kolejnej. Lista zakupów liczy już średnią liczbę takich prób. Trafiony mod jest Fractured, więc Chaos Orb ani esencje go nie ruszą.</p>`,
  });
  for (const s of P.swaps) {
    steps.push({
      title: `Dodaj mod esencją: ${s.ess}`,
      html: `<p>${b(s.ess)} <strong>usuwa losowy mod</strong> z przedmiotu Rare i dodaje gwarantowany: ${mod(s.text)} <span class="tag">${side(s.g)}</span>. Tego moda nie da się wylosować zwykłą walutą.</p>
${P.omens ? `<p>Żeby nie stracić dobrego moda, użyj omenu: ${b('Omen of Sinistral Crystallisation')} sprawia, że esencja usunie prefiks, ${b('Omen of Dextral Crystallisation')} – sufiks. Wybierz stronę, po której masz więcej zbędnych modów. ${OMEN}</p>` : '<p>Bez omenu esencja usuwa dowolny mod, także dobry. Jeśli zabierze Ci coś potrzebnego, odzyskasz to w kolejnych krokach.</p>'}
${s.note ? `<p class="note">${esc(s.note)}</p>` : ''}
<p>Zrób to teraz, póki na przedmiocie jest mało modów. Jeśli późniejszy Chaos Orb usunie ten mod, po prostu użyj esencji ponownie.</p>`,
    });
  }

  const allR = rT.concat(upT && upT.type === 'r' ? [upT] : []);
  const qty = re => { const x = (r.mats || []).filter(([n]) => re.test(n)).reduce((a, [, q]) => a + q, 0); return x >= 10 ? Math.round(x) : Math.round(x * 10) / 10; };
  const ex = orbName('exalt', P.tiers.exalt), ch = orbName('chaos', P.tiers.chaos);
  const minEx = P.tiers.exalt ? RULES2.minLevel[P.tiers.exalt].exalt : 0, minCh = P.tiers.chaos ? RULES2.minLevel[P.tiers.chaos].chaos : 0;
  const oddsFor = (list, minL) => list.map(t => { const o = slamOdds(ctx, ilvl, t, minL); return `${mod(t.acc[t.acc.length - 1].m.x.split('\n')[0])}${t.acc.length > 1 ? ' lub lepszy' : ''}: ${o.hit} z ${o.of} ${t.g ? 'sufiksów' : 'prefiksów'} (${pct(o.p)})`; }).join('<br>');
  const pre = allR.filter(t => !t.g), suf = allR.filter(t => t.g);
  if (allR.length && P.omens) {
    const row = (n, cond, act) => `<tr><td class="nm"><strong>${n}</strong></td><td>${cond}</td><td>${act}</td></tr>`;
    let k = 1; const rows = [];
    rows.push(row(k++, 'Przedmiot ma już wszystkie mody z listy powyżej', 'Ten krok jest skończony – przejdź do następnego.'));
    if (pre.length) rows.push(row(k++, 'Brakuje prefiksu i jest <strong>wolny prefiks</strong>', `${b('Omen of Sinistral Exaltation')} + ${b(ex)}. Dodaje 1 prefiks.<div class="how">Szansa na jedno użycie:<br>${oddsFor(pre, minEx)}</div>`));
    if (suf.length) rows.push(row(k++, 'Brakuje sufiksu i jest <strong>wolny sufiks</strong>', `${b('Omen of Dextral Exaltation')} + ${b(ex)}. Dodaje 1 sufiks.<div class="how">Szansa na jedno użycie:<br>${oddsFor(suf, minEx)}</div>`));
    const block = (need, other) => row(k++, `Brakuje już tylko ${need}, ${need === 'prefiksu' ? 'prefiksy' : 'sufiksy'} są pełne, a ${other === 'sufiks' ? 'sufiksy' : 'prefiksy'} mają wolne miejsce`,
      `Najpierw zapełnij tę drugą stronę: ${b(other === 'sufiks' ? 'Omen of Dextral Exaltation' : 'Omen of Sinistral Exaltation')} + ${b(ex)} (obojętnie jaki ${other}).<div class="how">Po co: Chaos Orb dodaje nowy mod tylko tam, gdzie jest miejsce. Gdy druga strona jest pełna, każdy Chaos z wiersza niżej dołoży mod po stronie, której potrzebujesz – bez tego część Chaosów marnuje się na zbędne ${other === 'sufiks' ? 'sufiksy' : 'prefiksy'}.</div>`);
    if (pre.length) rows.push(block('prefiksu', 'sufiks'));
    if (suf.length) rows.push(block('sufiksu', 'prefiks'));
    const swapRow = (g, list) => row(k++, `Brakuje ${g ? 'sufiksu' : 'prefiksu'} i <strong>obie strony są pełne</strong>`,
      `Wymień jeden zbędny ${g ? 'sufiks' : 'prefiks'} przez ${b(ch)}. Przed użyciem aktywuj <strong>jeden</strong> omen:<ul>
<li>${b('Omen of Whittling')}, jeśli mod o <strong>najniższym poziomie</strong> na całym przedmiocie jest zbędnym ${g ? 'sufiksem' : 'prefiksem'} – Chaos usunie dokładnie ten mod, a Twoje dobre mody (wysokie tiery = wysoki poziom) są bezpieczne.</li>
<li>W innym przypadku ${b(g ? 'Omen of Dextral Erasure' : 'Omen of Sinistral Erasure')} – Chaos usunie losowy ${g ? 'sufiks' : 'prefiks'}. Jeśli masz już po tej stronie dobry mod, może trafić i w niego (1 na liczbę ${g ? 'sufiksów' : 'prefiksów'}); wtedy po prostu wracasz do tabeli.</li></ul>
<div class="how">Nowy mod z Chaosa ląduje po tej stronie (druga jest pełna). Szansa na jeden Chaos:<br>${oddsFor(list, minCh)}</div>`);
    if (pre.length) rows.push(swapRow(0, pre));
    if (suf.length) rows.push(swapRow(1, suf));
    steps.push({
      title: 'Dobieraj mody po jednym (pętla)',
      html: `<p>Od tego miejsca <strong>nie losujesz całego przedmiotu od nowa</strong>. Każdy trafiony mod zostaje na przedmiocie, a wymieniasz tylko zbędne – po jednym, po właściwej stronie. Szukasz:${wantList(allR)}</p>
<p>Przed każdym użyciem waluty spójrz na przedmiot (${'<kbd>Alt</kbd>'} pokazuje prefiksy, sufiksy i poziomy modów) i zrób <strong>pierwszą pasującą akcję</strong> z tabeli:</p>
<table class="plan"><tr><th>#</th><th>Stan przedmiotu</th><th>Co zrobić</th></tr>${rows.join('')}</table>
<p>${OMEN}</p>
<p>Średnio na ten etap (z ${r.runs} symulacji): ${qty(/Exalted Orb$/)} × ${esc(ex)}, ${qty(/Chaos Orb$/)} × ${esc(ch)}, ${qty(/Exaltation$/)} omenów Exaltation, ${qty(/Erasure$|Whittling$/)} omenów Erasure/Whittling. Szanse zakładają równe wagi modów (gra ich nie udostępnia), więc to orientacyjne liczby.</p>
<p class="note">Duża liczba Chaosów wynika z puli modów: na tej bazie Twój ${pre.length ? 'prefiks' : 'sufiks'} to tylko kilka z kilkudziesięciu możliwych. Jeśli chcesz krócej, zacznij od bazy, która ma już najtrudniejszy mod (z trade), albo zaakceptuj niższe tiery w sekcji 2 – każdy dodatkowy tier zwiększa szansę na jedno użycie.</p>`,
    });
  } else if (allR.length) {
    const odds = rT.map(t => { const o = slamOdds(ctx, ilvl, t, minEx); return `<li>${mod(t.f.text)}: pasuje ${o.hit} z ${o.of} możliwych ${t.g ? 'sufiksów' : 'prefiksów'} (ok. ${pct(o.p)} na jedno dodanie)</li>`; }).join('');
    if (rT.length) steps.push({
      title: 'Dokładaj mody Exalted Orbami',
      html: `<p>${b(ex)} dodaje 1 losowy mod do przedmiotu Rare.${tierNote('exalt', P.tiers.exalt)} Szukasz:${wantList(rT)}</p>
<p>Używaj go, dopóki po stronie, na której brakuje Ci moda, jest wolne miejsce. Bez omenu Exalted Orb wybiera stronę losowo.</p><ul>${odds}</ul><p>${ALT_KEY}</p>`,
    });
    steps.push({
      title: 'Wymieniaj mody Chaos Orbem',
      html: `<p>Gdy po potrzebnej stronie nie ma miejsca: ${b(ch)} usuwa 1 <strong>losowy</strong> mod i dodaje 1 nowy.</p>
<p class="note">Ta metoda jest dla porównania: bez omenów Chaos często zdejmuje mod, który już trafiłeś, więc przy 2–3 modach robi się z tego loteria (stąd tak duże liczby). Wybierz metodę z omenami – rozpisuje dokładnie, co zrobić w każdej sytuacji.</p>
<p>Powtarzaj, aż przedmiot ma jednocześnie:${wantList(allR)}</p>`,
    });
  }

  if (P.des) {
    const d = T[P.des.target], ro = revealOdds(ctx, ilvl, d, P.omens ? P.des.lich : null);
    steps.push({
      title: `Desecration: ${P.des.bone}`,
      html: `<p>Mod ${mod(P.des.text)} to mod <strong>Desecrated</strong> – nie losuje się walutą, tylko pochodzi z kości z Abyss. Na przedmiocie musi być <strong>wolny ${side(P.des.g)}</strong>. Jeśli go nie ma, zdejmij zbędny mod: ${b('Orb of Annulment')}${P.omens ? ` z omenem ${b(P.des.g ? 'Omen of Dextral Annulment' : 'Omen of Sinistral Annulment')} (usuwa tylko ${P.des.g ? 'sufiks' : 'prefiks'})` : ' (usuwa losowy mod)'}.</p>
<ol class="sub"><li>${P.omens ? `Aktywuj ${b(P.des.g ? 'Omen of Dextral Necromancy' : 'Omen of Sinistral Necromancy')}, żeby kość dodała ${side(P.des.g)}${P.des.lich ? `, oraz ${b(lichOmen[P.des.lich])}, który gwarantuje wśród opcji mod ${P.des.lich}` : ''}.` : `Kość doda mod po losowej stronie, na której jest miejsce.`}</li>
<li>Użyj ${b(P.des.bone)} na przedmiocie – pojawi się na nim nieodkryty mod Desecrated.</li>
<li>Zanieś przedmiot do <strong>Well of Souls</strong> i odkryj mod: gra pokaże ${RULES2.revealOptions} opcje do wyboru. Wybierz swoją, jeśli jest.</li>
${P.omens ? `<li>Nie ma jej? Z aktywnym ${b('Omen of Abyssal Echoes')} możesz raz przelosować opcje.</li>` : ''}
<li>Dalej nie ma? Wybierz cokolwiek, potem aktywuj ${b('Omen of Light')} i użyj ${b('Orb of Annulment')} – usunie wyłącznie mod Desecrated. Zacznij ten krok od nowa.</li></ol>
<p>Twój mod jest jednym z ${ro.of} możliwych po tej stronie; szansa, że pojawi się wśród opcji, to ok. ${pct(ro.p)} na jedno odkrycie (przy równych wagach).</p>
${d.f.breach ? '<p class="note">To mod z puli Altered Collarbone („otherworldly modifiers”). Opis kości mówi tylko o „szansie” na takie mody – gra nie podaje jakiej, więc realnie może być trudniej, niż liczy aplikacja.</p>' : ''}
<p class="note">Rób ten krok na końcu: mod Desecrated nie może zostać zablokowany Fracturing Orbem, a Chaos Orb mógłby go usunąć.</p>`,
    });
  }

  steps.push({
    title: 'Gotowe – sprawdź i wykończ',
    html: `<p>${ALT_KEY} Upewnij się, że przedmiot ma wszystkie wybrane mody w akceptowanych tierach.</p>
${P.blood ? '' : `<p>Opcja z ligi Conquerors: <strong>Forgemark</strong> (${forgeIron(ctx.base.c).map(esc).join(' / ')}) zastępuje wskazany przez Ciebie mod znakiem, który po przekuciu na Forgemaster's Bench staje się losowym modem Fractured. Działa tylko na przedmiocie bez modów Fractured, a wynik zostaje na stałe – traktuj to jako ryzykowny rzut na ostatni zbędny mod, nie jako pewną poprawkę.</p>`}
<p>Opcjonalne wykończenie (szczegóły w sekcji „Wszystkie opcje craftu” niżej): jakość, gniazdo i augmenty, ${b('Divine Orb')} do przelosowania wartości liczbowych. ${b('Vaal Orb')} zostaw na sam koniec – po korupcji przedmiotu nie da się już zmieniać.</p>`,
  });
  return steps;
}
