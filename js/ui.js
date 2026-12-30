const ICONS = {
  diary: '<path d="M5 4h14v16H5zM9 9h6M9 13h6"/>',
  stats: '<path d="M5 20V11M12 20V4M19 20v-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  book: '<path d="M4 11h16a8 8 0 0 1-16 0zM8 7c0-1.5 1.5-1.5 1.5-3M13 7c0-1.5 1.5-1.5 1.5-3"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 20c1-4 4-6 8-6s7 2 8 6"/>',
  left: '<path d="M15 5l-7 7 7 7"/>',
  right: '<path d="M9 5l7 7-7 7"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  more: '<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',
  star: '<path d="M12 4l2.5 5.2 5.700.8-4.1 4 1 5.7L12 17l-5.1 2.7 1-5.7-4.1-4 5.7-.8z"/>',
  scan: '<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M8 8v8M12 8v8M16 8v8"/>',
  camera: '<path d="M4 8h4l2-3h4l2 3h4v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  bolt: '<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>',
  edit: '<path d="M4 20l1-4L16 5l3 3L8 19z"/>',
  trash: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>',
  torch: '<path d="M8 4h8v4l-2 3v9h-4v-9L8 8zM8 7h8"/>',
};
export function icon(name) {
  const t = document.createElement('template');
  t.innerHTML = `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
  return t.content.firstChild;
}

// Baut Elemente ausschließlich über Textknoten, damit fremde Texte nie als HTML ausgeführt werden.
export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') for (const [p, x] of Object.entries(v)) el.style.setProperty(p, x);
    else if (k === 'value') el.value = v;
    else el.setAttribute(k === 'cls' ? 'class' : k, v === true ? '' : v);
  }
  el.append(...children.flat(3).filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

const nf = (d) => new Intl.NumberFormat('de-AT', { maximumFractionDigits: d, useGrouping: true });
const f0 = nf(0), f1 = nf(1), f2 = nf(2);
// de-AT trennt Tausender mit einem Leerzeichen, vierstellige Zahlen sollen aber einheitlich aussehen
export const n0 = (x) => f0.format(Math.round(x) || 0);
export const n1 = (x) => f1.format(x || 0);
export const n2 = (x) => f2.format(x || 0);
export const plain = (x, d = 1) => (Number.isFinite(x) ? String(Math.round(x * 10 ** d) / 10 ** d).replace('.', ',') : '');

export const btn = (label, onclick, cls = 'btn', ic) => h('button', { type: 'button', cls, onclick }, ic && icon(ic), label);
export const iconBtn = (ic, label, onclick, cls = '') =>
  h('button', { type: 'button', cls: `iconbtn ${cls}`, 'aria-label': label, onclick }, icon(ic));

export const macroBars = (have, goal) => h('div', { cls: 'macros' }, [['protein', 'Protein'], ['carbs', 'Kohlenhydrate'], ['fat', 'Fett']].map(([k, l]) => h('div', {},
  h('span', {}, l), h('b', {}, `${n0(have[k])} / ${n0(goal[k])} g`),
  h('div', { cls: 'track' }, h('i', { style: { width: `${Math.min(100, goal[k] ? (have[k] / goal[k]) * 100 : 0)}%` } })))));

let uid = 0;
export function field(label, props = {}, unit) {
  const id = `f${++uid}`;
  const input = h('input', { id, type: 'text', autocomplete: 'off', ...props });
  const err = h('p', { cls: 'err', id: `${id}e`, hidden: true });
  const el = h('div', { cls: 'field' }, h('label', { for: id }, label),
    h('div', { cls: 'inputwrap' }, input, unit && h('span', { cls: 'unit' }, unit)), err);
  const error = (msg) => {
    err.textContent = msg || ''; err.hidden = !msg;
    if (msg) { input.setAttribute('aria-invalid', 'true'); input.setAttribute('aria-describedby', `${id}e`); } else input.removeAttribute('aria-invalid');
  };
  input.addEventListener('input', () => error());
  return { el, input, error };
}
export const numField = (label, value, unit, props) => field(label, { inputmode: 'decimal', value: plain(value), ...props }, unit);

// Auswahl als Radiogruppe
export function choice(legend, options, value, onchange, cls = 'chips') {
  const name = `c${++uid}`;
  return h('fieldset', {}, h('legend', { cls: legend.startsWith('_') ? 'sr' : '' }, legend.replace('_', '')),
    h('div', { cls }, options.map(([v, label, sub]) => h('label', {},
      h('input', { type: 'radio', name, value: v, checked: v === value, onchange: () => onchange(v) }),
      h('span', {}, h('b', {}, label), sub && h('small', {}, sub))))));
}

export function sheet(title, { full = false, onclose, done } = {}) {
  const head = h('h2', { tabindex: '-1', autofocus: true }, title);
  const body = h('div', { cls: 'sheet-body' });
  const foot = h('div', { cls: 'sheet-foot' });
  const dlg = h('dialog', { cls: full ? 'sheet full' : 'sheet', 'aria-label': title });
  const close = () => dlg.close();
  dlg.append(h('header', {}, head, done ? btn(done, close, 'textbtn') : iconBtn('close', 'Schließen', close)), body, foot);
  dlg.addEventListener('close', () => { dlg.remove(); onclose?.(); });
  dlg.addEventListener('click', (e) => { if (e.target === dlg && !full) close(); });
  document.body.append(dlg);
  dlg.showModal();
  return { dlg, body, foot, close, head };
}

let toastTimer;
export function toast(text, action, fn) {
  document.querySelectorAll('.toast').forEach((t) => t.remove());
  clearTimeout(toastTimer);
  const t = h('div', { cls: 'toast', role: 'status' }, h('span', {}, text),
    action && btn(action, () => { t.remove(); fn(); }, 'textbtn'));
  // Bei offenem Blatt muss die Meldung darin liegen, sonst ist sie verdeckt und nicht bedienbar
  const open = [...document.querySelectorAll('dialog[open]')].pop();
  (open || document.body).append(t);
  toastTimer = setTimeout(() => t.remove(), action ? 6000 : 3500);
}

export function confirmSheet(title, text, label, danger = true) {
  return new Promise((ok) => {
    let yes = false;
    const s = sheet(title, { onclose: () => ok(yes) });
    s.body.append(h('p', {}, text));
    s.foot.append(btn(label, () => { yes = true; s.close(); }, danger ? 'btn danger' : 'btn'), btn('Abbrechen', s.close, 'btn soft'));
  });
}

export const notice = (text, ...actions) => h('div', { cls: 'notice', role: 'alert' }, h('p', {}, text), actions.length > 0 && h('div', { cls: 'row' }, actions));

// Führt fn aus, sperrt dabei die Taste und zeigt unerwartete Fehler verständlich an
export async function busy(button, label, fn) {
  const old = [...button.childNodes];
  button.disabled = true; button.textContent = label;
  try { return await fn(); } finally { button.disabled = false; button.replaceChildren(...old); }
}

export function pickFile(accept, capture) {
  return new Promise((ok) => {
    const i = h('input', { type: 'file', accept, capture, hidden: true });
    i.addEventListener('change', () => { ok(i.files[0]); i.remove(); });
    i.addEventListener('cancel', () => { ok(null); i.remove(); });
    document.body.append(i);
    i.click();
  });
}
