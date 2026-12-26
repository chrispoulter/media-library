// @vitest-environment jsdom
import { StrictMode } from 'react';
import {
    act,
    cleanup,
    fireEvent,
    render,
    screen,
} from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type {
    LibraryChange,
    LibrarySnapshot,
} from '../../../../shared/library';
import { LibraryProvider, useLibrary } from './library-provider';

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

function View() {
    const { snapshot, error, retry } = useLibrary();

    if (error) {
        return <button onClick={retry}>Retry library</button>;
    }

    return (
        <p>
            {snapshot?.items.length ?? 0} titles:{' '}
            {snapshot?.metadataStatus ?? ''}
        </p>
    );
}

it('merges progress patches without dropping the titles or overwriting a newer state with the initial response', async () => {
    let listener: ((change: LibraryChange) => void) | undefined;
    let resolve!: (snapshot: LibrarySnapshot) => void;
    const get = vi.fn(
        () =>
            new Promise<LibrarySnapshot>((done) => {
                resolve = done;
            })
    );

    vi.stubGlobal('api', {
        library: {
            get,
            subscribe: (callback: (change: LibraryChange) => void) => {
                listener = callback;
                return () => {
                    listener = undefined;
                };
            },
        },
    });
    render(
        <LibraryProvider>
            <View />
        </LibraryProvider>
    );

    act(() =>
        listener?.({ revision: 2, metadataStatus: 'Downloading metadata' })
    );
    await act(async () =>
        resolve({
            revision: 1,
            items: [
                {
                    id: 'movie',
                    name: 'Movie',
                    filePath: 'Movie.mp4',
                    addedAt: 0,
                    kind: 'movie',
                },
            ],
            scanning: false,
            warnings: [],
            metadataStatus: 'Starting',
        })
    );
    await screen.findByText('1 titles: Downloading metadata');
    act(() => listener?.({ revision: 3, metadataStatus: 'Complete' }));
    await screen.findByText('1 titles: Complete');
    act(() => listener?.({ revision: 2, metadataStatus: 'Old progress' }));
    expect(screen.getByText('1 titles: Complete')).toBeTruthy();
});

function emptySnapshot(
    revision: number,
    metadataStatus: string
): LibrarySnapshot {
    return {
        revision,
        items: [],
        scanning: false,
        warnings: [],
        metadataStatus,
    };
}

it('retries an initial failure and merges patches received during the retry', async () => {
    let listener: ((change: LibraryChange) => void) | undefined;
    let resolve!: (snapshot: LibrarySnapshot) => void;
    const get = vi
        .fn<() => Promise<LibrarySnapshot>>()
        .mockRejectedValueOnce(new Error('IPC unavailable'))
        .mockImplementationOnce(
            () =>
                new Promise((done) => {
                    resolve = done;
                })
        );
    const unsubscribe = vi.fn(() => {
        listener = undefined;
    });

    vi.stubGlobal('api', {
        library: {
            get,
            subscribe: (callback: (change: LibraryChange) => void) => {
                listener = callback;
                return unsubscribe;
            },
        },
    });

    render(
        <LibraryProvider>
            <View />
        </LibraryProvider>
    );
    fireEvent.click(
        await screen.findByRole('button', { name: 'Retry library' })
    );
    expect(unsubscribe).toHaveBeenCalledOnce();

    act(() => listener?.({ revision: 4, metadataStatus: 'Retry progress' }));
    await act(async () => resolve(emptySnapshot(3, 'Retry snapshot')));
    expect(await screen.findByText('0 titles: Retry progress')).toBeTruthy();
    expect(get).toHaveBeenCalledTimes(2);
});

it('ignores the reply from a subscription discarded by StrictMode', async () => {
    let resolveOld!: (snapshot: LibrarySnapshot) => void;
    const get = vi
        .fn<() => Promise<LibrarySnapshot>>()
        .mockImplementationOnce(
            () =>
                new Promise((done) => {
                    resolveOld = done;
                })
        )
        .mockResolvedValueOnce(emptySnapshot(2, 'Current'));
    const unsubscribe = vi.fn();
    const subscribe = vi.fn(() => unsubscribe);

    vi.stubGlobal('api', { library: { get, subscribe } });

    const result = render(
        <StrictMode>
            <LibraryProvider>
                <View />
            </LibraryProvider>
        </StrictMode>
    );
    await screen.findByText('0 titles: Current');
    await act(async () => resolveOld(emptySnapshot(1, 'Old')));

    expect(screen.getByText('0 titles: Current')).toBeTruthy();
    expect(subscribe).toHaveBeenCalledTimes(2);
    result.unmount();
    expect(unsubscribe).toHaveBeenCalledTimes(2);
});
