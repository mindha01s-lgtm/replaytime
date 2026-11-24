import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { paynotifConfigured, paynotifRequest } from '../../../supabase/functions/_shared/paynotif-client';

const credentials: Record<string, string> = { LOVABLE_API_KEY: 'test-gateway', UDC_PAYNOTIF_API_KEY: 'test-connection' };
const env = (name: string) => credentials[name];

describe('PayNotif connector', () => {
  // jsdom lacks the server runtime's AbortSignal.timeout implementation.
  beforeAll(() => vi.stubGlobal('AbortSignal', { timeout: () => new AbortController().signal }));
  afterAll(() => vi.unstubAllGlobals());
  it('reads pending notifications through the linked connector without URL credentials', async () => {
    const send = vi.fn<typeof fetch>().mockResolvedValue(new Response('{}'));
    await paynotifRequest(env, undefined, send);
    expect(send).toHaveBeenCalledWith('https://connector-gateway.lovable.dev/udc_paynotif/api/pending', expect.objectContaining({
      method: 'GET', headers: { Authorization: 'Bearer test-gateway', 'X-Connection-Api-Key': 'test-connection' },
    }));
  });
  it('deletes only the matched amount through the same connector', async () => {
    const send = vi.fn<typeof fetch>().mockResolvedValue(new Response('{}'));
    await paynotifRequest(env, 15204, send);
    expect(send).toHaveBeenCalledWith('https://connector-gateway.lovable.dev/udc_paynotif/api/pending/15204', expect.objectContaining({ method: 'DELETE' }));
  });
  it('never contacts a provider when credentials are missing', async () => {
    const send = vi.fn<typeof fetch>();
    expect(paynotifConfigured(() => undefined)).toBe(false);
    await expect(paynotifRequest(() => undefined, undefined, send)).rejects.toThrow('paynotif_not_configured');
    expect(send).not.toHaveBeenCalled();
  });
  it('rejects invalid deletion amounts', async () => {
    const send = vi.fn<typeof fetch>();
    await expect(paynotifRequest(env, -1, send)).rejects.toThrow('paynotif_invalid_amount');
    expect(send).not.toHaveBeenCalled();
  });
});