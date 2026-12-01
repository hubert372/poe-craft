// Instrukcje krok po kroku (poziom: początkujący). Zwraca listę kroków { title, html }.
import { triesFor } from './engine.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const b = s => `<strong>${esc(s)}</strong>`;
const n0 = x => Math.ceil(x).toLocaleString('pl');
const pct = p => (p >= 0.1 ? (p * 100).toFixed(1) : p >= 0.001 ? (p * 100).toFixed(2) : (p * 100).toPrecision(2)) + '%';
export const fmtPct = pct;

const USE = 'Kliknij go <em>prawym</em> przyciskiem myszy, a potem <em>lewym</em> na przedmiot. Trzymaj <kbd>Shift</kbd>, żeby użyć go wiele razy pod rząd.';
const ALT_KEY = 'Najedź na przedmiot i przytrzymaj <kbd>Alt</kbd> – gra pokaże przy każdym modzie, czy to prefiks czy sufiks i jaki ma tier (T1 = najlepszy).';

function wantList(targets) {
  return '<ul class="want">' + targets.map(t => {
    const worst = t.acc[t.acc.length - 1].m.x, best = t.acc[0].m.x;
    const kind = t.g ? 'sufiks' : 'prefiks';
    return `<li><span class="mod">${esc(worst)}</span>${t.acc.length > 1 ? ` <span class="dim">albo lepszy, aż do: ${esc(best)}</span>` : ''} <span class="tag">${kind}</span></li>`;
  }).join('') + '</ul>';
}

function oddsLine(p, what) {
  if (p >= 1) return `To się udaje za każdym razem.`;
  return `Szansa na jedną próbę: ${b(pct(p))}. Średnio potrzeba ${b(n0(1 / p))} ${what}. ` +
    `Połowie graczy wystarcza ${n0(triesFor(p, 0.5))}, ale licz się z pechem: w 1 przypadku na 10 potrzeba ponad ${n0(triesFor(p, 0.9))}.`;
}

