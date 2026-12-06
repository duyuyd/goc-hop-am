import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname,resolve} from 'node:path';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const read=path=>readFileSync(resolve(root,path),'utf8');

test('public HTML and rendered reader code contain only Góc Hợp Âm branding',()=>{
  for(const path of [
    'public/kham-pha/index.html',
    'public/kham-pha/directory.js',
    'public/ban-pho/index.html',
    'public/sheet/index.html',
    'public/mobile/song-sheet.js',
    'public/mobile/bundle.js',
    'integrations/react/VerifiedSheetFinder.tsx'
  ]){
    assert.doesNotMatch(read(path),/Hợp\s*Âm\s*Việt/i,path);
  }
});

test('music directory source action navigates to own catalog, not an external provider',()=>{
  assert.match(read('public/kham-pha/index.html'),/id="source" href="\/ban-pho\/"/);
  assert.match(read('public/kham-pha/directory.js'),/byId\('source'\)\.href = '\/ban-pho\/'/);
  assert.doesNotMatch(read('public/kham-pha/directory.js'),/byId\('source'\)\.href\s*=\s*url\.href/);
});

test('sheet discovery keeps source metadata but routes third-party-only entries to in-site readers',()=>{
  const sheet=read('public/sheet/index.html');
  const catalog=read('public/sheet/catalog.mjs');
  assert.match(sheet,/s\.sourceId==='hav'/);
  assert.match(sheet,/Đọc bản phổ tại Góc Hợp Âm/);
  assert.match(catalog,/if\(score\.sourceId==="hav"\)\{/);
  assert.match(catalog,/catalogSongRef\(score\.url\.replace/);
  assert.match(catalog,/panel:"sheet"/);
  assert.doesNotMatch(sheet,/Hợp\s*Âm\s*Việt/i);
});

test('web and bundled native reader use the same no-external-navigation behavior',()=>{
  const source=read('public/mobile/song-sheet.js');
  const bundle=read('public/mobile/bundle.js');
  for(const text of [source,bundle]){
    assert.match(text,/link\.href='\/ban-pho\/'/);
    assert.match(text,/link\.hidden=native \|\| !song/);
    assert.doesNotMatch(text,/Đọc bản phổ tại Hợp Âm Việt|Thông tin bài hát tại Hợp Âm Việt/);
  }
});
