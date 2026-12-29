import { parseHash } from './cdb.ts';

export interface Replaced {
  text: string;
  /** number of replaced occurrences */
  count: number;
  /** hashes with several known strings, the first one was used */
  ambiguous: { token: string; strings: string[] }[];
}

/**
 * Replace the known hashes of a text, everything else is kept as it is.
 * Hexadecimal words without a prefix (`hash_`, `function_`, `0x`...) are only
 * replaced with `bare`, as they can also be numbers or English words.
 */
export function replaceHashes(text: string, lookup: (hash: bigint) => string[], bare: boolean): Replaced {
  let count = 0;
  const ambiguous = new Map<string, string[]>();

  const replaced = text.replace(/\w+/g, (token) => {
    if (!bare && !/^0x|_/i.test(token)) return token;
    const hash = parseHash(token);
    const strings = hash === null ? [] : lookup(hash);
    if (!strings.length) return token;
    if (strings.length > 1) ambiguous.set(token, strings);
    count++;
    return strings[0];
  });

  return { text: replaced, count, ambiguous: Array.from(ambiguous, ([token, strings]) => ({ token, strings })) };
}
