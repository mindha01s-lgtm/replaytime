// Logika murni pemilihan jalur & pencocokan pembayaran (diuji di src/lib/__tests__).
export type Provider = 'pakasir' | 'gobiz' | 'paynotif';
export const PROVIDERS: Provider[] = ['pakasir', 'gobiz', 'paynotif'];

export function orderProviders(primary: string, backup: string): Provider[] {
  const out: Provider[] = [];
  for (const p of [primary, backup]) if ((PROVIDERS as string[]).includes(p) && !out.includes(p as Provider)) out.push(p as Provider);
  if (!out.length) out.push('pakasir');
  return out;
}

export function matchGobiz(tx: any[], uniqueAmount: number, sinceIso: string, used: Set<string>) {
  const since = new Date(sinceIso).getTime() - 60_000;
  return tx.find((t) => Math.floor(Number(t.amount)) === uniqueAmount
    && String(t.status || '').toLowerCase() === 'success'
    && new Date(t.time).getTime() >= since
    && !used.has(String(t.transactionId || t.order_id || t.id || '')));
}

export function matchPaynotif(list: any[], uniqueAmount: number, sinceIso: string) {
  const since = new Date(sinceIso).getTime() - 60_000;
  return list.find((n) => Number(n.amount) === uniqueAmount && new Date(n.created_at).getTime() >= since);
}
