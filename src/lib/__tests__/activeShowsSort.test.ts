import { describe, it, expect, vi } from 'vitest';
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
import { sortActiveShows } from '../activeShows';
const s = (title: string, sort_order: number, show_date: string) => ({ title, sort_order, show_date, show_time: '19:00:00' }) as any;
describe('sortActiveShows', () => {
  it('urutan admin 1 tampil paling atas walau tanggalnya paling akhir', () => {
    const r = sortActiveShows([s('A', 0, '2026-11-18'), s('Anniv', 1, '2026-12-19'), s('B', 0, '2026-11-19')]);
    expect(r.map(x => x.title)).toEqual(['Anniv', 'A', 'B']);
  });
});
