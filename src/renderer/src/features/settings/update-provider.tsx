import {
    createContext,
    useContext,
    useEffect,
    useRef,
    useState,
    type ReactNode,
} from 'react';
import { toast } from 'sonner';
import type { UpdateState } from '../../../../shared/contracts';

interface UpdateViewState {
    update?: UpdateState;
    loading: boolean;
    error: boolean;
}

const UpdateContext = createContext<
    (UpdateViewState & { retry: () => void }) | undefined
>(undefined);
const notificationId = 'application-update';

export function runUpdateAction(action: () => Promise<void>) {
    void action().catch(() => toast.error('Update request failed.'));
}

export function UpdateProvider({ children }: { children: ReactNode }) {
    const [state, setState] = useState<UpdateViewState>({
        loading: true,
        error: false,
    });
    const [attempt, setAttempt] = useState(0);
    const notified = useRef<string | undefined>(undefined);
    const { update } = state;

    function retry() {
        setState({ loading: true, error: false });
        setAttempt((current) => current + 1);
    }

    useEffect(() => {
        let active = true;
        let receivedEvent = false;

        const unsubscribe = window.api.updates.subscribe((update) => {
            if (active) {
                receivedEvent = true;
                setState({ update, loading: false, error: false });
            }
        });

        void window.api.updates
            .get()
            .then((update) => {
                // A live event is newer than the initial reply.
                if (active && !receivedEvent) {
                    setState({ update, loading: false, error: false });
                }
            })
            .catch(() => {
                if (active && !receivedEvent) {
                    setState({ loading: false, error: true });
                }
            });

        return () => {
            active = false;
            unsubscribe();
        };
    }, [attempt]);

    useEffect(() => {
        if (update?.status !== 'available' && update?.status !== 'ready') {
            toast.dismiss(notificationId);
            return;
        }

        const notification = `${update.status}:${update.version ?? ''}`;

        if (notified.current === notification) {
            return;
        }

        notified.current = notification;
        const ready = update.status === 'ready';

        toast.info(
            ready
                ? 'Update ready to install'
                : `Version ${update.version ?? ''} is available`,
            {
                id: notificationId,
                duration: Infinity,
                action: {
                    label: ready ? 'Restart and install' : 'Download',
                    onClick: () =>
                        runUpdateAction(
                            ready
                                ? window.api.updates.install
                                : window.api.updates.download
                        ),
                },
            }
        );
    }, [update]);

    return (
        <UpdateContext value={{ ...state, retry }}>{children}</UpdateContext>
    );
}

export function useUpdates() {
    const context = useContext(UpdateContext);

    if (!context) {
        throw new Error('useUpdates must be used inside UpdateProvider.');
    }

    return context;
}
