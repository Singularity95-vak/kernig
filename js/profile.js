import * as db from './db.js';
import { h, btn, icon, field, numField, choice, sheet, toast, confirmSheet, notice, busy, pickFile, n0, n1 } from './ui.js';
import { ACTIVITY, GOALS, bmr, tdee, autoTargets, num, dayKey } from './calc.js';
import { S, T, load, applyTheme, saveSettings, byUse } from './store.js';
import { foodRow, foodSheet, ownFoods, editFood, customSheet, recipeSheet } from './food.js';
import { listModels, DEFAULT_MODEL } from './gemini.js';
import { seed } from './seeds.js';
import { render, go } from './app.js';

const val = (f) => f.el.querySelector('input').value;

function profileForm(p = {}) {
  const v = { sex: p.sex, activity: p.activity, goal: p.goal };
  const age = numField('Alter', p.age, 'Jahre', { inputmode: 'numeric' }), height = numField('Größe', p.height, 'cm'), weight = numField('Gewicht', p.weight, 'kg');
  const err = h('p', { cls: 'err', role: 'alert', hidden: true }), result = h('div', { 'aria-live': 'polite' });
  const LIM = [[age, 'age', 18, 100, 'Jahre'], [height, 'height', 120, 230, 'cm'], [weight, 'weight', 30, 300, 'kg']];
  const values = () => ({ ...p, ...v, age: num(val(age)), height: num(val(height)), weight: num(val(weight)) });
  const valid = (x) => LIM.every(([, k, lo, hi]) => x[k] >= lo && x[k] <= hi) && x.sex && x.activity && x.goal;
  const paint = () => {
    err.hidden = true;
    const x = values();
    result.replaceChildren(...(valid(x) ? [summary(x, autoTargets(x))] : []));
  };
  const el = h('div', {},
    choice('Geschlecht (für die Formel)', [['m', 'Männlich'], ['f', 'Weiblich']], v.sex, (x) => { v.sex = x; paint(); }, 'seg'),
    h('div', { cls: 'grid3', style: { 'margin-top': '16px' } }, age.el, height.el, weight.el),
    h('div', { style: { 'margin-top': '16px' } }, choice('Aktivität', ACTIVITY, v.activity, (x) => { v.activity = x; paint(); }, 'cards')),
    h('div', { style: { 'margin-top': '16px' } }, choice('Ziel', GOALS, v.goal, (x) => { v.goal = x; paint(); }, 'cards')),
    err, h('div', { style: { 'margin-top': '16px' } }, result));
  el.addEventListener('input', paint);
  paint();
  return { el, read() {
    const x = values(); let ok = true;
    for (const [f, k, lo, hi, u] of LIM) if (!(x[k] >= lo && x[k] <= hi)) { f.error(`${lo} bis ${hi} ${u}`); ok = false; }
    if (!x.sex || !x.activity || !x.goal) { err.textContent = 'Wähle Geschlecht, Aktivität und Ziel aus.'; err.hidden = false; ok = false; }
    if (!ok) el.querySelector('[aria-invalid], .err:not([hidden])')?.scrollIntoView({ block: 'center' });
    return ok ? { ...x, age: Math.round(x.age) } : null;
  } };
}

const line = (l, v) => h('div', { cls: 'between' }, h('span', {}, l), h('b', { cls: 'nowrap' }, v));
const summary = (p, t) => h('div', { cls: 'notice' },
  line('Grundumsatz', `${n0(bmr(p))} kcal`), line('Gesamtumsatz', `${n0(tdee(p))} kcal`), line('Tagesziel', `${n0(t.kcal)} kcal`),
  line('Protein', `${n0(t.protein)} g`), line('Kohlenhydrate', `${n0(t.carbs)} g`), line('Fett', `${n0(t.fat)} g`),
  t.raised && h('p', { cls: 'small' }, 'Das Ziel wurde auf den Grundumsatz angehoben. Darunter setzt Kernig es nie automatisch.'),
  t.underweight && h('p', { cls: 'small' }, 'Dein Gewicht liegt im Bereich Untergewicht. Deshalb rechnet Kernig ohne Defizit.'));

