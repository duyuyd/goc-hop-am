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
    id,title,slug,lyrics,chords,pdf_url,youtube_url,author_id,topic_id,search_vector,
    source_name,source_url,rights_status,rights_note,review_state,created_at,updated_at
  ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(
    'hymn-1','Mẹ Côi','me-coi','','',null,null,'author-1',null,'me coi lm phuong anh',
    'Vũ Lê Huân — metadata','https://cms.vulehuan.com/vi/tai-nguyen/thanh-ca/me-coi-id12345678',
    'metadata-reference-only','metadata only','metadata-only',1,1
  ).run();
  await sql.prepare('INSERT INTO hymns_fts(rowid,title,search_vector) SELECT rowid,title,search_vector FROM hymns WHERE id=?').bind('hymn-1').run();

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
