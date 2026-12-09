const SOURCE_ORIGIN = 'https://cms.vulehuan.com';
export const VULEHUAN_LIST_URL = SOURCE_ORIGIN + '/vi/tai-nguyen/thanh-ca';
export const VULEHUAN_SOURCE_NAME = 'Vũ Lê Huân — Thánh ca Công giáo (metadata tham chiếu)';

function decodeEntities(value) {
  // Decode each source entity exactly once; sequential replacements can double-decode.
  return String(value).replace(/&(?:nbsp|#160|amp|quot|apos|lt|gt|#\d+|#x[\da-f]+);/gi, entity => {
    const named = {
      '&nbsp;': ' ', '&#160;': ' ', '&amp;': '&', '&quot;': '"',
      '&#39;': "'", '&apos;': "'", '&lt;': '<', '&gt;': '>',
    };
    const direct = named[entity.toLowerCase()];
    if (direct !== undefined) return direct;
    const numeric = entity.match(/^&#(x[\da-f]+|\d+);$/i);
    if (!numeric) return entity;
    const codePoint = numeric[1][0].toLowerCase() === 'x'
      ? parseInt(numeric[1].slice(1), 16)
      : Number(numeric[1]);
    try { return String.fromCodePoint(codePoint); } catch { return '\\uFFFD'; }
  });
}

function textContent(html) {
  return decodeEntities(String(html)
    .replace(/<script\\b[^>]*>[\\s\\S]*?<\\/script[\\s][^>]*>/gi, ' ')
    .replace(/<style\\b[^>]*>[\\s\\S]*?<\\/style[\\s][^>]*>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim());
}

function stableSourceId(pathname) {
  const slug = pathname.split('/').filter(Boolean).at(-1) || '';
  const match = slug.match(/-([A-Za-z0-9]{8,20})$/);
  return match ? match[1] : slug;
}

function splitTitleAndAuthor(label) {
  const text = label.replace(/\s+/g, ' ').trim();
  const delimiters = [...text.matchAll(/\s*[-–—]\s*/g)];
  if (!delimiters.length) return { title: text, author: '' };
  const splitAt = delimiters[delimiters.length - 1].index;
  const title = text.slice(0, splitAt).trim().replace(/[-–—\s]+$/g, '');
  const author = text.slice(splitAt).replace(/^\s*[-–—]\s*/, '').trim();
  if (!title || author.length > 140) return { title: text, author: '' };
  return { title, author };
}

function parseSourceRows(html) {
  const main = String(html).split(/<h[23]\b[^>]*>\s*Tổng quan/i)[0]
    .split(/<h[23]\b[^>]*>\s*Phân loại/i)[0];
  const paragraphs = [...main.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)]
    .map(match => textContent(match[1]))
    .filter(label => label && label.length <= 260 && /\s[-–—]\s*/.test(label));
  return paragraphs;
}

export function parseVulehuanListing(html, page = 1) {
  const items = [];
  const seen = new Set();
  const anchorPattern = /<a\b([^>]*?)href\s*=\s*(["'])(.*?)\2([^>]*)>([\s\S]*?)<\/a\s*>/gi;
  for (const match of html.matchAll(anchorPattern)) {
    const href = decodeEntities(match[3]).trim();
    let url;
    try { url = new URL(href, SOURCE_ORIGIN); } catch { continue; }
    if (url.origin !== SOURCE_ORIGIN || !url.pathname.startsWith('/vi/tai-nguyen/thanh-ca/')) continue;
    if (/\/(?:chu-de|tac-gia|category|author|imprimatur)(?:\/|$)/i.test(url.pathname)) continue;
    const sourceId = stableSourceId(url.pathname);
    if (!sourceId || sourceId.length < 8) continue;
    const sourceUrl = url.origin + url.pathname;
    if (seen.has(sourceUrl)) continue;
    const label = textContent(match[5]);
    if (!label || label.length > 260) continue;
    const { title, author } = splitTitleAndAuthor(label);
    if (!title || title.length > 240) continue;
    seen.add(sourceUrl);
    items.push({
      sourceId,
      title,
      author,
      sourceUrl,
      sourceName: VULEHUAN_SOURCE_NAME,
      rightsStatus: 'metadata-reference-only',
      reviewState: 'metadata-only',
      lyrics: '',
      chords: '',
      pdfUrl: null,
      youtubeUrl: null,
      topic: null,
      seasons: [],
      massPositions: [],
    });
  }
  const pageNumbers = [...html.matchAll(/[?&]page=(\d+)/gi)].map(match => Number(match[1])).filter(Number.isInteger);
  const sourceReportedTotal = Number(
    textContent(html).match(/([\d.,]+)\s+Tổng số thánh ca/i)?.[1]?.replace(/[.,]/g, '') || 0
  ) || null;
  return {
    page,
    items,
    sourceReportedTotal,
    maxLinkedPage: Math.max(page, ...pageNumbers),
  };
}

async function fetchHtml(url, fetcher) {
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await fetcher(url, {
        headers: {
          Accept: 'text/html,application/xhtml+xml',
          'Accept-Language': 'vi,en;q=0.8',
          'User-Agent': 'GocHopAm-ThanhCaMetadataBot/1.0 (+https://github.com/duyuyd/goc-hop-am)',
        },
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) throw new Error('Nguồn trả HTTP ' + response.status + ' tại ' + url);
      const html = await response.text();
      if (/cf-chl-|Just a moment|Attention Required/i.test(html.slice(0, 8000))) {
        throw new Error('Nguồn yêu cầu xác minh chống bot; không thể xác thực dữ liệu.');
      }
      return html;
    } catch (error) {
      lastError = error;
      if (attempt < 3) await new Promise(resolve => setTimeout(resolve, 400 * attempt));
    }
  }
  throw lastError || new Error('Không tải được trang nguồn: ' + url);
}

export async function fetchVulehuanCatalog({
  fetcher = fetch,
  maxPages = 160,
  concurrency = 6,
  onPage = () => {},
} = {}) {
  const firstHtml = await fetchHtml(VULEHUAN_LIST_URL, fetcher);
  const first = parseVulehuanListing(firstHtml, 1);
  if (!first.items.length || !first.sourceReportedTotal) {
    throw new Error('Không xác định được danh sách và tổng số thánh ca từ trang nguồn đầu tiên.');
  }
  const totalPages = Math.ceil(first.sourceReportedTotal / Math.max(1, first.items.length));
  if (totalPages > maxPages) {
    throw new Error('Nguồn có ' + totalPages + ' trang, vượt giới hạn maxPages=' + maxPages + '.');
  }
  const pages = [first];
  const pageNumbers = Array.from({length: totalPages - 1}, (_, index) => index + 2);
  const batchSize = Math.max(1, Math.min(10, concurrency));
  for (let start = 0; start < pageNumbers.length; start += batchSize) {
    const batch = pageNumbers.slice(start, start + batchSize);
    const parsed = await Promise.all(batch.map(async page => {
      const url = VULEHUAN_LIST_URL + '?page=' + page;
      const html = await fetchHtml(url, fetcher);
      return parseVulehuanListing(html, page);
    }));
    pages.push(...parsed);
    for (const result of parsed) {
      onPage({page:result.page,itemCount:result.items.length,cumulativeUnique:pages.reduce((sum,p)=>sum+p.items.length,0),maxLinkedPage:totalPages});
    }
  }
  pages.sort((a,b)=>a.page-b.page);
  const all = new Map();
  for (const parsed of pages) {
    if (!parsed.items.length) throw new Error('Trang ' + parsed.page + ' không có bản ghi; từ chối xác nhận dữ liệu thiếu.');
    for (const item of parsed.items) all.set(item.sourceUrl,item);
  }
  if (all.size !== first.sourceReportedTotal) {
    throw new Error('Đối chiếu nguồn không khớp: công bố ' + first.sourceReportedTotal + ', crawl được ' + all.size + ' URL duy nhất. Không xuất dữ liệu thiếu.');
  }
  return {
    schemaVersion:1,
    source:{
      name:VULEHUAN_SOURCE_NAME,
      url:VULEHUAN_LIST_URL,
      sourceReportedTotal:first.sourceReportedTotal,
      rights:'Chỉ metadata tham chiếu có link về trang tác phẩm. Không sao chép lời, giai điệu, PDF, bản phối hay bản thu; quyền tác phẩm thuộc tác giả/chủ sở hữu.',
    },
    fetchedAt:new Date().toISOString(),
    pageCount:pages.length,
    pages:pages.map(p=>({page:p.page,itemCount:p.items.length})),
    uniqueItemCount:all.size,
    items:[...all.values()],
  };
}