async function saveProfile(p, first) {
  const changed = first || p.weight !== S.profile.weight;
  S.profile = p;
  await db.setKV('profile', p);
  if (changed) await db.put('weights', { date: dayKey(), kg: Math.round(p.weight * 10) / 10 });
}

export function onboarding() {
  const f = profileForm();
  return [
    h('section', { cls: 'band' }, h('div', { cls: 'pagehead' }, h('h1', {}, 'Kernig einrichten')),
      h('p', {}, 'Mit diesen Angaben berechnet Kernig dein Tagesziel. Alles bleibt auf diesem Gerät und lässt sich später ändern.')), installHint(),
    h('section', { cls: 'panel' }, f.el),
    btn('Starten', async () => { const p = f.read(); if (!p) return; await saveProfile(p, true); go('diary'); }, 'btn wide'),
    btn('Sicherung wiederherstellen', restore, 'textbtn'),
  ];
}

const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export function installHint() {
  if (!isIOS || navigator.standalone || matchMedia('(display-mode: standalone)').matches || sessionStorage.hint) return null;
  const el = notice('Installiere Kernig zuerst: „Teilen“ antippen (bei neuerem iOS vorher „…“), dann „Zum Home-Bildschirm“. Was du hier in Safari einträgst, fehlt in der installierten App.',
    btn('Verstanden', () => { sessionStorage.hint = '1'; el.remove(); }, 'btn soft small'));
  return el;
}

let libTab = 'recipes';
export async function libraryView() {
  const own = ownFoods();
  const list = libTab === 'recipes' ? own.filter((f) => f.kind === 'recipe') : libTab === 'own' ? own.filter((f) => f.kind !== 'recipe') : byUse((u) => u.fav);
  const empty = { recipes: 'Fasse Zutaten zu einem Gericht zusammen und trage es künftig mit zwei Tipps ein.', own: 'Hier stehen selbst angelegte und gescannte Lebensmittel.', fav: 'Tippe bei einem Lebensmittel auf den Stern, dann steht es hier.' };
  const open = (f) => (f.kind === 'base' ? foodSheet(f, { meal: 'snack', date: dayKey(), onSaved: render }) : editFood(f, render));
  return [
    h('section', { cls: 'band' }, h('div', { cls: 'pagehead' }, h('h1', {}, 'Vorrat'))),
    choice('_Liste', [['recipes', 'Gerichte'], ['own', 'Eigene'], ['fav', 'Favoriten']], libTab, (v) => { libTab = v; render(); }, 'seg'),
    list.length ? h('section', { cls: 'panel', style: { padding: '4px 4px 4px 16px' } }, h('ul', { cls: 'list' }, list.map((f) => foodRow(f, open)))) : h('div', { cls: 'empty big-empty' }, seed(), h('p', {}, empty[libTab])),
    libTab === 'recipes' && btn('Neues Gericht', () => recipeSheet(null, render), 'btn wide', 'plus'),
    libTab === 'own' && btn('Neues Lebensmittel', () => customSheet({}, render), 'btn wide', 'plus'),
  ];
}

const row = (title, sub, onclick) => h('li', {}, h('button', { type: 'button', cls: 'item', onclick }, h('span', {}, title, sub && h('small', {}, sub)), icon('right')));

