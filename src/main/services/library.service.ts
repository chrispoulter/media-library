import { shell } from 'electron';
import Store from 'electron-store';
import { realpath, stat } from 'node:fs/promises';
import { z } from 'zod';
import type { LibrarySnapshot, MediaItem, Metadata } from '../../shared/library';
import { credentials } from '../infrastructure/credentials';
import type { SettingsService } from './settings.service';
import { isVideo, isWithin, scanMedia, type Playable } from './media-scanner';
import { log } from '../infrastructure/logger';
import { selectMetadata, tmdbSearchUrl } from './tmdb';

const metadataSchema = z.object({
  poster: z.string().optional(),
  overview: z.string().optional(),
  year: z.string().optional(),
});
// New cache namespace: previous title/year matching could contain incorrect posters.
const key = (item: MediaItem) =>
  JSON.stringify(['v2', item.kind, item.name.toLowerCase(), item.year]);

export class LibraryService {
  private readonly secrets = new Store<{ token: string }>({
    name: 'media-credentials',
    defaults: { token: '' },
  });
  private readonly cache = new Store<{ entries: Record<string, Metadata> }>({
    name: 'media-metadata',
    defaults: { entries: {} },
  });
  private snapshot: LibrarySnapshot = {
    items: [],
    scanning: false,
    warnings: [],
    metadataStatus: '',
  };
  private files = new Map<string, Playable>();
  private controller?: AbortController;
  constructor(
    private readonly settings: SettingsService,
    private readonly publish: (snapshot: LibrarySnapshot) => void,
  ) {}
  get() {
    return this.snapshot;
  }
  hasToken() {
    return Boolean(this.secrets.get('token'));
  }
  async setToken(token: string) {
    this.secrets.set('token', token ? await credentials.encrypt(token) : '');
    void this.refresh();
    return this.hasToken();
  }
  private update(patch: Partial<LibrarySnapshot>) {
    this.snapshot = { ...this.snapshot, ...patch };
    this.publish(this.snapshot);
  }
  async refresh(force = false) {
    this.controller?.abort();
    const controller = new AbortController();
    this.controller = controller;
    const { signal } = controller;
    this.files.clear();
    this.update({ items: [], scanning: true, warnings: [], metadataStatus: '' });
    try {
      const scanned = await scanMedia(this.settings.get(), signal);
      signal.throwIfAborted();
      this.files = scanned.files;
      const cached = this.cache.get('entries');
      const entries: Record<string, Metadata> = {};
      for (const item of scanned.items) {
        const result = metadataSchema.safeParse(cached[key(item)]);
        if (result.success) entries[key(item)] = result.data;
      }
      const display = () => scanned.items.map((item) => ({ ...item, ...entries[key(item)] }));
      this.update({ items: display(), warnings: scanned.warnings, scanning: false });
      if (!this.hasToken()) {
        this.update({
          metadataStatus:
            'Add a TMDB read access token in Settings to download posters and descriptions.',
        });
        return;
      }
      let token: string;
      const encryptedToken = this.secrets.get('token');
      try {
        const { result, shouldReEncrypt } = await credentials.decrypt(encryptedToken);
        signal.throwIfAborted();
        token = result;
        if (shouldReEncrypt) {
          try {
            const updated = await credentials.encrypt(token);
            // Do not replace credentials changed or removed during asynchronous work.
            if (!signal.aborted && this.secrets.get('token') === encryptedToken) {
              this.secrets.set('token', updated);
            }
          } catch {
            log.warn('Unable to refresh encrypted TMDB credentials.');
          }
        }
        signal.throwIfAborted();
      } catch {
        if (signal.aborted) return;
        this.update({
          metadataStatus:
            'Unable to access saved TMDB credentials. Re-enter the token in Settings.',
        });
        return;
      }
      const missing = scanned.items.filter((item) => force || !entries[key(item)]?.poster);
      if (!missing.length) {
        this.update({ metadataStatus: 'Metadata up to date.' });
        return;
      }
      let completed = 0;
      let failed = 0;
      let missingPosters = 0;
      for (const item of missing) {
        signal.throwIfAborted();
        this.update({ metadataStatus: `Downloading metadata (${completed}/${missing.length})…` });
        try {
          const res = await fetch(tmdbSearchUrl(item), {
            headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
            signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
          });
          signal.throwIfAborted();
          if (res.status === 401 || res.status === 403 || res.status === 429) {
            this.update({
              metadataStatus: `TMDB returned HTTP ${res.status}. Check your token or try again later.`,
            });
            return;
          }
          if (!res.ok) throw new Error(`TMDB HTTP ${res.status}`);
          const metadata = selectMetadata(item, await res.json());
          signal.throwIfAborted();
          // Clear a stale match when a successful search no longer finds a suitable result.
          entries[key(item)] = metadata ?? {};
          if (!metadata?.poster) missingPosters++;
          this.cache.set('entries', { ...cached, ...entries });
        } catch {
          signal.throwIfAborted();
          failed++;
          log.warn('TMDB request failed for media title', item.kind, item.name);
        }
        completed++;
        this.update({ items: display() });
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
      if (!signal.aborted) {
        const details = [
          missingPosters > 0 ? `${missingPosters} titles without matching posters` : '',
          failed > 0 ? `${failed} failed requests` : '',
        ].filter(Boolean);
        this.update({
          metadataStatus: `Metadata refresh complete.${details.length ? ' ' + details.join('; ') + '.' : ''}`,
        });
      }
    } catch {
      if (signal.aborted) return;
      log.warn('Library scan or metadata retrieval failed');
      this.update({
        scanning: false,
        metadataStatus: 'Unable to refresh library or metadata. Try again.',
      });
    }
  }
  async play(id: string) {
    const file = this.files.get(id);
    if (!file) throw new Error('File is no longer in the library. Rescan and try again.');
    const actual = await realpath(file.path);
    if (!isWithin(file.root, actual) || !isVideo(actual) || !(await stat(actual)).isFile())
      throw new Error('Media file is unavailable.');
    const error = await shell.openPath(actual);
    if (error) throw new Error('Unable to open media in the default player.');
  }
}
