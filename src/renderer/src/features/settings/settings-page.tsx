import { toast } from 'sonner';
import { Button } from '../../components/ui/button';
import { useSettings } from './use-settings';
import { SettingsForm } from './settings-form';
import { MetadataSettings } from './metadata-settings';
import { UpdateCard } from './update-card';

async function openLogs() {
    try {
        await window.api.app.openLogs();
    } catch {
        toast.error('Could not open logs folder.');
    }
}

export function SettingsPage() {
    const query = useSettings();

    return (
        <div className="max-w-2xl space-y-5">
            <header>
                <h1 className="text-2xl font-semibold">Settings</h1>
                <p className="mt-1 text-sm text-muted-foreground">
                    Manage preferences and application maintenance.
                </p>
            </header>
            {query.isPending ? (
                <p>Loading settings…</p>
            ) : query.isError ? (
                <p role="alert">
                    Unable to load settings.{' '}
                    <Button onClick={() => void query.refetch()}>Retry</Button>
                </p>
            ) : (
                <SettingsForm settings={query.data} />
            )}
            <MetadataSettings />
            <UpdateCard />
            <section className="rounded-xl border border-border bg-card p-5">
                <h2 className="font-semibold">Diagnostics</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                    Open local log files to investigate application errors.
                </p>
                <Button
                    className="mt-4"
                    variant="outline"
                    onClick={() => void openLogs()}
                >
                    Open logs folder
                </Button>
            </section>
        </div>
    );
}