// info = { base, ilvl, minIlvl, influences, league, basePrice, T (cele), where(name) }
export function buildSteps(r, info) {
  const steps = [];
  const rnd = info.T.filter(t => !t.bench), fixedT = info.T.filter(t => t.bench), bench = fixedT[0];
  const inf = info.influences.length ? ` z influence ${b(info.influences.join(' + '))}` : '';
  const rare = info.base.dm !== 'flask';

  // --- 1. baza ---
  let price = info.basePrice
    ? `Według poe.ninja taka baza (ilvl ${info.basePrice.ilvl}) kosztuje ok. ${b(info.basePrice.chaos + ' chaos')}.`
    : `poe.ninja nie ma ceny dokładnie takiej bazy (podaje tylko popularne bazy z ilvl 82+).`;
  steps.push({
    title: 'Zdobądź bazę',
    html: `<p>Potrzebujesz: ${b(info.base.n)}${inf}, <strong>item level ${info.ilvl} lub wyższy</strong>.</p>
<p>Item level to ukryty poziom przedmiotu – decyduje, jak mocne mody mogą się na nim wylosować. Zobaczysz go, najeżdżając na przedmiot z wciśniętym <kbd>Alt</kbd>.${info.minIlvl < info.ilvl ? ` Absolutne minimum dla Twoich modów to ilvl ${info.minIlvl}, ale wtedy nie wypadną najlepsze tiery, które akceptujesz, więc szanse będą niższe niż podane tutaj.` : ''}</p>
<p>${price} Kolor przedmiotu nie ma znaczenia – i tak go przelosujesz.</p>`,
  });

  const slotWord = (g, n) => (g ? (n > 1 ? `${n} sufiksy` : 'sufiks') : (n > 1 ? `${n} prefiksy` : 'prefiks'));
  const needP = fixedT.filter(t => !t.g).length, needS = fixedT.filter(t => t.g).length;
  const benchNote = fixedT.length ? `<p class="note">Dodatkowy warunek, bo ${fixedT.length > 1 ? 'część modów dodasz' : 'ostatni mod dodasz'} na końcu bez losowania: na przedmiocie musi zostać <strong>wolne miejsce na ${[needP && slotWord(0, needP), needS && slotWord(1, needS)].filter(Boolean).join(' i ')}</strong> i nie może już być moda tego samego rodzaju co: ${fixedT.map(t => '„' + esc(t.bench.m.x) + '”').join(', ')}. Podane szanse już to uwzględniają.</p>` : '';
  const have = `aż przedmiot będzie miał <strong>jednocześnie</strong>:${wantList(rnd)}`;

  if (r.id === 'chaos') {
    steps.push({
      title: 'Zrób z przedmiotu rare (żółty)',
      html: `<p>Jeśli przedmiot jest biały: użyj ${b('Orb of Alchemy')}. ${USE}</p><p>Jeśli jest niebieski (magic): najpierw ${b('Orb of Scouring')} (czyści mody, robi biały), potem Orb of Alchemy. Jeśli już jest żółty – nic nie rób.</p>`,
    });
    steps.push({
      title: 'Losuj Chaos Orbami',
      html: `<p>${b('Chaos Orb')} wymienia <em>wszystkie</em> mody na rare przedmiocie na nowe, losowe. ${USE}</p>
<p>Powtarzaj, ${have}</p>${benchNote}
<p>${ALT_KEY}</p><p>${oddsLine(r.p, 'Chaos Orbów')}</p>
<p class="note">Uwaga: każdy Chaos kasuje poprzedni wynik. Jeśli wypadnie coś „prawie dobrego”, a nie komplet – losuj dalej, ta metoda nie pozwala nic zachować.</p>`,
    });
  }

  if (r.id === 'essence') {
    steps.push({
      title: `Losuj esencją: ${r.essence}`,
      html: `<p>${b(r.essence)} zmienia przedmiot w rare z losowymi modami, ale <strong>jeden mod jest gwarantowany</strong>: <span class="mod">${esc(r.essenceMod)}</span>.</p>
<p>${USE} Tej esencji można używać raz za razem na tym samym przedmiocie, także gdy jest już żółty.</p>
${rnd.length > 1 || bench ? `<p>Powtarzaj, ${have}${benchNote}<p>${ALT_KEY}</p>` : '<p>Wystarczy jedno użycie – mod z esencji to wszystko, czego szukasz.</p>'}
<p>${oddsLine(r.p, 'esencji')}</p>`,
    });
  }

  if (r.id === 'fossil') {
    const fl = r.fossils.map(f => `<li>${b(f.n)} <span class="dim">– ${esc(f.desc.join('; '))}</span></li>`).join('');
    steps.push({
      title: 'Zrób z przedmiotu rare (żółty)',
      html: `<p>Jeśli przedmiot jest biały: użyj ${b('Orb of Alchemy')}. ${USE} Jeśli jest niebieski: najpierw ${b('Orb of Scouring')}, potem Orb of Alchemy.</p>`,
    });
    steps.push({
      title: 'Przygotuj resonatory z fossilami',
      html: `<p>Fossile zmieniają to, które mody losują się częściej, a które wcale. Na każdą próbę potrzebujesz jednego ${b(r.resonator)} (ma ${r.fossils.length} ${r.fossils.length === 1 ? 'gniazdo' : 'gniazda'}) i po jednej sztuce:</p><ul>${fl}</ul>
<p>Włóż fossile do resonatora: w ekwipunku podnieś fossil i upuść go na gniazdo resonatora. Resonator musi mieć zajęte wszystkie gniazda, inaczej nie zadziała. Każda próba zużywa resonator razem z fossilami.</p>`,
    });
    steps.push({
      title: 'Losuj resonatorami',
      html: `<p>Kliknij pełny resonator <em>prawym</em> przyciskiem, potem <em>lewym</em> na przedmiot – wymieni wszystkie mody na nowe, według zasad fossili.</p>
<p>Powtarzaj, ${have}${benchNote}<p>${ALT_KEY}</p><p>${oddsLine(r.p, 'resonatorów z kompletem fossili')}</p>`,
    });
  }

  if (r.id === 'alt') {
    const M = rnd.filter(t => r.magic.includes(t.f.text)), R = rnd.filter(t => r.regal.includes(t.f.text));
    steps.push({
      title: 'Zrób z przedmiotu magic (niebieski)',
      html: `<p>Biały przedmiot: użyj ${b('Orb of Transmutation')}. ${USE}</p><p>Żółty (rare): najpierw ${b('Orb of Scouring')}, potem Orb of Transmutation. Niebieski – nic nie rób.</p>
<p class="note">Niebieski przedmiot ma najwyżej 2 mody: 1 prefiks i 1 sufiks. Dzięki temu łatwo „wycelować” w konkretny mod tanimi orbami.</p>`,
    });
    steps.push({
      title: 'Losuj Orb of Alteration',
      html: `<p>${b('Orb of Alteration')} wymienia mody na niebieskim przedmiocie. ${USE}</p>
<p>Szukasz:${wantList(M)}</p>
<p>Po każdym użyciu sprawdź przedmiot:</p><ul>
<li>Jest ${M.length > 1 ? 'komplet' : 'szukany mod'} → koniec tego kroku.</li>
<li>Przedmiot ma tylko 1 mod i jest wolne miejsce na ${M.length > 1 ? 'brakujący mod' : (M[0].g ? 'sufiks' : 'prefiks')}${M.length > 1 ? ', a ten jeden mod to jeden z szukanych' : ''} → użyj ${b('Orb of Augmentation')} (dokłada drugi mod). Nie trafiłeś – wracasz do Alteration.</li>
<li>W każdym innym przypadku → kolejny Orb of Alteration.</li></ul>
<p>${ALT_KEY}</p><p>${oddsLine(r.p, 'Orb of Alteration')}</p>`,
    });
    if (r.canRare) steps.push({
      title: 'Użyj Regal Orb',
      html: R.length
        ? `<p>${b('Regal Orb')} zmienia niebieski przedmiot w żółty (rare), zachowuje jego mody i <strong>dokłada 1 losowy</strong>. Potrzebujesz, żeby tym modem był:${wantList(R)}</p>
<p>Szansa: ${b(pct(r.pRegal))}, czyli średnio ${b(n0(r.cycles))} podejść. Nie trafiłeś → ${b('Orb of Scouring')} (czyści przedmiot do białego) i wracasz do kroku z Orb of Transmutation. To najdroższa część tej metody – koszt poniżej już ją uwzględnia.</p>`
        : `<p>${b('Regal Orb')} zmienia niebieski przedmiot w żółty (rare), zachowuje jego mody i dokłada 1 losowy. Robisz to, żeby przedmiot mógł mieć więcej modów${bench ? ' i zmieścił craft z bencha' : ''}.</p>
${bench ? `<p class="note">Jeśli Regal doda mod tego samego rodzaju co „${esc(bench.bench.m.x)}” albo zajmie ostatnie wolne miejsce na ${bench.g ? 'sufiks' : 'prefiks'}, bench nie pozwoli dodać craftu. Zdarza się to rzadko; wtedy zacznij od nowa (Orb of Scouring).</p>` : ''}`,
    });
  }

  if (r.id === 'bench') steps.push({
    title: 'Przygotuj przedmiot',
    html: `<p>Nie trzeba nic losować. Przedmiot musi tylko mieć <strong>wolne miejsce na ${[needP && slotWord(0, needP), needS && slotWord(1, needS)].filter(Boolean).join(' i ')}</strong>. Na białym przedmiocie bench nie zadziała – najpierw zrób z niego magic (${b('Orb of Transmutation')}) albo rare (${b('Orb of Alchemy')}).</p>`,
  });
  // --- beastcraft (aspekty) ---
  for (const t of fixedT.filter(t => t.bench.kind === 'beast')) steps.push({
    title: 'Dodaj aspekt w Menagerie (beastcraft)',
    html: `<p>Ten mod nie losuje się żadną walutą – dodaje się go przepisem przy Blood Altar w Menagerie. Przedmiot musi mieć <strong>wolny sufiks</strong>.</p>
<p>Przepis: <span class="mod">${esc(t.bench.recipe)}</span>. Wymagane bestie w Twojej Menagerie: ${t.bench.cost.map(([n]) => b(n)).join(' + ')}${t.bench.rares ? ` + ${t.bench.rares} dowolne rzadkie bestie` : ' (plus ewentualne dodatkowe bestie, które gra pokaże przy przepisie)'}.</p>
<p>Wybierz przepis, połóż przedmiot na ołtarzu i pokonaj bestie – po walce przedmiot dostaje sufiks <span class="mod">${esc(t.bench.m.x)}</span>.</p>`,
  });
  // --- bench ---
  for (const bench of fixedT.filter(t => t.bench.kind !== 'beast')) {
    const c = bench.bench.cost.map(([n, q]) => `${q}× ${n}`).join(', ');
    steps.push({
      title: 'Dodaj ostatni mod na Crafting Bench',
      html: `<p>Crafting Bench to stół w Twojej kryjówce (hideout). Kliknij go, połóż przedmiot w okienku i znajdź na liście: <span class="mod">${esc(bench.bench.m.x)}</span>.</p>
<p>Koszt: ${b(c)}. Kliknij <em>Craft</em> – mod pojawi się na przedmiocie z dopiskiem „crafted”.</p>
<p><strong>Nie widzisz tego craftu na liście?</strong> Przepis trzeba najpierw odblokować – znajduje się je w różnych miejscach w grze. Dane gry, z których korzysta ta aplikacja, nie zawierają miejsca odblokowania – wyszukaj „Crafting Bench” na poewiki.net i znajdź ten mod na liście przepisów, albo poproś innego gracza, żeby zrobił Ci craft na swoim benchu.</p>`,
    });
  }

  steps.push({
    title: 'Gotowe – sprawdź wynik',
    html: `<p>Przytrzymaj <kbd>Alt</kbd> i upewnij się, że przedmiot ma wszystkie wybrane mody w akceptowanych tierach.</p>
${rare ? `<p>Pozostałe mody są losowe – ta wersja aplikacji nie optymalizuje ich. Jeśli wartości liczbowe wyszły nisko w swoim przedziale, ${b('Divine Orb')} losuje je ponownie w ramach tych samych tierów (opcjonalnie, to droga waluta).</p>` : ''}`,
  });
  return steps;
}
