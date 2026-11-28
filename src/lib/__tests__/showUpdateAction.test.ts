import { describe, expect, it } from 'vitest';
import { isShowSaveAction } from '../../../supabase/functions/_shared/show-update-action';

describe('shared website show saves', () => {
  it('accepts Website B live/replay save action', () => {
    expect(isShowSaveAction('update_active_show')).toBe(true);
  });
  it('keeps Website A saves supported', () => {
    expect(isShowSaveAction('upsert_active_show')).toBe(true);
  });
  it('does not treat deletion or unrelated actions as saves', () => {
    expect(isShowSaveAction('delete_active_show')).toBe(false);
    expect(isShowSaveAction('set_config')).toBe(false);
  });
});