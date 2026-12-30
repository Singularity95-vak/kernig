import { h, btn, iconBtn, field, numField, choice, sheet, toast, notice, pickFile, n0, plain } from './ui.js';
import { num, sum, mapN, scale } from './calc.js';
import { S, MEALS, mealName, addPlainEntry } from './store.js';
import { analyzeMeal, claudeTask, readPasted, toJpeg } from './gemini.js';
import { addSheet, liveBox } from './food.js';
import { aiSettings } from './profile.js';

// Ohne Schlüssel: Das Foto macht man in der Claude-App, Kernig übernimmt die kopierte Antwort.
export function claudeSheet(kind, onResult) {
  const s = sheet('Foto mit Claude', { full: true });
  const status = h('div', { role: 'status' });
  const answer = h('textarea', { id: 'answer', rows: 4, autocapitalize: 'off', spellcheck: 'false', oninput: () => status.replaceChildren() });
  const task = h('textarea', { id: 'task', rows: 5, readonly: true, value: claudeTask(kind) });
  const manual = h('div', { cls: 'field', hidden: true }, h('label', { for: 'task' }, 'Auftrag zum Kopieren'), task);
  const copy = btn('Auftrag kopieren', async () => {
    try { await navigator.clipboard.writeText(claudeTask(kind)); toast('Auftrag kopiert'); } catch {
      manual.hidden = false; task.select();
      status.replaceChildren(notice('Automatisches Kopieren ging nicht. Markiere den Auftrag unten und kopiere ihn selbst.'));
    }
  }, 'btn soft wide');
  s.body.append(
    h('ol', { cls: 'steps' }, h('li', {}, 'Auftrag kopieren.'),
      h('li', {}, `Claude öffnen, Auftrag einfügen, ${kind === 'meal' ? 'Essen' : 'Nährwerttabelle'} fotografieren und abschicken.`),
      h('li', {}, 'Antwort von Claude kopieren, hierher zurückkommen und einfügen.')),
    copy, h('a', { cls: 'btn soft wide', href: 'https://claude.ai/new', target: '_blank', rel: 'noopener noreferrer' }, 'Claude öffnen'), status, manual,
    h('div', { cls: 'field' }, h('label', { for: 'answer' }, 'Antwort von Claude'), answer),
    h('p', { cls: 'small muted' }, 'Tipp: Bleib in Claude im selben Chat. Dann reicht beim nächsten Mal nur das Foto. Es gelten die Limits deines Claude-Kontos.'),
    btn('Lieber automatisch mit Google Gemini', () => { s.close(); aiSettings(); }, 'textbtn'));
  s.foot.append(btn('Antwort einfügen', async () => {
    if (!answer.value.trim()) {
      try { answer.value = await navigator.clipboard.readText(); } catch {
        status.replaceChildren(notice('Kernig darf die Zwischenablage nicht lesen. Tippe lange in das Feld und wähle „Einsetzen“.')); answer.focus(); return;
      }
    }
    let r;
    try { r = readPasted(kind, answer.value); } catch (e) { answer.value = ''; status.replaceChildren(notice(e.message)); return; }
    s.close(); onResult(r);
  }));
}

export function photoSheet({ meal, date, onSaved }) {
  const viaClaude = () => claudeSheet('meal', (r) => reviewSheet(r, null, { meal, date, onSaved }));
  if (!S.geminiKey) { viaClaude(); return; }
  let closed = false, jpeg = null;
  const s = sheet('Foto-KI', { full: true, onclose: () => { closed = true; } });
  const preview = h('div'), status = h('div', { role: 'status' });
  const hint = field('Hinweis für die KI (optional)', { placeholder: 'Zum Beispiel: in 1 EL Öl gebraten' });
  const take = async (capture) => {
    const file = await pickFile('image/*', capture);
    if (!file || closed) return;
    status.replaceChildren();
    try {
      jpeg = await toJpeg(file);
      preview.replaceChildren(h('img', { cls: 'photo', src: jpeg, alt: 'Dein Foto' }));
      go.hidden = false;
    } catch (e) { status.replaceChildren(notice(e.message)); }
  };
  const go = btn('Analysieren', async () => {
    go.disabled = true; status.replaceChildren(h('p', {}, 'Die KI sieht sich dein Foto an. Das dauert meist einige Sekunden.'));
    try {
      const r = await analyzeMeal({ key: S.geminiKey, model: S.settings.model }, jpeg.split(',')[1], hint.el.querySelector('input').value.trim());
      if (closed) return;
      s.close(); reviewSheet(r, jpeg, { meal, date, onSaved });
    } catch (e) {
      if (closed) return;
      const settings = ['key', 'model'].includes(e.code);
      status.replaceChildren(notice(e.message, settings && btn('Einstellungen', aiSettings, 'btn small')));
      go.disabled = false;
    }
  });
  go.hidden = true;
  s.body.append(preview, status,
    h('div', { cls: 'grid2' }, btn('Kamera', () => take('environment'), 'btn soft', 'camera'), btn('Mediathek', () => take(), 'btn soft')),
    hint.el, h('p', { cls: 'small muted' }, 'Das Foto geht zur Auswertung an Google. Fotografiere nur das Essen, keine Personen oder Dokumente.'),
    btn('Stattdessen mit Claude', () => { s.close(); viaClaude(); }, 'textbtn'));
  s.foot.append(go);
}

