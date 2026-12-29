// CDBX: the CDB format (see docs/cdb.md) with a zstd frame instead of an LZ4 block.
// No DOM usage here, so it can be tested with Node.

// The official zstd decoder as WebAssembly: fzstd silently corrupted this file.
import { ZSTDDecoder } from 'zstddec';

const MAGIC = 0x42444e50;
const HEADER_SIZE = 16;

/**
 * In-memory lookup table. With millions of entries, a Map of strings is too heavy:
 * the decompressed bytes are kept as they are and strings are only decoded on a match.
 */
export class HashIndex {
  readonly count: number;
  private data: Uint8Array;
  private view: DataView;
  private hashStart: number;
  private offsets: Uint32Array; // entry -> string start
  private table: Uint32Array; // open addressing, entry + 1 (0 = empty)
  private shift: number;
  private decoder = new TextDecoder();

  static async load(file: ArrayBuffer): Promise<HashIndex> {
    const zstd = new ZSTDDecoder();
    await zstd.init();
    return new HashIndex(file, zstd);
  }

  private constructor(file: ArrayBuffer, zstd: ZSTDDecoder) {
    const header = new DataView(file);
    if (file.byteLength < HEADER_SIZE || header.getUint32(0, true) !== MAGIC) {
      throw new Error('Not a CDBX file');
    }
    this.count = header.getUint32(4, true);
    const compressedSize = header.getUint32(8, true);
    const size = header.getUint32(12, true);
    if (HEADER_SIZE + compressedSize > file.byteLength) throw new Error('Truncated CDBX file');

    this.data = zstd.decode(new Uint8Array(file, HEADER_SIZE, compressedSize), size);
    if (this.data.length !== size) throw new Error('Corrupted zstd data');
    this.view = new DataView(this.data.buffer, this.data.byteOffset, this.data.byteLength);

    // all the strings come first, then all the hashes
    this.offsets = new Uint32Array(this.count);
    let pos = 0;
    for (let i = 0; i < this.count; i++) {
      this.offsets[i] = pos;
      const end = this.data.indexOf(0, pos);
      if (end === -1) throw new Error('Corrupted CDB strings');
      pos = end + 1;
    }
    this.hashStart = pos;
    if (pos + this.count * 8 > size) throw new Error('Corrupted CDB hashes');

    const bits = Math.max(4, Math.ceil(Math.log2(this.count * 2 + 1)));
    this.shift = 32 - bits;
    this.table = new Uint32Array(2 ** bits);
    const mask = this.table.length - 1;
    for (let i = 0; i < this.count; i++) {
      let slot = this.slot(this.low(i), this.high(i));
      while (this.table[slot] !== 0) slot = (slot + 1) & mask;
      this.table[slot] = i + 1;
    }
  }

  /** Size of the buffers kept by the index, in bytes. */
  get memoryUsage(): number {
    return this.data.byteLength + this.offsets.byteLength + this.table.byteLength;
  }

  /** All the strings known for a hash, compared on 60 bits. */
  lookup(hash: bigint): string[] {
    const low = Number(hash & 0xffffffffn);
    const high = Number((hash >> 32n) & 0x0fffffffn);
    const mask = this.table.length - 1;
    const found = new Set<string>();

    for (let slot = this.slot(low, high); this.table[slot] !== 0; slot = (slot + 1) & mask) {
      const i = this.table[slot] - 1;
      if (this.low(i) === low && this.high(i) === high) found.add(this.string(i));
    }
    return [...found];
  }

  private low(i: number): number {
    return this.view.getUint32(this.hashStart + i * 8, true);
  }

  private high(i: number): number {
    return this.view.getUint32(this.hashStart + i * 8 + 4, true) & 0x0fffffff;
  }

  private slot(low: number, high: number): number {
    return Math.imul(low ^ Math.imul(high, 0x85ebca6b), 0x9e3779b1) >>> this.shift;
  }

  private string(i: number): string {
    const start = this.offsets[i];
    return this.decoder.decode(this.data.subarray(start, this.data.indexOf(0, start)));
  }
}

/** Read a hash written as `1a2b`, `0x1a2b` or with a prefix like `hash_1a2b`. */
export function parseHash(token: string): bigint | null {
  const match = /^(?:0x|(?:[a-z]+_)+)?([0-9a-f]{1,16})$/i.exec(token);
  return match ? BigInt(`0x${match[1]}`) : null;
}
