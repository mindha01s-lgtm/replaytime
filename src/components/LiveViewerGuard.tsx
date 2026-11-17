import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { getBrowserId } from '@/lib/browserId';
import { shortcutViolation, violationLabel } from '@/lib/viewerSecurityRules';
import { Button } from '@/components/ui/button';
import { MaintenanceScreen } from '@/components/MaintenanceGate';
import { ShieldAlert } from 'lucide-react';
type Status = { count: number; blocked: boolean; kind?: string; exempt?: boolean };
export default function LiveViewerGuard({ grant, children, onReady }: { grant: string; children: React.ReactNode; onReady?: (ready: boolean) => void }) {
  const [accepted, setAccepted] = useState(false);
  const [checked, setChecked] = useState(false);
  const [state, setState] = useState<Status>({ count: 0, blocked: false });
  const [warning, setWarning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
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
      if (data.blocked) { paused.current = true; setWarning(true); window.dispatchEvent(new CustomEvent('viewer-security-blocked', { detail: true })); }
      if (data.exempt) setAccepted(true);
    };
    try { sessionStorage.setItem('viewer-security-grant', grant); } catch { /* private mode */ }
    void check();
    // MaintenanceGate supplies the shared status poll across all pages.
    return () => { active = false; };
  }, [grant]);
  useEffect(() => {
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
    document.addEventListener('contextmenu', context); document.addEventListener('keydown', keyboard);
    return () => { document.removeEventListener('contextmenu', context); document.removeEventListener('keydown', keyboard); };
  }, [accepted, checked, state.exempt, state.blocked, warning, grant]);
  if (state.blocked) return <MaintenanceScreen message="Akses Anda diblokir. Hubungi admin untuk peninjauan." />;
  if (warning || !accepted || !checked) return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center text-center px-5 gap-4 bg-background">
      <ShieldAlert className="h-10 w-10 text-primary" />
      <h1 className="text-xl font-bold text-foreground">{warning ? 'Live dihentikan sementara' : 'Peringatan sebelum menonton'}</h1>
      <p className="max-w-lg text-sm text-muted-foreground">{warning ? `${violationLabel(state.kind || '')} terdeteksi. ${saving ? 'Peringatan sedang dicatat.' : `Peringatan ${state.count} dari 3.`} Pada peringatan ketiga akses diblokir; admin dapat memblokir lebih awal.` : 'Jangan mengambil gambar website, merekam layar, atau membuka inspeksi saat menonton jika tidak ingin terblokir. Tindakan yang terdeteksi akan dicatat untuk admin.'}</p>
      {!warning && <p className="max-w-lg text-xs text-muted-foreground">Deteksi terbatas pada tindakan yang diterima browser; rekaman dan screenshot dari sistem perangkat tidak selalu dapat diketahui.</p>}
      {error && <p className="text-sm text-destructive">{error}</p>}
      <Button disabled={saving || !checked} onClick={() => { if (pending.current) { void send(); return; } paused.current = false; setWarning(false); setAccepted(true); }}>
        {saving ? 'Menyimpan peringatan…' : error ? 'Coba simpan lagi' : warning ? 'Kembali ke Halaman Live' : checked ? 'Saya mengerti, lanjut menonton' : 'Memeriksa akses…'}
      </Button>
    </div>
  );
  return <>{children}</>;
}