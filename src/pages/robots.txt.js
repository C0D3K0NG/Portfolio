const base = import.meta.env.BASE_URL.replace(/\/?$/, '/');
export const GET = ({ site }) => new Response(`User-agent: *\nAllow: /\n\nSitemap: ${new URL(`${base}sitemap.xml`, site)}\n`);
