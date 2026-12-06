import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rankSavedCatalog } from '../lib/catalog-search.mjs';
import { sourceFor } from '../lib/music-catalog.mjs';
import { testRuntime } from './helpers/runtime.mjs';

const nangTho = {
  title: 'Nàng thơ', author: 'Hoàng Dũng', singer: 'Hoàng Dũng',
  url: 'https://hopamviet.vn/chord/song/nang-tho/W8IU6E0B.html',
};
const haTrang = {
  title: 'Hạ trắng', author: 'Trịnh Công Sơn', singer: 'Khánh Ly',
  url: 'https://hopamviet.vn/chord/song/ha-trang/W8IU0FE9.html',
};

test('saved catalogue handles NFC/NFD, accent folding and one adjacent transposition', () => {
  for (const q of ['Nàng thơ', 'Nàng thơ'.normalize('NFD'), 'Nang tho', 'Nagn tho']) {
    const found = rankSavedCatalog([nangTho, haTrang, { ...nangTho, content: 'private lyrics' }], { q, type: 'title' });
    assert.deepEqual(found.map(x => x.id), ['W8IU6E0B']);
    assert.ok(!('content' in found[0]));
  }
  assert.equal(sourceFor(new URLSearchParams({ q: 'Nàng thơ'.normalize('NFD') })).q, 'Nàng thơ');
  assert.equal(rankSavedCatalog([nangTho, haTrang], { q: 'Khanh Ly', type: 'singer' })[0].title, 'Hạ trắng');
  assert.equal(rankSavedCatalog([nangTho, haTrang], { q: 'Trinh Cong Son', type: 'composer' })[0].title, 'Hạ trắng');
  assert.deepEqual(rankSavedCatalog([nangTho, haTrang], { q: 'Khanh Ly', type: 'title' }), []);
  assert.deepEqual(rankSavedCatalog([nangTho, haTrang], { q: 'qzzzz never existed', type: 'title' }), []);
  assert.deepEqual(rankSavedCatalog([{ ...nangTho, url: 'https://example.com/chord/song/nang-tho/W8IU6E0B.html' }], { q: 'Nàng thơ', type: 'title' }), []);
});

test('catalogue GET falls back to stored D1 items, without inventing hits or replacing saved snapshots', async () => {
  const { sql } = testRuntime();
  const { GET } = await import('../app/api/catalog/route.ts');
  const reader = (await import('../app/api/reader/route.ts')).GET;
  const insert = sql.prepare('INSERT INTO music_cache(key,payload,updated_at) VALUES(?,?,?)');
  insert.run('reader:v2:' + nangTho.url, JSON.stringify({ song: { ...nangTho, sourceUrl: nangTho.url, content: '[C] Lyrics' } }), 10);
  insert.run('catalog:malformed', '{invalid', 20);
  const oldFetch = globalThis.fetch;
  let upstreamStatus = 200;
  globalThis.fetch = async () => new Response('<p>Không tìm thấy</p>', { status: upstreamStatus });
  const get = (q, page = 0) => GET(new Request('https://test.example/api/catalog?' + new URLSearchParams({ q, page })));
  try {
    const near = await get('Nagn tho');
    assert.equal(near.status, 200);
    assert.equal(near.headers.get('cache-control'), 'no-store');
    const data = await near.json();
    assert.equal(data.fallback, 'nearby');
    assert.equal(data.items[0].title, 'Nàng thơ');
    assert.ok(!('content' in data.items[0]));
    assert.deepEqual((await (await get('Nagn tho', 1)).json()).items, []);

    upstreamStatus = 503;
    const saved = await (await get('Nàng thơ')).json();
    assert.equal(saved.fallback, 'unavailable');
    assert.equal(saved.items[0].id, 'W8IU6E0B');
    assert.equal((await get('qzzzz never existed')).status, 502);
    const before = sql.prepare("SELECT payload FROM music_cache WHERE key LIKE 'reader:v2:%'").get();
    assert.equal(JSON.parse(before.payload).song.content, '[C] Lyrics');

    const addOwn = sql.prepare("INSERT INTO community_songs(id,title,author,genre,rhythm,key,content,published,created_at,updated_at) VALUES (?,?,?,'','', 'C',?,?,10,10)");
    addOwn.run('own-42','Nàng thơ bên hiên','Tác giả kho riêng','[C]Bản hợp âm nội bộ',1);
    addOwn.run('private-43','Nàng thơ bản nháp','Tác giả kho riêng','[G]Chưa xuất bản',0);
    const blended = await get('Nagn tho');
    const blend = await blended.json();
    assert.equal(blended.headers.get('cache-control'),'no-store');
    assert.equal(blend.items[0].id,'goc-own-42');
    assert.equal(blend.items[0].url,'goc-song:own-42');
    assert.ok(blend.items.some(item=>item.id==='W8IU6E0B'));
    assert.ok(!blend.items.some(item=>item.id==='goc-private-43'));
    assert.ok(!('content' in blend.items[0]));

    const read = id=>reader(new Request('https://test.example/api/reader?'+new URLSearchParams({id})));
    const opened=await read('own-42');
    assert.equal(opened.headers.get('cache-control'),'no-store');
    assert.equal((await opened.json()).song.content,'[C]Bản hợp âm nội bộ');
    assert.equal((await read('private-43')).status,404);
    assert.equal((await read('../admin')).status,400);
  } finally {
    globalThis.fetch = oldFetch;
  }
});


