# DESIGN.md: Kernig

Interaktionsstufe **L1** (statisch-edel). Gestaltung ohne Referenzseite, vom Projekt freigegeben über „Detailentscheidungen selbst treffen“.

## 1. Atmosphäre und Leitidee
**Der Tag besteht aus Kürbiskernen.** Ein Kern steht für rund 100 kcal (über 4200 kcal Ziel: 200). Was du isst, füllt die Kerne von unten in der Farbe der Mahlzeit, auch anteilig. Leere Kerne sind das, was noch übrig ist. Über dem Ziel kommen weiße Kerne in einer eigenen Reihe dazu. Umgebung: tiefes Kernöl-Grün oben, heller Grund unten, ein einziger orangefarbener Punkt zum Eintragen.

Ersetzt den früheren waagrechten Tagesbalken, der zu austauschbar war.

## 2. Farben (CSS-Variablen in `css/app.css`)
| Variable | Hell | RGB | Dunkel | RGB | Rolle |
|---|---|---|---|---|---|
| `--band` | #123322 | 18 51 34 | #15382A | 21 56 42 | Kopf jeder Seite (Kernöl), Nährwertkasten |
| `--on-band` | #F6F8EE | 246 248 238 | #F6F8EE | 246 248 238 | Text im Kopf |
| `--on-band-2` | #B4C9B9 | 180 201 185 | #B4C9B9 | 180 201 185 | Nebentext im Kopf |
| `--hull` | #29503B | 41 80 59 | #2C5542 | 44 85 66 | leerer Kern, Spur im Kopf |
| `--plus` | #EC6A2C | 236 106 44 | #EC6A2C | 236 106 44 | nur Plus-Taste und Ziellinie |
| `--on-plus` | #1F0D03 | 31 13 3 | #1F0D03 | 31 13 3 | Symbol auf Orange |
| `--breakfast` | #FFC83D | 255 200 61 | #FFC83D | 255 200 61 | Frühstück (Kürbisblüte), Serie |
| `--lunch` | #EC6A2C | 236 106 44 | #EC6A2C | 236 106 44 | Mittagessen (Kürbis) |
| `--dinner` | #6FB7F0 | 111 183 240 | #6FB7F0 | 111 183 240 | Abendessen |
| `--snack` | #F09BC0 | 240 155 192 | #F09BC0 | 240 155 192 | Snacks |
| `--seed-over` | #FFFFFF | 255 255 255 | #FFFFFF | 255 255 255 | Kerne über dem Ziel |
| `--water` | #2F86B5 | 47 134 181 | #58ADDB | 88 173 219 | Wassergläser |
| `--bg` | #F0F3E9 | 240 243 233 | #0B120E | 11 18 14 | Seitengrund |
| `--surface` | #FFFFFF | 255 255 255 | #17211B | 23 33 27 | Flächen, Blätter |
| `--sunken` | #E4E9DB | 228 233 219 | #223028 | 34 48 40 | Felder, Spuren |
| `--line` | #DDE3D3 | 221 227 211 | #2A3930 | 42 57 48 | Trennlinien |
| `--thumb` | #FFFFFF | 255 255 255 | #3A4C41 | 58 76 65 | gewählter Teil im Umschalter |
| `--ink` | #14231A | 20 35 26 | #ECF2E8 | 236 242 232 | Text |
| `--ink-2` | #505F54 | 80 95 84 | #A5B5A8 | 165 181 168 | Nebentext |
| `--accent` | #1C6A41 | 28 106 65 | #7CCB8F | 124 203 143 | Aktion, Balken |
| `--on-accent` | #FFFFFF | 255 255 255 | #08150E | 8 21 14 | Text auf Akzent |
| `--accent-soft` | #DFECD6 | 223 236 214 | #20372A | 32 55 42 | leise Taste, Hinweise |
| `--danger` | #B3261E | 179 38 30 | #FF8A80 | 255 138 128 | Löschen, Fehler |
| `--on-danger` | #FFFFFF | 255 255 255 | #2A0605 | 42 6 5 | Text auf Löschen |

Die vier Mahlzeitenfarben sind bei Farbsehschwäche knapp unterscheidbar (kleinster Abstand 6,9). Deshalb steht jeder Kern zusätzlich beim Namen der Mahlzeit, und die Reihenfolge folgt dem Tag. Makros haben keine eigenen Farben, die Beschriftung reicht.

