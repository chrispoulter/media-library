import { createHash } from 'node:crypto';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PosterCache } from './poster-cache';

const url = 'https://image.tmdb.org/t/p/w342/example.png';
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAX+XDSwAAAABJRU5ErkJggg==',
  'base64',
);

function imageResponse() {
  return new Response(new Uint8Array(png), { headers: { 'content-type': 'image/png' } });
}

describe('poster cache', () => {
  let directory: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'poster-cache-'));
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it('downloads once, persists bytes, and serves the same poster after restart', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(imageResponse());
    const cache = new PosterCache(directory, fetcher);
    const signal = new AbortController().signal;

    expect(await cache.get(url)).toBeUndefined();

    const local = await cache.download(url, signal);
    const filename = createHash('sha256').update(url).digest('hex') + '.png';

    expect(local).toBe('media-poster://cache/' + filename);
    expect(await readFile(join(directory, filename))).toEqual(png);
    expect(fetcher).toHaveBeenCalledExactlyOnceWith(
      url,
      expect.objectContaining({ redirect: 'error', signal: expect.any(AbortSignal) }),
    );

    const offline = vi.fn<typeof fetch>().mockRejectedValue(new Error('Offline'));
    const restarted = new PosterCache(directory, offline);

    expect(await restarted.get(url)).toBe(local);
    expect(await restarted.download(url, signal)).toBe(local);
    expect(offline).not.toHaveBeenCalled();

    const response = await restarted.serve(local);

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('image/png');
    expect(Buffer.from(await response.arrayBuffer())).toEqual(png);
  });

  it('rejects non-TMDB URLs and invalid local requests', async () => {
    const fetcher = vi.fn<typeof fetch>();
    const cache = new PosterCache(directory, fetcher);
    const signal = new AbortController().signal;

    await expect(cache.download('https://example.com/poster.png', signal)).rejects.toThrow();
    await expect(
      cache.download('https://image.tmdb.org/t/p/w342/../secret.png', signal),
    ).rejects.toThrow();
    expect(fetcher).not.toHaveBeenCalled();
    expect((await cache.serve('media-poster://cache/../../settings.json')).status).toBe(404);
    expect((await cache.serve('media-poster://other/settings.json')).status).toBe(404);
    expect((await cache.serve('media-poster://cache/' + '0'.repeat(64) + '.png')).status).toBe(404);
  });

  it('does not cache failed or invalid responses and retries on the next download', async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response('not an image', { headers: { 'content-type': 'image/png' } }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(imageResponse());
    const cache = new PosterCache(directory, fetcher);
    const signal = new AbortController().signal;

    await expect(cache.download(url, signal)).rejects.toThrow();
    await expect(cache.download(url, signal)).rejects.toThrow();
    expect(await cache.get(url)).toBeUndefined();
    expect(await readdir(directory)).toEqual([]);
    expect(await cache.download(url, signal)).toMatch(/^media-poster:/);
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it('limits image size and respects cancellation', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(new Uint8Array(5 * 1024 * 1024 + 1), {
        headers: { 'content-type': 'image/png' },
      }),
    );
    const cache = new PosterCache(directory, fetcher);
    const controller = new AbortController();

    await expect(cache.download(url, controller.signal)).rejects.toThrow('maximum image size');
    controller.abort();
    await expect(cache.download(url, controller.signal)).rejects.toThrow();
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(await readdir(directory)).toEqual([]);
  });
});
