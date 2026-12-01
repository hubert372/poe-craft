# Craft – przewodnik craftu Path of Exile 1

Wybierasz dokładną bazę z gry i mody, które ma mieć. Aplikacja podaje wymagany item level, liczy szanse dla każdej metody, pobiera ceny z poe.ninja i rozpisuje craft krok po kroku.

## Uruchomienie

Potrzebny jest [Node.js](https://nodejs.org) w wersji 18 lub nowszej. Nic nie trzeba instalować.

- Windows: kliknij dwukrotnie `start.bat` (przy każdym starcie sam pobiera najnowszą wersję z GitHuba przez `git pull`)
- albo w terminalu: `npm start`, potem otwórz http://localhost:3000

poe.ninja prosi, żeby aplikacje przedstawiały się z kontaktem. Możesz go podać zmienną `CONTACT`, np. `set CONTACT=github.com/twoj-login` przed startem.

## Aktualizacja po patchu

`npm run update-data` pobiera aktualne pliki gry z repozytorium repoe-fork/poe1 (wymaga gita) i przebudowuje `public/data/`. Obecne dane: wersja gry 3.30.0.4.3.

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
