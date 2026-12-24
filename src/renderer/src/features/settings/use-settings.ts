import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { Settings } from '../../../../shared/settings';

export const settingsKey = ['settings'] as const;

export function useSettings() {
    return useQuery({
        queryKey: settingsKey,
        queryFn: () => window.api.settings.get(),
        staleTime: Infinity,
    });
}

export function useSaveSettings() {
    const client = useQueryClient();

    return useMutation({
        mutationFn: (settings: Settings) => window.api.settings.save(settings),
        onSuccess: (settings) => client.setQueryData(settingsKey, settings),
    });
}
