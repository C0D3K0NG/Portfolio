const base = import.meta.env.BASE_URL.replace(/\/?$/, '/');
export const GET = ({ site }) => new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${new URL(base, site)}</loc><lastmod>${new Date().toISOString().slice(0, 10)}</lastmod></url></urlset>\n`, { headers: { 'content-type': 'application/xml' } });
