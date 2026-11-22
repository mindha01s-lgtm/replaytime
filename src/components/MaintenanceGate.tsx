import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { MessageCircle, Wrench } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAdminWa } from '@/hooks/useAdminWa';
import { Button } from '@/components/ui/button';
import { isMaintenanceHere, maintenanceKey } from '@/lib/maintenance';
import { getBrowserId } from '@/lib/browserId';

// Halaman yang tetap bisa dibuka saat Mode Perbaikan aktif.
const LIVE_PATHS = ['/live', '/kunci', '/free', '/tv', '/reseller'];
const ALWAYS_OPEN = ['/adpan', '/auth', '/reset-password'];
// Path Replay Rahasia (site_settings.replay_path, default "rply"): selalu terbuka
// walau Mode Perbaikan aktif — halaman utama (/) tetap tertutup.
const normPath = (v: string) => String(v || '').trim().replace(/^\/+|\/+$/g, '').replace(/[^a-z0-9-]/gi, '').toLowerCase();

export function MaintenanceScreen({ message }: { message?: string }) {
  const wa = useAdminWa();
  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-4 px-6 text-center">
      <div className="h-16 w-16 rounded-full bg-primary/10 flex items-center justify-center">
        <Wrench className="h-8 w-8 text-primary" />
      </div>
      <h1 className="text-xl font-bold text-foreground">Website dalam perbaikan</h1>
      <p className="max-w-sm text-sm text-muted-foreground">
        {message || 'Kami sedang melakukan perbaikan. Silakan kembali beberapa saat lagi.'}
      </p>
      {wa && (
        <Button asChild className="mt-2 gap-2">
          <a href={`https://wa.me/${wa}?text=${encodeURIComponent('Halo Admin, website sedang dalam perbaikan. Saya butuh bantuan.')}`} target="_blank" rel="noopener noreferrer">
            <MessageCircle className="h-4 w-4" /> Hubungi Admin
          </a>
        </Button>
      )}
    </div>
  );
}

export default function MaintenanceGate({ children }: { children: React.ReactNode }) {
  const { pathname, search } = useLocation();
  const [mode, setMode] = useState(false);
  const [msg, setMsg] = useState('');
  const [userBlocked, setUserBlocked] = useState(false);
  const [accessChecked, setAccessChecked] = useState(false);
  const [securityBlocked, setSecurityBlocked] = useState(false);
  const [secretPath, setSecretPath] = useState('rply');

  useEffect(() => {
    const handle = (event: Event) => setSecurityBlocked((event as CustomEvent<boolean>).detail === true);
    window.addEventListener('viewer-security-blocked', handle);
    const check = async () => {
      const grant = sessionStorage.getItem('viewer-security-grant');
      if (!grant) return;
      const { getBrowserId } = await import('@/lib/browserId');
      const { data } = await supabase.functions.invoke('viewer-security', { body: { grant, browser_id: getBrowserId(), action: 'status' } });
      if (data) setSecurityBlocked(data.blocked === true);
    };
    void check();
    const timer = window.setInterval(check, 15000);
    return () => { clearInterval(timer); window.removeEventListener('viewer-security-blocked', handle); };
  }, []);

  useEffect(() => {
    let cancelled = false;
    let running = false;
    const check = async () => {
      if (running) return;
      running = true;
      try {
        const params = new URLSearchParams(search);
        const { data, error } = await supabase.functions.invoke('website-access', { body: {
          browser_id: getBrowserId(), token: params.get('t') || params.get('token'),
          mtoken: params.get('mtoken'), btoken: params.get('bt'),
        } });
        if (!cancelled && !error && typeof data?.blocked === 'boolean') {
          setUserBlocked(data.blocked);
          setAccessChecked(true);
        }
      } finally { running = false; }
    };
    void check();
    const timer = window.setInterval(check, 15000);
    const { data: subscription } = supabase.auth.onAuthStateChange(() => { setTimeout(check, 0); });
    return () => { cancelled = true; clearInterval(timer); subscription.subscription.unsubscribe(); };
  }, [pathname, search]);

  useEffect(() => {
    const loadSettings = async () => {
      const host = window.location.host;
      const { data } = await supabase.from('site_settings').select('key,value').in('key', ['maintenance_mode', 'maintenance_message', 'maintenance_origin', 'replay_path', maintenanceKey(host)]);
      const m = Object.fromEntries((data || []).map((r) => [r.key, r.value]));
      // Mode Perbaikan tidak terhubung antar website: saklar terpisah per domain.
      setMode(isMaintenanceHere(m, host));
      setMsg(m.maintenance_message || '');
      setSecretPath(normPath(m.replay_path || '') || 'rply');
    };
    loadSettings();
    const ch = supabase.channel('maintenance-settings')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'site_settings' }, loadSettings)
      .subscribe();
    const iv = window.setInterval(loadSettings, 60000);
    return () => { supabase.removeChannel(ch); window.clearInterval(iv); };
  }, []);

  const open = ALWAYS_OPEN.some((p) => pathname.startsWith(p));
  const isLive = LIVE_PATHS.some((p) => pathname.startsWith(p));
  const isSecretReplay = normPath(pathname) === secretPath;
  if (userBlocked || securityBlocked) return <MaintenanceScreen message="Akses Anda diblokir oleh admin. Hubungi admin untuk peninjauan." />;
  if (!accessChecked) return <div className="min-h-screen bg-background" aria-busy="true" />;
  if (!open && !isLive && !isSecretReplay && mode) return <MaintenanceScreen message={msg} />;
  return <>{children}</>;
}
