import * as db from './db.js';
import { RAW } from './foods.js';
import { dayKey, recipeFood, targets, scale } from './calc.js';

export const MEALS = [['breakfast', 'Frühstück'], ['lunch', 'Mittagessen'], ['dinner', 'Abendessen'], ['snack', 'Snacks']];
export const mealName = (m) => MEALS.find(([k]) => k === m)[1];
export const CATEGORIES = [...new Set(RAW.map((r) => r[2]))];

const BASE = RAW.map(([id, name, category, kcal, protein, fat, carbs, portions, words, ml, blsName]) => ({
  id, name, category, per100: { kcal, protein, fat, carbs }, portions, words: `${words} ${blsName}`, unit: ml ? 'ml' : 'g', kind: 'base',
}));

export const S = { date: dayKey(), tab: 'diary', profile: null, settings: {}, usage: {}, foods: new Map(), recipes: new Map() };
export const T = () => targets(S.profile);

export async function load() {
  const [profile, settings, geminiKey, custom, recipes, usage] = await Promise.all([
    db.getKV('profile'), db.getKV('settings'), db.getKV('geminiKey'), db.all('foods'), db.all('recipes'), db.all('usage')]);
  S.profile = profile || null;
  S.settings = { theme: 'auto', waterGoal: 2000, ...settings };
  S.geminiKey = geminiKey || '';
  S.recipes = new Map(recipes.map((r) => [r.id, r]));
  S.usage = Object.fromEntries(usage.map((u) => [u.id, u]));
  S.foods = new Map([...BASE, ...custom, ...recipes.map(recipeFood)].map((f) => [f.id, f]));
}

export const saveSettings = (patch) => { Object.assign(S.settings, patch); return db.setKV('settings', S.settings); };

export async function saveFood(food) {
  await db.put('foods', food);
  S.foods.set(food.id, food);
}
export async function saveRecipe(r) {
  await db.put('recipes', r);
  S.recipes.set(r.id, r);
  S.foods.set(r.id, recipeFood(r));
}
// Tagebucheinträge tragen ihre Nährwerte selbst, Löschen verändert also nie die Vergangenheit
export async function removeFood(id) {
  await Promise.all([db.del(S.recipes.has(id) ? 'recipes' : 'foods', id), db.del('usage', id)]);
  S.foods.delete(id); S.recipes.delete(id); delete S.usage[id];
}

async function setUsage(id, patch) {
  S.usage[id] = { id, count: 0, last: 0, ...S.usage[id], ...patch };
  await db.put('usage', S.usage[id]);
}
export const toggleFav = (id) => setUsage(id, { fav: !S.usage[id]?.fav });

// Vorschlag: letzte Menge, sonst erste Portion, sonst 100
export function suggested(food) {
  const u = S.usage[food.id];
  if (u?.g) return { g: u.g, unit: u.unit, qty: u.qty };
  const [p] = food.portions;
  return p ? { g: p[1], unit: p[0], qty: 1 } : { g: 100, unit: null, qty: 100 };
}
export const amountText = ({ g, unit, qty }, food) => {
  const base = `${Math.round(g * 10) / 10} ${food.unit || 'g'}`.replace('.', ',');
  if (!unit) return base;
  const q = String(Math.round(qty * 100) / 100).replace('.', ',');
  return `${qty === 1 ? unit : `${q} × ${unit}`} · ${base}`;
};

export async function addFoodEntry(food, amount, meal, date) {
  const e = {
    id: db.newId(), date, meal, name: food.brand ? `${food.name} (${food.brand})` : food.name, foodId: food.id, unitBase: food.unit || 'g',
    per100: food.per100, portions: food.portions, ...amount, n: scale(food.per100, amount.g), ts: Date.now(),
  };
  await db.put('entries', e);
  await setUsage(food.id, { ...amount, last: Date.now(), count: (S.usage[food.id]?.count || 0) + 1 });
  return e;
}
export async function addPlainEntry({ name, n, g, per100 }, meal, date) {
  const e = { id: db.newId(), date, meal, name, n, ts: Date.now(), ...(per100 && { g, per100, unit: null, qty: g, unitBase: 'g', portions: [] }) };
  await db.put('entries', e);
  return e;
}

export const byUse = (pred) => Object.values(S.usage).filter((u) => pred(u) && S.foods.has(u.id))
  .sort((a, b) => b.last - a.last).map((u) => S.foods.get(u.id));

export function mealNow(d = new Date()) {
  const t = d.getHours() * 60 + d.getMinutes();
  if (t >= 240 && t < 630) return 'breakfast';
  if (t >= 660 && t < 870) return 'lunch';
  if (t >= 1050 && t < 1290) return 'dinner';
  return 'snack';
}

export function applyTheme() {
  const dark = S.settings.theme === 'dark' || (S.settings.theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]').content = getComputedStyle(document.documentElement).getPropertyValue('--band').trim();
}