export async function profileView() {
  const p = S.profile, t = T();
  const backup = S.settings.lastBackup;
  const goal = GOALS.find(([k]) => k === p.goal)[1];
  return [
    h('section', { cls: 'band', 'aria-label': 'Ziele' },
      h('div', { cls: 'pagehead' }, h('h1', {}, 'Profil'), btn('Bearbeiten', editProfile, 'textbtn')),
      h('div', {}, h('div', { cls: 'big' }, n0(t.kcal)), h('div', { cls: 'bigsub' }, t.isManual ? 'kcal am Tag, von dir gesetzt' : `kcal am Tag, Ziel: ${goal}`)),
      h('div', { cls: 'tiles' }, [['protein', 'Protein'], ['carbs', 'Kohlenhydrate'], ['fat', 'Fett']].map(([k, l]) => h('div', {}, h('b', {}, `${n0(t[k])} g`), h('span', {}, l))))),
    h('section', { cls: 'panel', 'aria-label': 'Körper' },
      h('div', { cls: 'tiles' }, [[bmr(p), 'Grundumsatz'], [tdee(p), 'Gesamtumsatz']].map(([v, l]) => h('div', {}, h('b', {}, n0(v)), h('span', {}, l))),
        h('div', {}, h('b', {}, `${n1(p.weight)} kg`), h('span', {}, `${n0(p.age)} Jahre, ${n1(p.height)}\u00a0cm`))),
      t.raised && h('p', { cls: 'small' }, 'Das Ziel wurde auf deinen Grundumsatz angehoben.'),
      t.underweight && h('p', { cls: 'small' }, 'Untergewicht: Kernig rechnet ohne Defizit.')),
    h('section', { cls: 'panel', style: { padding: '4px 4px 4px 16px' } }, h('ul', { cls: 'list' },
      row('Ziele selbst festlegen', t.isManual ? 'Eigene Werte aktiv' : 'Automatisch berechnet', manualSheet),
      row('Wasserziel', `${n0(S.settings.waterGoal)} ml pro Tag`, waterGoalSheet),
      row('Foto-KI', S.geminiKey ? `Schlüssel gespeichert, Modell ${S.settings.model || DEFAULT_MODEL}` : 'Über die Claude-App, ohne Schlüssel', aiSettings),
      row('Daten sichern', backup ? `Zuletzt am ${new Date(backup).toLocaleDateString('de-AT')}` : 'Noch nie gesichert', exportBackup),
      row('Sicherung wiederherstellen', 'Ersetzt alle Daten in der App', restore),
      row('Quellen und Hinweise', 'Woher die Nährwerte kommen', sources))),
    h('section', { cls: 'panel' }, choice('Darstellung', [['auto', 'Automatisch'], ['light', 'Hell'], ['dark', 'Dunkel']], S.settings.theme, (v) => { const saved = saveSettings({ theme: v }); applyTheme(); return saved; }, 'seg')),
    btn('Alle Daten löschen', async () => {
      if (!await confirmSheet('Alles löschen?', 'Tagebuch, Gewicht, eigene Lebensmittel, Profil und API-Schlüssel werden von diesem Gerät entfernt. Ohne Sicherung lässt sich das nicht rückgängig machen.', 'Alles löschen')) return;
      await db.wipe(); await load(); applyTheme(); go('diary');
    }, 'textbtn red'),
  ];
}

function editProfile() {
  const s = sheet('Profil bearbeiten', { full: true }), f = profileForm(S.profile);
  s.body.append(f.el);
  s.foot.append(btn('Speichern', async () => { const p = f.read(); if (!p) return; await saveProfile(p); s.close(); render(); toast(p.manual ? 'Gespeichert. Deine eigenen Ziele gelten weiter.' : 'Profil gespeichert'); }));
}

function manualSheet() {
  const s = sheet('Ziele selbst festlegen'), t = T(), auto = autoTargets(S.profile);
  const f = { kcal: numField('Kalorien', t.kcal, 'kcal'), protein: numField('Protein', t.protein, 'g'), carbs: numField('Kohlenhydrate', t.carbs, 'g'), fat: numField('Fett', t.fat, 'g') };
  const info = h('p', { cls: 'small muted' });
  const paint = () => {
    const x = Object.fromEntries(Object.entries(f).map(([k, x2]) => [k, num(val(x2)) || 0])), m = x.protein * 4 + x.carbs * 4 + x.fat * 9;
    info.textContent = `Die Makros ergeben zusammen ${n0(m)} kcal.${x.kcal && x.kcal < bmr(S.profile) ? ` Dein Kalorienziel liegt unter dem Grundumsatz von ${n0(bmr(S.profile))} kcal. Das ist auf Dauer nicht empfehlenswert.` : ''}`;
  };
  s.body.append(h('div', { cls: 'grid2' }, Object.values(f).map((x) => x.el)), info);
  s.body.addEventListener('input', paint); paint();
  s.foot.append(btn('Speichern', async () => {
    const out = {}; let ok = true;
    for (const [k, x] of Object.entries(f)) { const v = num(val(x)), lo = k === 'kcal' ? 800 : 0, hi = k === 'kcal' ? 8000 : 1500; if (!(v >= lo && v <= hi)) { x.error(`${lo} bis ${hi}`); ok = false; } out[k] = Math.round(v); }
    if (!ok) return;
    S.profile = { ...S.profile, manual: out }; await db.setKV('profile', S.profile); s.close(); render(); toast('Eigene Ziele gespeichert');
  }));
  if (S.profile.manual) s.foot.append(btn(`Automatisch berechnen (${n0(auto.kcal)} kcal)`, async () => {
    const { manual, ...rest } = S.profile; S.profile = rest; await db.setKV('profile', rest); s.close(); render(); toast('Automatisches Ziel aktiv');
  }, 'btn soft'));
}

