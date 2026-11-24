// Server-only: the connector injects the provider's key; never put it in URLs.
export function paynotifConfigured(env: (name: string) => string | undefined): boolean {
  return Boolean(env('LOVABLE_API_KEY') && env('UDC_PAYNOTIF_API_KEY'));
}

export async function paynotifRequest(
  env: (name: string) => string | undefined,
  amount?: number,
  send: typeof fetch = fetch,
): Promise<Response> {
  const gatewayKey = env('LOVABLE_API_KEY');
  const connectionKey = env('UDC_PAYNOTIF_API_KEY');
  if (!gatewayKey || !connectionKey) throw new Error('paynotif_not_configured');
  if (amount !== undefined && (!Number.isSafeInteger(amount) || amount <= 0)) {
    throw new Error('paynotif_invalid_amount');
  }
  const path = amount === undefined ? '/api/pending' : `/api/pending/${amount}`;
  return send(`https://connector-gateway.lovable.dev/udc_paynotif${path}`, {
    method: amount === undefined ? 'GET' : 'DELETE',
    headers: { Authorization: `Bearer ${gatewayKey}`, 'X-Connection-Api-Key': connectionKey },
    signal: AbortSignal.timeout(8000),
  });
}