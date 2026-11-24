import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { Loader2, RefreshCw } from 'lucide-react';

const NAMES: Record<string, string> = { pakasir: 'Pakasir', gobiz: 'GoBiz (GoPay Merchant)', paynotif: 'PayNotif (HP Android)', none: 'Tidak ada' };

async function call(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke('payment-gateway-admin', { body });
  if (error) {
    let msg = error.message;
    try { const j = await (error as any).context?.json?.(); msg = j?.error || msg; } catch { /* ignore */ }
    throw new Error(msg);
  }
  if (data?.error && data?.ok !== false) throw new Error(data.error);
  return data;
}

export default function PaymentGatewayAdmin() {
  const [s, setS] = useState<any>(null);
  const [busy, setBusy] = useState('');
  const [primary, setPrimary] = useState('pakasir');
  const [backup, setBackup] = useState('none');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [qr, setQr] = useState<Record<string, string>>({ gobiz: '', paynotif: '' });

  const apply = (d: any) => { setS(d); setPrimary(d.choice.primary); setBackup(d.choice.backup || 'none'); if (d.states?.gobiz?.phone) setPhone(d.states.gobiz.phone); };
  const run = async (key: string, body: Record<string, unknown>, ok?: string) => {
    setBusy(key);
    try { const d = await call(body); if (d?.choice) apply(d); if (ok) toast.success(ok); return d; }
    catch (e) { toast.error((e as Error).message); }
    finally { setBusy(''); }
  };
  useEffect(() => { run('load', { action: 'status' }); }, []);

  if (!s) return <div className="flex justify-center p-6"><Loader2 className="h-5 w-5 animate-spin" /></div>;

  const status = (p: string) => {
    if (p === 'pakasir') return s.pakasir_configured ? <Badge>Terhubung</Badge> : <Badge variant="destructive">Belum diatur</Badge>;
    const st = s.states[p];
    if (!st.connected) return <Badge variant="destructive">Belum diatur</Badge>;
    if (st.status === 'session_expired') return <Badge variant="destructive">Sesi habis</Badge>;
    if (st.status === 'error') return <Badge variant="destructive">Gangguan</Badge>;
    if (!st.static_qr_set) return <Badge variant="secondary">QRIS belum diisi</Badge>;
    return <Badge>Terhubung</Badge>;
  };
  const select = (v: string, set: (x: string) => void, withNone: boolean) => (
    <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={v} onChange={(e) => set(e.target.value)}>
      {[...(withNone ? ['none'] : []), 'pakasir', 'gobiz', 'paynotif'].map((p) => <option key={p} value={p}>{NAMES[p]}</option>)}
    </select>
  );
  const test = async (p: string) => {
    const d = await run('test' + p, { action: 'test', provider: p });
    if (d) d.ok ? toast.success(`${NAMES[p]} siap dipakai`) : toast.error(`${NAMES[p]}: ${d.error}`);
    run('load', { action: 'status' });
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader><CardTitle className="text-base">Jalur Pembayaran Utama & Cadangan</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1"><Label>Utama</Label>{select(primary, setPrimary, false)}</div>
            <div className="space-y-1"><Label>Cadangan</Label>{select(backup, setBackup, true)}</div>
          </div>
          <p className="text-xs text-muted-foreground">Jika jalur utama gagal membuat QRIS, pembeli otomatis memakai jalur cadangan. Pesanan yang sudah dibuat tetap diperiksa di jalur aslinya.</p>
          <Button disabled={!!busy || primary === backup} onClick={() => run('choice', { action: 'set_choice', primary, backup }, 'Pilihan pembayaran disimpan')}>
            {busy === 'choice' && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Simpan pilihan
          </Button>
          {primary === backup && <p className="text-xs text-destructive">Utama dan cadangan tidak boleh sama.</p>}
          <div className="divide-y divide-border rounded-md border border-border">
            {['pakasir', 'gobiz', 'paynotif'].map((p) => (
              <div key={p} className="flex items-center justify-between gap-2 p-2 text-sm">
                <span>{NAMES[p]}</span>
                <span className="flex items-center gap-2">{status(p)}
                  <Button size="sm" variant="outline" disabled={!!busy} onClick={() => test(p)}>{busy === 'test' + p ? <Loader2 className="h-3 w-3 animate-spin" /> : 'Uji'}</Button>
                </span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">GoBiz — GoPay Merchant</CardTitle></CardHeader>
        <CardContent className="space-y-3 text-sm">
          {s.states.gobiz.connected ? (
            <div className="space-y-2">
              <p>Tersambung ke merchant <b>{s.states.gobiz.merchant_name || s.states.gobiz.merchant_id}</b> ({s.states.gobiz.phone}).</p>
              {s.states.gobiz.last_error && <p className="text-xs text-destructive">Terakhir: {s.states.gobiz.last_error}</p>}
              <Button size="sm" variant="outline" disabled={!!busy} onClick={() => run('logout', { action: 'gobiz_logout' }, 'GoBiz diputus')}>Putuskan / login ulang</Button>
            </div>
          ) : (
            <div className="space-y-2">
              <Label>Nomor HP akun GoBiz (GoPay Merchant)</Label>
              <div className="flex gap-2">
                <Input value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))} placeholder="628xxxxxxxxxx" />
                <Button disabled={!!busy || !/^62\d{8,14}$/.test(phone)} onClick={() => run('otp', { action: 'gobiz_otp', phone }, 'OTP dikirim via SMS')}>Kirim OTP</Button>
              </div>
              {s.states.gobiz.otp_pending && (
                <div className="flex gap-2">
                  <Input value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} placeholder="Kode OTP" inputMode="numeric" />
                  <Button disabled={!!busy || otp.length < 4} onClick={() => run('verify', { action: 'gobiz_verify', otp }, 'GoBiz tersambung')}>Verifikasi</Button>
                </div>
              )}
            </div>
          )}
          {qrField("gobiz")}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">PayNotif — Notifikasi HP Android</CardTitle></CardHeader>
        <CardContent className="space-y-3 text-sm">
          <p>{s.states.paynotif.connected ? 'Kunci PayNotif sudah tersimpan.' : 'Kunci PayNotif belum tersimpan.'} Pastikan HP Android dengan aplikasi PayNotif selalu menyala dan terhubung internet.</p>
          {s.states.paynotif.last_ok_at && <p className="text-xs text-muted-foreground">Terakhir terhubung: {new Date(s.states.paynotif.last_ok_at).toLocaleString('id-ID')}</p>}
          {s.states.paynotif.last_error && <p className="text-xs text-destructive">Terakhir: {s.states.paynotif.last_error}</p>}
          {qrField("paynotif")}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between"><CardTitle className="text-base">Riwayat jalur (15 terakhir)</CardTitle>
          <Button size="icon" variant="ghost" onClick={() => run('load', { action: 'status' })}><RefreshCw className="h-4 w-4" /></Button></CardHeader>
        <CardContent className="space-y-1 text-xs">
          {!s.recent.length && <p className="text-muted-foreground">Belum ada pesanan lewat GoBiz/PayNotif.</p>}
          {s.recent.map((r: any) => (
            <div key={r.order_ref} className="flex flex-wrap justify-between gap-2 border-b border-border py-1">
              <span>{new Date(r.created_at).toLocaleString('id-ID')} · {NAMES[r.provider]}{r.fallback_used ? ' (cadangan)' : ''}</span>
              <span>Rp{Number(r.unique_amount).toLocaleString('id-ID')} · {r.paid_at ? 'Lunas' : 'Menunggu'}</span>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );

  function qrField(p: string) {
    return (
      <div className="space-y-1">
        <Label>Teks QRIS statis {p === 'gobiz' ? 'GoPay Merchant' : 'yang dipantau HP'} {s.states[p].static_qr_set && <span className="text-xs text-muted-foreground">(sudah diisi — isi ulang untuk mengganti)</span>}</Label>
        <Textarea rows={2} value={qr[p]} onChange={(e) => setQr({ ...qr, [p]: e.target.value })} placeholder="000201010211..." />
        <Button size="sm" disabled={!!busy || !qr[p].trim()} onClick={() => run('qr' + p, { action: 'set_static_qr', provider: p, static_qr: qr[p] }, 'QRIS disimpan').then(() => setQr({ ...qr, [p]: '' }))}>Simpan QRIS</Button>
      </div>
    );
  }
}
