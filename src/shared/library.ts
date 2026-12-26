export type RefreshMode = 'scan' | 'missing' | 'all';

export interface MediaFile {
    id: string;
    name: string;
    addedAt: number;
}

export interface Episode extends MediaFile {
    filePath: string;
    season: number;
    episode: number;
}

export interface Metadata {
    poster?: string;
    overview?: string;
    year?: string;
}

export interface Movie extends MediaFile, Metadata {
    kind: 'movie';
    filePath: string;
    year?: string;
}

export interface Show extends MediaFile, Metadata {
    kind: 'tv';
    episodes: Episode[];
}

export type MediaItem = Movie | Show;

export interface LibrarySnapshot {
    revision: number;
    items: MediaItem[];
    scanning: boolean;
    warnings: string[];
    metadataStatus: string;
}

export type LibraryChange = Partial<LibrarySnapshot> &
    Pick<LibrarySnapshot, 'revision'>;
