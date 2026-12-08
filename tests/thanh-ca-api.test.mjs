import assert from 'node:assert/strict';
import { test } from 'node:test';
import { testRuntime } from './helpers/runtime.mjs';

test('hymn API supports accentless pagination and safe slug detail lookup', async () => {
  testRuntime();
  const { GET } = await import('../app/api/hymns/route.ts');
  const sql = globalThis.__gocTestEnv.DB;
  await sql.prepare(`INSERT INTO hymn_authors(id,name,normalized_name,created_at,updated_at)
    VALUES('author-1','Lm. Phương Anh','lm phuong anh',1,1)`).run();
  await sql.prepare(`INSERT INTO hymns(
    id,title,slug,source_name,source_url,created_at,updated_at
  ) VALUES(?,?,?,?,?,?,?)`).bind(
    'hymn-1','Mẹ Côi','me-coi','Vũ Lê Huân — metadata',
    'https://cms.vulehuan.com/vi/tai-nguyen/thanh-ca/me-coi-id12345678',1,1
  ).run();
  await sql.prepare(`UPDATE hymns SET author_id=?,search_vector=? WHERE id=?`)
    .bind('author-1','me coi lm phuong anh','hymn-1').run();
  // The migration's AFTER INSERT trigger populates hymns_fts automatically.
  const fts = await sql.prepare('SELECT COUNT(*) AS count FROM hymns_fts').first();
  assert.equal(Number(fts.count), 1);

  const search = await GET(new Request('https://test.example/api/hymns?q=me%20coi&page=1&limit=20'));
  assert.equal(search.status,200);
  const data = await search.json();
  assert.equal(data.total,1);
  assert.equal(data.data[0].slug,'me-coi');
  assert.equal(data.data[0].author,'Lm. Phương Anh');

  const detail=await GET(new Request('https://test.example/api/hymns?slug=me-coi'));
  assert.equal(detail.status,200);
  const payload=await detail.json();
  assert.equal(payload.hymn.title,'Mẹ Côi');
  assert.equal(payload.hymn.lyrics,'');
  assert.equal(payload.hymn.chords,'');
  const missing=await GET(new Request('https://test.example/api/hymns?slug=not-here'));
  assert.equal(missing.status,404);
});
