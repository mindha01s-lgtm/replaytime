import { supabase } from '@/integrations/supabase/client';
import { getBrowserId } from '@/lib/browserId';

export async function purchaseAllowed(phone: string, requireOwn = false): Promise<boolean> {
  const { data, error } = await supabase.functions.invoke('website-access', {
    body: { action: 'purchase', phone, require_own: requireOwn, browser_id: getBrowserId() },
  });
  if (error || typeof data?.blocked !== 'boolean') throw new Error('Pemeriksaan akses belum tersedia. Silakan coba lagi.');
  if (data.purchase_error) {
    const messages: Record<string, string> = {
      admin_phone_reserved: 'Nomor admin tidak boleh digunakan untuk pembelian.',
      phone_mismatch: 'Gunakan nomor HP yang terdaftar pada akun Anda.',
      profile_phone_required: 'Lengkapi nomor HP Anda di Profil sebelum membeli dengan koin.',
      unauthorized: 'Silakan masuk terlebih dahulu.',
    };
    throw new Error(messages[data.purchase_error] || 'Nomor pembelian tidak diizinkan.');
  }
  if (data.blocked) {
    window.dispatchEvent(new CustomEvent('viewer-security-blocked', { detail: true }));
    return false;
  }
  return true;
}