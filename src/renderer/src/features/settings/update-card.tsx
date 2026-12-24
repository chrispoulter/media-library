import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '../../components/ui/button';

const key = ['updates'] as const;

export function UpdateCard() {
    const client = useQueryClient();

    const { data, isError } = useQuery({
        queryKey: key,
        queryFn: () => window.api.updates.get(),
        staleTime: Infinity,
    });

    useEffect(
        () =>
            window.api.updates.subscribe((state) =>
                client.setQueryData(key, state)
            ),
        [client]
    );

    const status = data?.status ?? 'idle';

    const descriptions = {
        disabled: 'Updates are disabled in development.',
        idle: 'Check whether a new version is available.',
        checking: 'Checking for updates…',
        available: `Version ${data?.version ?? ''} is available.`,
        current: 'You are up to date.',
        downloading: `Downloading… ${Math.round(data?.progress ?? 0)}%`,
        ready: 'Update ready. Restart to install.',
        error: data?.message ?? 'Update check failed.',
    };

    const run = (action: () => Promise<void>) =>
        void action().catch(() => toast.error('Update request failed.'));

    return (
        <section className="rounded-xl border border-border bg-card p-5">
            <h2 className="font-semibold">Application updates</h2>
            <p className="mt-1 text-sm text-muted-foreground" role="status">
                {isError
                    ? 'Could not read update status.'
                    : descriptions[status]}
            </p>
            {status === 'downloading' && (
                <progress
                    className="mt-3 w-full"
                    value={data?.progress ?? 0}
                    max={100}
                />
            )}
            {status !== 'disabled' && (
                <div className="mt-4">
                    {status === 'available' ? (
                        <Button
                            onClick={() => run(window.api.updates.download)}
                        >
                            Download update
                        </Button>
                    ) : status === 'ready' ? (
                        <Button onClick={() => run(window.api.updates.install)}>
                            Restart and install
                        </Button>
                    ) : (
                        <Button
                            variant="outline"
                            disabled={
                                !data ||
                                status === 'checking' ||
                                status === 'downloading'
                            }
                            onClick={() => run(window.api.updates.check)}
                        >
                            Check for updates
                        </Button>
                    )}
                </div>
            )}
        </section>
    );
}
