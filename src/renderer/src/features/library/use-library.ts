import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type {
    LibraryChange,
    LibrarySnapshot,
} from '../../../../shared/library';

const key = ['library'] as const;

function applyChange(snapshot: LibrarySnapshot, change: LibraryChange) {
    return change.revision > snapshot.revision
        ? { ...snapshot, ...change }
        : snapshot;
}

export function LibrarySync() {
    const client = useQueryClient();

    useEffect(() => {
        // Subscribe before requesting the initial snapshot so startup events are not lost.
        let pending: LibraryChange[] = [];
        let loading = true;

        const unsubscribe = window.api.library.subscribe((change) => {
            if (loading) {
                pending.push(change);
            }

            client.setQueryData<LibrarySnapshot>(
                key,
                (current) => current && applyChange(current, change)
            );
        });

        void client
            .fetchQuery({
                queryKey: key,
                queryFn: async () => {
                    const snapshot = await window.api.library.get();
                    return pending.reduce(applyChange, snapshot);
                },
                staleTime: 0,
            })
            .catch(() => undefined)
            .finally(() => {
                // Also apply any events delivered between the reply and query completion.
                client.setQueryData<LibrarySnapshot>(
                    key,
                    (current) => current && pending.reduce(applyChange, current)
                );
                pending = [];
                loading = false;
            });

        return unsubscribe;
    }, [client]);

    return null;
}

export function useLibrary() {
    const client = useQueryClient();

    return useQuery({
        queryKey: key,
        queryFn: async () => {
            const snapshot = await window.api.library.get();
            const current = client.getQueryData<LibrarySnapshot>(key);
            return current && current.revision > snapshot.revision
                ? current
                : snapshot;
        },
        enabled: false,
        staleTime: Infinity,
    });
}
