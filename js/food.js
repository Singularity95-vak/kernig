// Hinzufügen, Mengenauswahl, eigene Lebensmittel, Gerichte, Barcode
import * as db from './db.js';
import { h, btn, iconBtn, icon, field, numField, choice, sheet, toast, confirmSheet, notice, busy, pickFile, n0, n1, plain } from './ui.js';
import { num, scale, search, recipeFood, KEYS } from './calc.js';
import { S, MEALS, mealName, CATEGORIES, saveFood, saveRecipe, removeFood, toggleFav, suggested, amountText, addFoodEntry, addPlainEntry, byUse, mealNow } from './store.js';
import { lookup, isBarcode, normalize } from './off.js';
import * as scanner from './scanner.js';
import { analyzeLabel, toJpeg } from './gemini.js';
import { photoSheet, claudeSheet } from './photo.js';
import { render } from './app.js';

const NAMES = { kcal: 'kcal', protein: 'Protein', fat: 'Fett', carbs: 'Kohlenh.' };
export function liveBox() {
  const cells = Object.fromEntries(KEYS.map((k) => [k, h('b')]));
  const el = h('div', { cls: 'live', 'aria-live': 'polite' }, KEYS.map((k) => h('span', {}, cells[k], NAMES[k])));
  return { el, set: (n) => KEYS.forEach((k) => { cells[k].textContent = k === 'kcal' ? n0(n[k]) : `${n1(n[k])} g`; }) };
}

export function foodRow(food, onOpen, onQuick) {
  const a = suggested(food);
  return h('li', {},
    h('button', { type: 'button', cls: 'item', onclick: () => onOpen(food) },
      h('span', {}, food.name, h('small', {}, [food.brand, amountText(a, food)].filter(Boolean).join(' · '))),
      h('span', { cls: 'val' }, `${n0((food.per100.kcal * a.g) / 100)} kcal`)),
    onQuick && iconBtn('plus', `${food.name} sofort eintragen`, () => onQuick(food, a), 'go'));
}

