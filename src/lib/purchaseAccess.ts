import { supabase } from '@/integrations/supabase/client';
import { getBrowserId } from '@/lib/browserId';

export async function purchaseAllowed(phone: string): Promise<boolean> {
  const { data, error } = await supabase.functions.invoke('website-access', {
    body: { action: 'purchase', phone, browser_id: getBrowserId() },
  });
  if (error || typeof data?.blocked !== 'boolean') throw new Error('Pemeriksaan akses belum tersedia. Silakan coba lagi.');
  if (data.blocked) {
    window.dispatchEvent(new CustomEvent('viewer-security-blocked', { detail: true }));
    return false;
  }
  return true;
}