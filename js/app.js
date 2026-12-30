import * as db from './db.js';
import { h, btn, iconBtn, icon, choice, field, sheet, toast, confirmSheet, notice, macroBars, n0, n2 } from './ui.js';
import { sum, dayKey, addDays, toDate, streak, num } from './calc.js';
import { S, T, MEALS, mealName, load, applyTheme, amountText } from './store.js';
import { addSheet, editEntry } from './food.js';
import { seedField, seed } from './seeds.js';
import { statsView } from './stats.js';
import { libraryView, profileView, onboarding, installHint } from './profile.js';

const main = document.getElementById('main'), nav = document.querySelector('nav.tabs');
const TABS = [['diary', 'Tagebuch', 'diary'], ['stats', 'Statistik', 'stats'], null, ['library', 'Vorrat', 'book'], ['profile', 'Profil', 'user']];
const VIEWS = { diary: diaryView, stats: statsView, library: libraryView, profile: profileView };

let run = 0;
export async function render() {
  const mine = ++run;
  const view = S.profile ? await VIEWS[S.tab]() : onboarding();
  if (mine !== run) return; // inzwischen wurde neu gezeichnet
  nav.hidden = !S.profile;
  main.replaceChildren(...view.flat(2).filter(Boolean));
  drawNav();
}
function drawNav() {
  nav.replaceChildren(h('div', {}, TABS.map((t) => (t
    ? h('button', { type: 'button', 'aria-current': S.tab === t[0] && 'page', onclick: () => go(t[0]) }, icon(t[2]), t[1])
    : h('button', { type: 'button', cls: 'add', 'aria-label': 'Essen hinzufügen', onclick: () => addSheet({ date: S.tab === 'diary' ? S.date : dayKey() }) }, icon('plus'))))));
}
export async function go(tab) { S.tab = tab; await render(); scrollTo(0, 0); }

const WD = new Intl.DateTimeFormat('de-AT', { weekday: 'long', day: 'numeric', month: 'long' });
export const longDate = (key) => WD.format(toDate(key));
function dayTitle(key) {
  const t = dayKey();
  if (key === t) return 'Heute';
  if (key === addDays(t, -1)) return 'Gestern';
  if (key === addDays(t, 1)) return 'Morgen';
  return new Intl.DateTimeFormat('de-AT', { weekday: 'long' }).format(toDate(key));
}

let last = {};
async function diaryView() {
  const [entries, water, days] = await Promise.all([db.entriesBetween(S.date, S.date), db.get('water', S.date), db.entryDays()]);
  const t = T(), eaten = sum(entries.map((e) => e.n)), left = Math.round(t.kcal) - Math.round(eaten.kcal);
  const move = (n) => { S.date = addDays(S.date, n); render(); };
  const dateInput = h('input', { type: 'date', value: S.date, 'aria-label': 'Tag auswählen', onchange: (e) => { if (e.target.value) { S.date = e.target.value; render(); } } });
  const n = streak(days);

  const per = MEALS.map(([k, label]) => ({ k, label, list: entries.filter((e) => e.meal === k).sort((a, b) => a.ts - b.ts) }))
    .map((m) => ({ ...m, kcal: sum(m.list.map((e) => e.n)).kcal }));
  const label = `${n0(eaten.kcal)} von ${n0(t.kcal)} Kilokalorien`;
  const field = seedField(per.map((m) => ({ color: `var(--${m.k})`, kcal: m.kcal })), t.kcal, label, last.date === S.date ? last.filled : Infinity);
  last = { date: S.date, filled: field.filled };

  return [
    h('section', { cls: 'band', 'aria-label': 'Tagesübersicht' },
      h('div', { cls: 'daynav' }, iconBtn('left', 'Vorheriger Tag', () => move(-1)),
        h('div', { cls: 'day' }, h('h1', {}, dayTitle(S.date)), h('small', {}, longDate(S.date)), dateInput),
        iconBtn('right', 'Nächster Tag', () => move(1))),
      h('div', { cls: 'between total' },
        h('div', {}, h('div', { cls: 'big', id: 'left' }, n0(Math.abs(left))), h('div', { cls: 'bigsub' }, left < 0 ? 'kcal über dem Ziel' : 'kcal übrig')),
        h('dl', {}, h('dt', {}, 'Gegessen'), h('dd', {}, n0(eaten.kcal)), h('dt', {}, 'Ziel'), h('dd', {}, n0(t.kcal)))),
      field.el,
      h('div', { cls: 'between small dim' }, h('span', {}, `1 Kern steht für rund ${field.about} kcal`), n > 0 && h('span', { cls: 'nowrap' }, n === 1 ? '1 Tag in Folge' : `${n} Tage in Folge`)),
      macroBars(eaten, t)),
    installHint(),
    h('div', { cls: 'panel meals' }, per.map((m) => h('section', { cls: 'meal', 'aria-label': m.label },
      h('header', {}, seed(`var(--${m.k})`), h('h2', {}, m.label), m.kcal > 0 && h('span', { cls: 'kcal' }, `${n0(m.kcal)} kcal`),
        m.list.length > 0 && iconBtn('more', `${m.label}: weitere Aktionen`, () => mealMenu(m)),
        iconBtn('plus', `${m.label} hinzufügen`, () => addSheet({ meal: m.k, date: S.date }), 'go')),
      m.list.length > 0 && h('ul', { cls: 'list' }, m.list.map((e) => h('li', {}, h('button', { type: 'button', cls: 'item', onclick: () => editEntry(e, render) },
        h('span', {}, e.name, h('small', {}, e.per100 ? amountText(e, { unit: e.unitBase }) : 'Nur Nährwerte')), h('span', { cls: 'val' }, n0(e.n.kcal))))))))),
    waterPanel(water?.ml || 0),
  ];
}

