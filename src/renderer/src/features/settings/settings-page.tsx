import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import type { MetadataProviderInfo } from '../../../../shared/contracts';
import { settingsSchema, type Settings } from '../../../../shared/settings';
import { Button } from '../../components/ui/button';
import { useSettings, useSaveSettings } from './use-settings';
import { UpdateCard } from './update-card';

export function SettingsForm({ settings }: { settings: Settings }) {
    const save = useSaveSettings();

    const form = useForm<Settings>({
        resolver: zodResolver(settingsSchema),
        defaultValues: settings,
        values: settings,
    });

    const submit = form.handleSubmit(async (values) => {
        try {
            const result = await save.mutateAsync(values);

            form.reset(result);
            toast.success('Settings saved');
        } catch {
            toast.error('Could not save settings. Please try again.');
        }
    });

    return (
        <form
            className="space-y-5 rounded-xl border border-border bg-card p-5"
            onSubmit={submit}
        >
            <div>
                <h2 className="font-semibold">Appearance and preferences</h2>
                <p className="text-sm text-muted-foreground">
                    Preferences are stored on this device.
                </p>
            </div>
            <div className="space-y-2">
                <label htmlFor="theme" className="text-sm font-medium">
                    Theme
                </label>
                <select
                    id="theme"
                    className="block w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
                    {...form.register('theme')}
                >
                    <option value="system">System</option>
                    <option value="light">Light</option>
                    <option value="dark">Dark</option>
                </select>
            </div>
            <h2 className="border-t border-border pt-4 font-semibold">
                Media folders
            </h2>
            {(
                [
                    { key: 'moviesDirectory', label: 'Movies folder' },
                    { key: 'tvShowsDirectory', label: 'TV shows folder' },
                ] as const
            ).map(({ key, label }) => (
                <div key={key} className="space-y-2">
                    <label htmlFor={key} className="text-sm font-medium">
                        {label}
                    </label>
                    <div className="flex gap-2">
                        <input
                            id={key}
                            className="min-w-0 flex-1 rounded-md border border-border bg-background px-3 py-2 text-sm"
                            placeholder="Choose or enter a folder path"
                            {...form.register(key)}
                        />
                        <Button
                            variant="outline"
                            onClick={async () => {
                                try {
                                    const path =
                                        await window.api.library.selectDirectory();

                                    if (path) {
                                        form.setValue(key, path, {
                                            shouldDirty: true,
                                        });
                                    }
                                } catch {
                                    toast.error(
                                        'Could not open folder picker.'
                                    );
                                }
                            }}
                        >
                            Browse
                        </Button>
                        <Button
                            variant="ghost"
                            onClick={() =>
                                form.setValue(key, '', { shouldDirty: true })
                            }
                        >
                            Clear
                        </Button>
                    </div>
                    {form.formState.errors[key] && (
                        <p role="alert" className="text-sm text-red-500">
                            {form.formState.errors[key]?.message}
                        </p>
                    )}
                </div>
            ))}
            <p className="text-xs text-muted-foreground">
                Folders are scanned recursively after saving. TV filenames
                should include S01E01 or 1x01.
            </p>
            <div className="flex justify-end">
                <Button
                    type="submit"
                    disabled={save.isPending || !form.formState.isDirty}
                >
                    {save.isPending ? 'Saving…' : 'Save settings'}
                </Button>
            </div>
        </form>
    );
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
                    onClick={() =>
                        void window.api.app
                            .openLogs()
                            .catch(() =>
                                toast.error('Could not open logs folder.')
                            )
                    }
                >
                    Open logs folder
                </Button>
            </section>
        </div>
    );
}

function MetadataSettings() {
    const provider = useQuery({
        queryKey: ['metadata-provider'],
        queryFn: () => window.api.library.metadataProvider(),
    });

    if (provider.isPending) {
        return <p>Loading metadata settings…</p>;
    }

    if (provider.isError) {
        return (
            <p role="alert">
                Could not load metadata provider.{' '}
                <Button onClick={() => void provider.refetch()}>Retry</Button>
            </p>
        );
    }

    return (
        <MetadataProviderSettings
            key={provider.data.id}
            provider={provider.data}
        />
    );
}

function MetadataProviderSettings({
    provider,
}: {
    provider: MetadataProviderInfo;
}) {
    const client = useQueryClient();

    const [token, setToken] = useState('');

    const key = ['metadata-token', provider.id] as const;
    const credential = provider.credential;

    const query = useQuery({
        queryKey: key,
        queryFn: () => window.api.library.hasToken(),
        enabled: Boolean(credential),
    });

    const save = useMutation({
        mutationFn: (value: string) => window.api.library.setToken(value),
        onSuccess: (hasToken) => {
            client.setQueryData(key, hasToken);
            setToken('');
            toast.success(
                hasToken
                    ? `${provider.name} token saved`
                    : `${provider.name} token removed`
            );
        },
        onError: () =>
            toast.error(
                'Could not update token. Check that secure credential storage is available.'
            ),
    });

    return (
        <section className="space-y-4 rounded-xl border border-border bg-card p-5">
            <h2 className="font-semibold">Movie and TV metadata</h2>
            <p className="text-sm text-muted-foreground">
                {credential?.description ??
                    `Metadata is provided by ${provider.name}. No API token is required.`}
            </p>
            {credential && (
                <form
                    className="space-y-2"
                    onSubmit={(event) => {
                        event.preventDefault();
                        save.mutate(token);
                    }}
                >
                    <label
                        htmlFor="metadataToken"
                        className="text-sm font-medium"
                    >
                        {credential.label}
                    </label>
                    <input
                        id="metadataToken"
                        type="password"
                        autoComplete="off"
                        className="block w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
                        value={token}
                        maxLength={4096}
                        placeholder={
                            query.data
                                ? 'Token saved (enter a new one to replace)'
                                : credential.placeholder
                        }
                        onChange={(event) => setToken(event.target.value)}
                    />
                    <div className="flex flex-wrap gap-2">
                        <Button
                            type="submit"
                            disabled={!token.trim() || save.isPending}
                        >
                            Save token
                        </Button>
                        <Button
                            variant="outline"
                            disabled={!query.data || save.isPending}
                            onClick={() => save.mutate('')}
                        >
                            Remove token
                        </Button>
                    </div>
                </form>
            )}
            <div className="flex flex-wrap gap-2">
                <Button
                    variant="outline"
                    disabled={Boolean(credential) && !query.data}
                    onClick={() =>
                        void window.api.library
                            .refresh()
                            .then(() => toast.info('Fetching missing metadata'))
                            .catch(() =>
                                toast.error('Could not refresh metadata')
                            )
                    }
                >
                    Fetch missing metadata
                </Button>
                <Button
                    variant="outline"
                    disabled={Boolean(credential) && !query.data}
                    onClick={() =>
                        void window.api.library
                            .refresh(true)
                            .then(() => toast.info('Refreshing all metadata'))
                            .catch(() =>
                                toast.error('Could not refresh metadata')
                            )
                    }
                >
                    Refresh all metadata
                </Button>
            </div>
        </section>
    );
}
