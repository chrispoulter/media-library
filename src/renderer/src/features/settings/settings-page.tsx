import { Button } from '@/components/ui/button';
import { useSettings } from './use-settings';
import { SettingsForm } from './settings-form';
import { MetadataSettings } from './metadata-settings';
import { ApplicationSettings } from './application-settings';

export function SettingsPage() {
    const query = useSettings();

    return (
        <div className="max-w-2xl space-y-5">
            <h1 className="text-2xl font-semibold">Settings</h1>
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
            <ApplicationSettings />
        </div>
    );
}
