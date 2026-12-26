// @vitest-environment jsdom
import {
    act,
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'sonner';
import type { UpdateState } from '../../../../shared/contracts';
import { UpdateCard } from './update-card';
import { UpdateProvider } from './update-provider';

vi.mock('sonner', () => ({
    toast: { info: vi.fn(), dismiss: vi.fn(), error: vi.fn() },
}));

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
});

function setup(initial: Promise<UpdateState>) {
    let listener: ((state: UpdateState) => void) | undefined;
    const unsubscribe = vi.fn(() => {
        listener = undefined;
    });
    const updates = {
        get: vi.fn(() => initial),
        subscribe: vi.fn((callback: (state: UpdateState) => void) => {
            listener = callback;
            return unsubscribe;
        }),
        check: vi.fn(async () => undefined),
        download: vi.fn(async () => undefined),
        install: vi.fn(async () => undefined),
    };

    vi.stubGlobal('api', { updates });

    const view = (settings: boolean) => (
        <UpdateProvider>{settings && <UpdateCard />}</UpdateProvider>
    );

    return {
        view,
        updates,
        unsubscribe,
        publish: (state: UpdateState) => act(() => listener?.(state)),
    };
}

describe('application update state', () => {
    it('keeps listening while Settings is unmounted and offers installation on return', async () => {
        const { view, publish, updates, unsubscribe } = setup(
            Promise.resolve({
                status: 'downloading',
                version: '2.0.0',
                progress: 40,
            })
        );
        const result = render(view(true));
        await screen.findByText('Downloading… 40%');

        result.rerender(view(false));
        expect(unsubscribe).not.toHaveBeenCalled();
        publish({ status: 'ready', version: '2.0.0' });

        await waitFor(() =>
            expect(toast.info).toHaveBeenCalledWith(
                'Update ready to install',
                expect.objectContaining({
                    action: expect.objectContaining({
                        label: 'Restart and install',
                    }),
                })
            )
        );

        result.rerender(view(true));
        await screen.findByRole('button', { name: 'Restart and install' });
        expect(updates.subscribe).toHaveBeenCalledTimes(1);
        result.unmount();
        expect(unsubscribe).toHaveBeenCalledOnce();
    });

    it('allows retrying when the initial update status request fails', async () => {
        const { view, updates } = setup(Promise.resolve({ status: 'idle' }));
        updates.get.mockRejectedValueOnce(new Error('IPC unavailable'));

        render(view(true));

        const retry = await screen.findByRole('button', { name: 'Retry' });
        expect(screen.getByText('Could not read update status.')).toBeTruthy();
        fireEvent.click(retry);

        const check = await screen.findByRole('button', {
            name: 'Check for updates',
        });
        expect((check as HTMLButtonElement).disabled).toBe(false);
        expect(updates.get).toHaveBeenCalledTimes(2);
    });

    it('keeps a live update when the initial request fails later', async () => {
        let reject!: (error: Error) => void;
        const { view, publish } = setup(
            new Promise((_, fail) => {
                reject = fail;
            })
        );
        render(view(true));

        publish({ status: 'ready', version: '2.0.0' });
        await act(async () => reject(new Error('IPC unavailable')));

        expect(
            await screen.findByRole('button', { name: 'Restart and install' })
        ).toBeTruthy();
        expect(screen.queryByText('Could not read update status.')).toBeNull();
    });

    it('does not overwrite an update event with an older initial response', async () => {
        let resolve!: (state: UpdateState) => void;
        const { view, publish, updates } = setup(
            new Promise((done) => {
                resolve = done;
            })
        );
        render(view(true));
        await waitFor(() => expect(updates.get).toHaveBeenCalledOnce());
        publish({ status: 'available', version: '2.0.0' });
        await act(async () => resolve({ status: 'idle' }));
        await screen.findByRole('button', { name: 'Download update' });
        expect(toast.info).toHaveBeenCalledTimes(1);
    });
});
