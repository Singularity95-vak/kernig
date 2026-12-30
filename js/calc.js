// Reine Berechnungen, ohne Browser testbar.
export const ACTIVITY = [
  ['1.2', 'Kaum aktiv', 'Schule oder Büro, wenig Bewegung'],
  ['1.375', 'Leicht aktiv', '1–3 Mal Training pro Woche'],
  ['1.55', 'Mäßig aktiv', '3–5 Mal Training pro Woche'],
  ['1.725', 'Sehr aktiv', '6–7 Mal Training pro Woche'],
  ['1.9', 'Extrem aktiv', 'Harte körperliche Arbeit und Training'],
];
export const GOALS = [
  ['lose', 'Abnehmen', '500 kcal unter Gesamtumsatz'],
  ['keep', 'Halten', 'Genau der Gesamtumsatz'],
  ['gain', 'Muskelaufbau', '300 kcal über Gesamtumsatz'],
];
const DELTA = { lose: -500, keep: 0, gain: 300 };
const PROTEIN = { lose: 1.8, keep: 1.4, gain: 1.8 }; // g pro kg, im Bereich 1,4–2,0 der ISSN für Trainierende

export const bmi = (p) => p.weight / (p.height / 100) ** 2;

// Mifflin-St Jeor (1990)
export const bmr = (p) => 10 * p.weight + 6.25 * p.height - 5 * p.age + (p.sex === 'm' ? 5 : -161);
export const tdee = (p) => bmr(p) * Number(p.activity);

export function autoTargets(p) {
  const base = bmr(p), total = tdee(p);
  // Bei Untergewicht kein Defizit
  const goal = p.goal === 'lose' && bmi(p) < 18.5 ? 'keep' : p.goal;
  const wanted = total + DELTA[goal];
  const kcal = Math.ceil(Math.max(wanted, base));
  // Protein bei hohem Gewicht auf BMI 30 begrenzen, sonst wird der Wert unrealistisch
  const refWeight = Math.min(p.weight, 30 * (p.height / 100) ** 2);
  const protein = Math.round(PROTEIN[p.goal] * refWeight);
  const fat = Math.round((kcal * 0.3) / 9);
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return { kcal, protein, fat, carbs, raised: wanted < base, underweight: goal !== p.goal };
}

export function targets(p) {
  const auto = autoTargets(p);
  return p.manual ? { ...auto, ...p.manual, raised: false, isManual: true } : auto;
}

export const EMPTY = { kcal: 0, protein: 0, fat: 0, carbs: 0 };
export const KEYS = ['kcal', 'protein', 'fat', 'carbs'];
export const scale = (per100, grams) => mapN(per100, (v) => (v * grams) / 100);
export const mapN = (n, fn) => Object.fromEntries(KEYS.map((k) => [k, fn(n[k] || 0, k)]));
export const sum = (list) => list.reduce((a, n) => mapN(a, (v, k) => v + (n[k] || 0)), EMPTY);

export function recipeFood(r) {
  const grams = r.items.reduce((a, i) => a + i.g, 0);
  const total = sum(r.items.map((i) => scale(i.per100, i.g)));
  return {
    id: r.id, name: r.name, kind: 'recipe', unit: 'g',
    per100: grams ? mapN(total, (v) => (v / grams) * 100) : EMPTY,
    portions: grams ? [['1 Portion', grams / r.servings]] : [],
    total, grams,
  };
}

// Datum immer als lokaler Kalendertag JJJJ-MM-TT
export const dayKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const toDate = (key) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const addDays = (key, n) => { const d = toDate(key); d.setDate(d.getDate() + n); return dayKey(d); };

// Tage in Folge mit Eintrag. Ein noch leerer heutiger Tag beendet die Serie nicht.
export function streak(days, today = dayKey()) {
  const set = new Set(days);
  let d = set.has(today) ? today : addDays(today, -1), n = 0;
  while (set.has(d)) { n++; d = addDays(d, -1); }
  return n;
}

// Akzeptiert Komma und Punkt. Leer oder ungültig ergibt NaN.
export function num(text) {
  const t = String(text ?? '').trim().replace(/\s/g, '').replace(',', '.');
  return /^\d*\.?\d+$|^\d+\.$/.test(t) ? Number(t) : NaN;
}

export const fold = (s) => s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue')
  .replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const plainFold = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// Alle Suchwörter müssen vorkommen. Treffer am Namensanfang zuerst, dann oft Gegessenes.
export function search(foods, query, usage = {}) {
  const words = fold(query).split(/[^a-z0-9]+/).filter(Boolean);
  if (!words.length) return [];
  const hits = [];
  for (const f of foods) {
    const text = `${f.name} ${f.brand || ''} ${f.words || ''} ${f.barcode || ''}`;
    const name = fold(f.name), all = `${fold(text)} ${plainFold(text)}`; // findet „hühner“, „huehner“ und „huhner“
    let score = 0;
    for (const w of words) {
      if (new RegExp(`(^|[^a-z0-9])${w}([^a-z0-9]|$)`).test(all)) score += 15; // ganzes Wort
      if (name.startsWith(w)) score += 40;
      else if (new RegExp(`(^|[^a-z0-9])${w}`).test(all)) score += 20;
      else if (all.includes(w)) score += 5;
      else { score = -1; break; }
    }
    if (score < 0) continue;
    const u = usage[f.id];
    if (u) score += Math.min(u.count || 0, 15) + (u.fav ? 15 : 0);
    hits.push([score, f]);
  }
  return hits.sort((a, b) => b[0] - a[0] || a[1].name.length - b[1].name.length).slice(0, 60).map((h) => h[1]);
}
