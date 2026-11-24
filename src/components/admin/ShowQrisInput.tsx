import { useState } from 'react';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { QrCode, Loader2, X } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { decodeQrisFile, qrisMerchant } from '@/lib/qrisImage';

/** Foto QRIS statis per show; saat pembelian diubah menjadi QRIS dinamis sesuai harga show. */
export default function ShowQrisInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [busy, setBusy] = useState(false);
  const pick = async (f?: File | null) => {
    if (!f) return;
    setBusy(true);
    try { const q = await decodeQrisFile(f); onChange(q); toast({ title: 'QRIS terbaca', description: qrisMerchant(q) }); }
    catch (e: any) { toast({ title: 'Gagal membaca QRIS', description: e.message, variant: 'destructive' }); }
    finally { setBusy(false); }
  };
  return (
    <div className="space-y-1.5 pt-2 border-t border-border/40">
      <Label className="flex items-center gap-1.5"><QrCode className="w-4 h-4" /> Foto QRIS Statis Show (opsional)</Label>
      {value ? (
        <div className="flex items-center gap-2 rounded-md border border-primary/30 bg-primary/10 p-2 text-xs">
          <span className="flex-1">QRIS terpasang: <b>{qrisMerchant(value) || 'merchant'}</b></span>
          <Button type="button" size="icon" variant="ghost" className="h-7 w-7" onClick={() => onChange('')}><X className="w-4 h-4" /></Button>
        </div>
      ) : null}
      <div className="flex items-center gap-2">
        <Input type="file" accept="image/*" disabled={busy} onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
        {busy && <Loader2 className="w-4 h-4 animate-spin" />}
      </div>
      <p className="text-[11px] text-muted-foreground">Pembeli akan melihat QRIS ini dengan nominal pas sesuai harga show/replay.</p>
    </div>
  );
}
