import type { MediaItem, Metadata } from '../../../shared/library';

export type MetadataSearchItem = Pick<MediaItem, 'kind' | 'name' | 'year'>;

export interface MetadataProvider {
    readonly info: { id: string; name: string };
    search(
        item: MetadataSearchItem,
        token: string,
        signal: AbortSignal
    ): Promise<Metadata | undefined>;
    posterFilename(url: string): string | undefined;
}

export class MetadataRequestError extends Error {
    constructor(
        readonly status: number,
        readonly stopRefresh: boolean
    ) {
        super(`Metadata request returned HTTP ${status}.`);
    }
}
