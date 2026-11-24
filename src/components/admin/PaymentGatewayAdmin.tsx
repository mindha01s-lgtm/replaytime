import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';
import { Loader2, RefreshCw, Save, PlugZap } from 'lucide-react';

const NAMES: Record<string, string> = { pakasir: 'Pakasir', wijayapay: 'WijayaPay', manual: 'QRIS manual', none: 'Tidak ada' };
type State = { status: string; configured: boolean; last_ok_at: string | null; last_error: string | null };
type Result = { choice: { primary: string; backup: string }; pakasir_configured: boolean; states: { wijayapay: State };
  recent: { order_ref: string; provider: string; unique_amount: number; created_at: string; paid_at: string | null; fallback_used: boolean }[] };
async function call(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke('payment-gateway-admin', { body });
  if (error) {
    let message = error.message;
    try { const details = await error.context?.json(); message = details?.error || message; } catch { /* fallback */ }
    throw new Error(message);
  }
  if (data?.error && data?.ok !== false) throw new Error(data.error);
  return data;
}
export default function PaymentGatewayAdmin() {
  const [state, setState] = useState<Result | null>(null);
  const [busy, setBusy] = useState('');
  const [failure, setFailure] = useState('');
  const [primary, setPrimary] = useState('pakasir');
  const [backup, setBackup] = useState('none');
  const run = async (key: string, body: Record<string, unknown>, success?: string) => {
    setBusy(key); setFailure('');
    try {
      const result = await call(body);
      if (result?.choice) { setState(result); setPrimary(result.choice.primary); setBackup(result.choice.backup); }
      if (success) toast.success(success);
      return result;
    } catch (error) { const message = (error as Error).message; setFailure(message); toast.error(message); }
    finally { setBusy(''); }
  };
  useEffect(() => { void run('load', { action: 'status' }); }, []);
  const test = async (provider: string) => {
    const result = await run(`test-${provider}`, { action: 'test', provider });
    if (result) result.ok ? toast.success(`${NAMES[provider]} terhubung; pembayaran nyata belum diuji.`) : toast.error(result.error);
    await run('load', { action: 'status' });
  };
  const selector = (label: string, value: string, set: (value: string) => void, includeNone: boolean) => (
    <div className="space-y-2">
      <Label>{label}</Label>
      <Select value={value} onValueChange={set} disabled={!!busy}>
        <SelectTrigger aria-label={label}><SelectValue /></SelectTrigger>
        <SelectContent>{[...(includeNone ? ['none'] : []), 'wijayapay', 'pakasir'].map(p => <SelectItem key={p} value={p}>{NAMES[p]}</SelectItem>)}</SelectContent>
      </Select>
    </div>
  );
  if (!state) return <div className="py-6">{failure ? <div className="space-y-3"><p role="alert" className="text-sm text-destructive">{failure}</p><Button variant="outline" onClick={() => run('load', { action: 'status' })}><RefreshCw className="mr-2 h-4 w-4" />Coba lagi</Button></div> : <Loader2 className="mx-auto h-5 w-5 animate-spin" />}</div>;
  const wijaya = state.states.wijayapay;
  return (
    <div className="space-y-6">
      <section className="space-y-4 border-b border-border pb-6">
        <h2 className="text-base font-semibold">Jalur Pembayaran Utama & Cadangan</h2>
        <div className="grid gap-4 sm:grid-cols-2">{selector('Utama', primary, setPrimary, false)}{selector('Cadangan', backup, setBackup, true)}</div>
        <Button disabled={!!busy || primary === backup} onClick={() => run('choice', { action: 'set_choice', primary, backup }, 'Pilihan pembayaran disimpan')}>
          {busy === 'choice' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}Simpan pilihan
        </Button>
        {primary === backup && <p className="text-sm text-destructive">Utama dan cadangan tidak boleh sama.</p>}
        {failure && <p role="alert" className="break-words text-sm text-destructive">{failure}</p>}
        <div className="divide-y divide-border">
          {['wijayapay', 'pakasir'].map(provider => {
            const configured = provider === 'pakasir' ? state.pakasir_configured : wijaya.configured;
            const connected = provider === 'pakasir' ? configured : wijaya.status === 'connected';
            return <div key={provider} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
              <strong>{NAMES[provider]}</strong>
              <div className="flex items-center gap-2"><Badge variant={!configured ? 'destructive' : connected ? 'default' : 'secondary'}>{!configured ? 'Belum diatur' : connected ? 'Terhubung' : 'Perlu diuji'}</Badge>
                <Button size="sm" variant="outline" disabled={!!busy} onClick={() => test(provider)}><PlugZap className="mr-1 h-4 w-4" />Uji {NAMES[provider]}</Button></div>
            </div>;
          })}
        </div>
      </section>
      <section className="space-y-2 border-b border-border pb-5">
        <h2 className="text-base font-semibold">WijayaPay · QRIS</h2>
        <p className="text-sm text-muted-foreground">{wijaya.configured ? 'Kode Merchant dan API Key tersimpan aman.' : 'Kode Merchant dan API Key belum diisi.'}</p>
        {wijaya.last_ok_at && <p className="text-xs text-muted-foreground">Terakhir terhubung: {new Date(wijaya.last_ok_at).toLocaleString('id-ID')}</p>}
        {wijaya.last_error && <p className="break-words text-sm text-destructive">{wijaya.last_error}</p>}
      </section>
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3"><h2 className="text-base font-semibold">Riwayat Jalur Pembayaran</h2><Button size="icon" variant="ghost" title="Muat ulang riwayat" aria-label="Muat ulang riwayat" disabled={!!busy} onClick={() => run('load', { action: 'status' })}><RefreshCw className="h-4 w-4" /></Button></div>
        {!state.recent.length && <p className="text-sm text-muted-foreground">Belum ada pesanan.</p>}
        {state.recent.map(row => <div key={row.order_ref} className="flex flex-wrap justify-between gap-2 border-b border-border py-2 text-xs">
          <span>{new Date(row.created_at).toLocaleString('id-ID')} · {NAMES[row.provider] || 'QRIS lama (bukti manual)'}{row.fallback_used ? ' · Cadangan' : ''}</span>
          <span>Rp{Number(row.unique_amount).toLocaleString('id-ID')} · {row.paid_at ? 'Lunas' : 'Menunggu'}</span>
        </div>)}
      </section>
    </div>
  );
}
