import { useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '../../components/ui/button';

export function UpdateCard() {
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
        <section className="rounded-xl border border-border bg-card p-5">
            <h2 className="font-semibold">Application updates</h2>
            {info.data?.development ? (
                <p className="mt-1 text-sm text-muted-foreground">
                    Updates are disabled in development.
                </p>
            ) : (
                <Button
                    className="mt-4"
                    variant="outline"
                    disabled={info.isPending || check.isPending}
                    onClick={() => check.mutate()}
                >
                    Check for updates
                </Button>
            )}
        </section>
    );
}
