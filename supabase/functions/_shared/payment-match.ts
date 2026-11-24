// Only invoice-based gateways can be selected; legacy orders remain manual.
export type Provider = 'pakasir' | 'wijayapay';
export const PROVIDERS: Provider[] = ['pakasir', 'wijayapay'];

export function orderProviders(primary: string, backup: string): Provider[] {
  const out: Provider[] = [];
  for (const p of [primary, backup]) if ((PROVIDERS as string[]).includes(p) && !out.includes(p as Provider)) out.push(p as Provider);
  if (!out.length) out.push('pakasir');
  return out;
}

