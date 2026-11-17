import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { violationLabel } from '@/lib/viewerSecurityRules';
import type { Tables } from '@/integrations/supabase/types';
export default function ViewerSecurityAdmin({ showId = '' }: { showId?: string }) {
  const [rows, setRows] = useState<Tables<'viewer_security'>[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const load = async () => {
    let query = supabase.from('viewer_security').select('*').order('last_at', { ascending: false }).limit(100);
    if (showId) query = query.eq('show_id', showId);
    const { data, error: err } = await query;
    if (err) setError('Tidak dapat memuat catatan.'); else setRows(data || []);
  };
  useEffect(() => { void load(); const timer = setInterval(load, 5000); return () => clearInterval(timer); }, [showId]);
  const action = async (browser: string, action: string) => {
    setBusy(browser); setError('');
    const { error: err } = await supabase.rpc('admin_viewer_security_action', { _browser: browser, _action: action });
    if (err) setError('Tindakan gagal disimpan.'); else await load();
    setBusy('');
  };
  return <div className="flex-1 overflow-y-auto p-3 space-y-3">
    {error && <p className="text-sm text-destructive">{error}</p>}
    <p className="text-xs text-muted-foreground">Catatan tindakan browser, bukan bukti pasti rekaman. Blokir berlaku pada perangkat, akun, dan token pribadi; token bersama tidak memblokir penonton lain. Penonton keluar paling lambat 15 detik saat koneksi tersedia.</p>
    {!rows.length && <p className="text-sm text-muted-foreground">Belum ada tindakan terdeteksi.</p>}
    {rows.map(row => <div key={row.browser_id} className="border-b border-border py-3 space-y-2 text-sm">
      <div className="flex justify-between gap-2"><strong className="break-words">{row.name || 'Identitas belum tercatat'}</strong><span className={row.blocked ? 'text-destructive' : 'text-muted-foreground'}>{row.strike_count}/3 {row.blocked ? 'Diblokir' : ''}</span></div>
      <p className="break-all text-muted-foreground">{row.phone || 'Nomor belum tercatat'} {row.email}</p>
      <p className="break-all select-text font-mono text-xs">Token ({row.token_kind}): {row.access_token || 'Akses sandi / tamu — tidak ada token pribadi'}</p>
      <p className="text-xs text-muted-foreground">{violationLabel(row.last_type)} • {new Date(row.last_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB</p>
      <div className="flex flex-wrap gap-2"><Button size="sm" variant={row.blocked ? 'outline' : 'destructive'} disabled={busy === row.browser_id} onClick={() => action(row.browser_id, row.blocked ? 'unblock' : 'block')}>{row.blocked ? 'Buka blokir' : 'Blokir'}</Button><Button size="sm" variant="secondary" disabled={busy === row.browser_id} onClick={() => action(row.browser_id, 'reset')}>Reset kesempatan</Button></div>
    </div>)}
  </div>;
}