import { useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';

async function openLogs() {
    try {
        await window.api.app.openLogs();
    } catch {
        toast.error('Could not open logs folder.');
    }
}

export function ApplicationSettings() {
    const info = useQuery({
        queryKey: ['app-info'],
        queryFn: () => window.api.app.info(),
        staleTime: Infinity,
    });

    const check = useMutation({
        mutationFn: () => window.api.updates.check(),
        onError: () => toast.error('Unable to check for updates.'),
    });

    return (
        <section className="space-y-3 rounded-xl border border-border bg-card p-5">
            <h2 className="font-semibold">Application</h2>
            {info.data && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span>{info.data.name}</span>
                    <span className="text-muted-foreground">
                        Version {info.data.version}
                    </span>
                </div>
            )}
            {info.isError && (
                <p role="alert" className="text-sm">
                    Application information unavailable.
                </p>
            )}
            {info.data?.development && (
                <p className="text-sm text-muted-foreground">
                    Updates are disabled in development.
                </p>
            )}
            <div className="flex flex-wrap gap-2">
                {!info.data?.development && (
                    <Button
                        variant="outline"
                        disabled={info.isPending || check.isPending}
                        onClick={() => check.mutate()}
                    >
                        Check for updates
                    </Button>
                )}
                <Button variant="outline" onClick={() => void openLogs()}>
                    Open logs folder
                </Button>
            </div>
        </section>
    );
}
