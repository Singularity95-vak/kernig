// Nach jeder Änderung ausführen: schreibt Dateiliste und Version in sw.js, damit die App offline läuft und sich aktualisiert.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const files = ['index.html', 'manifest.webmanifest', ...['css', 'fonts', 'icons', 'js', 'vendor'].flatMap((d) =>
  readdirSync(new URL(`${d}/`, root)).filter((f) => !f.endsWith('.txt')).sort().map((f) => `${d}/${f}`))];
const hash = createHash('sha256');
for (const f of files) hash.update(f).update(readFileSync(new URL(f, root)));
const version = hash.digest('hex').slice(0, 10);
const sw = readFileSync(new URL('sw.js', root), 'utf8')
  .replace(/const VERSION = '.*';/, `const VERSION = '${version}';`)
  .replace(/const FILES = \[.*\];/, `const FILES = ${JSON.stringify(['./', ...files.filter((f) => f !== 'index.html')])};`);
writeFileSync(new URL('sw.js', root), sw);
console.log(version, files.length, 'Dateien');
