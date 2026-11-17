// Monitor Live dari panel reseller: hanya aktif di dalam bingkai halaman reseller dengan login reseller.
export type ResellerCreds = { phone: string; pin: string; label: string };
export function resellerMonitorCreds(): ResellerCreds | null {
  try {
    if (new URLSearchParams(window.location.search).get('reseller_monitor') !== '1') return null;
    if (window.self === window.top) return null;
    const raw = localStorage.getItem('reseller_session') || sessionStorage.getItem('reseller_session');
    const s = raw ? JSON.parse(raw) : null;
    return s?.phone && s?.pin ? { phone: String(s.phone), pin: String(s.pin), label: String(s.label || '') } : null;
  } catch { return null; }
}
