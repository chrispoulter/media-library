export interface MediaFile {
  id: string;
  name: string;
  addedAt: number;
}

export interface Episode extends MediaFile {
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
  year?: string;
}

export interface Show extends MediaFile, Metadata {
  kind: 'tv';
  episodes: Episode[];
}

export type MediaItem = Movie | Show;

export interface LibrarySnapshot {
  items: MediaItem[];
  scanning: boolean;
  warnings: string[];
  metadataStatus: string;
}