// onPick gesetzt: Auswahl einer Zutat statt Eintrag ins Tagebuch
export function addSheet({ meal = mealNow(), date = S.date, onPick } = {}) {
  let tab = byUse((u) => u.last).length ? 'recent' : 'all', category = CATEGORIES[0];
  const s = sheet(onPick ? 'Zutat auswählen' : 'Hinzufügen', { full: true, done: onPick ? undefined : 'Fertig' });
  const input = h('input', { type: 'search', placeholder: 'Lebensmittel suchen', 'aria-label': 'Lebensmittel suchen', autocomplete: 'off', autocorrect: 'off', enterkeyhint: 'search' });
  const listBox = h('div');
  const tabs = h('div');

  const open = (food) => (onPick
    ? foodSheet(food, { pick: (amount) => { onPick(food, amount); s.close(); } })
    : foodSheet(food, { meal, date, onSaved: refresh }));
  const quick = onPick ? (food, a) => { onPick(food, a); s.close(); } : async (food, a) => {
    const e = await addFoodEntry(food, a, meal, date);
    refresh();
    toast(`${food.name}: ${mealName(meal)}`, 'Rückgängig', async () => { await db.del('entries', e.id); refresh(); });
  };
  const create = () => customSheet({ name: input.value.trim() }, (f) => { refresh(); open(f); });
  const scan = () => scanSheet((food) => { refresh(); open(food); });

  function refresh() { if (!onPick) render(); draw(); }
  function draw() {
    const q = input.value.trim();
    tabs.hidden = !!q;
    let foods, empty;
    if (q) {
      foods = search(S.foods.values(), q, S.usage);
      empty = h('div', { cls: 'empty' }, h('p', {}, `Nichts gefunden für „${q}“.`), btn('Selbst anlegen', create, 'btn soft'));
    } else if (tab === 'recent') { foods = byUse((u) => u.last).slice(0, 40); empty = h('p', { cls: 'empty' }, 'Was du einträgst, steht danach hier.'); }
    else if (tab === 'fav') { foods = byUse((u) => u.fav); empty = h('p', { cls: 'empty' }, 'Tippe bei einem Lebensmittel auf den Stern, dann steht es hier.'); }
    else if (tab === 'own') { foods = ownFoods(); empty = h('p', { cls: 'empty' }, 'Eigene Lebensmittel, Gerichte und gescannte Produkte stehen hier.'); }
    else foods = [...S.foods.values()].filter((f) => f.category === category);
    listBox.replaceChildren(
      ...(!q && tab === 'all' ? [categoryPicker()] : []),
      foods.length ? h('div', { cls: 'panel', style: { padding: '4px 4px 4px 16px' } }, h('ul', { cls: 'list' }, foods.map((f) => foodRow(f, open, quick)))) : empty,
      ...(q && foods.length ? [h('div', { cls: 'empty' }, h('p', {}, 'Nicht dabei?'), btn('Selbst anlegen', create, 'btn soft small'))] : []));
  }
  const categoryPicker = () => h('div', { style: { 'margin-bottom': '12px' } }, h('select', { 'aria-label': 'Kategorie', onchange: (e) => { category = e.target.value; draw(); } },
    CATEGORIES.map((c) => h('option', { value: c, selected: c === category }, c))));

  tabs.append(choice('_Liste', [['recent', 'Zuletzt'], ['fav', 'Favoriten'], ['own', 'Eigene'], ['all', 'Alle']], tab, (v) => { tab = v; draw(); }, 'seg'));
  input.addEventListener('input', () => { draw(); s.body.scrollTop = 0; });
  const action = (ic, label, fn) => h('button', { type: 'button', onclick: fn }, icon(ic), label);
  s.body.append(...[
    !onPick && choice('_Mahlzeit', MEALS.map(([k, l]) => [k, l.replace('essen', '')]), meal, (v) => { meal = v; }, 'seg'),
    h('div', { cls: 'inputwrap' }, icon('search'), input),
    h('div', { cls: onPick ? 'actions two' : 'actions' },
      action('scan', 'Barcode', scan),
      !onPick && action('camera', 'Foto-KI', () => photoSheet({ meal, date, onSaved: () => { refresh(); s.close(); } })),
      !onPick && action('bolt', 'Nur kcal', () => plainSheet({ meal, date, onSaved: refresh })),
      action('edit', 'Neu', create)),
    tabs, listBox].filter(Boolean));
  draw();
}
export const ownFoods = () => [...S.foods.values()].filter((f) => f.kind !== 'base').sort((a, b) => a.name.localeCompare(b.name, 'de'));

