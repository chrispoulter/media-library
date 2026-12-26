// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';
import type {
    LibraryChange,
    LibrarySnapshot,
} from '../../../../shared/library';
import { LibrarySync, useLibrary } from './use-library';

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

function View() {
    const { data } = useLibrary();

    return (
        <p>
            {data?.items.length ?? 0} titles: {data?.metadataStatus ?? ''}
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
    const client = new QueryClient();
    render(
        <QueryClientProvider client={client}>
            <LibrarySync />
            <View />
        </QueryClientProvider>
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
