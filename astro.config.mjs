import { defineConfig } from 'astro/config';

// The published address. SITE_BASE is only needed when the site is served from a folder instead of its own domain.
export default defineConfig({
  site: 'https://rajdeep616.is-a.dev',
  base: process.env.SITE_BASE ?? '/',
});