// Menge wählen. Entweder neuer Eintrag, bestehender Eintrag (entry) oder Zutat (pick)
export function foodSheet(food, { meal, date, entry, pick, onSaved } = {}) {
  const a = entry || suggested(food);
  let unit = a.unit && food.portions.some(([l]) => l === a.unit) ? a.unit : null;
  const s = sheet(food.name);
  const live = liveBox();
  const base = food.unit || 'g';
  const size = () => (unit ? food.portions.find(([l]) => l === unit)[1] : 1);
  const qty = numField('Menge', unit ? a.qty : a.g, unit ? '×' : base, { enterkeyhint: 'done' });
  const input = qty.el.querySelector('input'), unitLabel = qty.el.querySelector('.unit');
  const info = h('p', { cls: 'small muted' });
  const amount = () => { const q = num(input.value); return { g: q * size(), unit, qty: q }; };
  const update = () => {
    const { g } = amount();
    live.set(scale(food.per100, g > 0 ? g : 0));
    info.textContent = unit && g > 0 ? `Entspricht ${plain(g)} ${base}` : `${n0(food.per100.kcal)} kcal pro 100 ${base}`;
  };
  const step = (dir) => {
    const st = unit ? 0.5 : 10, q = num(input.value) || 0;
    input.value = plain(Math.max(st, q + dir * st), 2); qty.error(); update();
  };
  input.addEventListener('input', update);
  input.addEventListener('focus', () => input.select());

  const units = [...food.portions.map(([l, g]) => [l, l, `${plain(g)} ${base}`]), ['', base === 'ml' ? 'Milliliter' : 'Gramm']];
  if (food.portions.length) {
    s.body.append(choice('_Einheit', units.map(([v, l, sub]) => [v, sub ? `${l} (${sub})` : l]), unit || '', (v) => {
      const g = amount().g;
      unit = v || null; unitLabel.textContent = unit ? '×' : base;
      input.value = unit ? '1' : plain(g > 0 ? g : 100, 1); qty.error(); update();
    }));
  }
  s.body.append(h('div', { cls: 'stepper' }, iconBtn('minus', 'Weniger', () => step(-1)), qty.el, iconBtn('plus', 'Mehr', () => step(1))), info, live.el);

  let mealSel = meal || entry?.meal;
  if (!pick) s.body.append(choice('_Mahlzeit', MEALS.map(([k, l]) => [k, l.replace('essen', '')]), mealSel, (v) => { mealSel = v; }, 'seg'));

  const known = S.foods.has(food.id);
  if (known && !entry) {
    const fav = iconBtn('star', 'Favorit', async () => { await toggleFav(food.id); paint(); onSaved?.(); });
    const paint = () => { const on = !!S.usage[food.id]?.fav; fav.classList.toggle('on', on); fav.setAttribute('aria-pressed', String(on)); };
    paint();
    s.head.after(fav); s.head.style.flex = '1';
  }
  if (food.kind && food.kind !== 'base' && !entry && !pick) {
    s.body.append(btn('Bearbeiten', () => { s.close(); editFood(food, onSaved); }, 'textbtn'));
  }
  const save = async () => {
    const am = amount();
    if (!(am.g > 0)) { qty.error('Gib eine Menge über 0 ein.'); input.focus(); return; }
    if (am.g > 5000) { qty.error('Das sind über 5 kg. Bitte prüfe die Menge.'); return; }
    if (pick) { s.close(); pick(am); return; }
    if (entry) await db.put('entries', { ...entry, ...am, meal: mealSel, n: scale(food.per100, am.g) });
    else { await addFoodEntry(food, am, mealSel, date); }
    s.close(); onSaved?.();
    toast(entry ? 'Geändert' : `${food.name}: ${mealName(mealSel)}`);
  };
  s.foot.append(btn(pick ? 'Übernehmen' : entry ? 'Speichern' : 'Eintragen', save));
  if (entry) s.foot.append(deleteEntryBtn(entry, s, onSaved));
  update();
}

const deleteEntryBtn = (entry, s, onSaved) => btn('Eintrag löschen', async () => {
  await db.del('entries', entry.id); s.close(); onSaved?.();
  toast('Gelöscht', 'Rückgängig', async () => { await db.put('entries', entry); onSaved?.(); });
}, 'textbtn red');

export function editEntry(entry, onSaved) {
  if (!entry.per100) return plainSheet({ entry, onSaved });
  foodSheet({ id: entry.foodId, name: entry.name, per100: entry.per100, portions: entry.portions || [], unit: entry.unitBase }, { entry, onSaved });
}

function nutrientFields(n = {}) {
  const f = {
    kcal: numField('Kalorien', n.kcal, 'kcal'), protein: numField('Protein', n.protein, 'g'),
    fat: numField('Fett', n.fat, 'g'), carbs: numField('Kohlenhydrate', n.carbs, 'g'),
  };
  const val = (k) => f[k].el.querySelector('input').value;
  return {
    el: h('div', { cls: 'grid2' }, KEYS.map((k) => f[k].el)),
    set: (x) => KEYS.forEach((k) => { f[k].el.querySelector('input').value = plain(x[k]); f[k].error(); }),
    // Leere Makros zählen als 0, Kalorien sind Pflicht
    read(max) {
      const out = {}; let ok = true;
      for (const k of KEYS) {
        const v = num(val(k));
        if (Number.isNaN(v) && (k === 'kcal' || val(k).trim())) { f[k].error(k === 'kcal' ? 'Gib die Kalorien als Zahl ein.' : 'Keine gültige Zahl.'); ok = false; } else if (v > max[k]) { f[k].error(`Höchstens ${max[k]}.`); ok = false; }
        out[k] = v || 0;
      }
      return ok ? out : null;
    },
  };
}

