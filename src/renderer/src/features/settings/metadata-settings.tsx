import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { RefreshMode } from '../../../../shared/library';
import { Button } from '../../components/ui/button';

async function refreshMetadata(mode: RefreshMode) {
    try {
        await window.api.library.refresh(mode);
        toast.info(
            mode === 'all'
                ? 'Refreshing all metadata'
                : 'Fetching missing metadata'
        );
    } catch {
        toast.error('Could not refresh metadata');
    }
}

export function MetadataSettings() {
    const client = useQueryClient();

    const [token, setToken] = useState('');

    const key = ['metadata-token'] as const;

    const query = useQuery({
        queryKey: key,
        queryFn: () => window.api.library.hasToken(),
    });

    const save = useMutation({
        mutationFn: (value: string) => window.api.library.setToken(value),
        onSuccess: (hasToken) => {
            client.setQueryData(key, hasToken);
            setToken('');
            toast.success(hasToken ? 'TMDB token saved' : 'TMDB token removed');
        },
        onError: () =>
            toast.error(
                'Could not update token. Check that secure credential storage is available.'
            ),
    });

    return (
        <section className="space-y-4 rounded-xl border border-border bg-card p-5">
            <h2 className="font-semibold">Movie and TV metadata</h2>
            <p className="text-sm text-muted-foreground">
                TMDB API read access token. Titles and movie years are sent to
                TMDB when fetching metadata.
            </p>
            <form
                className="space-y-2"
                onSubmit={(event) => {
                    event.preventDefault();
                    save.mutate(token);
                }}
            >
                <label htmlFor="metadataToken" className="text-sm font-medium">
                    TMDB read access token
                </label>
                <input
                    id="metadataToken"
                    type="password"
                    autoComplete="off"
                    className="block w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
                    value={token}
                    maxLength={4096}
                    placeholder={
                        query.data
                            ? 'Token saved (enter a new one to replace)'
                            : 'Paste API read access token'
                    }
                    onChange={(event) => setToken(event.target.value)}
                />
                <div className="flex flex-wrap gap-2">
                    <Button
                        type="submit"
                        disabled={!token.trim() || save.isPending}
                    >
                        Save token
                    </Button>
                    <Button
                        variant="outline"
                        disabled={!query.data || save.isPending}
                        onClick={() => save.mutate('')}
                    >
                        Remove token
                    </Button>
                </div>
            </form>
            <div className="flex flex-wrap gap-2">
                <Button
                    variant="outline"
                    disabled={!query.data}
                    onClick={() => void refreshMetadata('missing')}
                >
                    Fetch missing metadata
                </Button>
                <Button
                    variant="outline"
                    disabled={!query.data}
                    onClick={() => void refreshMetadata('all')}
                >
                    Refresh all metadata
                </Button>
            </div>
        </section>
    );
}
