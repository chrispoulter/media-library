import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
    Film,
    Tv,
    Play,
    RefreshCw,
    Search,
    ArrowLeft,
    FolderOpen,
} from 'lucide-react';
import { toast } from 'sonner';
import type { MediaItem } from '../../../../shared/library';
import { Button } from '../../components/ui/button';
import { useLibrary } from './library-provider';

const play = (id: string) =>
    void window.api.library
        .play(id)
        .catch(() =>
            toast.error(
                'Unable to open this file. Check that it is available and that a media player is installed.'
            )
        );

function Poster({ item }: { item: MediaItem }) {
    const [failed, setFailed] = useState(false);

    const Icon = item.kind === 'movie' ? Film : Tv;

    return (
        <div className="relative flex aspect-2/3 w-full items-center justify-center overflow-hidden rounded-lg bg-muted">
            {item.poster && !failed ? (
                <img
                    src={item.poster}
                    alt=""
                    className="h-full w-full object-cover"
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    onError={() => setFailed(true)}
                />
            ) : (
                <Icon
                    className="size-12 text-muted-foreground/45"
                    strokeWidth={1.1}
                />
            )}
        </div>
    );
}

export function LibraryPage({ mode }: { mode: 'recent' | 'movie' | 'tv' }) {
    const { snapshot, loading, error, retry } = useLibrary();

    const [search, setSearch] = useState('');

    const [sort, setSort] = useState(mode === 'recent' ? 'recent' : 'name');

    const title =
        mode === 'recent'
            ? 'Recently added'
            : mode === 'movie'
              ? 'Movies'
              : 'TV shows';

    const candidates =
        mode === 'recent'
            ? [...(snapshot?.items ?? [])]
                  .sort((a, b) => b.addedAt - a.addedAt)
                  .slice(0, 100)
            : (snapshot?.items ?? []).filter((item) => item.kind === mode);

    const visible = candidates
        .filter((item) =>
            item.name.toLowerCase().includes(search.trim().toLowerCase())
        )
        .sort((a, b) =>
            sort === 'name'
                ? a.name.localeCompare(b.name)
                : b.addedAt - a.addedAt
        );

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
                    onClick={() =>
                        void window.api.library
                            .refresh()
                            .catch(() =>
                                toast.error('Could not rescan library.')
                            )
                    }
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
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search titles…"
                        className="w-full rounded-md border border-border bg-card py-2 pr-3 pl-9 text-sm"
                    />
                </div>
                <select
                    aria-label="Sort titles"
                    value={sort}
                    onChange={(e) => setSort(e.target.value)}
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
            {error ? (
                <p role="alert">
                    Could not load library.{' '}
                    <Button onClick={retry}>Retry</Button>
                </p>
            ) : loading || snapshot?.scanning ? (
                <p>Loading library…</p>
            ) : visible.length === 0 ? (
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
            ) : (
                <div className="grid grid-cols-[repeat(auto-fill,minmax(145px,1fr))] gap-x-5 gap-y-7">
                    {visible.map((item) => (
                        <article key={item.id} className="group min-w-0">
                            <Link
                                to={`/title/${item.id}`}
                                className="block rounded-lg focus-visible:outline-2 focus-visible:outline-ring"
                            >
                                <Poster
                                    key={item.poster ?? item.id}
                                    item={item}
                                />
                                <h2
                                    className="mt-2 truncate text-sm font-semibold group-hover:text-primary"
                                    title={item.name}
                                >
                                    {item.name}
                                </h2>
                                <p className="mt-1 text-xs text-muted-foreground">
                                    {item.kind === 'tv'
                                        ? [
                                              item.year,
                                              `${item.episodes.length} episodes`,
                                          ]
                                              .filter(Boolean)
                                              .join(' · ')
                                        : (item.year ?? 'Movie')}
                                </p>
                            </Link>
                            {item.kind === 'movie' && (
                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="mt-2 w-full"
                                    onClick={() => play(item.id)}
                                >
                                    <Play className="size-3" /> Play
                                </Button>
                            )}
                        </article>
                    ))}
                </div>
            )}
        </div>
    );
}

export function TitlePage() {
    const { id } = useParams();

    const { snapshot, loading, error, retry } = useLibrary();

    const item = snapshot?.items.find((item) => item.id === id);

    if (!item) {
        return (
            <div>
                <Link to="/" className="text-primary">
                    Back to library
                </Link>
                {error ? (
                    <p className="mt-4" role="alert">
                        Could not load library.{' '}
                        <Button onClick={retry}>Retry</Button>
                    </p>
                ) : (
                    <p className="mt-4">
                        {loading || snapshot?.scanning
                            ? 'Loading title…'
                            : 'Title not found. Rescan the library.'}
                    </p>
                )}
            </div>
        );
    }

    const seasons =
        item.kind === 'tv'
            ? [...new Set(item.episodes.map((e) => e.season))]
            : [];

    return (
        <div className="space-y-6">
            <Link
                to={item.kind === 'movie' ? '/movies' : '/tv'}
                className="inline-flex items-center gap-2 text-sm text-primary"
            >
                <ArrowLeft className="size-4" /> Back to{' '}
                {item.kind === 'movie' ? 'movies' : 'TV shows'}
            </Link>
            <div className="flex flex-wrap gap-6">
                <div className="w-44 shrink-0">
                    <Poster key={item.poster ?? item.id} item={item} />
                </div>
                <div className="min-w-48 flex-1 space-y-4">
                    <h1 className="text-3xl font-semibold">{item.name}</h1>
                    <p className="text-sm text-muted-foreground">
                        {[
                            item.year,
                            item.kind === 'tv'
                                ? `${seasons.length} seasons · ${item.episodes.length} episodes`
                                : 'Movie',
                        ]
                            .filter(Boolean)
                            .join(' · ')}
                    </p>
                    {item.overview && (
                        <p className="max-w-2xl text-sm leading-relaxed">
                            {item.overview}
                        </p>
                    )}
                    {item.kind === 'movie' && (
                        <>
                            <div className="space-y-1">
                                <p className="text-sm wrap-anywhere text-muted-foreground select-text">
                                    {item.filePath}
                                </p>
                            </div>
                            <Button onClick={() => play(item.id)}>
                                <Play className="size-4" /> Play movie
                            </Button>
                        </>
                    )}
                </div>
            </div>
            {item.kind === 'tv' &&
                seasons.map((season) => (
                    <section key={season} className="space-y-2">
                        <h2 className="text-xl font-semibold">
                            {season === 0 ? 'Specials' : `Season ${season}`}
                        </h2>
                        <div className="divide-y divide-border rounded-lg border border-border bg-card">
                            {item.episodes
                                .filter((e) => e.season === season)
                                .map((episode) => (
                                    <div
                                        key={episode.id}
                                        className="flex items-center gap-4 p-3"
                                    >
                                        <span className="w-8 shrink-0 text-sm text-muted-foreground">
                                            {String(episode.episode).padStart(
                                                2,
                                                '0'
                                            )}
                                        </span>
                                        <div className="min-w-0 flex-1 space-y-1">
                                            <p className="text-sm">
                                                {episode.name}
                                            </p>
                                            <p className="text-xs wrap-anywhere text-muted-foreground select-text">
                                                {episode.filePath}
                                            </p>
                                        </div>
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            className="shrink-0"
                                            onClick={() => play(episode.id)}
                                        >
                                            <Play className="size-3" /> Play
                                        </Button>
                                    </div>
                                ))}
                        </div>
                    </section>
                ))}
        </div>
    );
}
