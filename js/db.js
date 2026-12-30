// IndexedDB: alles bleibt auf diesem Gerät.
const STORES = { kv: 'k', entries: 'id', foods: 'id', recipes: 'id', usage: 'id', water: 'date', weights: 'date' };
let dbp;

function open() {
  dbp ??= new Promise((ok, fail) => {
    const r = indexedDB.open('kernig', 1);
    r.onupgradeneeded = () => {
      for (const [name, keyPath] of Object.entries(STORES)) {
        const s = r.result.createObjectStore(name, { keyPath });
        if (name === 'entries') s.createIndex('date', 'date');
      }
    };
    r.onsuccess = () => {
      // Safari schließt die Verbindung manchmal im Hintergrund, dann beim nächsten Zugriff neu öffnen
      r.result.onclose = () => { dbp = undefined; };
      ok(r.result);
    };
    r.onerror = () => { dbp = undefined; fail(r.error); };
  });
  return dbp;
}

async function tx(stores, mode, fn) {
  const run = async () => {
    const db = await open();
    return new Promise((ok, fail) => {
      const t = db.transaction(stores, mode);
      let result;
      t.oncomplete = () => ok(result instanceof IDBRequest ? result.result : result);
      t.onerror = t.onabort = () => fail(t.error);
      result = fn(t);
    });
  };
  try { return await run(); } catch (e) {
    if (e?.name !== 'InvalidStateError') throw e;
    dbp = undefined;
    return run();
  }
}

export const put = (s, v) => tx(s, 'readwrite', (t) => { t.objectStore(s).put(v); });
export const putAll = (s, list) => tx(s, 'readwrite', (t) => { for (const v of list) t.objectStore(s).put(v); });
export const get = (s, k) => tx(s, 'readonly', (t) => t.objectStore(s).get(k));
export const del = (s, k) => tx(s, 'readwrite', (t) => { t.objectStore(s).delete(k); });
export const all = (s) => tx(s, 'readonly', (t) => t.objectStore(s).getAll());
export const entriesBetween = (from, to) =>
  tx('entries', 'readonly', (t) => t.objectStore('entries').index('date').getAll(IDBKeyRange.bound(from, to)));
export const entryDays = () => tx('entries', 'readonly', (t) => {
  const days = [];
  t.objectStore('entries').index('date').openKeyCursor(null, 'nextunique').onsuccess = (e) => {
    const c = e.target.result;
    if (c) { days.push(c.key); c.continue(); }
  };
  return days;
});

export const getKV = async (k) => (await get('kv', k))?.v;
export const setKV = (k, v) => put('kv', { k, v });

export const newId = () => crypto.randomUUID();

const SECRET = 'geminiKey';

export async function exportData() {
  const data = {};
  for (const s of Object.keys(STORES)) data[s] = await all(s);
  data.kv = data.kv.filter((x) => x.k !== SECRET);
  return { app: 'kernig', version: 1, exportedAt: new Date().toISOString(), data };
}

const okNumber = (x) => typeof x === 'number' && Number.isFinite(x) && x >= 0;
const okN = (n) => n && ['kcal', 'protein', 'fat', 'carbs'].every((k) => okNumber(n[k]));
const CHECK = {
  kv: (x) => typeof x.k === 'string' && x.k !== SECRET,
  entries: (x) => typeof x.id === 'string' && /^\d{4}-\d\d-\d\d$/.test(x.date) && typeof x.name === 'string' && okN(x.n)
    && ['breakfast', 'lunch', 'dinner', 'snack'].includes(x.meal) && (!x.per100 || (okN(x.per100) && okNumber(x.g))),
  foods: (x) => typeof x.id === 'string' && typeof x.name === 'string' && okN(x.per100) && Array.isArray(x.portions),
  recipes: (x) => typeof x.id === 'string' && typeof x.name === 'string' && Array.isArray(x.items) && x.servings > 0
    && x.items.every((i) => okN(i.per100) && okNumber(i.g)),
  usage: (x) => typeof x.id === 'string',
  water: (x) => /^\d{4}-\d\d-\d\d$/.test(x.date) && okNumber(x.ml),
  weights: (x) => /^\d{4}-\d\d-\d\d$/.test(x.date) && okNumber(x.kg),
};

export function checkBackup(b) {
  if (b?.app !== 'kernig' || b.version !== 1 || typeof b.data !== 'object') return 'Das ist keine Kernig-Sicherung.';
  for (const s of Object.keys(STORES)) {
    if (!Array.isArray(b.data[s])) return `Die Sicherung ist unvollständig (Bereich „${s}“ fehlt).`;
    if (!b.data[s].every((x) => x && CHECK[s](x))) return `Die Sicherung ist beschädigt (Bereich „${s}“).`;
  }
  return null;
}

// Ersetzt alles in einer einzigen Transaktion: entweder vollständig oder gar nicht. Der API-Schlüssel bleibt.
export async function importData(b) {
  const key = await getKV(SECRET);
  await tx(Object.keys(STORES), 'readwrite', (t) => {
    for (const s of Object.keys(STORES)) {
      const store = t.objectStore(s);
      store.clear();
      for (const v of b.data[s]) store.put(v);
    }
    if (key) t.objectStore('kv').put({ k: SECRET, v: key });
  });
}

export const wipe = () => tx(Object.keys(STORES), 'readwrite', (t) => {
  for (const s of Object.keys(STORES)) t.objectStore(s).clear();
});
