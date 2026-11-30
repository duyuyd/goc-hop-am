import {foldText} from '../text.js';

// The category names are navigation labels. Counts and result records always come from catalog.json.
export const SHEET_GENRES = [
  'Nhạc Vàng', 'Nhạc Trữ tình', 'Nhạc Trẻ', 'Nhạc Quê hương',
  'Nhạc Ngoại lời Việt', 'Nhạc Đỏ', 'Nhạc Dân ca', 'Nhạc Quốc tế',
  'Nhạc Học trò', 'Nhạc Thiếu nhi', 'Nhạc Thánh ca', 'Nhạc Phật giáo',
  'Nhạc Chế - Vui',
];

export const normalizeScoreText = value => foldText(String(value || ''))
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export function scorePreview(score) {
  if (score?.source !== 'commons' || !/^(?:png|jpg|jpeg|webp)$/.test(score.format)) return null;
  const path = score.asset;
  if (typeof path !== 'string' || !/^files\/commons-[0-9]+-[a-f0-9]{10}\.(?:png|jpg|jpeg|webp)$/.test(path)) return null;
  return '/ban-pho/' + path;
}

export function genreCounts(items) {
  const counts = new Map();
  for (const item of items) {
    if (typeof item.genre !== 'string' || !item.genre.trim()) continue;
    counts.set(item.genre, (counts.get(item.genre) || 0) + 1);
  }
  return SHEET_GENRES.map(name => ({name, count: counts.get(name) || 0}));
}

export function filterScores(items, {query = '', source = '', genre = '', sort = 'catalog'} = {}) {
  const words = normalizeScoreText(query).split(' ').filter(Boolean);
  const found = items.filter(score => {
    if (source === 'nhac-tre' && score.genre !== 'Nhạc Trẻ') return false;
    if (source === 'commons' && (score.source !== 'commons' || score.genre === 'Nhạc Trẻ')) return false;
    if (source && source !== 'nhac-tre' && source !== 'commons' && score.source !== source) return false;
    if (genre && score.genre !== genre) return false;
    const haystack = score.searchText || normalizeScoreText(
      [score.title, score.author, score.lyricist, score.opus, score.instrument, score.genre].filter(Boolean).join(' ')
    );
    return words.every(word => haystack.includes(word));
  });
  if (sort === 'az') found.sort((a, b) => a.title.localeCompare(b.title, 'vi'));
  if (sort === 'za') found.sort((a, b) => b.title.localeCompare(a.title, 'vi'));
  return found;
}

export function galleryPage(items, requestedPage, pageSize = 24) {
  const size = Math.max(1, Math.min(50, Math.floor(pageSize) || 24));
  const totalPages = Math.ceil(items.length / size);
  const page = Math.max(0, Math.min(Math.floor(requestedPage) || 0, Math.max(0, totalPages - 1)));
  const start = page * size;
  const first = Math.max(0, page - 2);
  const last = Math.min(totalPages, Math.max(5, page + 3));
  return {page, totalPages, rows: items.slice(start, start + size),
    indexes: Array.from({length: Math.max(0, last - first)}, (_, index) => first + index)};
}
