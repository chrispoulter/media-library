import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw, Search, FolderOpen } from 'lucide-react';
import { toast } from 'sonner';
import type { MediaItem } from '../../../../shared/library';
import { Button } from '../../components/ui/button';
import { useLibrary } from './library-provider';
import { MediaCard } from './media-card';

type LibraryMode = 'recent' | 'movie' | 'tv';
type SortOrder = 'name' | 'recent';

const pageTitles: Record<LibraryMode, string> = {
    recent: 'Recently added',
    movie: 'Movies',
    tv: 'TV shows',
};

function selectVisibleItems(
    items: MediaItem[],
    mode: LibraryMode,
    search: string,
    sort: SortOrder
) {
    let candidates: MediaItem[];

    if (mode === 'recent') {
        candidates = [...items]
            .sort((a, b) => b.addedAt - a.addedAt)
            .slice(0, 100);
    } else {
        candidates = items.filter((item) => item.kind === mode);
    }

    const searchText = search.trim().toLowerCase();
    const visible = candidates.filter((item) =>
        item.name.toLowerCase().includes(searchText)
    );

    if (sort === 'name') {
        visible.sort((a, b) => a.name.localeCompare(b.name));
    } else {
        visible.sort((a, b) => b.addedAt - a.addedAt);
    }

    return visible;
}

async function rescanLibrary() {
    try {
        await window.api.library.refresh();
    } catch {
        toast.error('Could not rescan library.');
    }
}

export function LibraryPage({ mode }: { mode: LibraryMode }) {
    const { snapshot, loading, error, retry } = useLibrary();

    const [search, setSearch] = useState('');

    const [sort, setSort] = useState<SortOrder>(
        mode === 'recent' ? 'recent' : 'name'
    );

    const title = pageTitles[mode];
    const visible = selectVisibleItems(
        snapshot?.items ?? [],
        mode,
        search,
        sort
    );

    let content: ReactNode;

    if (error) {
        content = (
            <p role="alert">
                Could not load library. <Button onClick={retry}>Retry</Button>
            </p>
        );
    } else if (loading || snapshot?.scanning) {
        content = <p>Loading library…</p>;
    } else if (visible.length === 0) {
        content = (
            <div className="flex min-h-64 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border p-6 text-center">
                <FolderOpen className="size-10 text-muted-foreground" />
                <h2 className="font-semibold">
                    {search ? 'No matching titles' : 'Nothing here yet'}
                </h2>
                <p className="text-sm text-muted-foreground">
                    {search
                        ? 'Try a different search.'
                        : 'Choose your movie and TV show folders in Settings, then rescan.'}
                </p>
                {!search && (
                    <Link
                        to="/settings"
                        className="text-sm font-medium text-primary underline"
                    >
                        Open settings
                    </Link>
                )}
            </div>
        );
    } else {
        content = (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(145px,1fr))] gap-x-5 gap-y-7">
                {visible.map((item) => (
                    <MediaCard key={item.id} item={item} />
                ))}
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <header className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-3xl font-semibold tracking-tight">
                        {title}
                    </h1>
                    <p className="mt-1 text-sm text-muted-foreground">
                        {snapshot?.scanning
                            ? 'Scanning your folders…'
                            : `${visible.length} titles`}
                    </p>
                </div>
                <Button
                    variant="outline"
                    disabled={snapshot?.scanning}
                    onClick={() => void rescanLibrary()}
                >
                    <RefreshCw
                        className={
                            snapshot?.scanning
                                ? 'size-4 animate-spin'
                                : 'size-4'
                        }
                    />{' '}
                    Rescan
                </Button>
            </header>
            <div className="flex flex-wrap items-center gap-3">
                <div className="relative min-w-48 flex-1">
                    <Search className="absolute top-2.5 left-3 size-4 text-muted-foreground" />
                    <input
                        aria-label="Search library"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search titles…"
                        className="w-full rounded-md border border-border bg-card py-2 pr-3 pl-9 text-sm"
                    />
                </div>
                <select
                    aria-label="Sort titles"
                    value={sort}
                    onChange={(event) =>
                        setSort(
                            event.target.value === 'name' ? 'name' : 'recent'
                        )
                    }
                    className="rounded-md border border-border bg-card px-3 py-2 text-sm"
                >
                    <option value="name">Title A–Z</option>
                    <option value="recent">Recently added</option>
                </select>
            </div>
            {snapshot?.warnings.map((warning) => (
                <p
                    key={warning}
                    role="alert"
                    className="rounded-md border border-border bg-card px-3 py-2 text-sm"
                >
                    {warning}
                </p>
            ))}
            {snapshot?.metadataStatus && (
                <p className="text-xs text-muted-foreground" role="status">
                    {snapshot.metadataStatus}
                </p>
            )}
            {content}
        </div>
    );
}
