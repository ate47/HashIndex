// Download, decompression and lookups run here to keep the page responsive.
import { HashIndex } from './cdb.ts';
import type { FromWorker, ToWorker } from './messages.ts';
import { replaceHashes } from './replace.ts';
import { loadIndexFile } from './store.ts';

let index: HashIndex | undefined;

const send = (message: FromWorker) => postMessage(message);

async function load(baseUrl: string) {
  send({ type: 'status', text: 'Checking the index…' });
  const { data, offline } = await loadIndexFile(baseUrl, (received, total) => {
    const mb = (n: number) => (n / 1e6).toFixed(1);
    send({
      type: 'status',
      text: `Downloading ${mb(received)} / ${mb(total)} MB`,
      progress: received / total,
    });
  });
  send({ type: 'status', text: 'Decompressing and indexing…' });
  index = await HashIndex.load(data);
  send({ type: 'ready', count: index.count, memory: index.memoryUsage, offline });
}

onmessage = async ({ data }: MessageEvent<ToWorker>) => {
  try {
    if (data.type === 'load') {
      await load(data.baseUrl);
    } else if (index) {
      const table = index;
      const replaced = replaceHashes(data.text, (hash) => table.lookup(hash), data.bare);
      send({ type: 'replaced', id: data.id, ...replaced });
    }
  } catch (error) {
    send({ type: 'error', text: error instanceof Error ? error.message : String(error) });
  }
};
