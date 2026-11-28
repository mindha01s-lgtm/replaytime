// Batasi muat ulang otomatis: paling banyak sekali per 10 menit per tab, dan tidak
// pernah saat penonton sedang menonton. Mencegah browser "loading terus" berulang.
const KEY = 'replaytime-auto-reload-at';
export const AUTO_RELOAD_WINDOW_MS = 10 * 60 * 1000;

export function isWatchingNow(): boolean {
  try {
    const p = location.pathname;
    if (p.startsWith('/live') || p.startsWith('/free') || p.startsWith('/tv')) return true;
    if (Array.from(document.querySelectorAll('video')).some((v) => !v.paused && !v.ended)) return true;
    if (document.querySelector('iframe[src*="youtube"]')) return true;
  } catch { /* ignore */ }
  return false;
}

export function canAutoReload(now = Date.now(), last: number | null = readLast()): boolean {
  return !last || now - last > AUTO_RELOAD_WINDOW_MS;
}

function readLast(): number | null {
  try { const v = Number(sessionStorage.getItem(KEY)); return Number.isFinite(v) && v > 0 ? v : null; } catch { return null; }
}

/** Muat ulang sekali bila diizinkan. Mengembalikan true bila reload dijalankan. */
export function autoReloadOnce(opts: { ignoreWatching?: boolean } = {}): boolean {
  if (!canAutoReload()) return false;
  if (!opts.ignoreWatching && isWatchingNow()) return false;
  try { sessionStorage.setItem(KEY, String(Date.now())); } catch { return false; }
  window.location.reload();
  return true;
}
