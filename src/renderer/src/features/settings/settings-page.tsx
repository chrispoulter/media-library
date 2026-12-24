import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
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
    <form className="space-y-5 rounded-xl border border-border bg-card p-5" onSubmit={submit}>
      <div>
        <h2 className="font-semibold">Appearance and preferences</h2>
        <p className="text-sm text-muted-foreground">Preferences are stored on this device.</p>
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
      <div className="space-y-2">
        <label htmlFor="displayName" className="text-sm font-medium">
          Display name
        </label>
        <input
          id="displayName"
          placeholder="Optional"
          className="block w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
          {...form.register('displayName')}
        />
        {form.formState.errors.displayName && (
          <p role="alert" className="text-sm text-red-500">
            {form.formState.errors.displayName.message}
          </p>
        )}
      </div>
      <div className="flex justify-end">
        <Button type="submit" disabled={save.isPending || !form.formState.isDirty}>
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
          Unable to load settings. <Button onClick={() => void query.refetch()}>Retry</Button>
        </p>
      ) : (
        <SettingsForm settings={query.data} />
      )}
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
            void window.api.app.openLogs().catch(() => toast.error('Could not open logs folder.'))
          }
        >
          Open logs folder
        </Button>
      </section>
    </div>
  );
}
