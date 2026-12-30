import * as db from './db.js';
import { h, btn, iconBtn, field, numField, choice, sheet, toast, macroBars, n0, n1 } from './ui.js';
import { sum, mapN, dayKey, addDays, toDate, streak, num } from './calc.js';
import { S, T } from './store.js';
import { seed } from './seeds.js';
import { render, longDate } from './app.js';

let mode = 'week', anchor = null, picked = null;

export function period(kind, key) {
  const d = toDate(key);
  if (kind === 'week') { const from = addDays(key, -((d.getDay() + 6) % 7)); return { from, to: addDays(from, 6) }; }
  return { from: dayKey(new Date(d.getFullYear(), d.getMonth(), 1, 12)), to: dayKey(new Date(d.getFullYear(), d.getMonth() + 1, 0, 12)) };
}
export function perDay(entries, from, to) {
  const out = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const list = entries.filter((e) => e.date === d);
    out.push({ date: d, logged: list.length > 0, ...sum(list.map((e) => e.n)) });
  }
  return out;
}
const short = (key) => new Intl.DateTimeFormat('de-AT', { day: 'numeric', month: 'short' }).format(toDate(key));

export async function statsView() {
  anchor ??= dayKey();
  const { from, to } = period(mode, anchor);
  const [entries, weights, days] = await Promise.all([db.entriesBetween(from, to), db.all('weights'), db.entryDays()]);
  const t = T(), list = perDay(entries, from, to), logged = list.filter((d) => d.logged);
  // Der heutige Tag ist noch nicht fertig und zählt erst ab morgen, außer er ist der einzige
  const past = logged.filter((d) => d.date < dayKey()), base = past.length ? past : logged;
  const avg = mapN(sum(base), (v) => (base.length ? v / base.length : 0));
  const hit = base.filter((d) => Math.abs(d.kcal - t.kcal) <= t.kcal * 0.1).length;
  const move = (n) => { anchor = n < 0 ? addDays(from, -1) : addDays(to, 1); picked = null; render(); };
  const title = mode === 'week' ? `${short(from)} bis ${short(to)}` : new Intl.DateTimeFormat('de-AT', { month: 'long', year: 'numeric' }).format(toDate(from));
  const n = streak(days), today = dayKey(), set = new Set(days), wd = new Intl.DateTimeFormat('de-AT', { weekday: 'short' });
  const lastWeek = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));

  return [
    h('section', { cls: 'band', 'aria-label': 'Serie' }, h('div', { cls: 'pagehead' }, h('h1', {}, 'Statistik')),
      h('div', { cls: 'streak' }, h('div', {}, h('div', { cls: 'big' }, String(n)), h('div', { cls: 'bigsub' }, n === 1 ? 'Tag in Folge' : 'Tage in Folge')),
        h('div', { cls: 'week' }, lastWeek.map((d) => h('div', { cls: set.has(d) ? 'on' : '' }, seed(), h('span', {}, wd.format(toDate(d)).replace('.', '')), h('span', { cls: 'sr' }, set.has(d) ? 'eingetragen' : 'nichts eingetragen')))))),
    choice('_Zeitraum', [['week', 'Woche'], ['month', 'Monat']], mode, (v) => { mode = v; picked = null; render(); }, 'seg'),
    h('section', { cls: 'panel', 'aria-label': 'Kalorien' },
      h('div', { cls: 'between', style: { margin: '-8px -8px 0' } }, iconBtn('left', 'Früher', () => move(-1)), h('h2', {}, title),
        h('button', { type: 'button', cls: 'iconbtn', 'aria-label': 'Später', disabled: to >= dayKey(), onclick: () => move(1) }, iconBtn('right', '', null).firstChild)),
      h('div', { cls: 'tiles' }, tile(logged.length ? n0(avg.kcal) : '–', 'kcal im Schnitt'), tile(`${logged.length} / ${list.length}`, 'Tage eingetragen'), tile(String(hit), 'Tage im Ziel (±10 %)')),
      logged.length ? barChart(list, t.kcal) : h('p', { cls: 'empty' }, 'In diesem Zeitraum ist nichts eingetragen.'),
      logged.length > 0 && h('h3', {}, 'Makros im Schnitt'),
      logged.length > 0 && macroBars(avg, t),
      logged.length > 0 && h('details', {}, h('summary', {}, 'Als Tabelle'), h('table', {},
        h('thead', {}, h('tr', {}, ['Tag', 'kcal', 'Protein', 'Kohlenh.', 'Fett'].map((x) => h('th', { scope: 'col' }, x)))),
        h('tbody', {}, logged.map((d) => h('tr', {}, h('td', {}, short(d.date)), [d.kcal, d.protein, d.carbs, d.fat].map((x) => h('td', {}, n0(x)))))))),
      h('p', { cls: 'small muted' }, 'Verglichen wird mit deinem aktuellen Ziel. Der heutige Tag zählt erst ab morgen zum Schnitt.')),
    weightPanel(weights.sort((a, b) => a.date.localeCompare(b.date))),
  ];
}
const tile = (value, label) => h('div', {}, h('b', {}, value), h('span', {}, label));

