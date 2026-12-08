import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CATHOLIC_HYMN_CATEGORY,
  LITURGICAL_SEASONS,
  MASS_POSITIONS,
  DEVOTIONAL_TOPICS,
  validateHymnMetadata,
  filterCatholicHymns,
} from '../public/thanh-ca/taxonomy.mjs';

test('Catholic hymn taxonomy covers liturgical seasons, mass positions and devotional themes', () => {
  assert.equal(CATHOLIC_HYMN_CATEGORY.genreId, 11);
  for (const id of ['mua-vong', 'giang-sinh', 'mua-chay', 'tuan-thanh', 'phuc-sinh']) {
    assert.ok(LITURGICAL_SEASONS.some((item) => item.id === id), id);
  }
  for (const id of ['nhap-le', 'danh-vinh', 'dang-le', 'hiep-le', 'ket-le']) {
    assert.ok(MASS_POSITIONS.some((item) => item.id === id), id);
  }
  for (const id of ['duc-me', 'thanh-giuse', 'cac-thanh', 'thanh-the', 'cau-nguyen', 'sinh-hoat-cong-doan']) {
    assert.ok(DEVOTIONAL_TOPICS.some((item) => item.id === id), id);
  }
});

test('metadata validator accepts a complete draft record and rejects unknown taxonomy codes', () => {
  const hymn = {
    id: 'tc-vi-du-ma-bai',
    title: 'Tên thánh ca',
    composers: ['Nhạc sĩ'],
    lyricists: ['Tác giả lời'],
    seasons: ['mua-vong'],
    massPositions: ['nhap-le'],
    topics: ['cau-nguyen'],
    sources: [{name: 'Nguồn', url: 'https://example.org/song'}],
    reviewState: 'draft',
  };
  assert.deepEqual(validateHymnMetadata(hymn), []);
  assert.ok(validateHymnMetadata({...hymn, seasons: ['not-a-season']}).some((error) => error.includes('not-a-season')));
  assert.ok(validateHymnMetadata({...hymn, id: 'bad id'}).some((error) => error.includes('id')));
});

test('search is accent-insensitive and filters by season, mass position, composer and topic', () => {
  const items = [
    {id:'a',title:'Đêm thánh vô cùng',composers:['Hải Linh'],seasons:['giang-sinh'],massPositions:['nhap-le'],topics:['chua-giesu'],reviewState:'published'},
    {id:'b',title:'Lạy Chúa con đây',composers:['Kim Long'],seasons:['mua-chay'],massPositions:['dang-le'],topics:['cau-nguyen'],reviewState:'draft'},
  ];
  assert.deepEqual(filterCatholicHymns(items,{q:'dem thanh'}).map((item)=>item.id),['a']);
  assert.deepEqual(filterCatholicHymns(items,{season:'mua-chay',composer:'kim long'}).map((item)=>item.id),['b']);
  assert.deepEqual(filterCatholicHymns(items,{topic:'cau-nguyen',publishedOnly:true}),[]);
});
