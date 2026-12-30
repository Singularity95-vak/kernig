// Erzeugt js/foods.js aus dem BLS 4.0 (npm-Paket @thereforejs/foods).
// Aufruf: node tools/build-foods.mjs <Pfad zum entpackten Paket>
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const pkg = resolve(process.argv[2]);
const bls = await import(pathToFileURL(pkg + '/dist/index.mjs'));
const errors = [], seen = new Set(), out = [];
const r1 = (x) => Math.round(x * 10) / 10;

for (const line of readFileSync(new URL('./foods.txt', import.meta.url), 'utf8').split('\n')) {
  if (!line.trim() || line.startsWith('#')) continue;
  const [code, name, cat, por, syn = ''] = line.split('|');
  const food = bls[code];
  if (!food) { errors.push(`${code} ${name}: fehlt im BLS`); continue; }
  if (seen.has(code)) errors.push(`${code} ${name}: doppelt`);
  seen.add(code);
  const v = food.per100g;
  for (const k of ['fat', 'carbohydrate', 'protein']) {
    if (v[k] === null && !food.marks[k]) errors.push(`${code} ${name}: ${k} ohne Wert`);
  }
  const n = (k) => Number(v[k] ?? 0); // null mit Markierung = unter Nachweisgrenze oder Spuren
  // Brennwert nach Anhang XIV der EU-Verordnung 1169/2011
  const kcal = 9 * n('fat') + 4 * (n('carbohydrate') - n('polyols')) + 2.4 * n('polyols')
    + 4 * n('protein') + 2 * n('fibre') + 7 * n('alcohol') + 3 * n('organicAcids');
  const ml = syn.includes('@ml');
  out.push([code, name, cat, Math.round(kcal), r1(n('protein')), r1(n('fat')), r1(n('carbohydrate')),
    por.split(';').map((p) => { const [l, g] = p.split(':'); return [l, Number(g)]; }),
    syn.replace('@ml', '').trim(), ml ? 1 : 0, food.name.de]);
}
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
writeFileSync(new URL('../js/foods.js', import.meta.url),
`// Automatisch erzeugt von tools/build-foods.mjs, nicht von Hand ändern.
// Quelle: Max Rubner-Institut (2025): Bundeslebensmittelschlüssel (BLS), Version 4.0, CC BY 4.0,
// DOI 10.25826/Data20251217-134202-0. Einzelne Fettwerte ergänzt aus CoFID 2021, USDA und Livsmedelsverket.
// Änderungen: Auswahl, österreichische Namen, gerundet, Brennwert nach EU-VO 1169/2011 berechnet. Portionsgrößen sind übliche Richtwerte.
// [Code, Name, Kategorie, kcal, Protein, Fett, Kohlenhydrate, Portionen, Suchwörter, ml?, BLS-Name], Werte pro 100 g
export const RAW = [
${out.map((x) => JSON.stringify(x)).join(',\n')}
];
`);
console.log(out.length, 'Lebensmittel');
for (const x of out) console.log(x[0], x[1], '|', x[3], x[4], x[5], x[6], '|', x[10]);