## 3. Typografie
- **Gabarito** (variabel, OFL) für große Zahlen, Überschriften und Kennzahlen: 700 und 800.
- **Instrument Sans** (variabel, OFL) für alles andere. Beide selbst gehostet unter `fonts/`.
- Fallback: `-apple-system, "Segoe UI", sans-serif`. Listen mit `tabular-nums`.
- Stufen: 13 / 15 / 16 / 20 / 24 / 28 / 76 px (76 wird unter 360 px Breite zu 60). Fließtext 16 px, Zeilenhöhe 1,6.
- Eingabefelder nie unter 16 px, sonst zoomt Safari.
- Verboten: Inter, Roboto, Poppins, Schreibmaschinenschriften als Zierde, Großbuchstaben-Etiketten.

## 4. Komponenten
| Komponente | default | hover | active | focus | disabled |
|---|---|---|---|---|---|
| Haupttaste | Akzentfläche, 52 px hoch, runde Enden | 92 % Deckkraft | auf 98 % verkleinert | 3-px-Ring | 45 % Deckkraft |
| Leise Taste | `--accent-soft` | wie oben | wie oben | wie oben | wie oben |
| Listenzeile | Fläche, Trennlinie | `--sunken` | `--sunken` | Ring innen | – |
| Rundtaste „+“ | 44 × 44, Kreis in `--accent-soft` | `--accent-soft` | verkleinert | Ring | – |
| Feld | `--sunken`, Radius 12, 48 px | – | – | Ring | 45 % |
| Textfeld | wie Feld, mehrzeilig, senkrecht vergrößerbar | – | – | Ring | – |
| Auswahlchip | Rand, 44 px | `--sunken` | – | Ring | gewählt: Akzentfläche |
| Navigation | 4 Ziele, Plus als orange 62-px-Scheibe | – | – | Ring | aktuell: Akzentfarbe |
| Kopf | `--band`, unten 30 px gerundet, reicht unter die Statusleiste | – | – | Ring in Gelb | – |
| Umschalter | `--sunken`, gewählter Teil `--thumb` | – | – | Ring | – |
| Wasser | ein Glas je 250 ml (über 4 l Ziel: 500), rein anzeigend | – | – | – | – |
| Blatt | natives `<dialog>`, Titel, Schließen-Taste | | | Fokus bleibt im Blatt | |

## 5. Layout
- Eine Spalte, höchstens 560 px breit, Seitenrand 16 px.
- Abstände: 4 / 8 / 12 / 16 / 24 / 32.
- Jede Seite beginnt mit dem grünen Kopf und ihrer wichtigsten Zahl. Alle Mahlzeiten liegen auf einer gemeinsamen Fläche.
- Radien nach Rang: Kopf 30, Blatt 28, Fläche 22, Felder 12, Tasten rund.
- `env(safe-area-inset-*)` oben und unten.

## 6. Tiefe und Schatten
Flächen trennen sich durch Farbe, nicht durch Schatten. Ein einziger Schatten: `--shadow` für Blätter und Meldungen.

## 7. Animation (L1)
- Blatt: 220 ms von unten, `cubic-bezier(.2,.8,.2,1)`. Neue Kerne springen nacheinander auf (380 ms, je 35 ms versetzt), nur direkt nach dem Eintragen. Ansicht: 160 ms Einblenden.
- `prefers-reduced-motion`: alles aus. Keine Abhängigkeiten.

## 8. Do's und Don'ts
**Do**
1. Rest-Kalorien sind die größte Zahl der App.
2. Jede Aktion ist mit höchstens drei Tipps erreichbar.
3. Fehlertexte sagen, was los ist und was man tun kann.
4. Beschriftete Tasten, Symbole nur bei eindeutiger Bedeutung und mit `aria-label`.

**Don't**
1. Kein Kalorienring, keine Kreisdiagramme.
2. Keine Motivationssprüche, Pop-ups oder Konfetti.
3. Kein Rot fürs Überschreiten des Ziels, das ist kein Fehler.
4. Keine Emojis, keine Farbverläufe, kein Glas-Effekt.
5. Kein Hex-Wert außerhalb der Variablen.
6. Keine Karte in der Karte.

## 9. Responsive
- Ziel 390 × 844, geprüft ab 320 px. Ab 600 px zentriert.
- Touch-Ziele mindestens 44 × 44 px.
- Lange Namen brechen um, Zahlen nie.
- Bei offener Tastatur richtet sich das Blatt nach `visualViewport`.

## Audit (30.12.2026)
- Farben nur über Variablen. Einzige Ausnahme: Kamerabild (schwarzer Grund, weißer Rahmen), weil es in beiden Darstellungen gleich bleiben muss.
- Textkontrast in hell und dunkel nachgerechnet, alle Paare mindestens 4,5 zu 1.
- Touch-Ziele ab 44 px und kein Überlauf bei 320 und 390 px: automatisch geprüft.
