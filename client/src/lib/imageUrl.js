/**
 * Ask the image route for a smaller copy of an uploaded photo.
 *
 * `/uploads/*` photos are stored at whatever size the admin uploaded (often
 * 1–3 MP phone photos) and are drawn in cards at a few hundred pixels wide.
 * The server resizes them on the fly and caches the result; passing `w` lets a
 * small avatar ask for 80 px instead of the 1200 px default.
 *
 * Only our own upload route understands `w`, so every other path (bundled
 * `/images/*`, remote URLs) is returned unchanged.
 */
export function optimizedImageUrl(src, width) {
  const url = String(src || '');
  const w = Math.round(Number(width) || 0);
  if (!url || w <= 0) return url;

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
  const params = new URLSearchParams(query);
  if (params.has('w')) return url;
  params.set('w', String(Math.min(1600, Math.max(32, w))));
  return `${origin}${pathPart}?${params.toString()}`;
}

export default optimizedImageUrl;
