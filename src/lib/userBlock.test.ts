import { describe, it, expect, vi } from 'vitest';
import { isRequestBlocked, normPhone } from '../../supabase/functions/_shared/user-block';

function db(blocked: (args: Record<string, string>) => boolean, user: { id: string; email: string } | null = null) {
  return {
    auth: { getUser: vi.fn(async () => ({ data: { user } })) },
    rpc: vi.fn(async (_name: string, args: Record<string, string>) => ({ data: blocked(args), error: null })),
  };
}
const request = (signedIn = false) => new Request('https://example.test', { headers: signedIn ? { Authorization: 'Bearer a.b.c' } : {} });

describe('admin buyer block enforcement', () => {
  it('rejects a blocked phone for guest purchases in local and international formats', async () => {
    const server = db(args => args._phone === '6281234567890');
    for (const phone of ['081234567890', '+62 812-3456-7890', '81234567890']) {
      expect(await isRequestBlocked(server, request(), { phone })).toBe(true);
    }
  });
  it('rejects the blocked authenticated account even when a different purchase phone is submitted', async () => {
    const server = db(args => args._user_id === 'blocked-user', { id: 'blocked-user', email: 'buyer@example.test' });
    expect(await isRequestBlocked(server, request(true), { phone: '081111111111' })).toBe(true);
  });
  it('rejects an admin-blocked browser without a live grant or login', async () => {
    expect(await isRequestBlocked(db(args => args._browser === 'blocked-device'), request(), { browser: 'blocked-device' })).toBe(true);
  });
  it('keeps ordinary buyers and guests accessible', async () => {
    expect(await isRequestBlocked(db(() => false), request(), { browser: 'normal-device', phone: '081234567890' })).toBe(false);
  });
  it('restores access after the server removes the block', async () => {
    let blocked = true;
    const server = db(() => blocked);
    expect(await isRequestBlocked(server, request(), { phone: '081234567890' })).toBe(true);
    blocked = false;
    expect(await isRequestBlocked(server, request(), { phone: '081234567890' })).toBe(false);
  });
  it('does not permit a transaction when block lookup fails', async () => {
    const server = db(() => false);
    server.rpc.mockResolvedValueOnce({ data: false, error: new Error('unavailable') } as never);
    await expect(isRequestBlocked(server, request(), { phone: '081234567890' })).rejects.toThrow('unavailable');
  });
  it('normalizes the buyer number consistently', () => {
    expect(normPhone('+62 812-3456-7890')).toBe('6281234567890');
    expect(normPhone('081234567890')).toBe('6281234567890');
  });
});