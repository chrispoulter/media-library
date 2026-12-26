import type { ReactNode } from 'react';
import { Button } from '../../components/ui/button';
import { runUpdateAction, useUpdates } from './use-updates';

export function UpdateCard() {
    const { data, isError, isFetching, refetch } = useUpdates();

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

    let action: ReactNode = null;

    if (isError && !data) {
        action = (
            <Button
                variant="outline"
                disabled={isFetching}
                onClick={() => void refetch()}
            >
                Retry
            </Button>
        );
    } else if (status === 'available') {
        action = (
            <Button
                onClick={() => runUpdateAction(window.api.updates.download)}
            >
                Download update
            </Button>
        );
    } else if (status === 'ready') {
        action = (
            <Button onClick={() => runUpdateAction(window.api.updates.install)}>
                Restart and install
            </Button>
        );
    } else if (status !== 'disabled') {
        action = (
            <Button
                variant="outline"
                disabled={
                    !data || status === 'checking' || status === 'downloading'
                }
                onClick={() => runUpdateAction(window.api.updates.check)}
            >
                Check for updates
            </Button>
        );
    }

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
            {action && <div className="mt-4">{action}</div>}
        </section>
    );
}
