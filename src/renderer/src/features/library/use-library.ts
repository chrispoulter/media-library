import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';

const key = ['library'] as const;

export function LibrarySync() {
    const client = useQueryClient();

    useEffect(
        () =>
            window.api.library.subscribe((state) => {
                client.setQueryData(key, state);
            }),
        [client]
    );

    return null;
}

export function useLibrary() {
    return useQuery({
        queryKey: key,
        queryFn: () => window.api.library.get(),
        staleTime: Infinity,
    });
}
