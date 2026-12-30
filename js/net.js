// Fehler mit einer Meldung, die direkt angezeigt werden kann.
export class AppError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

export async function request(url, options = {}, ms = 15000, service = 'Der Dienst') {
  if (!navigator.onLine) throw new AppError('offline', 'Kein Internet. Dein Tagebuch und die Suche funktionieren trotzdem.');
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    const res = await fetch(url, { ...options, signal: ctl.signal });
    const text = await res.text();
    let body = null;
    try { body = JSON.parse(text); } catch { /* kein JSON, body bleibt null */ }
    return { status: res.status, ok: res.ok, body };
  } catch {
    if (ctl.signal.aborted) throw new AppError('timeout', `${service} antwortet nicht. Versuch es gleich noch einmal.`);
    throw new AppError('network', `${service} ist nicht erreichbar. Prüfe deine Internetverbindung.`);
  } finally { clearTimeout(timer); }
}
