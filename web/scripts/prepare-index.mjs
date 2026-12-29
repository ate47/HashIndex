// Copy the merged index into public/ and describe it in public/index.json.
// Usage: node scripts/prepare-index.mjs [path/to/all.cdbx]   (default: ../build/all.cdbx)
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { copyFile, mkdir, stat, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const source = process.argv[2] ? resolve(process.argv[2]) : resolve(root, '../build/all.cdbx');

const info = await stat(source).catch(() => {
  console.error(`Index not found: ${source}`);
  process.exit(1);
});

const sha = createHash('sha256');
for await (const chunk of createReadStream(source)) sha.update(chunk);

await mkdir(resolve(root, 'public'), { recursive: true });
await copyFile(source, resolve(root, 'public/all.cdbx'));
await writeFile(
  resolve(root, 'public/index.json'),
  JSON.stringify({ file: 'all.cdbx', size: info.size, sha256: sha.digest('hex') }),
);
console.log(`Index ready (${(info.size / 1e6).toFixed(1)} MB)`);