const SURE = { hoch: 'gut erkannt', mittel: 'etwas unsicher', niedrig: 'sehr unsicher' };

export function reviewSheet(result, jpeg, { meal, date, onSaved }) {
  const s = sheet('Prüfen und korrigieren', { full: true });
  let items = result.items, mode = 'one';
  const name = field('Mahlzeit', { value: result.name });
  const list = h('div', { style: { display: 'grid', gap: '8px' } });
  const live = liveBox(), range = h('p', { cls: 'small muted' }), err = h('p', { cls: 'err', role: 'alert', hidden: true });

  const total = () => {
    live.set(sum(items.map((i) => i.n)));
    const lo = items.reduce((a, i) => a + i.n.kcal * (i.g ? i.min / i.g : 1), 0), hi = items.reduce((a, i) => a + i.n.kcal * (i.g ? i.max / i.g : 1), 0);
    range.textContent = hi - lo > 5 ? `Geschätzte Spanne: ${n0(lo)} bis ${n0(hi)} kcal` : 'Alle Mengen von dir bestätigt';
  };
  const card = (i) => {
    const nm = field('Zutat', { value: i.name });
    const f = { g: numField('Gramm', i.g), kcal: numField('kcal', i.n.kcal, '', {}), protein: numField('Protein', i.n.protein), carbs: numField('Kohlenh.', i.n.carbs), fat: numField('Fett', i.n.fat) };
    const inp = (k) => f[k].el.querySelector('input');
    const warn = h('p', { cls: 'small muted' });
    const paint = () => {
      const m = i.n.protein * 4 + i.n.carbs * 4 + i.n.fat * 9;
      const odd = i.n.kcal > 40 && Math.abs(m - i.n.kcal) > i.n.kcal * 0.3;
      warn.textContent = [i.sure && SURE[i.sure], i.sure && i.max > i.min && `${n0(i.min)} bis ${n0(i.max)} g`, odd && 'Kalorien und Makros passen nicht gut zusammen'].filter(Boolean).join(' · ');
      warn.hidden = !warn.textContent;
    };
    nm.el.querySelector('input').addEventListener('input', (e) => { i.name = e.target.value; });
    inp('g').addEventListener('input', () => {
      const g = num(inp('g').value);
      if (!(g > 0)) { i.bad = true; return; }
      // Verhältnis immer vom letzten gültigen Stand aus
      i.n = mapN(i.n, (v) => (v * g) / i.g); i.g = i.min = i.max = g; i.sure = null; i.bad = false;
      ['kcal', 'protein', 'carbs', 'fat'].forEach((k) => { inp(k).value = plain(i.n[k], k === 'kcal' ? 0 : 1); });
      paint(); total();
    });
    ['kcal', 'protein', 'carbs', 'fat'].forEach((k) => inp(k).addEventListener('input', () => {
      const v = num(inp(k).value || '0');
      i.badN = Number.isNaN(v); if (!i.badN) { i.n = { ...i.n, [k]: v }; paint(); total(); }
    }));
    paint();
    return h('div', { cls: 'aiitem' }, h('div', { cls: 'head' }, nm.el, iconBtn('trash', `${i.name} entfernen`, () => { items = items.filter((x) => x !== i); draw(); })),
      h('div', { cls: 'grid5' }, Object.values(f).map((x) => x.el)), warn);
  };
  const draw = () => { list.replaceChildren(...items.map(card)); total(); };

  s.body.append(jpeg && h('img', { cls: 'photo', src: jpeg, alt: 'Dein Foto', style: { 'max-height': '140px' } }), live.el, range,
    result.note && h('p', { cls: 'small' }, result.note), name.el, list, err,
    btn('Zutat ergänzen', () => addSheet({ onPick: (f, a) => { items.push({ name: f.name, g: a.g, min: a.g, max: a.g, n: scale(f.per100, a.g), sure: null }); draw(); } }), 'btn soft wide', 'plus'),
    choice('Eintragen als', [['one', 'Ein Gericht'], ['many', 'Einzelne Zutaten']], mode, (v) => { mode = v; }, 'seg'),
    choice('_Mahlzeit', MEALS.map(([k, l]) => [k, l.replace('essen', '')]), meal, (v) => { meal = v; }, 'seg'));
  s.foot.append(btn('Eintragen', async () => {
    const fail = !items.length ? 'Es ist keine Zutat mehr übrig.' : items.some((i) => i.bad || i.badN) ? 'Eine Menge oder ein Nährwert ist keine gültige Zahl.' : '';
    err.textContent = fail; err.hidden = !fail;
    if (fail) { err.scrollIntoView({ block: 'center' }); return; }
    const per = (n, g) => mapN(n, (v) => (v / g) * 100);
    if (mode === 'one') {
      const n = sum(items.map((i) => i.n)), g = items.reduce((a, i) => a + i.g, 0);
      await addPlainEntry({ name: name.el.querySelector('input').value.trim() || 'Mahlzeit', n, g, per100: per(n, g) }, meal, date);
    } else for (const i of items) await addPlainEntry({ name: i.name.trim() || 'Zutat', n: i.n, g: i.g, per100: per(i.n, i.g) }, meal, date);
    s.close(); onSaved(); toast(`${mealName(meal)} eingetragen`);
  }));
  draw();
}
