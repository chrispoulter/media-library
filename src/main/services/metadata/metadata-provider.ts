import type { MediaItem, Metadata } from '../../../shared/library';
import type { MetadataProviderInfo } from '../../../shared/contracts';

export type MetadataSearchItem = Pick<MediaItem, 'kind' | 'name' | 'year'>;

export interface MetadataProvider {
    readonly info: MetadataProviderInfo;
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