function waterGoalSheet() {
  const s = sheet('Wasserziel'), f = numField('Pro Tag', S.settings.waterGoal, 'ml', { inputmode: 'numeric' });
  s.body.append(f.el);
  s.foot.append(btn('Speichern', async () => {
    const v = num(val(f));
    if (!(v >= 500 && v <= 6000)) { f.error('Gib einen Wert zwischen 500 und 6000 ml ein.'); return; }
    await saveSettings({ waterGoal: Math.round(v) }); s.close(); render();
  }));
}

export function aiSettings() {
  const s = sheet('Foto-KI', { full: true });
  const key = field('Gemini-API-Schlüssel', { type: 'password', value: S.geminiKey, autocapitalize: 'off', spellcheck: 'false', placeholder: 'Hier einfügen' });
  const input = key.el.querySelector('input'), status = h('div', { role: 'status' });
  const modelBox = h('div');
  const drawModels = (models) => {
    const current = S.settings.model || DEFAULT_MODEL, list = models.includes(current) ? models : [current, ...models];
    modelBox.replaceChildren(h('div', { cls: 'field' }, h('label', { for: 'model' }, 'KI-Modell'),
      h('select', { id: 'model', onchange: async (e) => { await saveSettings({ model: e.target.value }); toast('Modell gespeichert'); if (S.tab === 'profile') render(); } }, list.map((m) => h('option', { value: m, selected: m === current }, m)))));
  };
  drawModels([]);
  s.body.append(
    h('p', {}, 'Freiwillig: Ohne Schlüssel nutzt Kernig deine Claude-App. Mit einem kostenlosen Gemini-Schlüssel entfällt das Kopieren.'),
    h('p', {}, 'So bekommst du einen Schlüssel:'),
    h('ol', { cls: 'steps' }, h('li', {}, h('a', { href: 'https://aistudio.google.com/apikey', target: '_blank', rel: 'noopener noreferrer' }, 'Google AI Studio öffnen'), ' und anmelden.'),
      h('li', {}, 'Auf „API-Schlüssel erstellen“ tippen und kopieren. Keine Zahlungsdaten hinterlegen, dann bleibt es kostenlos.'), h('li', {}, 'Unten einfügen und prüfen.')),
    key.el, status, modelBox,
    h('p', { cls: 'small muted' }, 'Der Schlüssel liegt nur auf diesem Gerät, wird ausschließlich an Google gesendet und ist nie Teil der Sicherung.'));
  const save = btn('Speichern und prüfen', () => busy(save, 'Wird geprüft …', async () => {
    const k = input.value.trim();
    if (!k) { key.error('Füge zuerst den Schlüssel ein.'); return; }
    if (!/^[\x21-\x7e]+$/.test(k)) { key.error('Der Schlüssel enthält ungültige Zeichen. Kopiere ihn noch einmal.'); return; }
    try {
      const models = await listModels(k);
      await db.setKV('geminiKey', k); S.geminiKey = k;
      drawModels(models); status.replaceChildren(notice('Der Schlüssel funktioniert und ist gespeichert.'));
    } catch (e) {
      if (['offline', 'network', 'timeout', 'server'].includes(e.code)) {
        await db.setKV('geminiKey', k); S.geminiKey = k;
        status.replaceChildren(notice(`Gespeichert, aber noch nicht geprüft. ${e.message}`));
      } else status.replaceChildren(notice(e.code === 'key' ? 'Dieser Schlüssel funktioniert nicht. Kopiere ihn noch einmal vollständig aus Google AI Studio.' : e.message));
    }
    if (S.tab === 'profile') render();
  }));
  s.foot.append(save);
  if (S.geminiKey) s.foot.append(btn('Schlüssel entfernen', async () => { await db.del('kv', 'geminiKey'); S.geminiKey = ''; s.close(); if (S.tab === 'profile') render(); toast('Schlüssel entfernt'); }, 'textbtn red'));
}

