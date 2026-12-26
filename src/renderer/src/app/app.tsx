import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppTheme } from './theme';
import { AppLayout } from '../layouts/app-layout';
import { LibraryPage, TitlePage } from '../features/library/library-page';
import { LibraryProvider } from '../features/library/library-provider';
import { UpdateProvider } from '../features/settings/update-provider';
import { SettingsPage } from '../features/settings/settings-page';
import { AboutPage } from '../features/about/about-page';

const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
});

export function App() {
    return (
        <QueryClientProvider client={queryClient}>
            <AppTheme />
            <LibraryProvider>
                <UpdateProvider>
                    <AppRoutes />
                </UpdateProvider>
            </LibraryProvider>
        </QueryClientProvider>
    );
}

function AppRoutes() {
    return (
        <HashRouter>
            <Routes>
                <Route element={<AppLayout />}>
                    <Route
                        index
                        element={<LibraryPage key="recent" mode="recent" />}
                    />
                    <Route
                        path="movies"
                        element={<LibraryPage key="movie" mode="movie" />}
                    />
                    <Route
                        path="tv"
                        element={<LibraryPage key="tv" mode="tv" />}
                    />
                    <Route path="title/:id" element={<TitlePage />} />
                    <Route path="settings" element={<SettingsPage />} />
                    <Route path="about" element={<AboutPage />} />
                    <Route path="*" element={<Navigate to="/" replace />} />
                </Route>
            </Routes>
        </HashRouter>
    );
}
