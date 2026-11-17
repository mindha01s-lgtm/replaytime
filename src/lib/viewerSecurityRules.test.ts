import { describe, it, expect } from 'vitest';
import { MAX_VIEWER_STRIKES, shortcutViolation } from './viewerSecurityRules';
import { viewerBlocked } from '../../supabase/functions/_shared/viewer-security';
const key = (key: string, options = {}) => ({ key, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, repeat: false, ...options });
describe('live viewer security', () => {
  it('allows exactly three strikes', () => expect(MAX_VIEWER_STRIKES).toBe(3));
  it('ignores normal playback keys and repeated keys', () => {
    for (const k of [' ', 'ArrowLeft', 'ArrowRight', 'f', 'Escape', 'Tab']) expect(shortcutViolation(key(k))).toBeNull();
    expect(shortcutViolation(key('F12', { repeat: true }))).toBeNull();
  });
  it('only detects explicit inspect and screenshot shortcuts', () => {
    expect(shortcutViolation(key('F12'))).toBe('inspect_shortcut');
    expect(shortcutViolation(key('PrintScreen'))).toBe('screenshot_shortcut');
    expect(shortcutViolation(key('i', { ctrlKey: true, shiftKey: true }))).toBe('inspect_shortcut');
    expect(shortcutViolation(key('3', { metaKey: true, shiftKey: true }))).toBe('screenshot_shortcut');
    expect(shortcutViolation(key('i'))).toBeNull();
  });
  it('does not block other viewers sharing a multi-device token', async () => {
    const db = { from: (table: string) => {
      const query = { select: () => query, eq: () => query,
        maybeSingle: async () => ({ data: table === 'active_show_tokens' ? { max_devices: 100 } : null }),
        limit: async () => ({ data: [{ browser_id: 'another-viewer' }] }) };
      return query;
    } };
    expect(await viewerBlocked(db, '', null, 'shared-token')).toBe(false);
  });
});