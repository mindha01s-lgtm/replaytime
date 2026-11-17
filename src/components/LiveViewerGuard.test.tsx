import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import LiveViewerGuard from './LiveViewerGuard';

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke } } }));
vi.mock('@/components/MaintenanceGate', () => ({ MaintenanceScreen: () => <div>Blocked</div> }));

afterEach(() => { cleanup(); vi.useRealTimers(); vi.clearAllMocks(); });

describe('live entry acknowledgement', () => {
  it('does not open ordinary playback after three seconds or a longer wait without a click', async () => {
    invoke.mockImplementation(async (_name, options) => ({ data: options.body.action === 'status' ? { count: 0, blocked: false } : { request: null } }));
    const ready = vi.fn();
    render(<LiveViewerGuard grant="viewer-grant" onReady={ready}><video data-testid="playback" /></LiveViewerGuard>);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Saya mengerti' })).toBeEnabled());
    vi.useFakeTimers();
    await act(async () => { vi.advanceTimersByTime(3000); });
    expect(screen.queryByTestId('playback')).not.toBeInTheDocument();
    await act(async () => { vi.advanceTimersByTime(60000); });
    expect(screen.queryByTestId('playback')).not.toBeInTheDocument();
    expect(ready).not.toHaveBeenCalledWith(true);
    fireEvent.click(screen.getByRole('button', { name: 'Saya mengerti' }));
    expect(screen.getByTestId('playback')).toBeInTheDocument();
    expect(ready).toHaveBeenLastCalledWith(true);
  });
});