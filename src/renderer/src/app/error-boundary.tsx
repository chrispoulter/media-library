import { Component, type ErrorInfo, type ReactNode } from 'react';

import { Button } from '../components/ui/button';

export class ErrorBoundary extends Component<
    { children: ReactNode },
    { failed: boolean }
> {
    state = { failed: false };

    static getDerivedStateFromError() {
        return { failed: true };
    }

    componentDidCatch(error: Error, _info: ErrorInfo) {
        void window.api.app
            .reportError(error.name.slice(0, 200))
            .catch(() => undefined);
    }

    render() {
        if (this.state.failed) {
            return (
                <main className="p-8">
                    <h1 className="text-2xl font-semibold">
                        Something went wrong
                    </h1>
                    <p className="my-4">
                        An unexpected problem occurred. Reload the application
                        to try again.
                    </p>
                    <Button onClick={() => location.reload()}>Reload</Button>
                </main>
            );
        }

        return this.props.children;
    }
}
