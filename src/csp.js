// What the published pages may load and run: only their own files. Anything injected is refused.
// Inline style attributes are allowed because the page sets positions with them.
export const csp = [
  "default-src 'none'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "font-src 'self'",
  "img-src 'self' data: blob:", "media-src 'self'", "connect-src 'self'", "manifest-src 'self'",
  "base-uri 'none'", "form-action 'none'",
].join('; ');
