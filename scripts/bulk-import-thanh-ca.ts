import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { normalizeVietnamese } from '../lib/thanh-ca-normalize.mjs';

type SourceItem = {
  sourceId: string;
  title: string;
  author?: string;
  sourceUrl: string;
  sourceName?: string;
  rightsStatus?: string;
  lyrics?: string;
  chords?: string;
  pdfUrl?: string | null;
  youtubeUrl?: string | null;
};
type SourceFile = {
  source?: { name?: string; url?: string; sourceReportedTotal?: number | null; rights?: string };
  fetchedAt?: string;
  uniqueItemCount?: number;
  items?: SourceItem[];
};

function arg(name: string, fallback: string): string {
  const index = process.argv.indexOf('--' + name);
  return index >= 0 && process.argv[index + 1] ? process.argv[index + 1] : fallback;
}
function sha(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}
function sql(value: unknown): string {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return "'" + String(value).replace(/'/g, "''") + "'";
}
function stableSlug(item: SourceItem): string {
  const pathSlug = new URL(item.sourceUrl).pathname.split('/').filter(Boolean).at(-1) || '';
  return 'vulehuan-' + pathSlug.toLowerCase().replace(/[^a-z0-9-]+/g, '-').slice(0, 150) +
    '-' + sha(item.sourceUrl).slice(0, 10);
}
const insertMode = process.argv.includes('--insert-ignore') ? 'ignore' : 'upsert';
const useRemote = process.argv.includes('--remote');

function d1(args: string[]): string {
  const result = spawnSync('npx', ['wrangler', 'd1', 'execute', database, ...(useRemote ? ['--remote'] : ['--local']), '--config', config, ...args], {
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
    env: process.env,
  });
  if (result.status !== 0) {
    throw new Error('Wrangler D1 command failed: ' + (result.stderr || result.stdout || 'unknown error'));
  }
  return result.stdout || '';
}
function parseCount(output: string): number {
  try {
    const jsonStart = output.indexOf('[');
    const parsed = JSON.parse(jsonStart >= 0 ? output.slice(jsonStart) : output);
    const visit = (value: unknown): number | null => {
      if (!value || typeof value !== 'object') return null;
      if (Array.isArray(value)) {
        for (const item of value) { const found = visit(item); if (found !== null) return found; }
        return null;
      }
      const obj = value as Record<string, unknown>;
      for (const key of ['total', 'count', 'COUNT(*)']) {
        if (typeof obj[key] === 'number') return obj[key] as number;
        if (typeof obj[key] === 'string' && /^\d+$/.test(obj[key] as string)) return Number(obj[key]);
      }
      for (const child of Object.values(obj)) { const found = visit(child); if (found !== null) return found; }
      return null;
    };
    const found = visit(parsed);
    if (found !== null) return found;
  } catch { /* fall back to Wrangler's human-readable table output */ }
  const rows = [...output.matchAll(/\|\s*(\d+)\s*\|/g)];
  if (rows.length) return Number(rows.at(-1)?.[1]);
  throw new Error('Không đọc được kết quả COUNT từ Wrangler: ' + output.slice(-1200));
}

const input = resolve(arg('input', 'data/thanh-ca/real-hymns.json'));
const database = arg('db', process.env.D1_DATABASE_NAME || 'thanh-ca-test');
const config = resolve(arg('config', 'wrangler.bulk-import.toml'));
const content = JSON.parse(await readFile(input, 'utf8')) as SourceFile;
if (!Array.isArray(content.items) || content.items.length === 0) {
  throw new Error('File dữ liệu nguồn không có bài thánh ca thực để nhập.');
}
if (content.items.length !== content.source?.sourceReportedTotal || content.uniqueItemCount !== content.items.length) {
  throw new Error('Snapshot total does not match its declared source count; refusing import.');
}
if (!content.source?.url || !content.source.url.startsWith('https://cms.vulehuan.com/')) {
  throw new Error('Nguồn metadata không nằm trong allowlist đã kiểm chứng.');
}

const unique = new Map<string, SourceItem>();
for (const item of content.items) {
  if (!item || typeof item.title !== 'string' || !item.title.trim() ||
      typeof item.sourceUrl !== 'string' ||
      !item.sourceUrl.startsWith('https://cms.vulehuan.com/vi/tai-nguyen/thanh-ca/')) continue;
  const key = item.sourceUrl.split('#')[0];
  if (!unique.has(key)) unique.set(key, item);
}
const items = [...unique.values()];
if (!items.length) throw new Error('Không có metadata nào vượt qua kiểm tra nguồn.');
const sourceName = content.source.name || 'Vũ Lê Huân — Thánh ca Công giáo (metadata tham chiếu)';
const rightsNote = content.source.rights ||
  'Chỉ metadata tham chiếu; không sao chép lời, giai điệu, PDF hoặc bản ghi âm.';

const beforeOutput = d1(['--command', "SELECT COUNT(*) AS total FROM hymns WHERE source_name = " + sql(sourceName) + ';', '--json']);
const beforeCount = parseCount(beforeOutput);
const authors = new Map<string, string>();
for (const item of items) {
  const author = (item.author || '').trim().slice(0, 180);
  const normalized = normalizeVietnamese(author);
  if (author && normalized && !authors.has(normalized)) authors.set(normalized, author);
}

const authorRows = [...authors.entries()];
for (let start = 0; start < authorRows.length; start += 60) {
  const rows = authorRows.slice(start, start + 60).map(([normalizedName, name]) => {
    const id = 'hya_' + sha(normalizedName).slice(0, 24);
    const now = Date.now();
    return '(' + [sql(id), sql(name), sql(normalizedName), sql(now), sql(now)].join(',') + ')';
  });
  const statement = `INSERT INTO hymn_authors (id,name,normalized_name,created_at,updated_at)
    VALUES ${rows.join(',')}
    ON CONFLICT(normalized_name) DO UPDATE SET name=excluded.name,updated_at=excluded.updated_at;`;
  const file = join(tmpdir(), 'goc-hop-am-hymn-authors-' + start + '.sql');
  await writeFile(file, statement, 'utf8');
  d1(['--file', file]);
}

const imported = [];
for (const item of items) {
  const authorName = (item.author || '').trim().slice(0, 180);
  const authorId = authorName ? 'hya_' + sha(normalizeVietnamese(authorName)).slice(0, 24) : null;
  const id = 'hymn_' + sha(item.sourceUrl).slice(0, 32);
  const slug = stableSlug(item);
  const title = item.title.trim().slice(0, 240);
  const sourceUrl = item.sourceUrl.split('#')[0];
  const now = Date.now();
  imported.push([
    sql(id), sql(title), sql(slug), "''", "''", 'NULL', 'NULL',
    sql(authorId), 'NULL', sql(normalizeVietnamese([title, authorName].filter(Boolean).join(' '))),
    sql(sourceName), sql(sourceUrl), sql('metadata-reference-only'), sql(rightsNote),
    sql('metadata-only'), sql(now), sql(now),
  ]);
}
for (let start = 0; start < imported.length; start += 40) {
  const rows = imported.slice(start, start + 40).map((values) => '(' + values.join(',') + ')');
  const statement = insertMode === 'ignore'
    ? `INSERT OR IGNORE INTO hymns (
        id,title,slug,lyrics,chords,pdf_url,youtube_url,author_id,topic_id,search_vector,
        source_name,source_url,rights_status,rights_note,review_state,created_at,updated_at
      ) VALUES ${rows.join(',')};`
    : `INSERT INTO hymns (
        id,title,slug,lyrics,chords,pdf_url,youtube_url,author_id,topic_id,search_vector,
        source_name,source_url,rights_status,rights_note,review_state,created_at,updated_at
      ) VALUES ${rows.join(',')}
      ON CONFLICT(slug) DO UPDATE SET
        title=excluded.title,
        author_id=excluded.author_id,
        source_url=excluded.source_url,
        search_vector=excluded.search_vector,
        source_name=excluded.source_name,
        rights_status=excluded.rights_status,
        rights_note=excluded.rights_note,
        review_state=excluded.review_state,
        updated_at=excluded.updated_at;`;
  const file = join(tmpdir(), 'goc-hop-am-hymns-' + start + '.sql');
  await writeFile(file, statement, 'utf8');
  d1(['--file', file]);
}

const afterSource = parseCount(d1(['--command', "SELECT COUNT(*) AS total FROM hymns WHERE source_name = " + sql(sourceName) + ';', '--json']));
const afterTotal = parseCount(d1(['--command', 'SELECT COUNT(*) AS total FROM hymns;', '--json']));
const inserted = Math.max(0, afterSource - beforeCount);
if (afterSource < items.length) {
  throw new Error('D1 chỉ xác nhận ' + afterSource + ' bản ghi nguồn; thấp hơn ' + items.length + ' mục đã đọc.');
}
console.log('SOURCE_ITEMS_VALIDATED_' + items.length);
console.log('UPSERTED_' + items.length + '_HYMNS');
console.log('INSERTED_' + inserted + '_HYMNS');
console.log('D1_SOURCE_COUNT_' + afterSource);
console.log('D1_TOTAL_HYMNS_COUNT_' + afterTotal);
const proofPath = resolve(arg('proof', 'data/thanh-ca/import-proof.txt'));
await mkdir(join(proofPath, '..'), { recursive: true });
await writeFile(proofPath, [
  'run_at=' + new Date().toISOString(),
  'source_url=' + content.source.url,
  'source_reported_total=' + (content.source.sourceReportedTotal ?? 'unknown'),
  'source_file_item_count=' + items.length,
  'source_complete=' + (content.uniqueItemCount === content.source.sourceReportedTotal),
  'd1_source_count=' + afterSource,
  'd1_total_hymns_count=' + afterTotal,
  'new_rows_inserted=' + inserted,
  'upserted_rows=' + (insertMode === 'ignore' ? 0 : items.length),
  'insert_mode=' + insertMode,
  'lyrics_copied=0',
  'chords_copied=0',
  '',
].join('\n'), 'utf8');
console.log('IMPORT_PROOF_' + proofPath);
console.log('LYRICS_COPIED_0');
console.log('CHORDS_COPIED_0');
