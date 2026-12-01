import assert from 'node:assert/strict';
import test from 'node:test';
import {browseDirectory} from '../lib/music-discovery.mjs';
import {parseSourceSheet, sheetImage} from '../lib/source-sheets.mjs';
import {singerKeys} from '../lib/song-reader.mjs';

const offline = async () => { throw new Error('offline'); };

test('saved discovery respects Vietnamese search, genre and artist initials when the source is unavailable', async () => {
  const lookup = query => browseDirectory(new URLSearchParams(query),null,offline);
  const result = await lookup({view:'sheets',q:'diem xua'});
  assert.equal(result.status,'curated');
  assert.ok(result.items.some(item=>item.title==='Diễm xưa' && item.author==='Trịnh Công Sơn'));
  assert.ok((await lookup({view:'sheets',genre:'1'})).items.some(item=>item.title==='Ảo ảnh'));
  const artists = await lookup({view:'singer',letter:'K'});
  assert.ok(artists.items.some(item=>item.name==='Khánh Ly' && item.count>=1));
  assert.ok(artists.items.every(item=>item.name.startsWith('K')));
  await assert.rejects(lookup({view:'rhythm',rhythm:'0'}),/invalid_rhythm/);
});

test('sheet images are ordered, deduplicated, restricted to the source and checked against their bytes', async () => {
  const song='https://hopamviet.vn/chord/song/ban-chup/TestImg01.html';
  const base='https://hopamviet.vn/assets/images/sheets/';
  const html='<img alt="Trang 2" src="'+base+'two.jpg"><img alt="Trang 1" src="data:," data-src="'+base+'one.jpg">'+
    '<img alt="Trang 1" src="'+base+'one.jpg"><img alt="Trang 3" src="https://example.test/foreign.jpg">';
  assert.deepEqual(parseSourceSheet(html,song).images,[base+'one.jpg',base+'two.jpg']);
  const fetcher=async url=>url.includes('/sheet/song/') ? new Response(html) :
    new Response(url.endsWith('one.jpg') ? Uint8Array.of(255,216,255,217) : '<html>');
  const first=await sheetImage(song,0,fetcher);
  assert.equal(first.mime,'image/jpeg');
  assert.deepEqual([...first.bytes],[255,216,255,217]);
  await assert.rejects(sheetImage(song,1,fetcher),/not_image/);
  await assert.rejects(sheetImage(song,2,fetcher),/missing_image/);
});

test('reader transposition offers only singer keys explicitly present on the song', () => {
  const key=(name,tone)=>'<div class="song-singer-text">'+name+'</div><span class="tone-badge">'+tone+'</span>';
  assert.deepEqual(singerKeys(key('Ca sĩ A','B♭m')+key('Ca sĩ A','B♭m')+key('Ca sĩ B','?')), [{name:'Ca sĩ A',key:'Bbm'}]);
});