function plainSheet({ meal, date, entry, onSaved }) {
  const s = sheet(entry ? 'Eintrag ändern' : 'Nur Kalorien eintragen');
  const name = field('Bezeichnung', { value: entry?.name || '', placeholder: 'Zum Beispiel Mensa' });
  const nf = nutrientFields(entry?.n);
  let mealSel = meal || entry.meal;
  s.body.append(name.el, nf.el, choice('_Mahlzeit', MEALS.map(([k, l]) => [k, l.replace('essen', '')]), mealSel, (v) => { mealSel = v; }, 'seg'));
  s.foot.append(btn(entry ? 'Speichern' : 'Eintragen', async () => {
    const n = nf.read({ kcal: 10000, protein: 1000, fat: 1000, carbs: 2000 });
    if (!n) return;
    const label = name.el.querySelector('input').value.trim() || 'Kalorien';
    if (entry) await db.put('entries', { ...entry, name: label, n, meal: mealSel });
    else await addPlainEntry({ name: label, n }, mealSel, date);
    s.close(); onSaved?.(); toast(entry ? 'Geändert' : `${label}: ${mealName(mealSel)}`);
  }));
  if (entry) s.foot.append(deleteEntryBtn(entry, s, onSaved));
}

export function editFood(food, onSaved) {
  if (S.recipes.has(food.id)) recipeSheet(S.recipes.get(food.id), onSaved);
  else customSheet(food, onSaved);
}

const deleteFoodBtn = (food, s, onSaved) => btn('Löschen', async () => {
  if (!await confirmSheet(`„${food.name}“ löschen?`, 'Bereits eingetragene Mahlzeiten bleiben im Tagebuch.', 'Löschen')) return;
  await removeFood(food.id); s.close(); onSaved?.();
}, 'textbtn red');

// Eigenes Lebensmittel anlegen oder ändern. food darf teilweise vorausgefüllt sein (Scan, KI)
export function customSheet(food = {}, onSaved, hint) {
  const exists = S.foods.has(food.id);
  const s = sheet(exists ? 'Lebensmittel ändern' : 'Neues Lebensmittel', { full: true });
  const name = field('Name', { value: food.name || '' });
  const brand = field('Marke (optional)', { value: food.brand || '' });
  const barcode = field('Barcode (optional)', { value: food.barcode || '', inputmode: 'numeric' });
  let unit = food.unit || 'g';
  const nf = nutrientFields(food.per100);
  const msg = h('div', { hidden: !hint }, hint && notice(hint));
  const portions = h('div');
  const addPortion = (l = '', g = NaN) => {
    const pn = field('Portion', { value: l, placeholder: 'Zum Beispiel 1 Riegel' }), pg = numField('Menge', g, unit);
    const row = h('div', { style: { display: 'grid', 'grid-template-columns': '1fr 110px 44px', gap: '8px', 'align-items': 'end', 'margin-bottom': '8px' } }, pn.el, pg.el,
      iconBtn('trash', 'Portion entfernen', () => row.remove()));
    row.pn = pn; row.pg = pg;
    portions.append(row);
  };
  (food.portions || []).forEach(([l, g]) => addPortion(l, g));

  const fill = (r) => {
    const nameInput = name.el.querySelector('input'), brandInput = brand.el.querySelector('input');
    nameInput.value ||= r.name; brandInput.value ||= r.brand;
    nf.set(r.per100);
    if (r.unit !== unit) unitBox.querySelector(`input[value="${r.unit}"]`).click();
    if (!portions.children.length) r.portions.forEach(([l, g]) => addPortion(l, g));
    msg.hidden = false; msg.replaceChildren(notice('Von der KI ausgelesen. Vergleiche die Werte kurz mit der Packung.'));
    s.body.scrollTop = 0;
  };
  const labelBtn = btn('Nährwerttabelle fotografieren', async () => {
    if (!S.geminiKey) { claudeSheet('label', fill); return; }
    const file = await pickFile('image/*', 'environment');
    if (!file) return;
    await busy(labelBtn, 'KI liest die Tabelle …', async () => {
      try {
        fill(await analyzeLabel({ key: S.geminiKey, model: S.settings.model }, (await toJpeg(file, 1600)).split(',')[1]));
      } catch (e) { msg.hidden = false; msg.replaceChildren(notice(e.message)); s.body.scrollTop = 0; }
    });
  }, 'btn soft wide', 'camera');
  const unitBox = choice('Werte gelten pro', [['g', '100 g'], ['ml', '100 ml']], unit, (v) => {
    unit = v; portions.querySelectorAll('.unit').forEach((u) => { u.textContent = v; });
  }, 'seg');

  s.body.append(msg, labelBtn, name.el, brand.el, unitBox, nf.el, h('div', {}, portions, btn('Portion hinzufügen', () => addPortion(), 'textbtn')), barcode.el);
  s.foot.append(btn('Speichern', async () => {
    const label = name.el.querySelector('input').value.trim();
    if (!label) { name.error('Gib einen Namen ein.'); name.el.querySelector('input').focus(); return; }
    const per100 = nf.read({ kcal: 900, protein: 100, fat: 100, carbs: 100 });
    if (!per100) return;
    const list = [];
    for (const row of portions.children) {
      const l = row.pn.el.querySelector('input').value.trim(), g = num(row.pg.el.querySelector('input').value);
      if (!l && Number.isNaN(g)) continue;
      if (!(g > 0)) { row.pg.error('Menge fehlt.'); return; }
      list.push([l || '1 Portion', g]);
    }
    const raw = barcode.el.querySelector('input').value.replace(/\D/g, '');
    if (raw && !isBarcode(raw)) { barcode.error('Dieser Barcode ist ungültig. Prüfe die Ziffern oder lass das Feld leer.'); return; }
    const off = per100.protein * 4 + per100.carbs * 4 + per100.fat * 9;
    if (off > per100.kcal * 1.25 + 15 && !await confirmSheet('Stimmen die Werte?', `Die Makros allein ergeben schon etwa ${n0(off)} kcal, eingetragen sind ${n0(per100.kcal)} kcal.`, 'Trotzdem speichern', false)) return;
    const saved = { id: food.id || `own:${db.newId()}`, kind: food.kind || 'own', name: label, brand: brand.el.querySelector('input').value.trim(), unit, per100, portions: list, ...(raw && { barcode: normalize(raw) }) };
    await saveFood(saved);
    s.close(); onSaved?.(saved);
  }));
  if (exists) s.foot.append(deleteFoodBtn(food, s, onSaved));
}

