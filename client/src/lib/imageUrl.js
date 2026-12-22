/**
 * Ask the image route for an optimised copy of an uploaded photo.
 *
 * `/uploads/*` photos are stored at whatever size the admin uploaded (often
 * 1–3 MP phone photos) and are drawn in cards at a few hundred pixels wide.
 * The server resizes them on the fly, serves WebP, and caches the result.
 *
 * The URL is rewritten to `/api/upload/img/<file>` because the old `/uploads/`
 * URLs of existing photos are pinned in the CDN cache with their original
 * full-size bytes (a query string does not break that cache). The new path
 * always reaches the resize step. Passing `width` asks for that many pixels;
 * without it the server sends its 1200 px default.
 *
 * Only our own upload URLs are rewritten; every other path (bundled
 * `/images/*`, remote URLs) is returned unchanged.
 */
export function optimizedImageUrl(src, width) {
  const url = String(src || '');
  if (!url) return url;

  let pathname = url;
  let origin = '';
  if (/^https?:\/\//i.test(url)) {
    try {
      const parsed = new URL(url);
      if (!/^(americanfuturetechllc\.com|www\.americanfuturetechllc\.com)$/i.test(parsed.hostname)) return url;
      origin = parsed.origin;
      pathname = `${parsed.pathname}${parsed.search}`;
    } catch (error) {
      return url;
    }
  }
  if (!pathname.startsWith('/uploads/')) return url;

  const [pathPart, query = ''] = pathname.split('?');
  const filename = pathPart.slice('/uploads/'.length);
  if (!filename) return url;
  // URL-safe base64 token: the platform's image cache answers any path that
  // ends in an existing `.jpeg`/`.png` name with the old full-size bytes, so
  // the filename is encoded and only our route resolves it.
  const token = btoa(filename).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const params = new URLSearchParams(query);
  const w = Math.round(Number(width) || 0);
  if (w > 0 && !params.has('w')) params.set('w', String(Math.min(1600, Math.max(32, w))));
  const qs = params.toString();
  return `${origin}/api/upload/img/${token}${qs ? `?${qs}` : ''}`;
}

export default optimizedImageUrl;
