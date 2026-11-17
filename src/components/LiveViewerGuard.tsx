import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { getBrowserId } from '@/lib/browserId';
import { shortcutViolation, violationLabel } from '@/lib/viewerSecurityRules';
import { Button } from '@/components/ui/button';
import { MaintenanceScreen } from '@/components/MaintenanceGate';
import { ShieldAlert } from 'lucide-react';
type Status = { count: number; blocked: boolean; kind?: string; exempt?: boolean; permitted?: boolean };
type CaptureRequest = { id: string; status: string; kinds: string[]; reason: string } | null;
const KINDS: [string, string][] = [['record', 'Rekam layar'], ['screenshot', 'Screenshot'], ['right_click', 'Klik kanan']];
const captureMode = () => new URLSearchParams(window.location.search).get('capture') === '1';
const setCaptureMode = (on: boolean) => {
  const url = new URL(window.location.href);
  if (on) url.searchParams.set('capture', '1'); else url.searchParams.delete('capture');
  window.history.replaceState(window.history.state, '', url.toString());
};
export default function LiveViewerGuard({ grant, children, onReady }: { grant: string; children: React.ReactNode; onReady?: (ready: boolean) => void }) {
  const [accepted, setAccepted] = useState(false);
  const [checked, setChecked] = useState(false);
  const [state, setState] = useState<Status>({ count: 0, blocked: false });
  const [warning, setWarning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [request, setRequest] = useState<CaptureRequest>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [kinds, setKinds] = useState<string[]>([]);
  const [reason, setReason] = useState('');
  const [reqError, setReqError] = useState('');
  const [permitted, setPermitted] = useState(false);
  const pending = useRef<{ kind: string; event_id: string } | null>(null);
  const inFlight = useRef(false);
  const paused = useRef(false);
  useEffect(() => { onReady?.(accepted && checked && !warning && !state.blocked); }, [accepted, checked, warning, state.blocked, onReady]);
  const send = async () => {
    if (!pending.current || inFlight.current) return;
    inFlight.current = true; setSaving(true); setError('');
    const { data, error: err } = await supabase.functions.invoke('viewer-security', { body: { grant, browser_id: getBrowserId(), action: 'report', ...pending.current } });
    if (err || !data) setError('Peringatan belum tersimpan. Coba lagi atau hubungi admin.');
    else { setState(data); pending.current = null; }
    inFlight.current = false; setSaving(false);
  };
  useEffect(() => {
    if (!grant) { setChecked(true); return; }
    let active = true;
    const check = async () => {
      const { data } = await supabase.functions.invoke('viewer-security', { body: { grant, browser_id: getBrowserId(), action: 'status' } });
      if (!active) return;
      if (!data) { setChecked(true); return; }
      setState(data); setChecked(true);
      if (data.permitted && captureMode()) { setPermitted(true); setAccepted(true); }
      else if (captureMode()) setCaptureMode(false);
      if (data.blocked) { paused.current = true; setWarning(true); window.dispatchEvent(new CustomEvent('viewer-security-blocked', { detail: true })); }
      if (data.exempt) setAccepted(true);
    };
    try { sessionStorage.setItem('viewer-security-grant', grant); } catch { /* private mode */ }
    void check();
    void supabase.functions.invoke('viewer-security', { body: { grant, browser_id: getBrowserId(), action: 'request_status' } }).then(({ data }) => { if (active && data?.request) setRequest(data.request); });
    // MaintenanceGate supplies the shared status poll across all pages.
    return () => { active = false; };
  }, [grant]);
  // Menunggu keputusan admin: cek tiap 5 detik, lalu alihkan ke halaman live izin.
  useEffect(() => {
    if (!grant || request?.status !== 'pending') return;
    const timer = setInterval(async () => {
      const { data } = await supabase.functions.invoke('viewer-security', { body: { grant, browser_id: getBrowserId(), action: 'request_status' } });
      if (!data?.request) return;
      setRequest(data.request);
      if (data.request.status === 'approved') { setCaptureMode(true); setPermitted(true); setAccepted(true); paused.current = false; setWarning(false); }
    }, 5000);
    return () => clearInterval(timer);
  }, [grant, request?.status]);
  const submitRequest = async () => {
    setReqError('');
    if (!kinds.length || reason.trim().length < 3) { setReqError('Pilih kebutuhan dan tulis alasan.'); return; }
    const { data, error: err } = await supabase.functions.invoke('viewer-security', { body: { grant, browser_id: getBrowserId(), action: 'request', kinds, reason: reason.trim() } });
    if (err || !data?.request) { setReqError('Permintaan belum terkirim. Coba lagi.'); return; }
    setRequest(data.request); setFormOpen(false);
  };
  const requestBox = !grant || state.exempt ? null : request?.status === 'pending'
    ? <p className="text-xs text-muted-foreground">Permintaan izin ({request.kinds.map(k => KINDS.find(x => x[0] === k)?.[1] || k).join(', ')}) menunggu persetujuan admin. Anda tetap bisa menonton seperti biasa.</p>
    : request?.status === 'approved' && !permitted
    ? <Button size="sm" variant="outline" onClick={() => { setCaptureMode(true); setPermitted(true); setAccepted(true); paused.current = false; setWarning(false); }}>Buka halaman live izin</Button>
    : formOpen
    ? <div className="w-full max-w-md space-y-2 text-left">
        <div className="flex flex-wrap gap-3">{KINDS.map(([k, label]) => <label key={k} className="flex items-center gap-1.5 text-sm text-foreground"><input type="checkbox" checked={kinds.includes(k)} onChange={e => setKinds(prev => e.target.checked ? [...prev, k] : prev.filter(x => x !== k))} />{label}</label>)}</div>
        <textarea className="w-full rounded-md border border-input bg-background p-2 text-sm text-foreground" rows={3} maxLength={500} placeholder="Alasan Anda (wajib)" value={reason} onChange={e => setReason(e.target.value)} />
        {reqError && <p className="text-xs text-destructive">{reqError}</p>}
        <div className="flex gap-2"><Button size="sm" onClick={submitRequest}>Kirim permintaan</Button><Button size="sm" variant="ghost" onClick={() => setFormOpen(false)}>Batal</Button></div>
      </div>
    : <div className="space-y-1">{request?.status === 'rejected' && <p className="text-xs text-destructive">Permintaan sebelumnya ditolak admin.</p>}<Button size="sm" variant="outline" onClick={() => setFormOpen(true)}>Ajukan izin merekam / screenshot</Button></div>;
  useEffect(() => {
    if (permitted) return;
    if (!accepted || !checked || state.exempt || state.blocked || warning) return;
    const report = (kind: string, event: Event) => {
      if (!event.isTrusted || paused.current) return;
      event.preventDefault(); paused.current = true;
      pending.current = { kind, event_id: crypto.randomUUID() };
      setState(prev => ({ ...prev, kind })); setWarning(true);
      void document.exitFullscreen?.().catch(() => {});
      void document.exitPictureInPicture?.().catch(() => {});
      void send();
    };
    const context = (e: MouseEvent) => {
      // Text fields and links keep normal browser interactions.
      if ((e.target as Element)?.closest('input,textarea,a,[contenteditable="true"]')) return;
      // Mobile long-press is not evidence of intentional capture.
      if (!window.matchMedia('(pointer: fine)').matches) return;
      report('right_click', e);
    };
    const keyboard = (e: KeyboardEvent) => { const kind = shortcutViolation(e); if (kind) report(kind, e); };
    // Capture phase also receives explicit actions when player/chat controls stop propagation.
    // Some browsers deliver PrintScreen on keyup only. paused deduplicates keydown + keyup.
    const keyup = (e: KeyboardEvent) => { if (e.key.toLowerCase() === 'printscreen') keyboard(e); };
    document.addEventListener('contextmenu', context, true); document.addEventListener('keydown', keyboard, true); document.addEventListener('keyup', keyup, true);
    return () => { document.removeEventListener('contextmenu', context, true); document.removeEventListener('keydown', keyboard, true); document.removeEventListener('keyup', keyup, true); };
  }, [accepted, checked, state.exempt, state.blocked, warning, grant, permitted]);
  if (state.blocked) return <MaintenanceScreen message="Akses Anda diblokir. Hubungi admin untuk peninjauan." />;
  if (warning || !accepted || !checked) return (
    <div className="flex flex-col items-center text-center px-4 py-6 sm:py-10 gap-4 bg-background">
      <ShieldAlert className="h-10 w-10 text-primary" />
      <h1 className="text-xl font-bold text-foreground">{warning ? 'Live dihentikan sementara' : 'Peringatan sebelum menonton'}</h1>
      {warning
        ? <p className="max-w-lg text-sm text-muted-foreground">{violationLabel(state.kind || '')} terdeteksi. {saving ? 'Peringatan sedang dicatat.' : `Peringatan ${state.count} dari 3.`} Peringatan ketiga = perangkat diblokir.</p>
        : <ul className="max-w-sm space-y-2 text-left text-sm text-foreground">
            <li>🚫 Jangan screenshot, rekam layar, klik kanan, atau buka inspeksi.</li>
            <li>⚠️ Tiap pelanggaran = 1 peringatan. 3 peringatan = perangkat diblokir.</li>
            <li>📝 Butuh merekam? Ajukan izin ke admin lewat tombol di bawah.</li>
          </ul>}
      {error && <p className="text-sm text-destructive">{error}</p>}
      <Button className="min-h-11 w-full max-w-sm shrink-0" disabled={saving || !checked} onClick={() => { if (pending.current) { void send(); return; } paused.current = false; setWarning(false); setAccepted(true); }}>
        {saving ? 'Menyimpan peringatan…' : error ? 'Coba simpan lagi' : warning ? 'Kembali ke Halaman Live' : !checked ? 'Memeriksa akses…' : 'Saya mengerti'}
      </Button>
      {requestBox}
    </div>
  );
  return <>{permitted && <div className="bg-primary/10 px-3 py-1.5 text-center text-xs text-foreground">Halaman live izin: screenshot, rekam layar, dan klik kanan diizinkan admin untuk perangkat ini. Watermark tetap tampil.</div>}{children}</>;
}