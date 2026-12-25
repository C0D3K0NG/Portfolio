// The name and icon used when someone adds the site to their home screen
import { content } from '../content.js';
const base = import.meta.env.BASE_URL.replace(/\/?$/, '/');
export const GET = () => new Response(JSON.stringify({
  name: content.share.title, short_name: 'Rajdeep', description: content.share.text, start_url: base, scope: base, display: 'browser', background_color: '#000000', theme_color: '#000000',
  icons: [{ src: `${base}icon.svg`, sizes: 'any', type: 'image/svg+xml' }, { src: `${base}icon-512.png`, sizes: '512x512', type: 'image/png', purpose: 'any maskable' }],
}), { headers: { 'content-type': 'application/manifest+json' } });