function barChart(list, goal) {
  const max = Math.max(goal * 1.15, ...list.map((d) => d.kcal)) * 1.05;
  const out = h('p', { cls: 'readout', 'aria-live': 'polite' }, 'Tippe auf einen Balken für den Tag.');
  const show = (d) => { out.textContent = d.logged ? `${longDate(d.date)}: ${n0(d.kcal)} kcal` : `${longDate(d.date)}: nichts eingetragen`; };
  const wd = new Intl.DateTimeFormat('de-AT', { weekday: 'short' });
  const cols = list.map((d, i) => h('button', { type: 'button', 'aria-label': `${longDate(d.date)}: ${n0(d.kcal)} kcal`, 'aria-pressed': String(d.date === picked), onclick: (e) => {
    picked = d.date; show(d);
    e.currentTarget.parentNode.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
  } }, h('i', { style: { height: `${(d.kcal / max) * 100}%` } }),
  (list.length === 7 || i % 7 === 0) && h('span', {}, list.length === 7 ? wd.format(toDate(d.date)).replace('.', '') : String(i + 1))));
  const sel = list.find((d) => d.date === picked);
  if (sel) show(sel);
  return h('div', {}, out, h('div', { cls: 'chart' }, h('div', { cls: 'cols' }, cols),
    h('div', { cls: 'goal', style: { bottom: `calc(22px + (100% - 22px) * ${goal / max})` } }, h('span', {}, 'Ziel', h('br'), n0(goal)))));
}

const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs, text) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); if (text) e.textContent = text; return e; };

