import { describe, it, expect } from 'vitest';
import { viewerBlocked } from '../../supabase/functions/_shared/viewer-security';

// Rows: blocked viewer_security entries; tokens: max_devices per token id.
function fakeDb(rows: Record<string, unknown>[], tokens: Record<string, number> = {}) {
  return {
    from(table: string) {
      const filters: [string, unknown][] = []; let notNull = '';
      const q: any = {
        select: () => q,
        eq: (c: string, v: unknown) => { filters.push([c, v]); return q; },
        not: (c: string) => { notNull = c; return q; },
        maybeSingle: async () => {
          const id = filters.find(f => f[0] === 'id')?.[1] as string;
          return { data: table === 'active_show_tokens' && id in tokens ? { max_devices: tokens[id] } : null };
        },
        limit: async () => ({ data: rows.filter(r => filters.every(([c, v]) => r[c] === v) && (!notNull || r[notNull] != null)), error: null }),
      };
      return q;
    },
  };
}

describe('viewerBlocked', () => {
  it('auto-blocked device (3 strikes) does not block the same account on another device', async () => {
    const db = fakeDb([{ browser_id: 'devA', user_id: 'u1', blocked: true, blocked_by: null }]);
    expect(await viewerBlocked(db, 'devB', 'u1', null)).toBe(false);
    expect(await viewerBlocked(db, 'devA', 'u1', null)).toBe(true);
  });
  it('admin manual block covers the account on other devices', async () => {
    const db = fakeDb([{ browser_id: 'devA', user_id: 'u1', blocked: true, blocked_by: 'admin' }]);
    expect(await viewerBlocked(db, 'devB', 'u1', null)).toBe(true);
  });
  it('shared token (more than 1 device) never blocks other viewers', async () => {
    const db = fakeDb([{ browser_id: 'devA', token_id: 't1', blocked: true, blocked_by: 'admin' }], { t1: 3 });
    expect(await viewerBlocked(db, 'devB', null, 't1')).toBe(false);
  });
  it('ordinary viewer with no records is not blocked', async () => {
    expect(await viewerBlocked(fakeDb([]), 'devC', 'u2', 't2')).toBe(false);
  });
});
