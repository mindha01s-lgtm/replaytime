import { describe, it, expect, vi } from 'vitest';
import { purchasePhoneError } from '../../supabase/functions/_shared/purchase-phone';

const req = new Request('https://example.test', { headers: { Authorization: 'Bearer a.b.c' } });
const db = (reason: string | null) => ({ auth: { getUser: async () => ({ data: { user: { id: 'buyer' } } }) }, rpc: vi.fn(async () => ({ data: reason, error: null })) });
describe('purchase phone policy', () => {
  it('rejects the reserved admin number', async () => {
    expect(await purchasePhoneError(db('admin_phone_reserved'), req, '62859106545522')).toBe('admin_phone_reserved');
  });
  it('requires the signed-in buyer phone for coin purchases', async () => {
    const server = db('phone_mismatch');
    expect(await purchasePhoneError(server, req, '081234567890', true)).toBe('phone_mismatch');
    expect(server.rpc).toHaveBeenCalledWith('service_purchase_error', { _user_id: 'buyer', _phone: '081234567890', _require_own: true });
  });
  it('requires a completed account phone before coin spending', async () => {
    expect(await purchasePhoneError(db('profile_phone_required'), req, '', true)).toBe('profile_phone_required');
  });
  it('permits the own non-admin phone when the server accepts it', async () => {
    expect(await purchasePhoneError(db(null), req, '081234567890', true)).toBeNull();
  });
});