function weightChart(ws) {
  const W = 340, H = 170, L = 4, R = 44, top = 12, bottom = 24;
  const kg = ws.map((w) => w.kg), lo = Math.floor(Math.min(...kg) - 0.5), hi = Math.ceil(Math.max(...kg) + 0.5);
  const t0 = +toDate(ws[0].date), t1 = +toDate(ws.at(-1).date);
  const x = (w) => L + 6 + ((+toDate(w.date) - t0) / (t1 - t0 || 1)) * (W - L - R - 12), y = (v) => top + ((hi - v) / (hi - lo)) * (H - top - bottom);
  const el = svg('svg', { class: 'linechart', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Gewichtsverlauf von ${n1(kg[0])} auf ${n1(kg.at(-1))} Kilogramm` });
  for (const v of [hi, (hi + lo) / 2, lo]) el.append(svg('line', { class: 'grid', x1: L, x2: W - R, y1: y(v), y2: y(v) }), svg('text', { x: W - R + 6, y: y(v) + 4 }, n1(v)));
  el.append(svg('path', { d: ws.map((w, i) => `${i ? 'L' : 'M'}${x(w).toFixed(1)} ${y(w.kg).toFixed(1)}`).join('') }));
  el.append(svg('text', { x: L, y: H - 4 }, short(ws[0].date)), svg('text', { x: W - R, y: H - 4, 'text-anchor': 'end' }, short(ws.at(-1).date)));
  const dot = svg('circle', { r: 5 }), out = h('p', { cls: 'readout', 'aria-live': 'polite' });
  const pick = (w) => { dot.setAttribute('cx', x(w)); dot.setAttribute('cy', y(w.kg)); out.textContent = `${longDate(w.date)}: ${n1(w.kg)} kg`; };
  const near = (e) => { const b = el.getBoundingClientRect(), px = ((e.clientX - b.left) / b.width) * W; pick(ws.reduce((a, w) => (Math.abs(x(w) - px) < Math.abs(x(a) - px) ? w : a))); };
  el.addEventListener('pointerdown', near); el.addEventListener('pointermove', near);
  el.append(dot); pick(ws.at(-1));
  return h('div', {}, out, el);
}

function weightPanel(ws) {
  const diff = ws.length > 1 ? ws.at(-1).kg - ws[0].kg : 0;
  return h('section', { cls: 'panel', 'aria-label': 'Gewicht' },
    h('div', { cls: 'between' }, h('h2', {}, 'Gewicht'), btn('Eintragen', () => weightSheet(ws), 'btn soft small')),
    ws.length > 1 ? [weightChart(ws), h('p', { cls: 'small muted' }, `${diff > 0 ? '+' : diff < 0 ? '−' : ''}${n1(Math.abs(diff))} kg seit ${short(ws[0].date)}`)]
      : h('p', { cls: 'muted small' }, ws.length ? `${n1(ws[0].kg)} kg am ${short(ws[0].date)}. Ab dem zweiten Eintrag siehst du den Verlauf.` : 'Trag dein Gewicht ein, dann siehst du hier den Verlauf.'),
    ws.length > 0 && h('details', {}, h('summary', {}, 'Alle Einträge'), h('ul', { cls: 'list' }, [...ws].reverse().map((w) => h('li', {},
      h('button', { type: 'button', cls: 'item', onclick: () => weightSheet(ws, w) }, longDate(w.date), h('span', { cls: 'val' }, `${n1(w.kg)} kg`)))))));
}

// Das Profil übernimmt immer das neueste Gewicht, damit die Ziele stimmen
async function syncProfile() {
  const latest = (await db.all('weights')).sort((a, b) => a.date.localeCompare(b.date)).at(-1);
  if (!latest || latest.kg === S.profile.weight) return;
  S.profile = { ...S.profile, weight: latest.kg };
  await db.setKV('profile', S.profile);
}

function weightSheet(ws, w) {
  const s = sheet(w ? 'Gewicht ändern' : 'Gewicht eintragen');
  const date = field('Datum', { type: 'date', value: w?.date || dayKey(), max: dayKey() });
  const kg = numField('Gewicht', w?.kg ?? ws.at(-1)?.kg ?? S.profile.weight, 'kg');
  const d = date.el.querySelector('input'), k = kg.el.querySelector('input');
  s.body.append(date.el, kg.el);
  s.foot.append(btn('Speichern', async () => {
    const v = num(k.value);
    if (!d.value || d.value > dayKey()) { date.error('Wähle heute oder einen früheren Tag.'); return; }
    if (!(v >= 30 && v <= 300)) { kg.error('Gib ein Gewicht zwischen 30 und 300 kg ein.'); return; }
    if (w && w.date !== d.value) await db.del('weights', w.date);
    await db.put('weights', { date: d.value, kg: Math.round(v * 10) / 10 });
    await syncProfile(); s.close(); await render(); toast('Gewicht gespeichert');
  }));
  if (w) s.foot.append(btn('Löschen', async () => { await db.del('weights', w.date); await syncProfile(); s.close(); render(); }, 'textbtn red'));
}
