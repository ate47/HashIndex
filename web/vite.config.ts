import { defineConfig } from 'vite';

// repository of the GitHub links in index.html, set by the CI
process.env.VITE_REPOSITORY ||= 'ate47/HashIndex';

export default defineConfig({
  // relative URLs, so the site works under https://<user>.github.io/<repo>/
  base: './',
  worker: { format: 'es' },
});
