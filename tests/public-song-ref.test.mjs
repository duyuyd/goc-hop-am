import assert from 'node:assert/strict';
import {catalogSongRef,parseCatalogSongRef,publicSongRecord,publicCatalog} from '../lib/public-song-ref.mjs';

const sourceUrl='https://hopamviet.vn/chord/song/nang-tho/W8IU6E0B.html';
const ref='goc-bai:nang-tho:W8IU6E0B';
assert.equal(catalogSongRef(sourceUrl),ref);
assert.deepEqual(parseCatalogSongRef(ref),{
  slug:'nang-tho',id:'W8IU6E0B',url:sourceUrl,
});
assert.equal(catalogSongRef('https://hopamviet.vn.evil.test/chord/song/nang-tho/W8IU6E0B.html'),null);
assert.equal(catalogSongRef('https://hopamviet.vn/chord/song/nang-tho/W8IU6E0B.html?token=x'),null);
assert.equal(parseCatalogSongRef('goc-bai:../admin:W8IU6E0B'),null);

const raw={
  id:'W8IU6E0B',title:'Nàng thơ',author:'Hoàng Dũng',url:sourceUrl,
  source:'Hợp Âm Việt',
};
const publicSong=publicSongRecord(raw);
assert.equal(publicSong.url,ref);
assert.equal(Object.hasOwn(publicSong,'source'),false);
assert.equal(raw.url,sourceUrl);
assert.equal(raw.source,'Hợp Âm Việt');

const response=publicCatalog({
  source:'Hợp Âm Việt',sourceUrl:'https://hopamviet.vn/',
  items:[raw],featured:[raw],total:1,status:'ok',
});
assert.equal(response.items[0].url,ref);
assert.equal(response.featured[0].url,ref);
assert.equal(Object.hasOwn(response,'source'),false);
assert.equal(Object.hasOwn(response,'sourceUrl'),false);
assert.equal(JSON.stringify(response).includes('hopamviet.vn'),false);
assert.equal(JSON.stringify(response).includes('Hợp Âm Việt'),false);
console.log('Passed: public catalog references stay same-site while source URLs and provenance remain unchanged in the original records.');
