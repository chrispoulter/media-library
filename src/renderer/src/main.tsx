import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { appConfig } from '../../shared/app-config';
import { App } from './app/app';
import { ErrorBoundary } from './app/error-boundary';

import './styles/index.css';

document.title = appConfig.name;

window.addEventListener('error', () => {
    void window.api.app
        .reportError('Uncaught renderer exception')
        .catch(() => undefined);
});

window.addEventListener('unhandledrejection', () => {
    void window.api.app
        .reportError('Unhandled renderer rejection')
        .catch(() => undefined);
});

createRoot(document.getElementById('root')!).render(
    <StrictMode>
        <ErrorBoundary>
            <App />
        </ErrorBoundary>
    </StrictMode>
);
