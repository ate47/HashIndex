import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { zstdCompressSync } from 'node:zlib';
import { HashIndex, parseHash } from '../src/cdb.ts';
import { replaceHashes } from '../src/replace.ts';

test('reads a cdbx file', async () => {
  const hashes = Buffer.alloc(16);
  hashes.writeBigUInt64LE(0xf000000000001a2bn, 0); // the top 4 bits are ignored
  hashes.writeBigUInt64LE(0x1a2bn, 8);
  const data = Buffer.concat([Buffer.from('first\0second\0'), hashes]);
  const compressed = zstdCompressSync(data);
  const header = Buffer.alloc(16);
  [0x42444e50, 2, compressed.length, data.length].forEach((v, i) => header.writeUInt32LE(v, i * 4));
  const file = new Uint8Array(Buffer.concat([header, compressed]));

  assert.deepEqual((await HashIndex.load(file.buffer)).lookup(0x1a2bn).sort(), ['first', 'second']);
});

test('parseHash', () => {
  for (const text of ['1a2b', '0x1A2B', 'hash_1a2b', 'script_1a2b']) assert.equal(parseHash(text), 0x1a2bn);
  assert.equal(parseHash('hello'), null);
});

const sample = new URL('../../build/all.cdbx', import.meta.url);

test('resolves every row of the csv source', { skip: !existsSync(sample) }, async () => {
  const file = readFileSync(sample);
  const index = await HashIndex.load(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
  const lines = readFileSync(new URL('../../hashes/scr/bo4.csv', import.meta.url), 'utf8').split(/\r?\n/);
  const missing = lines.filter((line) => {
    const comma = line.indexOf(',');
    return comma > 0 && !index.lookup(BigInt(`0x${line.slice(0, comma)}`)).includes(line.slice(comma + 1));
  });
  assert.equal(missing.length, 0);
});

test('replaceHashes keeps the rest of the text', () => {
  const known = new Map([
    [0x1a2bn, ['name']],
    [0xaddn, ['other', 'second']],
  ]);
  const lookup = (hash: bigint) => known.get(hash) ?? [];
  const text = 'x = #"hash_1a2b";\n  function_add(0x1a2b, add, hash_ffff);';

  const result = replaceHashes(text, lookup, false);
  assert.equal(result.text, 'x = #"name";\n  other(name, add, hash_ffff);');
  assert.equal(result.count, 3);
  assert.deepEqual(result.ambiguous, [{ token: 'function_add', strings: ['other', 'second'] }]);
  assert.match(replaceHashes(text, lookup, true).text, /other\(name, other, hash_ffff\)/);
});
