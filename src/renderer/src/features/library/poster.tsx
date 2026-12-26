import { useState } from 'react';
import { Film, Tv } from 'lucide-react';
import type { MediaItem } from '../../../../shared/library';

export function Poster({ item }: { item: MediaItem }) {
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
