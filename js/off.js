import { AppError, request } from './net.js';

// API-Version fest auf 3.4: ab 3.5 ist die Nährwertstruktur anders und laut Doku noch in Entwicklung.
const FIELDS = 'code,product_name,product_name_de,brands,nutriments,serving_quantity,serving_quantity_unit,product_quantity_unit';
const LIMIT = 12; // Open Food Facts erlaubt 15 Produktabfragen pro Minute
const calls = [];

export const isBarcode = (code) => {
  if (!/^(\d{8}|\d{12,14})$/.test(code)) return false;
  const d = [...code].map(Number), check = d.pop();
  const s = d.reverse().reduce((a, x, i) => a + x * (i % 2 ? 1 : 3), 0);
  return (10 - (s % 10)) % 10 === check;
};
export const normalize = (code) => (code.length === 12 ? `0${code}` : code);

export function fromProduct(code, p) {
  const n = p.nutriments || {};
  const v = (k) => { const x = n[`${k}_100g`]; return x === undefined || x === null || x === '' ? NaN : Number(x); };
  const kj = v('energy-kj') || v('energy');
  const kcal = Number.isFinite(v('energy-kcal')) ? v('energy-kcal') : kj / 4.184;
  const r = (x) => Math.round(x * 10) / 10;
  const per100 = { kcal: Math.round(kcal), protein: r(v('proteins')), fat: r(v('fat')), carbs: r(v('carbohydrates')) };
  const missing = Object.keys(per100).filter((k) => !(per100[k] >= 0));
  for (const k of missing) per100[k] = 0;
  const unit = (p.product_quantity_unit || p.serving_quantity_unit) === 'ml' ? 'ml' : 'g';
  const serving = Number(p.serving_quantity);
  return {
    food: {
      id: `off:${code}`, barcode: code, kind: 'off', unit, per100,
      name: (p.product_name_de || p.product_name || '').trim(), brand: (p.brands || '').split(',')[0].trim(),
      portions: serving > 0 && serving < 2000 ? [['1 Portion', serving]] : [],
    },
    missing,
  };
}

export async function lookup(code) {
  const now = Date.now();
  while (calls.length && now - calls[0] > 60000) calls.shift();
  if (calls.length >= LIMIT) {
    const wait = Math.ceil((60000 - (now - calls[0])) / 1000);
    throw new AppError('rate', `Zu viele Abfragen in kurzer Zeit. In ${wait} Sekunden geht es weiter.`);
  }
  calls.push(now);
  const url = `https://world.openfoodfacts.org/api/v3.4/product/${code}.json?fields=${FIELDS}&app_name=Kernig&app_version=1.0`;
  const { status, body } = await request(url, {}, 12000, 'Open Food Facts');
  if (status === 429) throw new AppError('rate', 'Open Food Facts bremst gerade zu viele Abfragen. Warte eine Minute.');
  if (status === 404 || body?.result?.id === 'product_not_found') return null;
  if (status >= 500 || !body) throw new AppError('server', 'Open Food Facts ist gerade überlastet. Versuch es später oder leg das Produkt selbst an.');
  if (!body.product) return null;
  return fromProduct(code, body.product);
}
