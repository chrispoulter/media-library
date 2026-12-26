import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Play } from 'lucide-react';
import type { Episode } from '../../../../shared/library';
import { Button } from '../../components/ui/button';
import { useLibrary } from './library-provider';
import { Poster } from './poster';
import { playMedia } from './play-media';

function groupEpisodes(episodes: Episode[]) {
    const seasons = new Map<number, Episode[]>();

    for (const episode of episodes) {
        const season = seasons.get(episode.season);

        if (season) {
            season.push(episode);
        } else {
            seasons.set(episode.season, [episode]);
        }
    }

    return [...seasons.entries()];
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

    const seasons = item.kind === 'tv' ? groupEpisodes(item.episodes) : [];
    const summary =
        item.kind === 'tv'
            ? `${seasons.length} seasons · ${item.episodes.length} episodes`
            : 'Movie';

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
                        {[item.year, summary].filter(Boolean).join(' · ')}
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
                            <Button onClick={() => void playMedia(item.id)}>
                                <Play className="size-4" /> Play movie
                            </Button>
                        </>
                    )}
                </div>
            </div>
            {seasons.map(([season, episodes]) => (
                <SeasonEpisodes
                    key={season}
                    season={season}
                    episodes={episodes}
                />
            ))}
        </div>
    );
}

function SeasonEpisodes({
    season,
    episodes,
}: {
    season: number;
    episodes: Episode[];
}) {
    return (
        <section className="space-y-2">
            <h2 className="text-xl font-semibold">
                {season === 0 ? 'Specials' : `Season ${season}`}
            </h2>
            <div className="divide-y divide-border rounded-lg border border-border bg-card">
                {episodes.map((episode) => (
                    <div
                        key={episode.id}
                        className="flex items-center gap-4 p-3"
                    >
                        <span className="w-8 shrink-0 text-sm text-muted-foreground">
                            {String(episode.episode).padStart(2, '0')}
                        </span>
                        <div className="min-w-0 flex-1 space-y-1">
                            <p className="text-sm">{episode.name}</p>
                            <p className="text-xs wrap-anywhere text-muted-foreground select-text">
                                {episode.filePath}
                            </p>
                        </div>
                        <Button
                            variant="outline"
                            size="sm"
                            className="shrink-0"
                            onClick={() => void playMedia(episode.id)}
                        >
                            <Play className="size-3" /> Play
                        </Button>
                    </div>
                ))}
            </div>
        </section>
    );
}
