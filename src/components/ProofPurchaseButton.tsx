import { useState } from 'react';
import { Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import MembershipProofUpload from '@/components/MembershipProofUpload';
import { rememberPendingOrder, markApprovalState, getSyncPhone } from '@/lib/purchaseSync';

export type ProofKind = 'show' | 'replay' | 'replay_only' | 'coin_topup' | 'membership';

interface Props {
  kind: ProofKind;
  title: string;
  amount: number;
  showId?: string | null;
  replayId?: string | null;
  packageId?: string | null;
  defaultPhone?: string;
  defaultEmail?: string;
  label?: string;
  className?: string;
  onSubmitted?: (orderId: string) => void;
}

/** Tombol "Kirim Bukti Transaksi": membuat pesanan yang menunggu persetujuan admin lalu mengunggah bukti. */
export default function ProofPurchaseButton({ kind, title, amount, showId = null, replayId = null, packageId = null, defaultPhone, defaultEmail = '', label = 'Kirim Bukti Transaksi', className, onSubmitted }: Props) {
  const [open, setOpen] = useState(false);

  const ensureOrder = async (phone: string, email: string) => {
    let fn = 'create-pakasir-order';
    let body: Record<string, unknown> = { proof_only: true, phone, email };
    if (kind === 'coin_topup') { fn = 'create-coin-topup'; body = { ...body, package_id: packageId }; }
    else if (kind === 'membership') { fn = 'create-membership-order'; body = { ...body, package_id: packageId }; }
    else body = { ...body, kind, show_id: showId, replay_id: replayId, amount };
    const { data, error } = await supabase.functions.invoke(fn, { body });
    const r = data as any;
    if (error || !r?.order_id) {
      let msg = r?.message || r?.error || '';
      try { const ctx = await (error as any)?.context?.json?.(); msg = ctx?.message || ctx?.error || msg; } catch { /* ignore */ }
      throw new Error(msg || 'Gagal membuat pesanan');
    }
    try { localStorage.setItem('replaytime-last-phone', phone); } catch { /* ignore */ }
    if (kind !== 'membership') {
      rememberPendingOrder(r.order_id, { kind, showId: kind === 'replay_only' ? null : showId, replayId });
      markApprovalState(r.order_id, 'awaiting_approval');
    }
    onSubmitted?.(r.order_id);
    return kind === 'membership' ? { orderId: r.order_id } : { showOrderId: r.order_id };
  };

  return (
    <>
      <Button type="button" variant="outline" className={className || 'w-full gap-2'} onClick={() => setOpen(true)}>
        <Upload className="w-4 h-4" /> {label}
      </Button>
      <MembershipProofUpload
        open={open}
        onOpenChange={setOpen}
        packageName={title}
        amount={amount}
        defaultPhone={defaultPhone ?? getSyncPhone()}
        defaultEmail={defaultEmail}
        ensureOrder={ensureOrder}
      />
    </>
  );
}
