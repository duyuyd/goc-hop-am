const ORIGIN = 'https://hopamviet.vn';
const REF_PREFIX = 'goc-bai:';

export function catalogSongRef(value) {
  try {
    const url = new URL(value);
    if (url.origin !== ORIGIN || url.username || url.password || url.port || url.search || url.hash) return null;
    const match = /^\/chord\/song\/([a-z0-9-]{1,180})\/([A-Za-z0-9]{1,32})\.html$/.exec(url.pathname);
    return match ? REF_PREFIX + match[1] + ':' + match[2] : null;
  } catch {
    return null;
  }
}

export function parseCatalogSongRef(value) {
  if (typeof value !== 'string' || value.length > 240) return null;
  const match = /^goc-bai:([a-z0-9-]{1,180}):([A-Za-z0-9]{1,32})$/.exec(value);
  if (!match) return null;
  const [, slug, id] = match;
  return {slug, id, url: ORIGIN + '/chord/song/' + slug + '/' + id + '.html'};
}

export function publicSongRecord(song) {
  if (!song || typeof song !== 'object' || Array.isArray(song)) return song;
  const {source, sourceUrl, ...safe} = song;
  const url = catalogSongRef(typeof song.url === 'string' ? song.url : sourceUrl);
  return url ? {...safe, url} : safe;
}

export function publicCatalog(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return data;
  const {source, sourceUrl, items, featured, ...safe} = data;
  return {
    ...safe,
    ...(Array.isArray(items) ? {items: items.map(publicSongRecord)} : {}),
    ...(Array.isArray(featured) ? {featured: featured.map(publicSongRecord)} : {}),
  };
}
