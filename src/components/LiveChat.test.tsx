import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import LiveChat from './LiveChat';

const state = vi.hoisted(() => ({ admin: false, moderator: false, user: 'viewer', authChange: null as null | ((event: string, session: { user: { id: string } } | null) => void) }));
vi.mock('@/lib/resellerMonitor', () => ({ resellerMonitorCreds: () => null }));
vi.mock('@/components/admin/ViewerSecurityAdmin', () => ({ default: () => <div data-testid="private-security" /> }));
vi.mock('@/integrations/supabase/client', () => {
  const query: Record<string, unknown> = {};
  for (const key of ['select', 'eq', 'is', 'order', 'limit']) query[key] = () => query;
  query.maybeSingle = async () => ({ data: null });
  query.then = (resolve: (value: unknown) => void) => Promise.resolve({ data: [] }).then(resolve);
  const channel = { on: () => channel, subscribe: () => channel };
  return { supabase: {
    auth: {
      getSession: async () => ({ data: { session: { user: { id: state.user } } } }),
      onAuthStateChange: (callback: typeof state.authChange) => { state.authChange = callback; return { data: { subscription: { unsubscribe: vi.fn() } } }; },
    },
    rpc: async (_name: string, args: { _role: string }) => ({ data: args._role === 'admin' ? state.admin : state.moderator }),
    from: () => query, channel: () => channel, removeChannel: vi.fn(),
  } };
});
afterEach(() => { cleanup(); state.admin = false; state.moderator = false; state.authChange = null; });
describe('private live security menu', () => {
  it('ordinary viewers receive chat without access to violation lists', async () => {
    render(<LiveChat />);
    await act(async () => {});
    expect(screen.getByText('Live Chat')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Pelanggaran' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('private-security')).not.toBeInTheDocument();
  });
  it('moderators do not receive the admin violation menu', async () => {
    state.moderator = true;
    render(<LiveChat />);
    await act(async () => {});
    expect(screen.queryByRole('button', { name: 'Pelanggaran' })).not.toBeInTheDocument();
  });
  it('verified admins can open the list and lose access immediately on sign-out', async () => {
    state.admin = true;
    render(<LiveChat />);
    fireEvent.click(await screen.findByRole('button', { name: 'Pelanggaran' }));
    expect(screen.getByTestId('private-security')).toBeInTheDocument();
    await act(async () => { state.authChange?.('SIGNED_OUT', null); });
    await waitFor(() => expect(screen.queryByTestId('private-security')).not.toBeInTheDocument());
    expect(screen.queryByRole('button', { name: 'Pelanggaran' })).not.toBeInTheDocument();
  });
});