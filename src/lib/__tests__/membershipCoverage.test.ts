import { describe, it, expect } from 'vitest';
import { isShowWithinMembership } from '../membershipCoverage';

const start = '2026-11-01T05:00:00Z';
const end = '2026-11-30T16:59:59Z'; // 30 Nov 23:59:59 WIB

describe('isShowWithinMembership', () => {
  it('show di dalam masa tercakup', () => {
    expect(isShowWithinMembership('2026-11-15', '19:00:00', start, end)).toBe(true);
  });
  it('show bulan berikutnya tidak tercakup', () => {
    expect(isShowWithinMembership('2026-12-01', '19:00:00', start, end)).toBe(false);
  });
  it('show sebelum tanggal mulai tidak tercakup', () => {
    expect(isShowWithinMembership('2026-10-31', '19:00:00', start, end)).toBe(false);
  });
  it('show pagi hari pada tanggal mulai tercakup (WIB)', () => {
    expect(isShowWithinMembership('2026-11-01', '08:00:00', start, end)).toBe(true);
  });
  it('tanpa tanggal membership tidak tercakup', () => {
    expect(isShowWithinMembership('2026-11-15', '19:00:00', null, end)).toBe(false);
  });
});
