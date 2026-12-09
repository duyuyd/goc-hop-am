import { db, json, failure, AppError } from '../../../lib/accounts';
import { ftsQuery } from '../../../lib/thanh-ca-normalize.mjs';
import { publicLimit } from '../../../lib/security';

export const dynamic = 'force-dynamic';

function positiveInt(value: string | null, fallback: number, max: number, label: string): number {
  if (value == null) return fallback;
  if (!/^[1-9]\d*$/.test(value)) throw new AppError(400, `Tham số ${label} không hợp lệ.`);
  return Math.min(Number(value), max);
}

export async function GET(request: Request) {
  try {
    const limited = publicLimit(request, 'hymns', 120);
    if (limited) return limited;

    const params = new URL(request.url).searchParams;
    const database = db();
    const slug = (params.get('slug') || '').trim();
    if (slug) {
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 180) {
        throw new AppError(400, 'Slug thánh ca không hợp lệ.');
      }
      const hymn = await database.prepare(`
        SELECT h.id,h.title,h.slug,h.lyrics,h.chords,h.pdf_url,h.youtube_url,
               h.author_id,a.name AS author,h.topic_id,t.name AS topic,
               h.source_name,h.source_url,h.rights_status,h.review_state
        FROM hymns h
        LEFT JOIN hymn_authors a ON a.id = h.author_id
        LEFT JOIN hymn_topics t ON t.id = h.topic_id
        WHERE h.slug = ?
        LIMIT 1
      `).bind(slug).first();
      return hymn ? json({ hymn }) : json({ error: 'Không tìm thấy Thánh ca.' }, 404);
    }
    const page = positiveInt(params.get('page'), 1, 100_000, 'page');
    const limit = positiveInt(params.get('limit'), 20, 100, 'limit');
    const rawQuery = (params.get('q') || '').trim().slice(0, 120);
    const match = ftsQuery(rawQuery);

    if (rawQuery && !match) {
      return json({ total: 0, page, limit, data: [], query: rawQuery, hasMore: false });
    }

    const where = match ? 'WHERE hymns_fts MATCH ?' : '';
    const binds = match ? [match] : [];
    const [count, rows] = await Promise.all([
      database.prepare(`
        SELECT COUNT(*) AS total
        FROM hymns h
        ${match ? 'JOIN hymns_fts ON hymns_fts.rowid = h.rowid' : ''}
        ${where}
      `).bind(...binds).first<{ total: number }>(),
      database.prepare(`
        SELECT h.id,h.title,h.slug,h.lyrics,h.chords,h.pdf_url,h.youtube_url,
               h.author_id,a.name AS author,h.topic_id,t.name AS topic,
               h.source_name,h.source_url,h.rights_status,h.review_state
        FROM hymns h
        ${match ? 'JOIN hymns_fts ON hymns_fts.rowid = h.rowid' : ''}
        LEFT JOIN hymn_authors a ON a.id = h.author_id
        LEFT JOIN hymn_topics t ON t.id = h.topic_id
        ${where}
        ORDER BY ${match ? 'bm25(hymns_fts), ' : ''}h.title COLLATE NOCASE ASC, h.slug ASC
        LIMIT ? OFFSET ?
      `).bind(...binds, limit, (page - 1) * limit).all(),
    ]);

    const total = Number(count?.total || 0);
    return json({
      total,
      page,
      limit,
      data: rows.results || [],
      query: rawQuery,
      hasMore: page * limit < total,
    });
  } catch (error) {
    return failure(error);
  }
}
