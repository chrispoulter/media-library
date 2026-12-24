import { Link } from 'react-router-dom';
import { Settings, Info } from 'lucide-react';
import { useSettings } from '../settings/use-settings';
export function HomePage() {
  const name = useSettings().data?.displayName;
  return (
    <div className="max-w-3xl space-y-6">
      <header>
        <h1 className="text-3xl font-semibold tracking-tight">
          {name ? `Welcome, ${name}` : 'Welcome'}
        </h1>
        <p className="mt-2 text-muted-foreground">
          A starting point for your next desktop application.
        </p>
      </header>
      <div className="grid gap-4 sm:grid-cols-2">
        <Link
          to="/settings"
          className="rounded-xl border border-border bg-card p-5 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
        >
          <Settings className="mb-4 text-primary" />
          <h2 className="font-semibold">Settings</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Personalise the application and manage updates.
          </p>
        </Link>
        <Link
          to="/about"
          className="rounded-xl border border-border bg-card p-5 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
        >
          <Info className="mb-4 text-primary" />
          <h2 className="font-semibold">About</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            View version and platform information.
          </p>
        </Link>
      </div>
    </div>
  );
}