export function recipeSheet(recipe, onSaved) {
  const r = recipe ? structuredClone(recipe) : { id: `rec:${db.newId()}`, name: '', servings: 1, items: [] };
  const s = sheet(recipe ? 'Gericht ändern' : 'Neues Gericht', { full: true });
  const name = field('Name', { value: r.name, placeholder: 'Zum Beispiel Protein-Porridge' });
  const servings = numField('Ergibt Portionen', r.servings);
  const live = liveBox(), box = h('div'), err = h('p', { cls: 'err', role: 'alert', hidden: true });
  const total = () => { const f = recipeFood(r), p = num(servings.el.querySelector('input').value); live.set(scale(f.total, p > 0 ? 100 / p : 100)); };
  const draw = () => {
    err.hidden = true;
    box.replaceChildren(r.items.length ? h('div', { cls: 'panel', style: { padding: '4px 4px 4px 16px' } }, h('ul', { cls: 'list' }, r.items.map((i, x) => h('li', {},
      h('button', { type: 'button', cls: 'item', onclick: () => foodSheet({ name: i.name, per100: i.per100, portions: i.portions || [], unit: i.base }, { pick: (a) => { Object.assign(i, a); draw(); } }) },
        h('span', {}, i.name, h('small', {}, amountText(i, { unit: i.base }))), h('span', { cls: 'val' }, `${n0((i.per100.kcal * i.g) / 100)} kcal`)),
      iconBtn('trash', `${i.name} entfernen`, () => { r.items.splice(x, 1); draw(); }))))) : h('p', { cls: 'empty' }, 'Noch keine Zutaten.'));
    total();
  };
  servings.el.querySelector('input').addEventListener('input', total);
  s.body.append(name.el, servings.el, h('div', {}, h('p', { cls: 'small muted', style: { 'margin-bottom': '6px' } }, 'Pro Portion'), live.el), box, err,
    btn('Zutat hinzufügen', () => addSheet({ onPick: (f, a) => { r.items.push({ name: f.name, per100: f.per100, portions: f.portions, base: f.unit || 'g', ...a }); draw(); } }), 'btn soft wide', 'plus'));
  s.foot.append(btn('Speichern', async () => {
    r.name = name.el.querySelector('input').value.trim();
    r.servings = num(servings.el.querySelector('input').value);
    if (!r.name) { name.error('Gib einen Namen ein.'); name.el.querySelector('input').focus(); return; }
    if (!(r.servings > 0 && r.servings <= 100)) { servings.error('Gib eine Zahl zwischen 0,5 und 100 ein.'); return; }
    if (!r.items.length) { err.textContent = 'Füge mindestens eine Zutat hinzu.'; err.hidden = false; return; }
    await saveRecipe(r); s.close(); onSaved?.(S.foods.get(r.id)); toast('Gericht gespeichert');
  }));
  if (recipe) s.foot.append(deleteFoodBtn(recipe, s, onSaved));
  draw();
}

