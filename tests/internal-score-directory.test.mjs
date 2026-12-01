import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sheetRecords,selectSheets,internalScoreHref} from '../public/kham-pha/internal-sheets.mjs';

const actualCatalog=JSON.parse(readFileSync(new URL('../public/ban-pho/catalog.json',import.meta.url),'utf8'));
const rows=sheetRecords(actualCatalog);

test('directory indexes only existing, valid bundled score metadata',()=>{
  assert.ok(rows.length>0,'Missing actual packaged sheet catalog');
  assert.ok(rows.every(item=>['pdf','mxl','png','jpg','jpeg','webp'].includes(item.format)));
  assert.ok(rows.every(item=>internalScoreHref(item)?.startsWith('/ban-pho/?score=')));
  assert.equal(internalScoreHref({id:'../../external'}),null);
  assert.equal(internalScoreHref({id:''}),null);
});

test('real score title, composer and genre are searched locally without upstream redirection',()=>{
  const sample=rows.find(s=>s.author&&s.genre)||rows.find(s=>s.author)||rows[0];
  const exact=selectSheets(rows,{q:sample.title});
  assert.ok(exact.rows.some(item=>item.id===sample.id));
  if(sample.author)assert.ok(selectSheets(rows,{q:sample.author,type:'composer'}).rows.length>0);
  if(sample.genre)assert.ok(selectSheets(rows,{genre:sample.genre}).rows.some(x=>x.genre===sample.genre));
  assert.equal(selectSheets(rows,{q:'unlikely impossible title xyz'},).total,0);
});

test('pagination reports actual totals, bounds invalid pages and preserves in-site links',()=>{
  const all=selectSheets(rows);
  assert.equal(all.total,rows.length);
  assert.ok(all.rows.length<=30);
  assert.equal(selectSheets(rows,{page:999999}).page,Math.max(0,all.pages-1));
  assert.equal(selectSheets(rows,{page:-99}).page,0);
  assert.ok(rows.every(item=>!internalScoreHref(item)?.startsWith('http')));
});

test('the discovery interface consumes local catalog and opens a deep-linked in-site reader',()=>{
  const js=readFileSync(new URL('../public/kham-pha/directory.js',import.meta.url),'utf8');
  const library=readFileSync(new URL('../public/ban-pho/library.js',import.meta.url),'utf8');
  assert.match(js,/fetch\('\/ban-pho\/catalog\.json'/);
  assert.match(js,/renderSheetRow\(score\)/);
  assert.match(library,/query\.get\('score'\)/);
  assert.match(library,/openScore\(matched\)/);
  assert.doesNotMatch(js,/Danh mục tại Hợp Âm Việt|Nguồn · hopamviet\.vn/);
});
