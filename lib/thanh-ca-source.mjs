const SOURCE_ORIGIN = 'https://cms.vulehuan.com';
export const VULEHUAN_LIST_URL = SOURCE_ORIGIN + '/vi/tai-nguyen/thanh-ca';
export const VULEHUAN_SOURCE_NAME = 'Vũ Lê Huân — Thánh ca Công giáo (metadata tham chiếu)';

function decodeEntities(value) {
  return value
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
}

function textContent(html) {
  return decodeEntities(String(html)
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim());
}

function splitTitleAndAuthor(label) {
  const text = label.replace(/\s+/g, ' ').trim();
  const delimiters = [...text.matchAll(/\s*[-–—]\s*/g)];
  if (!delimiters.length) return { title: text, author: '' };
  const splitAt = delimiters[delimiters.length - 1].index;
  const title = text.slice(0, splitAt).trim().replace(/[-–—\s]+$/g, '');
  const author = text.slice(splitAt).replace(/^\s*[-–—]\s*/, '').trim();
  if (!title || author.length > 120) return { title: text, author: '' };
  return { title, author };
}

function stableSourceId(pathname) {
  const slug = pathname.split('/').filter(Boolean).at(-1) || '';
  const match = slug.match(/-([A-Za-z0-9]{8,20})$/);
  return match ? match[1] : slug;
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
    if (/\/(?:chu-de|tac-gia|category|author)\//i.test(url.pathname)) continue;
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
  const pageNumbers = [...html.matchAll(/[?&]page=(\d+)/gi)].map((match) => Number(match[1])).filter(Number.isInteger);
  const sourceReportedTotal = Number(
    textContent(html).match(/([\d.,]+)\s+Tổng số thánh ca/i)?.[1]?.replace(/[.,]/g, '') || 0
  ) || null;
  return {
    page,
    items,
    maxLinkedPage: Math.max(page, ...pageNumbers),
    sourceReportedTotal,
  };
}

export async function fetchVulehuanCatalog({
  fetcher = fetch,
  maxPages = 160,
  delayMs = 150,
  onPage = () => {},
} = {}) {
  const all = new Map();
  const pages = [];
  let page = 1;
  let maxLinkedPage = 1;
  let sourceReportedTotal = null;
  while (page <= maxPages && page <= maxLinkedPage) {
    const url = page === 1 ? VULEHUAN_LIST_URL : VULEHUAN_LIST_URL + '?page=' + page;
    let response;
    let lastError;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        response = await fetcher(url, {
          headers: {
            'Accept': 'text/html,application/xhtml+xml',
            'Accept-Language': 'vi,en;q=0.8',
            'User-Agent': 'GocHopAm-ThanhCaMetadataBot/1.0 (+https://github.com/duyuyd/goc-hop-am)',
          },
          signal: AbortSignal.timeout(12000),
        });
        if (!response.ok) throw new Error('Nguồn trả HTTP ' + response.status + ' tại trang ' + page);
        break;
      } catch (error) {
        lastError = error;
        if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, 500 * attempt));
      }
    }
    if (!response?.ok) throw lastError || new Error('Không tải được trang nguồn ' + page);
    const html = await response.text();
    if (/cf-chl-|Just a moment|Attention Required/i.test(html.slice(0, 8000))) {
      throw new Error('Nguồn đang yêu cầu xác minh chống bot; không thể xác thực dữ liệu.');
    }
    const parsed = parseVulehuanListing(html, page);
    if (!parsed.items.length) {
      if (page === 1) throw new Error('Không đọc được mục thánh ca từ trang danh sách nguồn.');
      break;
    }
    for (const item of parsed.items) all.set(item.sourceUrl, item);
    maxLinkedPage = Math.max(maxLinkedPage, parsed.maxLinkedPage);
    sourceReportedTotal ||= parsed.sourceReportedTotal;
    pages.push({ page, itemCount: parsed.items.length, cumulativeUnique: all.size });
    onPage({ page, itemCount: parsed.items.length, cumulativeUnique: all.size, maxLinkedPage });
    if (page >= maxLinkedPage) break;
    page += 1;
    if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
  if (page > maxPages && page <= maxLinkedPage) {
    throw new Error('Vượt giới hạn maxPages=' + maxPages + '; chưa thu thập hết danh mục, không xuất dữ liệu một phần như hoàn tất.');
  }
  if (!all.size) throw new Error('Danh mục nguồn rỗng.');
  return {
    schemaVersion: 1,
    source: {
      name: VULEHUAN_SOURCE_NAME,
      url: VULEHUAN_LIST_URL,
      sourceReportedTotal,
      rights: 'Chỉ nhập metadata tham chiếu. Không sao chép lời, giai điệu, PDF, bản phối hay bản thu; quyền tác phẩm thuộc tác giả/chủ sở hữu.',
    },
    fetchedAt: new Date().toISOString(),
    pageCount: pages.length,
    pages,
    uniqueItemCount: all.size,
    items: [...all.values()],
  };
}
