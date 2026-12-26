import { useEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

const key = ['updates'] as const;
const notificationId = 'application-update';

const query = {
    queryKey: key,
    queryFn: () => window.api.updates.get(),
    staleTime: Infinity,
};

export function useUpdates() {
    return useQuery({ ...query, enabled: false });
}

export function runUpdateAction(action: () => Promise<void>) {
    void action().catch(() => toast.error('Update request failed.'));
}

export function UpdateSync() {
    const client = useQueryClient();
    const { data } = useUpdates();
    const notified = useRef<string | undefined>(undefined);

    useEffect(() => {
        const unsubscribe = window.api.updates.subscribe((state) => {
            // A late reply to the initial request must not overwrite a newer event.
            void client.cancelQueries({ queryKey: key }, { revert: false });
            client.setQueryData(key, state);
        });

        void client
            .fetchQuery({ ...query, staleTime: 0 })
            .catch(() => undefined);

        return unsubscribe;
    }, [client]);

    useEffect(() => {
        if (data?.status !== 'available' && data?.status !== 'ready') {
            toast.dismiss(notificationId);
            return;
        }

        const notification = `${data.status}:${data.version ?? ''}`;

        if (notified.current === notification) {
            return;
        }

        notified.current = notification;

        const ready = data.status === 'ready';

        toast.info(
            ready
                ? 'Update ready to install'
                : `Version ${data.version ?? ''} is available`,
            {
                id: notificationId,
                duration: Infinity,
                action: {
                    label: ready ? 'Restart and install' : 'Download',
                    onClick: () =>
                        runUpdateAction(
                            ready
                                ? window.api.updates.install
                                : window.api.updates.download
                        ),
                },
            }
        );
    }, [data]);

    return null;
}
