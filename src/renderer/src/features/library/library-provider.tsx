import {
    createContext,
    useContext,
    useEffect,
    useState,
    type ReactNode,
} from 'react';
import type {
    LibraryChange,
    LibrarySnapshot,
} from '../../../../shared/library';

interface LibraryState {
    snapshot?: LibrarySnapshot;
    loading: boolean;
    error: boolean;
}

const LibraryContext = createContext<
    (LibraryState & { retry: () => void }) | undefined
>(undefined);

function applyChange(snapshot: LibrarySnapshot, change: LibraryChange) {
    if (change.revision <= snapshot.revision) {
        return snapshot;
    }

    return { ...snapshot, ...change };
}

export function LibraryProvider({ children }: { children: ReactNode }) {
    const [state, setState] = useState<LibraryState>({
        loading: true,
        error: false,
    });
    const [attempt, setAttempt] = useState(0);

    function retry() {
        setState({ loading: true, error: false });
        setAttempt((current) => current + 1);
    }

    useEffect(() => {
        let active = true;

        // Buffer patches until the initial snapshot arrives; only newer revisions are applied.
        let pending: LibraryChange[] | undefined = [];

        const unsubscribe = window.api.library.subscribe((change) => {
            if (!active) {
                return;
            }

            if (pending) {
                pending.push(change);
                return;
            }

            setState((current) => {
                if (
                    !current.snapshot ||
                    change.revision <= current.snapshot.revision
                ) {
                    return current;
                }

                return {
                    ...current,
                    snapshot: applyChange(current.snapshot, change),
                };
            });
        });

        void window.api.library
            .get()
            .then((initial) => {
                if (!active) {
                    return;
                }

                let snapshot = initial;

                for (const change of pending ?? []) {
                    snapshot = applyChange(snapshot, change);
                }

                pending = undefined;
                setState({ snapshot, loading: false, error: false });
            })
            .catch(() => {
                if (active) {
                    pending = undefined;
                    setState({ loading: false, error: true });
                }
            });

        return () => {
            active = false;
            pending = undefined;
            unsubscribe();
        };
    }, [attempt]);

    return (
        <LibraryContext value={{ ...state, retry }}>{children}</LibraryContext>
    );
}

export function useLibrary() {
    const context = useContext(LibraryContext);

    if (!context) {
        throw new Error('useLibrary must be used inside LibraryProvider.');
    }

    return context;
}
