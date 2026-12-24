import { appConfig } from '../../../shared/app-config';
import { NavLink, Outlet } from 'react-router-dom';
import { Box, Home, Settings, Info } from 'lucide-react';
import { cn } from '../lib/utils';
const nav = [
  { to: '/', name: 'Home', icon: Home },
  { to: '/settings', name: 'Settings', icon: Settings },
  { to: '/about', name: 'About', icon: Info },
];
export function AppLayout() {
  return (
    <div className="flex h-full overflow-hidden">
      <aside className="flex w-48 shrink-0 flex-col border-r border-border bg-card p-4">
        <div className="mb-8 flex items-center gap-2 px-2 pt-3">
          <Box className="size-5 text-primary" />
          <span className="text-sm font-semibold">{appConfig.name}</span>
        </div>
        <nav aria-label="Main navigation" className="space-y-1">
          {nav.map(({ to, name, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring',
                  isActive ? 'bg-muted text-primary' : 'text-muted-foreground',
                )
              }
            >
              <Icon className="size-4" />
              {name}
            </NavLink>
          ))}
        </nav>
      </aside>
      <main className="min-w-0 flex-1 overflow-y-auto p-8">
        <Outlet />
      </main>
    </div>
  );
}
