import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { RefreshCw } from 'lucide-react';

type S = { id: string; title: string; is_live: boolean; show_date: string; show_time: string };

/** Monitor Live reseller: halaman live sama seperti penonton; komentar dari sini berlabel Moderator. */
export default function ResellerLiveMonitor() {
  const [shows, setShows] = useState<S[]>([]);
  const [sel, setSel] = useState('');
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    supabase.from('active_shows').select('id,title,is_live,show_date,show_time').eq('is_active', true)
      .order('is_live', { ascending: false }).order('show_date', { ascending: false }).order('show_time', { ascending: false })
      .then(({ data }) => { const list = (data ?? []) as S[]; setShows(list); if (list[0]) setSel(p => p || list[0].id); });
  }, []);
  return <div className="space-y-3 mt-4">
    <div className="flex gap-2 items-center">
      <select className="flex-1 min-w-0 h-10 rounded-md border border-input bg-background px-2 text-sm" value={sel} onChange={e => setSel(e.target.value)}>
        {shows.map(s => <option key={s.id} value={s.id}>{s.is_live ? '🔴 LIVE • ' : ''}{s.title} ({s.show_date} {String(s.show_time).slice(0, 5)})</option>)}
      </select>
      <Button variant="outline" size="icon" onClick={() => setNonce(n => n + 1)} aria-label="Muat ulang"><RefreshCw className="w-4 h-4" /></Button>
    </div>
    <p className="text-xs text-muted-foreground">Tampilan sama seperti penonton. Komentar dari sini memakai label Moderator dengan username pilihanmu, dan kamu bisa menghapus, memblokir, atau membuka blokir chat penonton biasa.</p>
    {sel ? <iframe key={`${sel}-${nonce}`} src={`/live?show=${sel}&reseller_monitor=1`} title="Monitor Live Reseller"
      className="w-full h-[85vh] min-h-[600px] rounded-lg border border-border bg-background"
      allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowFullScreen />
      : <p className="text-sm text-muted-foreground">Belum ada show aktif.</p>}
  </div>;
}
