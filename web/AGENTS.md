# Hash Index web app

Static page, published on GitHub Pages at <https://hash.atesab.fr>, that replaces the known hashes of a pasted text with their strings.
Vite + TypeScript, no framework, no server.

## Commands

Run them from `web/`. They need Node 24 or later.

| Command           | Description                       |
| ----------------- | --------------------------------- |
| `npm ci`          | Install the dependencies          |
| `npm run dev`     | Development server                |
| `npm run build`   | Type check and build into `dist/` |
| `npm run preview` | Serve the built site              |
| `npm test`        | Unit tests (`node --test`)        |
| `npm run format`  | Format the code with Prettier     |

`dev` and `build` need the index at `../build/all.cdbx`. From the repository root, with
[atian-cod-tools](https://github.com/ate47/atian-cod-tools):

```powershell
scripts/compile.ps1 -ext cdb
acts dzporter_cdb_merge build/package-cdb build/all.cdbx -c zstd_hc -m
```

## Layout

| File                        | Role                                                             |
| --------------------------- | ---------------------------------------------------------------- |
| `scripts/prepare-index.mjs` | Copies the index into `public/` and writes `index.json`          |
| `src/main.ts`               | UI                                                               |
| `src/worker.ts`             | Web worker: loads the index and converts the text                |
| `src/store.ts`              | Downloads the index and keeps it in the Cache API                |
| `src/cdb.ts`                | Reads the index and looks hashes up (no DOM, testable with Node) |
| `src/replace.ts`            | Replaces the hashes of a text (no DOM)                           |
| `src/messages.ts`           | Messages between the page and the worker                         |

## Index format

CDBX is the [CDB format](../docs/cdb.md) with a zstd frame instead of the LZ4 block: a 16 bytes header (magic, number
of entries, compressed size, decompressed size), then the compressed data. Once decompressed: all the strings
(null terminated), then all the hashes (64 bits, little endian), in the same order.

## Things to know

- The index can't be downloaded from the GitHub releases by the browser (no CORS headers), it has to be part of the
  Pages site.
- `index.json` holds the SHA-256 of the index. It is fetched at every load, the index only when the hash changed.
- Hashes are compared on 60 bits, on load and on lookup. A hash can have several strings.
- The index has millions of entries: don't build a `Map` or an array of strings from it.
- Keep `zstddec` for the decompression. `fzstd` returned corrupted data for this index without any error.
- Keep the URLs relative (`base: './'`), so it works on a custom domain and under `/<repository>/`.
- The GitHub links use the `VITE_REPOSITORY` environment variable (`owner/name`), `ate47/HashIndex` by default.
- The page only has a light theme.
- `public/favicon.png` and `public/apple-touch-icon.png` are cropped from `../docs/logo.png`.
- `public/all.cdbx` and `public/index.json` are generated, don't commit them.

## Deployment

The `pages` job of `.github/workflows/release.yml` builds and deploys the site on `main`. It needs:

- the repository setting _Settings > Pages > Source_ set to _GitHub Actions_;
- the custom domain `hash.atesab.fr` set in _Settings > Pages_, with a DNS `CNAME` record to `<owner>.github.io`;
- a release of atian-cod-tools providing `dzporter_cdb_merge` with the `-c` and `-m` options.
