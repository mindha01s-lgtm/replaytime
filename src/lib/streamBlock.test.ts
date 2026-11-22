import { describe, it, expect, vi } from 'vitest';
import { streamBlocked } from '../../supabase/functions/_shared/stream-block';

describe('previously issued streaming grants', () => {
  it('denies an existing grant when its owner or device is blocked by the server', async () => {
    const db = { rpc: vi.fn(async () => ({ data: true, error: null })) };
    expect(await streamBlocked(db, { bid: 'blocked-device', tid: 'token-id' })).toBe(true);
    expect(db.rpc).toHaveBeenCalledWith('service_stream_blocked', { _browser: 'blocked-device', _token_id: 'token-id' });
  });
  it('preserves an ordinary viewer grant', async () => {
    expect(await streamBlocked({ rpc: async () => ({ data: false, error: null }) }, { bid: 'normal-device' })).toBe(false);
  });
  it('does not release stream credentials when verification fails', async () => {
    await expect(streamBlocked({ rpc: async () => ({ data: null, error: new Error('unavailable') }) }, {})).rejects.toThrow('unavailable');
  });
});