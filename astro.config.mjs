import { defineConfig } from 'astro/config';

// The published address. SITE_BASE is only set when building for GitHub Pages, which serves from /Portfolio/.
export default defineConfig({
  site: 'https://c0d3k0ng.github.io',
  base: process.env.SITE_BASE ?? '/',
});
