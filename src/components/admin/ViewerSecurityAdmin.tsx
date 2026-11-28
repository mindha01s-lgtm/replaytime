import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { violationLabel } from '@/lib/viewerSecurityRules';
import type { Tables } from '@/integrations/supabase/types';
const KIND_LABEL: Record<string, string> = { record: 'Rekam layar', screenshot: 'Screenshot', right_click: 'Klik kanan' };
const STATUS_LABEL: Record<string, string> = { pending: 'Menunggu', approved: 'Disetujui', rejected: 'Ditolak', revoked: 'Dicabut' };
type CaptureRow = { id: string; browser_id: string; show_title: string | null; token_kind: string; access_token: string; phone: string; email: string; name: string; kinds: string[]; reason: string; status: string; created_at: string };
function CaptureRequests({ showId }: { showId: string }) {
  const [rows, setRows] = useState<CaptureRow[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const load = async () => {
    const { data, error: err } = await supabase.rpc('admin_list_capture_requests', { _show: showId || null } as never);
    if (err) setError('Tidak dapat memuat permintaan.'); else { setError(''); setRows((data || []) as CaptureRow[]); }
  };
  useEffect(() => { void load(); const t = setInterval(load, 5000); return () => clearInterval(t); }, [showId]);
  const decide = async (id: string, status: string) => {
    setBusy(id);
    const { error: err } = await supabase.rpc('admin_decide_capture_request', { _id: id, _status: status });
    if (err) setError('Keputusan gagal disimpan.'); else await load();
    setBusy('');
  };
  const dismiss = async (id: string | null) => {
    if (!confirm(id ? 'Hapus permintaan ini dari daftar?' : 'Hapus semua permintaan dari daftar?')) return;
    setBusy(id || 'all');
    const { error: err } = await supabase.rpc('admin_dismiss_capture_requests', { _id: id } as never);
    if (err) setError('Gagal menghapus.'); else await load();
    setBusy('');
  };
  const origin = window.location.origin;
  return <div className="space-y-3">
    {error && <p className="text-sm text-destructive">{error}</p>}
    {rows.length > 0 && <Button size="sm" variant="outline" disabled={busy === 'all'} onClick={() => dismiss(null)}>Hapus semua dari daftar</Button>}
    {!rows.length && <p className="text-sm text-muted-foreground">Belum ada permintaan izin.</p>}
    {rows.map(r => <div key={r.id} className="border-b border-border py-3 space-y-1.5 text-sm">
      <div className="flex justify-between gap-2"><strong className="break-words">{r.name || 'Identitas belum tercatat'}</strong><span className={r.status === 'pending' ? 'text-primary' : 'text-muted-foreground'}>{STATUS_LABEL[r.status] || r.status}</span></div>
      <p className="break-all text-muted-foreground">{r.phone || 'Nomor belum tercatat'} {r.email}</p>
      <p className="text-xs text-muted-foreground">Show: {r.show_title || '-'}</p>
      <p className="break-all select-text font-mono text-xs">Token ({r.token_kind}): {r.access_token || 'Akses sandi / tamu'}</p>
      {r.access_token && <p className="break-all select-text font-mono text-xs">Link: {origin}/live?t={r.access_token}</p>}
      <p className="text-xs">Kebutuhan: <strong>{r.kinds.map(k => KIND_LABEL[k] || k).join(', ')}</strong></p>
      <p className="whitespace-pre-wrap break-words text-xs">Alasan: {r.reason}</p>
      <p className="text-xs text-muted-foreground">{new Date(r.created_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB • perangkat {r.browser_id.slice(0, 8)}</p>
      <div className="flex flex-wrap gap-2">
        {r.status === 'pending' && <><Button size="sm" disabled={busy === r.id} onClick={() => decide(r.id, 'approved')}>Setujui</Button><Button size="sm" variant="destructive" disabled={busy === r.id} onClick={() => decide(r.id, 'rejected')}>Tolak</Button></>}
        {r.status === 'approved' && <Button size="sm" variant="outline" disabled={busy === r.id} onClick={() => decide(r.id, 'revoked')}>Cabut izin</Button>}
        <Button size="sm" variant="ghost" disabled={busy === r.id} onClick={() => dismiss(r.id)}>Hapus</Button>
      </div>
    </div>)}
  </div>;
}
export default function ViewerSecurityAdmin({ showId = '' }: { showId?: string }) {
  const [onlyCurrentShow, setOnlyCurrentShow] = useState(false);
  const selectedShow = onlyCurrentShow ? showId : '';
  const [tab, setTab] = useState<'log' | 'requests'>('log');
  const [rows, setRows] = useState<Tables<'viewer_security'>[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const load = async () => {
    let query = supabase.from('viewer_security').select('*').is('dismissed_at', null).order('last_at', { ascending: false }).limit(100);
    if (selectedShow) query = query.eq('show_id', selectedShow);
    const { data, error: err } = await query;
    if (err) setError('Tidak dapat memuat catatan.'); else { setError(''); setRows(data || []); }
  };
  useEffect(() => { void load(); const timer = setInterval(load, 5000); return () => clearInterval(timer); }, [selectedShow]);
  const action = async (browser: string, action: string) => {
    setBusy(browser); setError('');
    const { error: err } = await supabase.rpc('admin_viewer_security_action', { _browser: browser, _action: action });
    if (err) setError('Tindakan gagal disimpan.'); else await load();
    setBusy('');
  };
  const dismiss = async (browser: string | null) => {
    if (!confirm(browser ? 'Hapus catatan ini dari daftar? Akan muncul lagi bila penonton mengulang.' : 'Hapus semua catatan dari daftar? Akan muncul lagi bila penonton mengulang.')) return;
    setBusy(browser || 'all'); setError('');
    const { error: err } = await supabase.rpc('admin_dismiss_viewer_security', { _browser: browser } as never);
    if (err) setError('Gagal menghapus.'); else await load();
    setBusy('');
  };
  return <div className="flex-1 overflow-y-auto p-3 space-y-3">
    {showId && <select aria-label="Cakupan catatan live" className="h-10 w-full rounded-md border border-input bg-background px-2 text-sm" value={onlyCurrentShow ? 'current' : 'all'} onChange={e => setOnlyCurrentShow(e.target.value === 'current')}><option value="all">Semua show</option><option value="current">Show yang sedang dipantau</option></select>}
    <div className="flex gap-2"><Button size="sm" variant={tab === 'log' ? 'default' : 'outline'} onClick={() => setTab('log')}>Pelanggaran</Button><Button size="sm" variant={tab === 'requests' ? 'default' : 'outline'} onClick={() => setTab('requests')}>Permintaan Izin</Button></div>
    {tab === 'requests' ? <CaptureRequests showId={selectedShow} /> : <>
    {error && <p className="text-sm text-destructive">{error}</p>}
    <p className="text-xs text-muted-foreground">Catatan tindakan browser, bukan bukti pasti rekaman. Blokir otomatis (3 peringatan) hanya pada perangkat itu; tombol Blokir admin juga mencakup akun dan token pribadi; token bersama tidak memblokir penonton lain. Penonton keluar paling lambat 15 detik saat koneksi tersedia.</p>
    <p className="text-xs text-muted-foreground">Daftar otomatis bersih saat show berakhir (perangkat yang diblokir tetap tampil).</p>
    {rows.length > 0 && <Button size="sm" variant="outline" disabled={busy === 'all'} onClick={() => dismiss(null)}>Hapus semua dari daftar</Button>}
    {!rows.length && <p className="text-sm text-muted-foreground">Belum ada tindakan terdeteksi.</p>}
    {rows.map(row => <div key={row.browser_id} className="border-b border-border py-3 space-y-2 text-sm">
      <div className="flex justify-between gap-2"><strong className="break-words">{row.name || 'Identitas belum tercatat'}</strong><span className={row.blocked ? 'text-destructive' : 'text-muted-foreground'}>{row.strike_count}/3 {row.blocked ? 'Diblokir' : ''}</span></div>
      <p className="break-all text-muted-foreground">{row.phone || 'Nomor belum tercatat'} {row.email}</p>
      <p className="break-all select-text font-mono text-xs">Token ({row.token_kind}): {row.access_token || 'Akses sandi / tamu — tidak ada token pribadi'}</p>
      <p className="text-xs text-muted-foreground">{violationLabel(row.last_type)} • {new Date(row.last_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB</p>
      <div className="flex flex-wrap gap-2"><Button size="sm" variant={row.blocked ? 'outline' : 'destructive'} disabled={busy === row.browser_id} onClick={() => action(row.browser_id, row.blocked ? 'unblock' : 'block')}>{row.blocked ? 'Buka blokir' : 'Blokir'}</Button><Button size="sm" variant="secondary" disabled={busy === row.browser_id} onClick={() => action(row.browser_id, 'reset')}>Reset kesempatan</Button><Button size="sm" variant="ghost" disabled={busy === row.browser_id} onClick={() => dismiss(row.browser_id)}>Hapus</Button></div>
    </div>)}
    </>}
  </div>;
}