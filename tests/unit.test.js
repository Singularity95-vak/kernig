import test from 'node:test';
import assert from 'node:assert/strict';
import { bmr, tdee, autoTargets, targets, streak, num, search, addDays, recipeFood, scale } from '../js/calc.js';
import { isBarcode, normalize, fromProduct } from '../js/off.js';
import { fillSeeds } from '../js/seeds.js';
import { explain, readAnswer, cleanMeal, cleanLabel, claudeTask, readPasted } from '../js/gemini.js';
import { RAW } from '../js/foods.js';

const man = { sex: 'm', weight: 80, height: 180, age: 25, activity: '1.55', goal: 'keep' };

test('Mifflin-St Jeor, von Hand gerechnet', () => {
  assert.equal(bmr(man), 1805); // 800 + 1125 - 125 + 5
  assert.equal(bmr({ sex: 'f', weight: 60, height: 165, age: 30 }), 1320.25); // 600 + 1031,25 - 150 - 161
  assert.equal(tdee(man), 2797.75);
});
test('Ziele und Makros', () => {
  const k = autoTargets(man);
  assert.deepEqual([k.kcal, k.protein, k.fat, k.carbs], [2798, 112, 93, 378]);
  assert.equal(autoTargets({ ...man, goal: 'lose' }).kcal, 2298);
  assert.equal(autoTargets({ ...man, goal: 'gain' }).kcal, 3098);
  for (const goal of ['lose', 'keep', 'gain']) {
    const t = autoTargets({ ...man, goal });
    assert.ok(Math.abs(t.protein * 4 + t.fat * 9 + t.carbs * 4 - t.kcal) <= 6);
  }
});
test('nie automatisch unter dem Grundumsatz, für alle Kombinationen', () => {
  for (const sex of ['m', 'f']) for (const activity of ['1.2', '1.375', '1.55', '1.725', '1.9']) for (const goal of ['lose', 'keep', 'gain'])
    for (let weight = 35; weight <= 250; weight += 5) for (const height of [140, 165, 190, 210]) for (const age of [18, 45, 90]) {
      const p = { sex, activity, goal, weight, height, age }, t = autoTargets(p);
      assert.ok(t.kcal >= bmr(p), JSON.stringify(p));
      assert.ok(t.carbs >= 0 && t.protein > 0);
    }
  assert.equal(autoTargets({ ...man, activity: '1.2', goal: 'lose' }).raised, true);
  assert.equal(autoTargets({ ...man, weight: 55, goal: 'lose' }).underweight, true);
});
test('manuelle Werte gehen vor', () => assert.equal(targets({ ...man, manual: { kcal: 2000, protein: 150, fat: 60, carbs: 215 } }).kcal, 2000));
test('Serie', () => {
  assert.equal(streak([], '2026-12-30'), 0);
  assert.equal(streak(['2026-12-28', '2026-12-29'], '2026-12-30'), 2);
  assert.equal(streak(['2026-12-28', '2026-12-29', '2026-12-30'], '2026-12-30'), 3);
  assert.equal(streak(['2026-12-27', '2026-12-28'], '2026-12-30'), 0);
});
test('Datum über Jahreswechsel und Zeitumstellung', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2027-03-27', 2), '2027-03-29');
});
test('Zahleneingabe', () => {
  assert.equal(num('1,5'), 1.5); assert.equal(num('80'), 80); assert.equal(num(' 2.25 '), 2.25);
  for (const bad of ['', 'abc', '1,2,3', '-5', '1e5']) assert.ok(Number.isNaN(num(bad)), bad);
});
test('Lebensmittel: Anzahl, eindeutig, plausibel', () => {
  assert.ok(RAW.length >= 150);
  assert.equal(new Set(RAW.map((r) => r[0])).size, RAW.length);
  assert.equal(new Set(RAW.map((r) => r[1])).size, RAW.length);
  for (const [, name, , kcal, p, f, c, por] of RAW) {
    assert.ok(kcal >= 0 && kcal <= 900 && p + f + c <= 101, name);
    // Restenergie nur durch Ballaststoffe, Säuren oder Alkohol
    assert.ok(kcal >= p * 4 + f * 9 + c * 4 - 3 && kcal - (p * 4 + f * 9 + c * 4) < 90, `${name} ${kcal}`);
    assert.ok(por.length && por.every(([l, g]) => l && g > 0 && g <= 500), name);
  }
});
test('Suche', () => {
  const foods = RAW.map((r) => ({ id: r[0], name: r[1], words: `${r[8]} ${r[10]}` }));
  const first = (q) => search(foods, q)[0]?.name;
  assert.equal(first('semmel'), 'Semmel (Kaisersemmel)');
  assert.equal(first('tomate'), 'Paradeiser');
  assert.match(first('hackfleisch'), /Faschier/);
  assert.match(first('huhnerbrust'), /Hühnerbrust/);
  assert.equal(first('kase gouda'), 'Gouda');
  assert.match(first('Müsli'), /Müsli/);
  assert.equal(search(foods, 'xyzabc').length, 0);
  assert.equal(search(foods, '(').length, 0);
});
test('Gericht: Summe, pro 100 g, Portion', () => {
  const f = recipeFood({ id: 'r', name: 'x', servings: 2, items: [
    { g: 100, per100: { kcal: 350, protein: 10, fat: 5, carbs: 60 } }, { g: 300, per100: { kcal: 50, protein: 3, fat: 2, carbs: 5 } }] });
  assert.equal(f.total.kcal, 500); assert.equal(f.per100.kcal, 125); assert.equal(f.portions[0][1], 200);
  assert.equal(scale(f.per100, 200).kcal, 250);
});
test('Barcode-Prüfziffer', () => {
  assert.ok(isBarcode('3017620422003')); assert.ok(isBarcode('96385074'));
  assert.ok(!isBarcode('3017620422004')); assert.ok(!isBarcode('123')); assert.ok(!isBarcode('abcdefgh'));
  assert.equal(normalize('036000291452'), '0036000291452');
});
test('Open Food Facts lesen', () => {
  const r = fromProduct('1', { product_name: 'A', product_name_de: 'B', brands: 'X, Y', serving_quantity: '15', nutriments: { 'energy-kcal_100g': 539, proteins_100g: 6.3, fat_100g: '30.9', carbohydrates_100g: 57.5 } });
  assert.deepEqual(r.food.per100, { kcal: 539, protein: 6.3, fat: 30.9, carbs: 57.5 });
  assert.equal(r.food.name, 'B'); assert.equal(r.food.brand, 'X'); assert.equal(r.food.portions[0][1], 15); assert.equal(r.missing.length, 0);
  assert.equal(fromProduct('1', { nutriments: { energy_100g: 418.4 } }).food.per100.kcal, 100);
  assert.deepEqual(fromProduct('1', { product_name: 'C' }).missing, ['kcal', 'protein', 'fat', 'carbs']);
  assert.equal(fromProduct('1', { nutriments: { 'energy-kcal_100g': 0, proteins_100g: 0, fat_100g: 0, carbohydrates_100g: 0 } }).missing.length, 0);
});
test('Gemini-Fehler werden unterschieden', () => {
  const quota = (quotaId, quotaValue = '20') => ({ error: { details: [{ violations: [{ quotaId, quotaValue }] }, { retryDelay: '34s' }] } });
  // Echte Antwort der API vom 30.12.2026
  assert.equal(explain(400, { error: { code: 400, details: [{ reason: 'API_KEY_INVALID' }] } }).code, 'key');
  assert.equal(explain(403, {}).code, 'key');
  assert.equal(explain(404, {}).code, 'model');
  assert.equal(explain(429, quota('GenerateRequestsPerDayPerProjectPerModel-FreeTier')).code, 'daily');
  assert.match(explain(429, quota('GenerateRequestsPerMinutePerProjectPerModel-FreeTier')).message, /34 Sekunden/);
  assert.equal(explain(429, quota('X-FreeTier', '0')).code, 'model');
  assert.equal(explain(503, null).code, 'server');
});
test('Gemini-Antworten prüfen', () => {
  const wrap = (text, finishReason = 'STOP') => ({ candidates: [{ finishReason, content: { parts: [{ text: 'denke', thought: true }, { text }] } }] });
  assert.deepEqual(readAnswer(wrap('{"a":1}')), { a: 1 });
  for (const bad of [{}, wrap('{"a":'), wrap('{"a":1}', 'MAX_TOKENS'), wrap('', 'SAFETY')]) assert.throws(() => readAnswer(bad), { code: 'answer' });
  const m = cleanMeal({ erkannt: true, gericht: 'T', zutaten: [{ name: 'Reis', gramm: 180, gramm_min: 200, gramm_max: 100, kcal: -5, protein: 'x', fett: 1, kohlenhydrate: 45, sicherheit: '?' }] });
  assert.deepEqual([m.items[0].min, m.items[0].max, m.items[0].n.kcal, m.items[0].n.protein, m.items[0].sure], [180, 180, 0, 0, 'niedrig']);
  assert.throws(() => cleanMeal({ erkannt: false, zutaten: [] }), { code: 'nofood' });
  assert.throws(() => cleanLabel({ erkannt: false, hinweis: 'Unscharf.' }), /Unscharf/);
});
test('Antwort aus der Claude-App prüfen', () => {
  const z = { name: 'Reis', gramm: 200, gramm_min: 150, gramm_max: 250, kcal: 260, protein: 5, fett: 1, kohlenhydrate: 57, sicherheit: 'hoch' };
  const m = { erkannt: true, gericht: 'Reis', zutaten: [z], hinweis: '' };
  assert.equal(readPasted('meal', `Gerne:\n\`\`\`json\n${JSON.stringify(m)}\n\`\`\`\nMahlzeit!`).items[0].n.kcal, 260);
  assert.throws(() => readPasted('meal', claudeTask('meal')), { code: 'task' });
  assert.throws(() => readPasted('meal', ' '), { code: 'empty' });
  assert.throws(() => readPasted('meal', '{"erkannt":false}'), { code: 'nofood' });
  for (const bad of ['Das sieht lecker aus', JSON.stringify(m).slice(0, 60), JSON.stringify({ ...m, zutaten: [{ ...z, kcal: undefined }] }), JSON.stringify({ ...m, zutaten: [{ ...z, kcal: '260 kcal' }] })]) assert.throws(() => readPasted('meal', bad), { code: 'answer' });
  assert.throws(() => readPasted('label', JSON.stringify(m)), { code: 'answer' });
  for (const k of ['kcal', 'kohlenhydrate', 'sicherheit']) assert.match(claudeTask('meal'), new RegExp(`"${k}"`));
});
test('Kerne: Füllung entspricht den Kalorien', () => {
  const sumOf = (r, goal) => r.seeds.reduce((a, s) => a + s.fill.reduce((x, f) => x + f.b - f.a, 0), 0) * goal / r.seeds.filter((s) => !s.over).length;
  const near = (a, b) => assert.ok(Math.abs(a - b) < 0.01, `${a} statt ${b}`);
  for (const goal of [1200, 1805, 2798, 4200, 6000]) for (const kcal of [[0, 0], [1, 0], [350, 420], [goal, 0], [goal, 333]]) near(sumOf(fillSeeds(kcal.map((k) => ({ kcal: k })), goal), goal), kcal[0] + kcal[1]);
  const r = fillSeeds([{ kcal: 250, color: 'a' }, { kcal: 100, color: 'b' }], 2000);
  assert.equal(r.seeds.length, 20); assert.deepEqual(r.seeds[2].fill.map((f) => [f.color, f.a, f.b]), [['a', 0, 0.5], ['b', 0.5, 1]]);
  assert.equal(fillSeeds([{ kcal: 2000 }], 2000).seeds.filter((s) => s.over).length, 0);
  assert.equal(fillSeeds([{ kcal: 2050 }], 2000).seeds.filter((s) => s.over).length, 1);
  assert.equal(fillSeeds([{ kcal: 90000 }], 2000).seeds.length, 48);
  assert.equal(fillSeeds([], 6000).about, 200);
});
