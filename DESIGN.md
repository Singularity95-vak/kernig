# DESIGN.md: Kernig

Interaktionsstufe **L1** (statisch-edel). Gestaltung ohne Referenzseite, vom Projekt freigegeben über „Detailentscheidungen selbst treffen“.

## 1. Atmosphäre und Leitidee
**Ein Tag, ein Balken.** Statt des üblichen Kalorienrings zeigt Kernig den Tag als waagrechten Balken, der sich Mahlzeit für Mahlzeit füllt. Man sieht auf einen Blick, wie viel übrig ist und welche Mahlzeit wie viel gebraucht hat. Farbwelt: steirischer Kürbiskern, also tiefes Grün auf kühlem, hellem Grund.

## 2. Farben (CSS-Variablen in `css/app.css`)
| Variable | Hell | RGB | Dunkel | RGB | Rolle |
|---|---|---|---|---|---|
| `--bg` | #EEF2EF | 238 242 239 | #0E1411 | 14 20 17 | Seitengrund |
| `--surface` | #FFFFFF | 255 255 255 | #18211C | 24 33 28 | Flächen, Blätter |
| `--sunken` | #E3E9E5 | 227 233 229 | #243029 | 36 48 41 | Felder, Balkenspur |
| `--line` | #D3DCD6 | 211 220 214 | #2F3D35 | 47 61 53 | Trennlinien |
| `--ink` | #13201A | 19 32 26 | #EAF1EC | 234 241 236 | Text |
| `--ink-2` | #4D5E55 | 77 94 85 | #A3B4AA | 163 180 170 | Nebentext |
| `--accent` | #17623D | 23 98 61 | #5CC48D | 92 196 141 | Aktion, Tagesbalken |
| `--on-accent` | #FFFFFF | 255 255 255 | #08150E | 8 21 14 | Text auf Akzent |
| `--accent-soft` | #DCEBE2 | 220 235 226 | #1E3529 | 30 53 41 | gewählt, leise Taste |
| `--protein` | #1F7A4D | 31 122 77 | #35A06B | 53 160 107 | Diagrammfarbe Protein |
| `--carbs` | #C9820A | 201 130 10 | #C98A1E | 201 138 30 | Diagrammfarbe Kohlenhydrate |
| `--fat` | #8A4FBF | 138 79 191 | #A873D9 | 168 115 217 | Diagrammfarbe Fett |
| `--over` | #A3480F | 163 72 15 | #F0A063 | 240 160 99 | über Ziel, Warnung |
| `--danger` | #B3261E | 179 38 30 | #FF8A80 | 255 138 128 | Löschen, Fehler |

Die drei Makrofarben sind mit dem Paletten-Validator geprüft (Farbsehschwäche, Kontrast). Sie tragen immer zusätzlich eine Beschriftung.

## 3. Typografie
- **Instrument Sans** (variabel, 400 bis 700, OFL), selbst gehostet unter `fonts/`, damit sie offline funktioniert. Kein Google-Fonts-Import.
- Fallback: `-apple-system, "Segoe UI", sans-serif`
- Zahlen immer mit `font-variant-numeric: tabular-nums`.
- Stufen: 13 / 15 / 16 / 18 / 22 / 30 / 56 px. Fließtext 16 px, Zeilenhöhe 1,6. Listen und Zahlen 1,3.
- Eingabefelder nie unter 16 px, sonst zoomt Safari.
- Verboten: Inter, Roboto, Poppins, Schreibmaschinenschriften als Zierde, Großbuchstaben-Etiketten.

## 4. Komponenten
| Komponente | default | hover | active | focus | disabled |
|---|---|---|---|---|---|
| Haupttaste | Akzentfläche, 52 px hoch, Radius 14 | 92 % Deckkraft | auf 98 % verkleinert | 3-px-Ring | 45 % Deckkraft |
| Leise Taste | `--accent-soft` | wie oben | wie oben | wie oben | wie oben |
| Listenzeile | Fläche, Trennlinie | `--sunken` | `--sunken` | Ring innen | – |
| Rundtaste „+“ | 44 × 44, Akzentsymbol | `--accent-soft` | verkleinert | Ring | – |
| Feld | `--sunken`, Radius 12, 48 px | – | – | Ring | 45 % |
| Textfeld | wie Feld, mehrzeilig, senkrecht vergrößerbar | – | – | Ring | – |
| Auswahlchip | Rand, 44 px | `--sunken` | – | Ring | gewählt: Akzentfläche |
| Navigation | 4 Ziele und mittiges Plus | – | – | Ring | aktuell: Akzentfarbe |
| Blatt | natives `<dialog>`, Titel, Schließen-Taste | | | Fokus bleibt im Blatt | |

## 5. Layout
- Eine Spalte, höchstens 560 px breit, Seitenrand 16 px.
- Abstände: 4 / 8 / 12 / 16 / 24 / 32.
- Der Tageskopf steht ohne Karte direkt auf dem Grund, Mahlzeiten sind je eine Fläche.
- `env(safe-area-inset-*)` oben und unten.

## 6. Tiefe und Schatten
Flächen trennen sich durch Farbe, nicht durch Schatten. Ein einziger Schatten: `--shadow` für Blätter und Meldungen.

## 7. Animation (L1)
- Blatt: 220 ms von unten, `cubic-bezier(.2,.8,.2,1)`. Tagesbalken: Breite 300 ms. Ansicht: 160 ms Einblenden.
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
