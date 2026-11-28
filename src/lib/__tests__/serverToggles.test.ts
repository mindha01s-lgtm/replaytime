import { describe, it, expect } from 'vitest';
import { applyServerToggles } from '../../../supabase/functions/_shared/server-toggles';
import { canAutoReload, AUTO_RELOAD_WINDOW_MS } from '../autoReload';

describe('saklar Server 2/3', () => {
  const body = { show_id: 'x', server2_url: 'https://a/m.m3u8', server3_url: 'https://b/m.m3u8' };
  it('Server 2 dimatikan admin tidak dikirim', () => {
    expect(applyServerToggles(body, { server2_enabled: false, server3_enabled: true }).server2_url).toBe('');
  });
  it('Server 3 dimatikan admin tidak dikirim', () => {
    expect(applyServerToggles(body, { server2_enabled: true, server3_enabled: false }).server3_url).toBe('');
  });
  it('bawaan tetap tampil', () => {
    expect(applyServerToggles(body, null)).toEqual(body);
  });
});

describe('muat ulang otomatis dibatasi', () => {
  it('menolak reload kedua dalam 10 menit', () => {
    const now = 1_000_000_000;
    expect(canAutoReload(now, now - 60_000)).toBe(false);
    expect(canAutoReload(now, now - AUTO_RELOAD_WINDOW_MS - 1)).toBe(true);
    expect(canAutoReload(now, null)).toBe(true);
  });
});
