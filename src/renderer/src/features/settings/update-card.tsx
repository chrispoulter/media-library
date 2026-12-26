import type { ReactNode } from 'react';
import { Button } from '../../components/ui/button';
import { runUpdateAction, useUpdates } from './update-provider';

export function UpdateCard() {
    const { update, error, loading, retry } = useUpdates();

    const status = update?.status ?? 'idle';

    const descriptions = {
        disabled: 'Updates are disabled in development.',
        idle: 'Check whether a new version is available.',
        checking: 'Checking for updates…',
        available: `Version ${update?.version ?? ''} is available.`,
        current: 'You are up to date.',
        downloading: `Downloading… ${Math.round(update?.progress ?? 0)}%`,
        ready: 'Update ready. Restart to install.',
        error: update?.message ?? 'Update check failed.',
    };

    let action: ReactNode = null;

    if (error && !update) {
        action = (
            <Button variant="outline" disabled={loading} onClick={retry}>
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
                    !update || status === 'checking' || status === 'downloading'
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
                {error ? 'Could not read update status.' : descriptions[status]}
            </p>
            {status === 'downloading' && (
                <progress
                    className="mt-3 w-full"
                    value={update?.progress ?? 0}
                    max={100}
                />
            )}
            {action && <div className="mt-4">{action}</div>}
        </section>
    );
}
