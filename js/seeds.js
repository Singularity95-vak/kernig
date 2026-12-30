// Der Tag als Kürbiskerne: ein Kern steht für rund 100 kcal und füllt sich in der Farbe der Mahlzeit.
const NS = 'http://www.w3.org/2000/svg';
// Flacher Kern mit stumpfer Spitze und Rand, leicht gekippt, damit er nicht wie ein Tropfen aussieht
const SEED = 'M10.600 2.600Q12 1.600 13.400 2.600C17.400 6.200 20 12 20 18.200 20 24.600 16.700 29 12 29S4 24.600 4 18.200C4 12 6.600 6.200 10.600 2.600z';
const RIM = 'M12 6.200C14.900 9.200 16.900 13.600 16.900 18.200 16.900 22.900 15 26 12 26S7.100 22.900 7.100 18.200C7.100 13.600 9.100 9.200 12 6.200z', TILT = 'rotate(24 12 16)';
const COLS = 14, W = 24, H = 32;
const el = (tag, attrs, ...kids) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); e.append(...kids); return e; };

// parts: [{ color, kcal }] in der Reihenfolge des Tages. Liefert je Kern die Füllung von unten als Anteile 0 bis 1.
export function fillSeeds(parts, goal) {
  const eaten = parts.reduce((a, p) => a + p.kcal, 0), about = goal > 4200 ? 200 : 100;
  const n = Math.max(1, Math.round(goal / about)), unit = goal / n;
  const extra = Math.min(2 * COLS, Math.ceil(Math.max(0, eaten - goal) / unit - 1e-9));
  const seeds = Array.from({ length: n + extra }, (_, i) => ({ over: i >= n, fill: [] }));
  let pos = 0;
  for (const p of parts) {
    const from = pos / unit, to = (pos + p.kcal) / unit; pos += p.kcal;
    for (let i = Math.floor(from); i < Math.min(to, seeds.length); i++) {
      const a = Math.max(0, from - i), b = Math.min(1, to - i);
      if (b - a > 1e-6) seeds[i].fill.push({ a, b, color: seeds[i].over ? 'var(--seed-over)' : p.color });
    }
  }
  return { about, seeds };
}

// Kerne ab "since" erscheinen nacheinander, damit man sieht, was gerade dazugekommen ist
export function seedField(parts, goal, label, since = Infinity) {
  const { about, seeds } = fillSeeds(parts, goal), n = seeds.filter((s) => !s.over).length;
  const baseRows = Math.ceil(n / COLS), rows = baseRows + Math.ceil((seeds.length - n) / COLS), gap = seeds.length > n ? 8 : 0;
  const svg = el('svg', { class: 'seeds', viewBox: `0 0 ${COLS * W} ${rows * H + gap}`, role: 'img', 'aria-label': label });
  let shown = 0;
  seeds.forEach((s, i) => {
    const k = s.over ? i - n : i, x = (k % COLS) * W, y = Math.floor(k / COLS) * H + (s.over ? baseRows * H + gap : 0);
    const g = el('g', { transform: `translate(${x} ${y}) ${TILT}` }, el('path', { class: 'hull', d: SEED }));
    if (s.fill.length) {
      const id = `seed${i}`, grad = el('linearGradient', { id, x1: 0, x2: 0, y1: 1, y2: 0 });
      let end = 0;
      for (const f of s.fill) { for (const o of [f.a, f.b]) { const stop = el('stop', { offset: o }); stop.style.stopColor = f.color; grad.append(stop); } end = f.b; }
      const none = el('stop', { offset: end }); none.style.stopOpacity = 0; if (end < 1) grad.append(none);
      const path = el('path', { d: SEED, fill: `url(#${id})` });
      if (i >= since) { path.setAttribute('class', 'new'); path.style.animationDelay = `${Math.min(shown++ * 35, 700)}ms`; }
      g.append(grad, path);
    }
    g.append(el('path', { class: 'rim', d: RIM }));
    svg.append(g);
  });
  return { el: svg, about, filled: seeds.filter((s) => s.fill.length).length };
}
export const seed = (color) => { const s = el('svg', { class: 'seed', viewBox: '0 0 24 32', 'aria-hidden': 'true' }, el('g', { transform: TILT }, el('path', { d: SEED }), el('path', { class: 'rim', d: RIM }))); if (color) s.style.color = color; return s; };
