import { Link } from 'react-router-dom';
import { Play } from 'lucide-react';
import type { MediaItem } from '../../../../shared/library';
import { Button } from '../../components/ui/button';
import { Poster } from './poster';
import { playMedia } from './play-media';

export function MediaCard({ item }: { item: MediaItem }) {
    const subtitle =
        item.kind === 'tv'
            ? [item.year, `${item.episodes.length} episodes`]
                  .filter(Boolean)
                  .join(' · ')
            : (item.year ?? 'Movie');

    return (
        <article className="group min-w-0">
            <Link
                to={`/title/${item.id}`}
                className="block rounded-lg focus-visible:outline-2 focus-visible:outline-ring"
            >
                <Poster key={item.poster ?? item.id} item={item} />
                <h2
                    className="mt-2 truncate text-sm font-semibold group-hover:text-primary"
                    title={item.name}
                >
                    {item.name}
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">{subtitle}</p>
            </Link>
            {item.kind === 'movie' && (
                <Button
                    variant="outline"
                    size="sm"
                    className="mt-2 w-full"
                    onClick={() => void playMedia(item.id)}
                >
                    <Play className="size-3" /> Play
                </Button>
            )}
        </article>
    );
}
