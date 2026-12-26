import { NavLink, Outlet } from 'react-router-dom';
import { Film, Clock, Tv, Settings, Info } from 'lucide-react';
import appIcon from '../../../../resources/icon.png';
import { appConfig } from '../../../shared/app-config';
import { useLibrary } from '../features/library/library-provider';
import { cn } from '../lib/utils';

const nav = [
    { to: '/', name: 'Recently added', icon: Clock },
    { to: '/movies', name: 'Movies', icon: Film },
    { to: '/tv', name: 'TV shows', icon: Tv },
    { to: '/settings', name: 'Settings', icon: Settings },
    { to: '/about', name: 'About', icon: Info },
];

export function AppLayout() {
    const { snapshot } = useLibrary();

    return (
        <div className="flex h-full overflow-hidden">
            <aside className="flex w-52 shrink-0 flex-col overflow-y-auto border-r border-border bg-card p-4">
                <div className="mb-8 flex items-center gap-2 px-2 pt-3">
                    <img
                        src={appIcon}
                        alt=""
                        className="size-7 shrink-0 object-contain"
                    />
                    <span className="text-sm font-semibold">
                        {appConfig.name}
                    </span>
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
                                    isActive
                                        ? 'bg-muted text-primary'
                                        : 'text-muted-foreground'
                                )
                            }
                        >
                            <Icon className="size-4" />
                            {name}
                        </NavLink>
                    ))}
                </nav>
                <p
                    className="mt-auto px-2 pt-4 text-xs text-muted-foreground"
                    role="status"
                >
                    {snapshot?.metadataStatus}
                </p>
            </aside>
            <main className="min-w-0 flex-1 overflow-y-auto p-8">
                <Outlet />
            </main>
        </div>
    );
}