test('web catalog hides upstream source and URL while legacy clients retain raw attribution', async () => {
  const { sql } = testRuntime();
  const { GET } = await import('../app/api/catalog/route.ts');
  const oldFetch = globalThis.fetch;
  const html = '<a href="https://hopamviet.vn/chord/song/source-mask-fixture/SMASK001.html" class="song-card group"><div class="font-bold text-[15px]">Source Mask Fixture</div><div><span class="truncate">Fixture composer</span></div></a>';
  globalThis.fetch = async () => new Response(html);
  try {
    const params = new URLSearchParams({q:'Source Mask Fixture',type:'title',page:'0'});
    const legacy = await GET(new Request('https://test.example/api/catalog?'+params));
    assert.equal(legacy.status,200);
    const legacyData = await legacy.json();
    assert.equal(legacyData.items[0].url,'https://hopamviet.vn/chord/song/source-mask-fixture/SMASK001.html');
    assert.equal(legacyData.items[0].source,'Hợp Âm Việt');

    params.set('surface','web');
    const web = await GET(new Request('https://test.example/api/catalog?'+params));
    assert.equal(web.status,200);
    const webData = await web.json();
    assert.equal(webData.items[0].url,'goc-bai:source-mask-fixture:SMASK001');
    assert.equal(Object.hasOwn(webData.items[0],'source'),false);
    assert.equal(Object.hasOwn(webData.items[0],'sourceUrl'),false);
    assert.equal(Object.hasOwn(webData,'source'),false);
    assert.equal(Object.hasOwn(webData,'sourceUrl'),false);
    assert.equal(JSON.stringify(webData).includes('hopamviet.vn'),false);
    assert.equal(JSON.stringify(webData).includes('Hợp Âm Việt'),false);
    assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM music_cache WHERE key LIKE 'catalog:%'").get().n,1);
    const stored=sql.prepare("SELECT payload FROM music_cache WHERE key LIKE 'catalog:%'").get();
    assert.equal(JSON.parse(stored.payload).items[0].url,'https://hopamviet.vn/chord/song/source-mask-fixture/SMASK001.html');
    assert.equal(JSON.parse(stored.payload).items[0].source,'Hợp Âm Việt');

    const reader=(await import('../app/api/reader/route.ts')).GET;
    const songHtml='<h1>Source Mask Fixture</h1><a href="/chord/composer/1/fixture">Fixture composer</a><span id="currentRhythmLabel">Ballad</span><button id="song-tone">[C]</button><div id="lyric-version-0">[C]Một câu trong bài hát<br>[G]Một câu tiếp theo</div>';
    globalThis.fetch=async()=>new Response(songHtml);
    const ref='goc-bai:source-mask-fixture:SMASK001';
    const opened=await reader(new Request('https://test.example/api/reader?catalog='+encodeURIComponent(ref)));
    assert.equal(opened.status,200);
    const openedData=await opened.json();
    assert.equal(openedData.song.title,'Source Mask Fixture');
    assert.equal(openedData.song.sourceUrl,ref);
    assert.equal(Object.hasOwn(openedData.song,'source'),false);
    assert.equal(JSON.stringify(openedData).includes('hopamviet.vn'),false);
    const readerCache=sql.prepare("SELECT payload FROM music_cache WHERE key LIKE 'reader:v2:%'").get();
    assert.equal(JSON.parse(readerCache.payload).song.source,'Hợp Âm Việt');
    assert.equal(JSON.parse(readerCache.payload).song.sourceUrl,'https://hopamviet.vn/chord/song/source-mask-fixture/SMASK001.html');
  } finally {
    globalThis.fetch=oldFetch;
  }
});
