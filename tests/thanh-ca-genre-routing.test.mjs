import assert from 'node:assert/strict';
import { test } from 'node:test';
import { musicDirectory } from '../public/discovery-options.js';

test('genre 11 routes to the owned hymn catalogue and leaves all other genres unchanged', () => {
  const sacred = musicDirectory(new URLSearchParams({view:'sheets',genre:'11'}));
  assert.equal(sacred.url.pathname,'/thanh-ca');
  assert.equal(sacred.hymnList,true);
  assert.equal(sacred.sheetList,false);

  const gold = musicDirectory(new URLSearchParams({view:'sheets',genre:'1'}));
  assert.equal(gold.url.pathname,'/sheet/category/1/nhac-vang');
  assert.equal(gold.sheetList,true);
  const young = musicDirectory(new URLSearchParams({view:'sheets',genre:'3'}));
  assert.equal(young.url.pathname,'/sheet/category/3/nhac-tre');
});
