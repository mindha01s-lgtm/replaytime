import { describe, it, expect, vi, beforeEach } from 'vitest';
const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke } } }));
import { deleteActiveShow } from '../activeShows';

describe('show deletion confirmation', () => {
  beforeEach(() => { invoke.mockReset(); invoke.mockResolvedValue({ data: { ok: true }, error: null }); });
  it('does not delete a show before the admin confirms', async () => {
    await expect(deleteActiveShow('show-22-november')).rejects.toThrow('Konfirmasi');
    expect(invoke).not.toHaveBeenCalled();
  });
  it('confirmation deletes only the selected show', async () => {
    await deleteActiveShow('show-22-november', true);
    expect(invoke).toHaveBeenCalledExactlyOnceWith('manage-live', {
      body: { action: 'delete_active_show', id: 'show-22-november', confirmed_show_id: 'show-22-november' },
    });
  });
});