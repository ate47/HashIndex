// Keeps the compressed index on the user's computer with the Cache API.

export interface Manifest {
  file: string;
  size: number;
  sha256: string;
}

export type Progress = (received: number, total: number) => void;

const CACHE = 'hash-index';

export async function loadIndexFile(
  baseUrl: string,
  onProgress: Progress,
): Promise<{ data: ArrayBuffer; offline: boolean }> {
  const cache = await caches.open(CACHE);
  const manifestUrl = new URL('index.json', baseUrl).href;

  let manifest: Manifest;
  let offline = false;
  try {
    const response = await fetch(manifestUrl, { cache: 'no-store' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    manifest = await response.json();
  } catch (error) {
    const saved = await cache.match(manifestUrl);
    if (!saved) throw new Error(`Can't reach the index: ${error}`);
    manifest = await saved.json();
    offline = true;
  }

  const url = new URL(`${manifest.file}?v=${manifest.sha256}`, baseUrl).href;
  const cached = await cache.match(url);
  if (cached) return { data: await cached.arrayBuffer(), offline };
  if (offline) throw new Error('Offline and the index was never downloaded');

  const data = await download(url, manifest, onProgress);
  try {
    await cache.put(url, new Response(data));
    await cache.put(manifestUrl, new Response(JSON.stringify(manifest)));
    // drop the previous versions, only once the new one is saved
    for (const request of await cache.keys()) {
      if (request.url !== url && request.url !== manifestUrl) await cache.delete(request);
    }
  } catch (error) {
    console.warn('The index could not be saved, it will be downloaded again next time', error);
  }
  return { data, offline };
}

async function download(url: string, manifest: Manifest, onProgress: Progress): Promise<ArrayBuffer> {
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok || !response.body) throw new Error(`Download failed: HTTP ${response.status}`);

  const data = new Uint8Array(manifest.size);
  const reader = response.body.getReader();
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (received + value.length > data.length) throw new Error('Downloaded index has the wrong size');
    data.set(value, received);
    received += value.length;
    onProgress(received, manifest.size);
  }

  const digest = await crypto.subtle.digest('SHA-256', data);
  const sha256 = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  if (received !== manifest.size || sha256 !== manifest.sha256) {
    throw new Error('Downloaded index is corrupted, reload the page to retry');
  }
  return data.buffer;
}
