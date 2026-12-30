// Aufruf: PART=main|scan node tests/e2e.mjs [Kamera-Video.y4m]. Braucht Playwright mit Chromium.
// Ohne PART laufen beide Teile. Die Teile sind unabhängig, innerhalb bauen die Tests aufeinander auf.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const { chromium, devices } = createRequire(import.meta.url)('playwright');

const root = new URL('../', import.meta.url).pathname, SHOTS = process.env.SHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', wasm: 'application/wasm', svg: 'image/svg+xml', png: 'image/png', woff2: 'font/woff2', webmanifest: 'application/manifest+json' };
// Unterordner wie bei GitHub Pages
const server = createServer((q, r) => {
  let p = new URL(q.url, 'http://x').pathname.replace(/^\/kernig\//, '');
  if (!p) p = 'index.html';
  if (!existsSync(root + p)) { r.writeHead(404).end(); return; }
  r.writeHead(200, { 'content-type': types[p.split('.').pop()] || 'text/plain' }).end(readFileSync(root + p));
}).listen(0);
const URL0 = `http://localhost:${server.address().port}/kernig/`;
const cam = process.argv[2];
const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', ...(cam ? [`--use-file-for-fake-video-capture=${cam}`] : [])] });
const phone = { ...devices['iPhone 14'], locale: 'de-AT', timezoneId: 'Europe/Vienna' };
delete phone.defaultBrowserType;

const errors = [];
async function open(opts = {}) {
  const ctx = await browser.newContext({ ...phone, permissions: ['camera'], ...opts });
  const page = await ctx.newPage();
  page.setDefaultTimeout(3000);
  page.on('pageerror', (e) => errors.push(`pageerror ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errors.push(`console ${m.text()}`); });
  const net = { off: null, gem: null, offCalls: 0, gemBody: null, gemHeaders: null };
  await ctx.route('https://world.openfoodfacts.org/**', (r) => { net.offCalls++; net.off(r); });
  await ctx.route('https://generativelanguage.googleapis.com/**', (r) => { net.gemBody = r.request().postData(); net.gemHeaders = r.request().headers(); net.gem(r); });
  return { ctx, page, net };
}
const json = (status, body) => (r) => r.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
let shotNo = 0;
const shot = async (page, name) => { if (SHOTS) { await page.waitForTimeout(350); await page.screenshot({ path: `${SHOTS}/${String(++shotNo).padStart(2, '0')}-${name}.png` }); } };
const top = (page) => page.locator('dialog[open]').last();
const tap = (page, name, exact = true) => top(page).getByRole('button', { name, exact }).click();
const setup = async (page, { age = '25', height = '180', weight = '80', act = 'Mäßig aktiv', goal = 'Halten' } = {}) => {
  await page.goto(URL0);
  await page.getByText('Männlich').click();
  await page.getByLabel('Alter').fill(age); await page.getByLabel('Größe').fill(height); await page.getByLabel('Gewicht').fill(weight);
  await page.getByText(act).click(); await page.getByText(goal, { exact: true }).click();
  await page.getByRole('button', { name: 'Starten' }).click();
  await page.locator('#left').waitFor();
};
const left = async (page) => Number((await page.locator('#left').textContent()).replace(/\D/g, ''));
const nav = (page, n) => page.locator('nav.tabs').getByRole('button', { name: n }).click();
const mealBox = (page, n) => page.locator('section.meal').filter({ has: page.getByRole('heading', { name: n }) });
async function noOverflow(page, where) {
  const bad = await page.evaluate(() => {
    const w = document.documentElement.clientWidth, out = [];
    if (document.documentElement.scrollWidth > w) out.push('Seite breiter als Viewport');
    const scope = [...document.querySelectorAll('dialog[open]')].pop() || document.body;
    for (const e of scope.querySelectorAll('button, input:not([type=radio]):not([type=file]), select, a, h1, h2, h3, p, b, .val')) {
      const r = e.getBoundingClientRect();
      if (!r.width || getComputedStyle(e).position === 'fixed') continue;
      if (r.right > w + 1 || r.left < -1) out.push(`ragt hinaus: ${e.textContent.slice(0, 40)}`);
      if (e.matches('button') && !e.closest('.cols') && (r.height < 43.5 || r.width < 40)) out.push(`Touch-Ziel ${Math.round(r.width)}×${Math.round(r.height)}: ${e.textContent || e.ariaLabel}`);
    }
    return out;
  });
  assert.deepEqual(bad, [], where);
}

let ok = 0; const failed = [], broken = {};
const PART = process.env.PART;
async function test(name, fn, part = 'main') {
  if ((PART && part !== PART && part !== 'end') || broken[part]) return;
  try { await fn(); ok++; console.log('ok  ', name); } catch (e) { failed.push(name); broken[part] = true; console.log('FAIL', name, '\n', e.message.split('\n').slice(0, 14).join('\n')); }
}

const A = await open(); const { page, net, ctx } = A;

await test('Einrichtung: Pflichtfelder, Grenzen, Berechnung', async () => {
  await page.goto(URL0);
  await page.getByRole('button', { name: 'Starten' }).click();
  await page.getByText('Wähle Geschlecht, Aktivität und Ziel aus.').waitFor();
  await page.getByText('18 bis 100 Jahre').waitFor();
  await setup(page);
  assert.equal(await left(page), 2798);
  await noOverflow(page, 'Tagebuch leer');
  await shot(page, 'tagebuch-leer');
});
await test('Eintragen in höchstens 3 Tipps: Plus, Suche, Schnell-Plus', async () => {
  await page.getByRole('button', { name: 'Frühstück hinzufügen' }).click();
  await top(page).getByRole('searchbox').fill('semmel');
  await noOverflow(page, 'Suche');
  await shot(page, 'suche');
  await tap(page, 'Semmel (Kaisersemmel) sofort eintragen');
  await top(page).getByText('Semmel (Kaisersemmel): Frühstück').waitFor();
  await tap(page, 'Fertig');
  assert.equal(await left(page), 2798 - 154); // 55 g × 280 kcal
});
await test('Rückgängig nach Schnell-Eintrag', async () => {
  await page.getByRole('button', { name: 'Snacks hinzufügen' }).click();
  await tap(page, 'Semmel (Kaisersemmel) sofort eintragen');
  await tap(page, 'Rückgängig');
  await tap(page, 'Fertig');
  assert.equal(await left(page), 2644);
});
await test('Menge: Portion, Gramm, Komma, ungültig', async () => {
  await page.getByRole('button', { name: 'Mittagessen hinzufügen' }).click();
  await top(page).getByRole('searchbox').fill('reis gekocht');
  await top(page).locator('.item').first().click();
  await top(page).getByText('Gramm', { exact: true }).click();
  const m = top(page).getByLabel('Menge');
  await m.fill('0'); await tap(page, 'Eintragen');
  await top(page).getByText('Gib eine Menge über 0 ein.').waitFor();
  await m.fill('abc'); await tap(page, 'Eintragen');
  await top(page).getByText('Gib eine Menge über 0 ein.').waitFor();
  await m.fill('150,5');
  await shot(page, 'menge'); await noOverflow(page, 'Menge');
  await tap(page, 'Eintragen');
  await tap(page, 'Fertig');
  assert.equal(await left(page), 2798 - Math.round(154 + 117 * 1.505));
});
await test('Eintrag ändern und löschen, mit Rückgängig', async () => {
  await mealBox(page, 'Mittagessen').locator('.item').click();
  await top(page).getByLabel('Menge').fill('200'); await tap(page, 'Speichern');
  await page.waitForTimeout(100);
  assert.equal(await left(page), 2798 - 154 - 234);
  await mealBox(page, 'Mittagessen').locator('.item').click();
  await tap(page, 'Eintrag löschen');
  await page.waitForTimeout(100);
  assert.equal(await left(page), 2644);
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await page.waitForTimeout(100);
  assert.equal(await left(page), 2410);
});
await test('Nur Kalorien eintragen', async () => {
  await page.getByRole('button', { name: 'Snacks hinzufügen' }).click();
  await tap(page, 'Nur kcal');
  await tap(page, 'Eintragen');
  await top(page).getByText('Gib die Kalorien als Zahl ein.').waitFor();
  await top(page).getByLabel('Kalorien').fill('110'); await tap(page, 'Eintragen');
  await tap(page, 'Fertig');
  assert.equal(await left(page), 2300);
});
await test('Favorit', async () => {
  await page.locator('nav.tabs .add').click();
  await top(page).getByText('Alle', { exact: true }).click();
  await noOverflow(page, 'Alle'); await shot(page, 'alle');
  await top(page).locator('.item').first().click();
  await tap(page, 'Favorit');
  await tap(page, 'Schließen');
  await top(page).getByText('Favoriten', { exact: true }).click();
  assert.equal(await top(page).locator('.list .item').count(), 1);
  await tap(page, 'Fertig');
});
await test('Mahlzeit auf morgen kopieren und Tag wechseln', async () => {
  await page.getByRole('button', { name: 'Mittagessen: weitere Aktionen' }).click();
  await shot(page, 'kopieren'); await noOverflow(page, 'Kopieren');
  await tap(page, 'Mahlzeit kopieren');
  await page.getByRole('button', { name: 'Ansehen' }).click();
  await page.getByRole('heading', { name: 'Morgen' }).waitFor();
  assert.equal(await left(page), 2798 - 234);
  await page.getByRole('button', { name: 'Vorheriger Tag' }).click();
  await page.getByRole('heading', { name: 'Heute' }).waitFor();
  assert.equal(await left(page), 2300);
});
await test('Eigenes Lebensmittel mit Plausibilitätsprüfung', async () => {
  await page.locator('nav.tabs .add').click();
  await tap(page, 'Neu');
  await tap(page, 'Speichern'); await top(page).getByText('Gib einen Namen ein.').waitFor();
  await top(page).getByLabel('Name').fill('Whey <b>Vanille</b>');
  await top(page).getByLabel('Kalorien').fill('38'); await top(page).getByLabel('Protein').fill('75'); await top(page).getByLabel('Fett').fill('6'); await top(page).getByLabel('Kohlenhydrate').fill('7');
  await tap(page, 'Portion hinzufügen');
  await top(page).getByLabel('Portion', { exact: true }).fill('1 Scoop'); await top(page).getByLabel('Menge').fill('30');
  await noOverflow(page, 'Neu'); await shot(page, 'neu');
  await tap(page, 'Speichern'); await top(page).getByText('Stimmen die Werte?').waitFor();
  await tap(page, 'Abbrechen');
  await top(page).getByLabel('Kalorien').fill('382'); await tap(page, 'Speichern');
  await top(page).getByRole('heading', { name: 'Whey <b>Vanille</b>' }).waitFor();
  await tap(page, 'Eintragen'); await tap(page, 'Fertig');
  assert.equal(await left(page), Math.round(2300 - 114.6));
});
await test('Gericht mit zwei Zutaten, Portion eintragen, ändern', async () => {
  await nav(page, 'Vorrat');
  await page.getByRole('button', { name: 'Neues Gericht' }).click();
  await tap(page, 'Speichern'); await top(page).getByText('Gib einen Namen ein.').waitFor();
  await top(page).getByLabel('Name').fill('Topfen-Bowl');
  await top(page).getByLabel('Ergibt Portionen').fill('2');
  for (const [q, g] of [['magertopfen', '500'], ['heidelbeeren', '200']]) {
    await tap(page, 'Zutat hinzufügen');
    await top(page).getByRole('searchbox').fill(q);
    await top(page).locator('.item').first().click();
    await top(page).getByText('Gramm', { exact: true }).click(); await top(page).getByLabel('Menge').fill(g); await tap(page, 'Übernehmen');
  }
  assert.equal(await top(page).locator('.live b').first().textContent(), '226'); // (5×66 + 2×61) / 2
  await noOverflow(page, 'Gericht'); await shot(page, 'gericht');
  await tap(page, 'Speichern');
  await page.getByText('Topfen-Bowl').waitFor(); await shot(page, 'vorrat');
  await nav(page, 'Tagebuch');
  await page.getByRole('button', { name: 'Abendessen hinzufügen' }).click();
  await top(page).getByRole('searchbox').fill('bowl');
  await tap(page, 'Topfen-Bowl sofort eintragen'); await tap(page, 'Fertig');
  assert.equal(await mealBox(page, 'Abendessen').locator('.val').textContent(), '226');
});
const nutella = { status: 'success', result: { id: 'product_found' }, product: { product_name: 'Nutella', product_name_de: 'Nutella', brands: 'Ferrero', serving_quantity: '15', nutriments: { 'energy-kcal_100g': 539, proteins_100g: 6.3, fat_100g: 30.9, carbohydrates_100g: 57.5 } } };
await test('Barcode: Live-Scan mit Kamera, danach aus dem Speicher', async () => {
  assert.ok(cam, 'kein Kamera-Video übergeben');
  net.off = json(200, nutella);
  await page.getByRole('button', { name: 'Frühstück hinzufügen' }).click();
  await tap(page, 'Barcode');
  await shot(page, 'scanner');
  await top(page).getByRole('heading', { name: 'Nutella' }).waitFor({ timeout: 15000 });
  await tap(page, 'Eintragen');
  const n = net.offCalls;
  await tap(page, 'Barcode');
  await top(page).getByRole('heading', { name: 'Nutella' }).waitFor({ timeout: 15000 });
  assert.equal(net.offCalls, n, 'zweiter Scan darf nicht ins Netz');
  await tap(page, 'Schließen'); await tap(page, 'Fertig');
});
const typeCode = async (c) => { await top(page).getByLabel('Oder Nummer eintippen').fill(c); await tap(page, 'Suchen'); };
const denied = await open({ permissions: [] });
await denied.ctx.addInitScript(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('x', 'NotAllowedError')); });
await test('Kamera abgelehnt: Erklärung, Foto und Nummer gehen trotzdem', async () => {
  const p = denied.page; await setup(p); denied.net.off = json(200, nutella);
  await p.locator('nav.tabs .add').click(); await tap(p, 'Barcode');
  await top(p).getByText('Kein Zugriff auf die Kamera', { exact: false }).waitFor();
  await noOverflow(p, 'Kamera abgelehnt'); await shot(p, 'kamera-abgelehnt');
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), tap(p, 'Barcode aus Foto lesen')]);
  await fc.setFiles(`${root}tests/fixtures/ean13.png`);
  await top(p).getByRole('heading', { name: 'Nutella' }).waitFor({ timeout: 15000 });
}, 'scan');
await test('Barcode: ungültig, unbekannt, unvollständig, 429, 500, kein Internet', async () => {
  const p = denied.page; await tap(p, 'Schließen');
  const type = async (c) => { await tap(p, 'Barcode'); await top(p).getByLabel('Oder Nummer eintippen').fill(c); await tap(p, 'Suchen'); };
  await type('1234567890123'); await top(p).getByText('kein gültiger Barcode', { exact: false }).waitFor(); await tap(p, 'Schließen');
  denied.net.off = json(404, { status: 'failure', result: { id: 'product_not_found' } });
  await type('9002975301268'); await top(p).getByText('keinen Eintrag', { exact: false }).waitFor(); await shot(p, 'nicht-gefunden');
  await tap(p, 'Selbst anlegen'); assert.equal(await top(p).getByLabel('Barcode (optional)').inputValue(), '9002975301268'); await tap(p, 'Schließen');
  denied.net.off = json(200, { status: 'success', result: { id: 'product_found' }, product: { product_name: 'Rätsel', nutriments: {} } });
  await type('9002975301268'); await top(p).getByText('Angaben fehlen', { exact: false }).waitFor(); await tap(p, 'Schließen');
  denied.net.off = json(429, {}); await type('9002975301268'); await top(p).getByText('Warte eine Minute', { exact: false }).waitFor(); await tap(p, 'Schließen');
  denied.net.off = (r) => r.fulfill({ status: 503, body: 'down' }); await type('9002975301268'); await top(p).getByText('überlastet', { exact: false }).waitFor(); await tap(p, 'Schließen');
  denied.net.off = (r) => r.abort(); await type('9002975301268'); await top(p).getByText('nicht erreichbar', { exact: false }).waitFor(); await tap(p, 'Schließen');
  await denied.ctx.setOffline(true); await type('9002975301268'); await top(p).getByText('Kein Internet', { exact: false }).waitFor(); await tap(p, 'Schließen'); await denied.ctx.setOffline(false);
  denied.net.off = json(404, {});
  const before = denied.net.offCalls;
  for (let i = 0; i < 12; i++) { await type('9002975301268'); await top(p).locator('.notice').waitFor(); await tap(p, 'Schließen'); }
  await type('9002975301268'); await top(p).getByText('Zu viele Abfragen', { exact: false }).waitFor();
  assert.ok(denied.net.offCalls - before < 12, 'eigene Bremse greift vor dem Limit');
  await tap(p, 'Schließen'); await tap(p, 'Fertig');
}, 'scan');
const meal = { erkannt: true, gericht: 'Schnitzel mit Reis', hinweis: 'Fettgehalt der Panier ist unsicher.', zutaten: [
  { name: 'Schnitzel', gramm: 180, gramm_min: 150, gramm_max: 220, kcal: 400, protein: 40, fett: 19, kohlenhydrate: 14, sicherheit: 'mittel' },
  { name: 'Reis', gramm: 200, gramm_min: 160, gramm_max: 240, kcal: 240, protein: 6, fett: 1, kohlenhydrate: 50, sicherheit: 'hoch' }] };
await test('Foto über die Claude-App: kopieren, einfügen, Fehler, speichern, Nährwerttabelle', async () => {
  const c = await open({ permissions: ['camera', 'clipboard-read', 'clipboard-write'] }); const p = c.page; await setup(p);
  const clip = (t) => p.evaluate((x) => navigator.clipboard.writeText(x), t);
  await p.locator('nav.tabs .add').click(); await tap(p, 'Foto-KI');
  await noOverflow(p, 'Claude'); await shot(p, 'claude');
  assert.equal(await top(p).getByRole('link', { name: 'Claude öffnen' }).getAttribute('href'), 'https://claude.ai/new');
  await tap(p, 'Auftrag kopieren'); assert.match(await p.evaluate(() => navigator.clipboard.readText()), /JSON-Codeblock/);
  await tap(p, 'Antwort einfügen'); await top(p).getByText('noch der Auftrag', { exact: false }).waitFor();
  await clip('Sieht gut aus!'); await tap(p, 'Antwort einfügen'); await top(p).getByText('keine vollständige Antwort', { exact: false }).waitFor();
  await clip('```json\n' + JSON.stringify(meal) + '\n```'); await tap(p, 'Antwort einfügen');
  await top(p).getByRole('heading', { name: 'Prüfen und korrigieren' }).waitFor(); assert.equal(await top(p).locator('img').count(), 0);
  await top(p).locator('fieldset').last().getByText('Mittag', { exact: true }).click(); await tap(p, 'Eintragen');
  await mealBox(p, 'Mittagessen').getByText('Schnitzel mit Reis').waitFor(); assert.equal(await mealBox(p, 'Mittagessen').locator('.val').last().textContent(), '640');
  await nav(p, 'Vorrat'); await p.getByText('Eigene', { exact: true }).click(); await p.getByRole('button', { name: 'Neues Lebensmittel' }).click();
  await tap(p, 'Nährwerttabelle fotografieren');
  await top(p).getByLabel('Antwort von Claude').fill(JSON.stringify({ erkannt: true, name: 'Topfen', marke: '', einheit: 'g', kcal: 67, protein: 12, fett: 0.2, kohlenhydrate: 4, portion: 0, hinweis: '' })); await tap(p, 'Antwort einfügen');
  assert.equal(await top(p).getByLabel('Kalorien').inputValue(), '67'); await tap(p, 'Speichern'); await p.getByText('Topfen').waitFor();
  await c.ctx.close();
  // Zwischenablage gesperrt
  const d = await open(); await setup(d.page);
  await d.page.evaluate(() => { const no = () => Promise.reject(new Error('gesperrt')); Object.defineProperty(navigator, 'clipboard', { value: { readText: no, writeText: no } }); });
  await d.page.locator('nav.tabs .add').click(); await tap(d.page, 'Foto-KI');
  await tap(d.page, 'Auftrag kopieren'); assert.match(await top(d.page).getByLabel('Auftrag zum Kopieren').inputValue(), /JSON-Codeblock/);
  await tap(d.page, 'Antwort einfügen'); await top(d.page).getByText('darf die Zwischenablage nicht lesen', { exact: false }).waitFor();
  await noOverflow(d.page, 'Claude gesperrt'); await d.ctx.close();
});
await test('Gemini einrichten; falscher Schlüssel', async () => {
  await page.locator('nav.tabs .add').click(); await tap(page, 'Foto-KI');
  await tap(page, 'Lieber automatisch mit Google Gemini');
  net.gem = json(400, { error: { code: 400, status: 'INVALID_ARGUMENT', details: [{ reason: 'API_KEY_INVALID' }] } });
  await top(page).getByLabel('Gemini-API-Schlüssel').fill('falsch'); await tap(page, 'Speichern und prüfen');
  await top(page).getByText('funktioniert nicht', { exact: false }).waitFor();
  net.gem = json(200, { models: ['gemini-3.8-flash', 'gemini-x-flash-image', 'gemini-9-flash-lite', 'gemini-9-pro'].map((m) => ({ name: `models/${m}`, supportedGenerationMethods: ['generateContent'] })) });
  await top(page).getByLabel('Gemini-API-Schlüssel').fill('TESTKEY-123'); await tap(page, 'Speichern und prüfen');
  await top(page).getByText('funktioniert und ist gespeichert', { exact: false }).waitFor();
  assert.deepEqual(await top(page).locator('#model option').allTextContents(), ['gemini-3.8-flash', 'gemini-9-flash-lite']);
  await noOverflow(page, 'KI-Einstellungen'); await shot(page, 'ki-einstellungen');
  await tap(page, 'Schließen');
});
const answer = (o, finishReason = 'STOP') => json(200, { candidates: [{ finishReason, content: { parts: [{ text: JSON.stringify(o) }] } }] });
const photo = async (p) => { const [fc] = await Promise.all([p.waitForEvent('filechooser'), tap(p, 'Mediathek')]); await fc.setFiles(`${root}icons/icon-512.png`); await top(p).locator('img').waitFor(); };
await test('Foto-KI: Fehlerfälle', async () => {
  await tap(page, 'Foto-KI'); await photo(page);
  const cases = [
    [json(429, { error: { details: [{ violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier', quotaValue: '20' }] }] } }), 'Tageslimit ist erreicht'],
    [json(429, { error: { details: [{ violations: [{ quotaId: 'PerMinute', quotaValue: '5' }] }, { retryDelay: '21s' }] } }), '21 Sekunden'],
    [json(503, {}), 'überlastet'], [json(404, {}), 'nicht mehr'], [answer({ erkannt: false, gericht: '', zutaten: [], hinweis: '' }), 'kein Essen erkannt'],
    [answer(meal, 'MAX_TOKENS'), 'keine vollständige Antwort'], [(r) => r.abort(), 'nicht erreichbar'],
    [json(400, { error: { details: [{ reason: 'API_KEY_INVALID' }] } }), 'Schlüssel stimmt nicht']];
  for (const [res, text] of cases) { net.gem = res; await tap(page, 'Analysieren'); await top(page).getByText(text, { exact: false }).waitFor(); }
  await ctx.setOffline(true); await tap(page, 'Analysieren'); await top(page).getByText('Kein Internet', { exact: false }).waitFor(); await ctx.setOffline(false);
  await noOverflow(page, 'Foto'); await shot(page, 'foto');
});
await test('Foto-KI: prüfen, korrigieren, speichern', async () => {
  net.gem = answer(meal);
  await top(page).getByLabel('Hinweis für die KI (optional)').fill('in Butterschmalz');
  await tap(page, 'Analysieren');
  await top(page).getByRole('heading', { name: 'Prüfen und korrigieren' }).waitFor();
  const b = JSON.parse(net.gemBody);
  assert.equal(net.gemHeaders['x-goog-api-key'], 'TESTKEY-123');
  assert.match(b.contents[0].parts[1].text, /Butterschmalz/); assert.ok(b.contents[0].parts[0].inlineData.data.length > 500);
  assert.equal(await top(page).locator('.live b').first().textContent(), '640');
  await top(page).getByText('Geschätzte Spanne: 525 bis 777 kcal').waitFor();
  await noOverflow(page, 'Prüfen'); await shot(page, 'ki-pruefen');
  const gram = top(page).getByLabel('Gramm');
  await gram.nth(1).fill(''); await tap(page, 'Eintragen'); await top(page).getByText('keine gültige Zahl', { exact: false }).waitFor();
  await gram.nth(1).fill('100');
  assert.equal(await top(page).locator('.live b').first().textContent(), '520');
  const mealsel = top(page).locator('fieldset').last().getByText('Mittag', { exact: true }); await mealsel.click();
  await tap(page, 'Eintragen');
  await page.waitForTimeout(300);
  assert.equal(await page.locator('dialog[open]').count(), 0);
  await mealBox(page, 'Mittagessen').getByText('Schnitzel mit Reis').waitFor();
  assert.equal(await mealBox(page, 'Mittagessen').locator('.val').last().textContent(), '520');
});
await test('Nährwerttabelle per KI in neues Lebensmittel', async () => {
  net.gem = answer({ erkannt: true, name: 'Riegel', marke: 'Test', einheit: 'g', kcal: 360, protein: 33, fett: 12, kohlenhydrate: 30, portion: 55, hinweis: '' });
  await nav(page, 'Vorrat'); await page.getByText('Eigene', { exact: true }).click();
  await page.getByRole('button', { name: 'Neues Lebensmittel' }).click();
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), tap(page, 'Nährwerttabelle fotografieren')]);
  await fc.setFiles(`${root}icons/icon-512.png`);
  await top(page).getByText('Von der KI ausgelesen', { exact: false }).waitFor();
  assert.equal(await top(page).getByLabel('Kalorien').inputValue(), '360'); assert.equal(await top(page).getByLabel('Menge').inputValue(), '55');
  await tap(page, 'Speichern'); await page.getByText('Riegel').waitFor();
});
await test('Lebensmittel löschen lässt das Tagebuch unverändert', async () => {
  await page.getByText('Whey <b>Vanille</b>').click(); await tap(page, 'Löschen'); await tap(page, 'Löschen');
  await page.waitForTimeout(150);
  assert.equal(await page.getByText('Whey <b>Vanille</b>').count(), 0);
  await nav(page, 'Tagebuch'); await page.getByText('Whey <b>Vanille</b>').first().waitFor();
});
await test('Wasser', async () => {
  await page.getByRole('button', { name: '+ 500 ml' }).click(); await page.getByText('0,5 von 2 l').waitFor();
  await page.getByRole('button', { name: '+ 250 ml' }).click(); await page.getByText('0,75 von 2 l').waitFor();
  await page.getByRole('button', { name: '250 ml abziehen' }).click(); await page.getByText('0,5 von 2 l').waitFor();
  await page.getByRole('button', { name: 'Andere' }).click(); await top(page).getByLabel('Menge').fill('330'); await tap(page, 'Hinzufügen'); await page.getByText('0,83 von 2 l').waitFor();
  await shot(page, 'tagebuch-voll');
});
await test('Überschreitung wird richtig angezeigt', async () => {
  const before = await left(page);
  await page.getByRole('button', { name: 'Snacks hinzufügen' }).click(); await tap(page, 'Nur kcal');
  await top(page).getByLabel('Kalorien').fill(String(before + 300)); await tap(page, 'Eintragen'); await tap(page, 'Fertig');
  await page.getByText('kcal über dem Ziel').waitFor(); assert.equal(await left(page), 300); await shot(page, 'ueber-ziel');
});
await test('Statistik: Woche, Monat, Balken, Tabelle, Gewicht', async () => {
  // 40 Tage Verlauf direkt in die Datenbank
  await page.evaluate(async () => {
    const db = await import('./js/db.js'), { dayKey, addDays } = await import('./js/calc.js'), t = dayKey();
    const e = [], w = [];
    for (let i = 1; i <= 40; i++) {
      if (i !== 9) e.push({ id: `x${i}`, date: addDays(t, -i), meal: 'lunch', name: 'Test', n: { kcal: 2300 + ((i * 137) % 900), protein: 120, fat: 80, carbs: 250 }, ts: i });
      if (i % 4 === 0) w.push({ date: addDays(t, -i), kg: 80 + i / 12 });
    }
    await db.putAll('entries', e); await db.putAll('weights', w);
  });
  await nav(page, 'Statistik'); assert.match(await page.locator('.streak').innerText(), /^9\s+Tage in Folge/); assert.equal(await page.locator('.week .on').count(), 7);
  await noOverflow(page, 'Woche'); await shot(page, 'woche');
  await page.locator('.cols button').first().click(); assert.match(await page.locator('.readout').first().textContent(), /Montag/);
  await page.getByRole('button', { name: 'Früher' }).click(); await page.getByText('7 / 7').or(page.getByText('6 / 7')).waitFor();
  await page.getByText('Monat', { exact: true }).click(); await page.locator('.cols button').nth(27).waitFor(); await shot(page, 'monat');
  await page.getByText('Als Tabelle').click(); assert.ok(await page.locator('tbody tr').count() > 10); await noOverflow(page, 'Monat');
  await page.getByRole('button', { name: 'Eintragen' }).click(); await top(page).getByLabel('Gewicht').fill('20'); await tap(page, 'Speichern'); await top(page).getByText('30 und 300', { exact: false }).waitFor();
  await top(page).getByLabel('Gewicht').fill('78,5'); await tap(page, 'Speichern');
  await page.getByText('Gewicht gespeichert').waitFor(); await page.locator('.linechart').scrollIntoViewIfNeeded(); await shot(page, 'gewicht');
  await nav(page, 'Profil'); await page.getByText('78,5 kg', { exact: false }).waitFor();
  await page.locator('.tiles').getByText('1 790', { exact: false }).or(page.locator('.tiles').getByText('1790')).waitFor(); // 1805 − 15
});
await test('Eigene Ziele, Warnung unter Grundumsatz, zurück auf automatisch', async () => {
  await noOverflow(page, 'Profil'); await shot(page, 'profil');
  await page.getByText('Ziele selbst festlegen').click();
  await top(page).getByLabel('Kalorien').fill('1500'); await top(page).getByText('unter dem Grundumsatz', { exact: false }).waitFor(); await noOverflow(page, 'Eigene Ziele');
  await tap(page, 'Speichern'); await page.getByText('kcal am Tag, von dir gesetzt').waitFor();
  await page.getByText('Ziele selbst festlegen').click(); await tap(page, 'Automatisch berechnen', false); await page.getByText('kcal am Tag, Ziel:', { exact: false }).waitFor();
});
await test('Profil ändern: Abnehmen, kaum aktiv wird auf Grundumsatz angehoben', async () => {
  await page.getByRole('button', { name: 'Bearbeiten' }).click(); await top(page).getByText('Kaum aktiv').click(); await top(page).getByText('Abnehmen', { exact: true }).click();
  await top(page).getByText('auf den Grundumsatz angehoben', { exact: false }).waitFor(); await noOverflow(page, 'Profil ändern'); await shot(page, 'profil-bearbeiten'); await tap(page, 'Speichern');
  await page.getByText('auf deinen Grundumsatz angehoben', { exact: false }).waitFor();
});
let backup;
await test('Sicherung: ohne Schlüssel, Wiederherstellen ersetzt, defekte Datei ändert nichts', async () => {
  await page.evaluate(() => { navigator.canShare = undefined; });
  await page.getByText('Daten sichern').click();
  const [dl] = await Promise.all([page.waitForEvent('download'), tap(page, 'Datei sichern')]);
  backup = readFileSync(await dl.path(), 'utf8');
  assert.ok(!backup.includes('TESTKEY'), 'Schlüssel in der Sicherung');
  const restore = async (text) => { const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.getByText('Sicherung wiederherstellen').click()]); await fc.setFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(text) }); };
  const count = () => page.evaluate(async () => (await (await import('./js/db.js')).all('entries')).length);
  const n = await count();
  for (const bad of ['kein json', '{}', backup.replace('"meal":"lunch"', '"meal":"x"')]) { await restore(bad); await top(page).getByText('unverändert', { exact: false }).waitFor(); await tap(page, 'Schließen', true).catch(() => top(page).getByRole('button', { name: 'Schließen' }).last().click()); assert.equal(await count(), n); }
  await page.evaluate(async () => { const db = await import('./js/db.js'); for (const e of await db.all('entries')) await db.del('entries', e.id); });
  await restore(backup); await tap(page, 'Ersetzen'); await page.locator('#left').waitFor(); assert.equal(await count(), n);
  assert.equal(await page.evaluate(async () => (await import('./js/db.js')).getKV('geminiKey')), 'TESTKEY-123');
});
await test('Dunkle Darstellung', async () => {
  await nav(page, 'Profil'); await page.getByText('Dunkel').click(); assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
  await nav(page, 'Tagebuch'); await shot(page, 'dunkel-tagebuch'); await nav(page, 'Statistik'); await shot(page, 'dunkel-statistik');
});
await test('Offline neu laden: App, Suche, Eintrag und Scanner aus dem Speicher', async () => {
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(async () => { const k = await caches.keys(); return k.length === 1 && (await (await caches.open(k[0])).keys()).length > 20; });
  await ctx.setOffline(true); await page.reload(); await page.locator('#left').waitFor();
  await page.locator('nav.tabs .add').click(); await top(page).getByRole('searchbox').fill('leberkäse');
  await tap(page, 'Leberkäse sofort eintragen'); await top(page).getByText('Leberkäse:', { exact: false }).waitFor();
  await tap(page, 'Barcode'); await top(page).getByRole('heading', { name: 'Nutella' }).waitFor({ timeout: 15000 }); await tap(page, 'Schließen'); await tap(page, 'Fertig'); await ctx.setOffline(false);
});
await test('Alles löschen führt zur Einrichtung, Schlüssel ist weg', async () => {
  await nav(page, 'Profil'); await page.getByRole('button', { name: 'Alle Daten löschen' }).click(); await tap(page, 'Alles löschen');
  await page.getByRole('heading', { name: 'Kernig einrichten' }).waitFor();
  assert.equal(await page.evaluate(async () => (await import('./js/db.js')).getKV('geminiKey')), undefined);
});
await test('Schmales iPhone (320 px): alle Hauptseiten', async () => {
  const s = await open({ viewport: { width: 320, height: 568 } }); await setup(s.page);
  for (const t of ['Tagebuch', 'Statistik', 'Vorrat', 'Profil']) { await nav(s.page, t); await s.page.waitForTimeout(80); await noOverflow(s.page, `320 ${t}`); }
  await nav(s.page, 'Tagebuch'); await shot(s.page, '320-tagebuch');
  await s.page.locator('nav.tabs .add').click(); await noOverflow(s.page, '320 Hinzufügen'); await shot(s.page, '320-hinzufuegen');
}, 'scan');
await test('keine JavaScript-Fehler in allen Abläufen', async () => assert.deepEqual(errors, []), 'end');

console.log(`\n${ok} bestanden, ${failed.length} fehlgeschlagen`);
await browser.close(); server.close();
process.exit(failed.length ? 1 : 0);