function waterPanel(ml) {
  const date = S.date, goal = S.settings.waterGoal, glass = goal > 4000 ? 500 : 250;
  const add = async (d) => { await db.put('water', { date, ml: Math.max(0, Math.min(20000, ml + d)) }); await render(); };
  const own = () => {
    const s = sheet('Wasser eintragen'), f = field('Menge', { inputmode: 'numeric' }, 'ml');
    s.body.append(f.el);
    s.foot.append(btn('Hinzufügen', async () => {
      const v = num(f.el.querySelector('input').value);
      if (!(v > 0 && v <= 5000)) { f.error('Gib eine Menge zwischen 1 und 5000 ml ein.'); return; }
      s.close(); await add(v);
    }));
  };
  return h('section', { cls: 'panel', 'aria-label': 'Wasser' },
    h('div', { cls: 'between' }, h('h2', {}, 'Wasser'), h('span', { cls: 'nowrap', id: 'water' }, `${n2(ml / 1000)} von ${n2(goal / 1000)} l`)),
    h('div', { cls: 'glasses', 'aria-hidden': 'true' }, Array.from({ length: Math.min(16, Math.ceil(goal / glass)) }, (_, i) =>
      h('i', { style: { '--full': `${Math.max(0, Math.min(1, ml / glass - i)) * 100}%` } }))),
    h('div', { cls: 'row' }, btn('+ 250 ml', () => add(250), 'btn soft small'), btn('+ 500 ml', () => add(500), 'btn soft small'), btn('Andere', own, 'btn soft small'),
      ml > 0 && iconBtn('minus', '250 ml abziehen', () => add(-250))));
}

function mealMenu(m) {
  const s = sheet(m.label);
  const today = dayKey(), date = h('input', { type: 'date', value: S.date === today ? addDays(today, 1) : today, id: 'copydate' });
  let target = m.k;
  s.body.append(h('div', { cls: 'field' }, h('label', { for: 'copydate' }, 'Kopieren nach'), h('div', { cls: 'inputwrap' }, date)),
    choice('_Mahlzeit', MEALS.map(([k, l]) => [k, l.replace('essen', '')]), target, (v) => { target = v; }, 'seg'));
  s.foot.append(btn('Mahlzeit kopieren', async () => {
    if (!date.value) return;
    const copies = m.list.map((e, i) => ({ ...e, id: db.newId(), date: date.value, meal: target, ts: Date.now() + i }));
    await db.putAll('entries', copies);
    s.close(); await render();
    toast(`Kopiert: ${mealName(target)}, ${dayTitle(date.value)}`, 'Ansehen', () => { S.date = date.value; go('diary'); });
  }), btn('Mahlzeit leeren', async () => {
    if (!await confirmSheet(`${m.label} leeren?`, `${m.list.length === 1 ? 'Der Eintrag wird' : `Alle ${m.list.length} Einträge werden`} gelöscht.`, 'Leeren')) return;
    for (const e of m.list) await db.del('entries', e.id);
    s.close(); render();
  }, 'textbtn red'));
}

// Sichtbare Höhe mit und ohne Tastatur
const vv = window.visualViewport;
function fit() {
  const st = document.documentElement.style;
  if (vv && vv.scale === 1) { st.setProperty('--vh', `${vv.height}px`); st.setProperty('--top', `${vv.offsetTop}px`); }
}
vv?.addEventListener('resize', fit); vv?.addEventListener('scroll', fit); fit();

matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

// Nach Mitternacht nicht im alten „Heute“ hängen bleiben
let today = dayKey();
document.addEventListener('visibilitychange', () => {
  if (document.hidden || today === dayKey()) return;
  if (S.date === today) S.date = dayKey();
  today = dayKey();
  if (S.profile && !document.querySelector('dialog[open]')) render();
});

addEventListener('unhandledrejection', (e) => {
  console.error(e.reason);
  toast(e.reason?.name === 'QuotaExceededError' ? 'Der Speicher ist voll. Es wurde nichts gespeichert.' : 'Das hat nicht geklappt. Versuch es noch einmal.');
});

async function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  const had = !!navigator.serviceWorker.controller;
  const reg = await navigator.serviceWorker.register('sw.js');
  const offer = (w) => w?.addEventListener('statechange', () => {
    if (w.state === 'installed' && had) toast('Eine neue Version ist da.', 'Neu laden', () => { navigator.serviceWorker.addEventListener('controllerchange', () => location.reload()); w.postMessage('activate'); });
  });
  offer(reg.installing);
  reg.addEventListener('updatefound', () => offer(reg.installing));
}

try {
  await load();
  applyTheme();
  await render();
  navigator.storage?.persist?.().catch(() => {});
  registerSW().catch((e) => console.warn('Offline-Modus nicht verfügbar', e));
} catch (e) {
  console.error(e);
  main.replaceChildren(h('h1', {}, 'Kernig kann nicht starten'), notice('Der Speicher dieses Browsers ist nicht verfügbar. Öffne die App nicht im privaten Modus und lade sie neu.', btn('Neu laden', () => location.reload(), 'btn small')));
}
