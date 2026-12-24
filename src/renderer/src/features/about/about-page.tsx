import { useQuery } from '@tanstack/react-query';

export function AboutPage() {
    const { data, isPending, isError } = useQuery({
        queryKey: ['app-info'],
        queryFn: () => window.api.app.info(),
        staleTime: Infinity,
    });

    const provider = useQuery({
        queryKey: ['metadata-provider'],
        queryFn: () => window.api.library.metadataProvider(),
        staleTime: Infinity,
    });

    return (
        <div className="max-w-xl space-y-5">
            <h1 className="text-2xl font-semibold">About</h1>
            {isPending ? (
                <p>Loading…</p>
            ) : isError ? (
                <p role="alert">Application information unavailable.</p>
            ) : (
                <dl className="divide-y divide-border rounded-xl border border-border bg-card p-5">
                    {Object.entries({
                        Application: data.name,
                        Version: data.version,
                        Platform: data.platform,
                        Environment: data.development
                            ? 'Development'
                            : 'Production',
                    }).map(([key, value]) => (
                        <div
                            key={key}
                            className="flex justify-between gap-4 py-3 text-sm"
                        >
                            <dt className="text-muted-foreground">{key}</dt>
                            <dd className="font-medium">{value}</dd>
                        </div>
                    ))}
                </dl>
            )}
            {provider.data?.attribution && (
                <section className="space-y-2 rounded-xl border border-border bg-card p-5">
                    <h2 className="font-semibold">Credits</h2>
                    <p className="text-sm text-muted-foreground">
                        {provider.data.attribution}
                    </p>
                </section>
            )}
        </div>
    );
}
