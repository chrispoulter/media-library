import { useEffect, useSyncExternalStore } from 'react';
import { Toaster } from 'sonner';

import { useSettings } from '../features/settings/use-settings';

const systemThemeQuery = '(prefers-color-scheme: dark)';

function subscribeSystemTheme(onChange: () => void) {
    const media = matchMedia(systemThemeQuery);

    media.addEventListener('change', onChange);

    return () => media.removeEventListener('change', onChange);
}

function getSystemTheme() {
    return matchMedia(systemThemeQuery).matches ? 'dark' : 'light';
}

export function AppTheme() {
    const preference = useSettings().data?.theme ?? 'system';

    const systemTheme = useSyncExternalStore(
        subscribeSystemTheme,
        getSystemTheme
    );

    const theme = preference === 'system' ? systemTheme : preference;

    useEffect(() => {
        document.documentElement.classList.toggle('dark', theme === 'dark');
    }, [theme]);

    return <Toaster position="bottom-right" richColors theme={theme} />;
}