export function scanSheet(onFood) {
  let cam, closed = false;
  const s = sheet('Barcode scannen', { full: true, onclose: () => { closed = true; cam?.stop(); } });
  const status = h('div', { role: 'status' });
  const video = h('video', { playsinline: true, muted: true });
  video.muted = true;
  const view = h('div', { cls: 'video' }, video);
  const code = field('Oder Nummer eintippen', { inputmode: 'numeric', enterkeyhint: 'search', placeholder: '8 oder 13 Ziffern' });
  const codeInput = code.el.querySelector('input');
  const submit = () => {
    const c = codeInput.value.replace(/\D/g, '');
    if (!isBarcode(c)) { code.error('Diese Nummer ist kein gültiger Barcode. Prüfe die Ziffern.'); return; }
    cam?.stop(); found(normalize(c));
  };
  codeInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
  const torchBox = h('div');
  s.body.append(view, torchBox, status, h('div', { style: { display: 'grid', 'grid-template-columns': '1fr auto', gap: '8px', 'align-items': 'end' } }, code.el, btn('Suchen', submit, 'btn soft')),
    btn('Barcode aus Foto lesen', async () => {
      const file = await pickFile('image/*');
      if (!file) return;
      try {
        const c = await scanner.scanFile(file);
        if (c) { cam?.stop(); found(c); } else status.replaceChildren(notice('Auf dem Foto ist kein Barcode lesbar. Halte die Kamera näher und gerade darauf.'));
      } catch (e) { status.replaceChildren(notice(e.message)); }
    }, 'textbtn'));

  async function startCam() {
    view.hidden = false; status.replaceChildren(h('p', { cls: 'small muted' }, 'Halte den Strichcode in den Rahmen.'));
    try {
      const c = await scanner.start(video, found, (e) => { view.hidden = true; status.replaceChildren(notice(e.message, btn('Neu starten', startCam, 'btn small'))); });
      if (closed) { c.stop(); return; }
      cam = c;
      let on = false;
      torchBox.replaceChildren(...(c.torch ? [btn('Licht', (e) => { on = !on; e.currentTarget.setAttribute('aria-pressed', String(on)); c.torch(on).catch(() => {}); }, 'btn soft small', 'torch')] : []));
    } catch (e) { view.hidden = true; status.replaceChildren(notice(e.message)); }
  }

  async function found(c) {
    if (closed) return;
    view.hidden = true; torchBox.replaceChildren();
    const done = (food) => { s.close(); onFood(food); };
    const local = [...S.foods.values()].find((f) => f.barcode === c);
    if (local) { done(local); return; }
    status.replaceChildren(h('p', {}, `Suche ${c} bei Open Food Facts …`));
    const manual = () => btn('Selbst anlegen', () => { s.close(); customSheet({ barcode: c }, onFood); }, 'btn small');
    const again = btn('Neu scannen', startCam, 'btn soft small');
    try {
      const r = await lookup(c);
      if (closed) return;
      if (!r) { status.replaceChildren(notice(`Zu ${c} gibt es bei Open Food Facts keinen Eintrag. Du kannst das Produkt selbst anlegen, auch mit einem Foto der Nährwerttabelle.`, manual(), again)); return; }
      if (r.missing.length || !r.food.name) {
        s.close();
        customSheet(r.food, onFood, 'Open Food Facts kennt dieses Produkt, aber Angaben fehlen. Ergänze sie von der Packung.');
        return;
      }
      await saveFood(r.food); done(r.food);
    } catch (e) {
      if (!closed) status.replaceChildren(notice(e.message, btn('Noch einmal', () => found(c), 'btn small'), manual(), again));
    }
  }
  startCam();
}
