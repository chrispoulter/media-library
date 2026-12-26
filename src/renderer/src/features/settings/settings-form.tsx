import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { settingsSchema, type Settings } from '../../../../shared/settings';
import { Button } from '../../components/ui/button';
import { useSaveSettings } from './use-settings';

type MediaFolder = 'moviesDirectory' | 'tvShowsDirectory';

const mediaFolders: { key: MediaFolder; label: string }[] = [
    { key: 'moviesDirectory', label: 'Movies folder' },
    { key: 'tvShowsDirectory', label: 'TV shows folder' },
];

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

    async function browseFolder(key: MediaFolder) {
        try {
            const path = await window.api.library.selectDirectory();

            if (path) {
                form.setValue(key, path, { shouldDirty: true });
            }
        } catch {
            toast.error('Could not open folder picker.');
        }
    }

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
            {mediaFolders.map(({ key, label }) => (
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
                            onClick={() => void browseFolder(key)}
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
