import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import ViewerSecurityAdmin from './ViewerSecurityAdmin';
const mocks = vi.hoisted(() => ({ rpc: vi.fn(), eq: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => {
  const q = { select: () => q, is: () => q, order: () => q, limit: () => q, eq: mocks.eq, then: (resolve: (v: unknown) => void) => Promise.resolve({ data: [] }).then(resolve) };
  mocks.eq.mockImplementation(() => q);
  return { supabase: { from: () => q, rpc: mocks.rpc } };
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });
it('includes requests from other shows by default, and filters only on explicit selection', async () => {
  mocks.rpc.mockResolvedValue({ data: [] });
  render(<ViewerSecurityAdmin showId="monitor-show" />);
  await act(async () => {});
  expect(mocks.eq).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Permintaan Izin' }));
  await waitFor(() => expect(mocks.rpc).toHaveBeenCalledWith('admin_list_capture_requests', { _show: null }));
  fireEvent.change(screen.getByRole('combobox', { name: 'Cakupan catatan live' }), { target: { value: 'current' } });
  await waitFor(() => expect(mocks.rpc).toHaveBeenCalledWith('admin_list_capture_requests', { _show: 'monitor-show' }));
});