import test from 'node:test';
import assert from 'node:assert/strict';
import {filterScores, galleryPage, genreCounts, scorePreview} from '../public/ban-pho/gallery-core.mjs';

const scores = [
  {id: 'a', title: 'Nàng thơ', author: 'Hoàng Dũng', source: 'commons', format: 'jpg', genre: 'Nhạc Trẻ', asset: 'files/commons-5-0123456789.jpg'},
  {id: 'b', title: 'Hạ trắng', author: 'Trịnh Công Sơn', source: 'commons', format: 'pdf', genre: 'Nhạc Vàng'},
  {id: 'c', title: 'Für Elise', author: 'Beethoven', source: 'mutopia', format: 'pdf'},
];
test('gallery uses only real catalog records and filters Vietnamese accents', () => {
  assert.deepEqual(filterScores(scores, {query: 'nang tho'}).map(x => x.id), ['a']);
  assert.deepEqual(filterScores(scores, {genre: 'Nhạc Trẻ'}).map(x => x.id), ['a']);
  assert.deepEqual(filterScores(scores, {source: 'mutopia'}).map(x => x.id), ['c']);
  assert.deepEqual(filterScores(scores, {source: 'commons'}).map(x => x.id), ['b']);
  assert.deepEqual(filterScores(scores, {source: 'nhac-tre'}).map(x => x.id), ['a']);
  assert.deepEqual(filterScores(scores, {query: 'not a song'}), []);
});
test('sort and pagination produce stable, bounded real records', () => {
  assert.deepEqual(filterScores(scores, {sort: 'az'}).map(x => x.id), ['c', 'b', 'a']);
  assert.deepEqual(filterScores(scores, {sort: 'za'}).map(x => x.id), ['a', 'b', 'c']);
  assert.deepEqual(galleryPage(scores, 1, 2).rows.map(x => x.id), ['c']);
  assert.equal(galleryPage(scores, 9999, 2).page, 1);
  assert.deepEqual(galleryPage([], 3).indexes, []);
});
test('category counts never create songs; previews allow only packaged image assets', () => {
  assert.equal(genreCounts(scores).find(x => x.name === 'Nhạc Trẻ').count, 1);
  assert.equal(genreCounts(scores).find(x => x.name === 'Nhạc Dân ca').count, 0);
  assert.equal(scorePreview(scores[0]), '/ban-pho/files/commons-5-0123456789.jpg');
  assert.equal(scorePreview(scores[1]), null);
  assert.equal(scorePreview({...scores[0], asset: 'https://example.com/fake.jpg'}), null);
  assert.equal(scorePreview({...scores[0], asset: '../unsafe.png'}), null);
});

import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';

test('mobile gallery and home scripts parse and contain working controls', () => {
  for (const file of ['public/ban-pho/library.js', 'public/live.js']) {
    execFileSync(process.execPath, ['--check', file], {stdio: 'pipe'});
  }
  const html = readFileSync('public/ban-pho/index.html', 'utf8');
  for (const id of ['scores', 'genre-options', 'trending-list', 'pagination', 'gallery-theme']) {
    assert.ok(html.includes('id="' + id + '"'), id);
  }
  const route = readFileSync('app/route.ts', 'utf8');
  assert.match(route, /popular-home-list/);
});

test('gallery restores and shares search, genre, sort and page from URL', () => {
  const script = readFileSync('public/ban-pho/library.js', 'utf8');
  const html = readFileSync('public/ban-pho/index.html', 'utf8');
  assert.match(script, /function syncGalleryUrl\(\)/);
  for (const key of ['q', 'source', 'genre', 'sort', 'page']) {
    assert.ok(script.includes("url.searchParams.set('" + key + "'"), key);
  }
  assert.match(script, /history\.replaceState/);
  assert.match(script, /navigator\.clipboard\.writeText\(location\.href\)/);
  assert.match(html, /id="copy-gallery-link"/);
  assert.match(html, /id="copy-gallery-status"/);
});
