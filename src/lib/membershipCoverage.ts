// Show tercakup membership bila waktu tayang (WIB) berada di dalam masa membership.
export function showStartMs(showDate?: string | null, showTime?: string | null): number | null {
  if (!showDate) return null;
  const t = String(showTime || '00:00:00').slice(0, 8).padEnd(8, ':00');
  const ms = new Date(`${showDate}T${t}+07:00`).getTime();
  return Number.isFinite(ms) ? ms : null;
}

export function isShowWithinMembership(
  showDate?: string | null, showTime?: string | null,
  startsAt?: string | null, expiresAt?: string | null,
): boolean {
  const s = showStartMs(showDate, showTime);
  if (s === null || !startsAt || !expiresAt) return false;
  // Mulai dihitung dari awal hari (WIB) tanggal mulai membership.
  const startDay = new Date(new Date(startsAt).getTime() + 7 * 3600e3).toISOString().slice(0, 10);
  const from = new Date(`${startDay}T00:00:00+07:00`).getTime();
  return s >= from && s <= new Date(expiresAt).getTime();
}