async function exportBackup() {
  const data = JSON.stringify(await db.exportData());
  const s = sheet('Daten sichern');
  const file = new File([data], `kernig-sicherung-${dayKey()}.json`, { type: 'application/json' });
  s.body.append(h('p', {}, 'Die Datei enthält alles außer deinem API-Schlüssel. Leg sie am besten in iCloud Drive ab.'));
  // Teilen braucht einen frischen Fingertipp, deshalb ist die Datei schon fertig
  s.foot.append(btn('Datei sichern', async () => {
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); } catch (e) {
        if (e.name === 'AbortError') return;
        download(file);
      }
    } else download(file);
    await saveSettings({ lastBackup: Date.now() }); s.close(); render(); toast('Sicherung erstellt');
  }));
}
function download(file) {
  const url = URL.createObjectURL(file), a = h('a', { href: url, download: file.name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

async function restore() {
  const file = await pickFile('.json,application/json');
  if (!file) return;
  let b = null;
  try { b = JSON.parse(await file.text()); } catch { /* checkBackup meldet den Fehler */ }
  const problem = db.checkBackup(b);
  if (problem) { const s = sheet('Wiederherstellen nicht möglich'); s.body.append(h('p', {}, `${problem} Deine jetzigen Daten sind unverändert.`)); s.foot.append(btn('Schließen', s.close)); return; }
  if (!await confirmSheet('Sicherung wiederherstellen?', `Die Sicherung vom ${new Date(b.exportedAt).toLocaleDateString('de-AT')} enthält ${n0(b.data.entries.length)} Einträge. Sie ersetzt alle Daten, die jetzt in der App sind.`, 'Ersetzen')) return;
  await db.importData(b); await load(); applyTheme(); await go('diary'); toast('Sicherung wiederhergestellt');
}

function sources() {
  const s = sheet('Quellen und Hinweise', { full: true });
  const link = (href, text) => h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, text);
  s.body.append(
    h('h3', {}, 'Vordefinierte Lebensmittel'),
    h('p', {}, 'Max Rubner-Institut (2025): Bundeslebensmittelschlüssel (BLS), Version 4.0. ', link('https://doi.org/10.25826/Data20251217-134202-0', 'Datensatz'), ', Lizenz ', link('https://creativecommons.org/licenses/by/4.0/deed.de', 'CC BY 4.0'), '. Bezogen über das Paket @thereforejs/foods, das wenige Fettwerte aus CoFID 2021 (Open Government Licence v3.0), USDA FoodData Central und Livsmedelsverket (CC BY 4.0) ergänzt.'),
    h('p', {}, 'Geändert: Auswahl, österreichische Namen, gerundete Werte. Der Brennwert ist nach EU-Verordnung 1169/2011 aus den Nährstoffen berechnet. Portionsgrößen sind übliche Richtwerte. Einzelne Produkte weichen ab, gescannte Werte sind dann genauer.'),
    h('h3', {}, 'Gescannte Produkte'),
    h('p', {}, link('https://world.openfoodfacts.org', 'Open Food Facts'), ', Lizenz ', link('https://opendatacommons.org/licenses/odbl/1-0/', 'ODbL'), '. Die Daten stammen von Freiwilligen und können Fehler enthalten.'),
    h('h3', {}, 'Berechnung'),
    h('p', {}, 'Grundumsatz nach Mifflin-St Jeor, mal Aktivitätsfaktor 1,2 bis 1,9. Abnehmen: minus 500 kcal, Muskelaufbau: plus 300 kcal, nie automatisch unter dem Grundumsatz. Protein 1,4 g pro kg beim Halten, sonst 1,8 g. Fett 30 % der Kalorien, der Rest sind Kohlenhydrate.'),
    h('p', {}, 'Die Formel ist eine Schätzung und ersetzt keine medizinische Beratung.'),
    h('h3', {}, 'Barcode und Schrift'), h('p', {}, 'zxing-wasm (MIT), Instrument Sans und Gabarito (SIL Open Font License).'));
}
