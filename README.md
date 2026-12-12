# Craft – przewodnik craftu Path of Exile 1

Wybierasz dokładną bazę z gry i mody, które ma mieć. Aplikacja podaje wymagany item level, liczy szanse dla każdej metody, pobiera ceny z poe.ninja i rozpisuje craft krok po kroku.

## Uruchomienie

Potrzebny jest [Node.js](https://nodejs.org) w wersji 18 lub nowszej. Nic nie trzeba instalować.

- Windows: kliknij dwukrotnie `start.bat` (przy każdym starcie sam pobiera najnowszą wersję z GitHuba przez `git pull`)
- albo w terminalu: `npm start`, potem otwórz http://localhost:3000

poe.ninja prosi, żeby aplikacje przedstawiały się z kontaktem. Możesz go podać zmienną `CONTACT`, np. `set CONTACT=github.com/twoj-login` przed startem.

## Aktualizacja po patchu

`npm run update-data` pobiera aktualne pliki gry z repozytorium repoe-fork/poe1 (wymaga gita) i przebudowuje `public/data/`. Obecne dane: wersja gry 3.30.0.6.

`npm test` sprawdza silnik na przypadkach policzonych ręcznie.

## Co jest obsługiwane

- Wszystkie bazy broni, pancerzy, biżuterii, kołczanów, zwykłych i abyss jeweli oraz flaszek; influence (Shaper, Elder i 4 Conquerorów).
- Metody: Chaos Orb, esencje (Deafening i specjalne), fossile (do 3 w resonatorze), Alteration + Augmentation + Regal, jeden craft z Crafting Bencha (także mody dostępne tylko na benchu), aspekty z beastcraftingu (poziom 20 i 30).
- Regex do wyszukiwarki w grze dla wybranych modów i podpowiedź, które catalysty wzmacniają mody na biżuterii.
- Szanse: mody, wagi i wymagane poziomy pochodzą z plików gry. Chaos, esencje i fossile są liczone symulacją, Alteration wzorem.

## Czego jeszcze nie ma

Harvest, mody veiled, eldritch, recombinatory, metacraft, cluster jewele, mody dostępne wyłącznie z fossili innych niż Faceted, wycena gotowych rare'ów z trade.

## Przyjęte założenia

Dwóch liczb nie ma w plikach gry i są wzięte z ustaleń społeczności (plik `public/engine.js`, stała `RULES`): rozkład liczby modów na rare (4/5/6 w proporcji 8:3:1; jewele 3/4 w proporcji 65:35) oraz 50% szans na dwa mody po Orb of Alteration.

## Tryb PoE 2

Przełącznik „PoE 1 / PoE 2” jest w lewym górnym rogu (strona `poe2.html`).

- Dane: pliki gry z repoe-fork/poe2 (`npm run update-data-poe2`). Obecnie wersja 1.0.0.2.4.
- Liga Conquerors of Wraeclast: mody Bloodforged z Bloodmarka są liczone; Forgemark jest opisany (waluty i definicje z plików gry).
- Runy Aldur's Legacy zmieniające pulę modów (Marksman, Decay, Soul, Destruction, Chronomancy, Berserking, +1 sufiks) – do zaznaczenia przy przedmiocie.
- `node scripts/audit-poe2.mjs` sprawdza, czy każdy mod z plików gry da się wybrać i czy symulacja potrafi go zrobić.
- Obsługiwane: bronie, pancerze, biżuteria, kołczany i jewele; mody losowe, mody Desecrated (kości z Abyss, omeny lichów, Altered Collarbone z Breach), mody tylko z esencji Perfect/skorumpowanych i z alloyów.
- Metody liczone symulacją: same orby, orby + omeny, esencja na start, esencja na start + omeny. Waluty Greater/Perfect są dobierane automatycznie.
- Sekcja „Wszystkie opcje craftu”: waluty i omeny z opisami z gry, esencje i alloye dla klasy, mody Desecrated, runy/soul core'y/idole, jakość i catalysty, enchanty z Vaal Orba.
- Ceny: poe.ninja PoE2, przeliczone na Exalted Orb.

Ograniczenia:

- Gra nie udostępnia wag modów PoE2, więc szanse są liczone przy równych wagach (orientacyjnie).
- Przypisanie esencji i alloyów do modów nie występuje w plikach gry – jest spisane ręcznie w `scripts/poe2-essences.mjs` (poe2db, stan 0.5, z poprawkami z patch notes 1.0.0).
- Założenia spoza plików gry są w stałej `RULES2` w `public/engine2.js`.
- Przypisanie esencja → mod trzyma się id moda (`scripts/poe2-essence-ids.json`), więc wartości zmienione patchem aktualizują się same; nowe esencje trzeba dopisać ręcznie.
- Nieobsługiwane: flaszki i charmy, waystone'y, tablety, recombinator, Liquid Emotions, Sanctification, Forgemark jako liczona metoda, pule modów z Genesis Tree (genesis_tree_caster / genesis_tree_minion).
