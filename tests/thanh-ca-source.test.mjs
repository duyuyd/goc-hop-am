import test from 'node:test';
import assert from 'node:assert/strict';
import { parseVulehuanListing } from '../lib/thanh-ca-source.mjs';
import { normalizeVietnamese, ftsQuery } from '../lib/thanh-ca-normalize.mjs';

test('parses real-source song metadata and ignores non-song links', () => {
  const html = `
    <a href="/vi/tai-nguyen/thanh-ca/100-nam-me-den-fatima-lm-phuong-anh-epY9pM7Ez61">100 năm Mẹ đến Fatima- Lm. Phương Anh</a>
    <a href="/vi/tai-nguyen/thanh-ca/20-nam-hong-an-linh-muc-linh-huyen-dung-epY9pM7Ez62">20 năm hồng ân linh mục- Linh Huyền Dung</a>
    <a href="/vi/tai-nguyen/thanh-ca/chu-de/duc-me">Đức Mẹ</a>
    <a href="/vi/tai-nguyen/thanh-ca?page=2">2</a>
    <div>1.683 Tổng số thánh ca</div>
  `;
  const parsed = parseVulehuanListing(html, 1);
  assert.equal(parsed.items.length, 2);
  assert.equal(parsed.items[0].title, '100 năm Mẹ đến Fatima');
  assert.equal(parsed.items[0].author, 'Lm. Phương Anh');
  assert.equal(parsed.items[0].lyrics, '');
  assert.equal(parsed.items[0].pdfUrl, null);
  assert.equal(parsed.items[1].author, 'Linh Huyền Dung');
  assert.equal(parsed.maxLinkedPage, 2);
  assert.equal(parsed.sourceReportedTotal, 1683);
});

test('Vietnamese normalization supports accentless lookup, including đ', () => {
  assert.equal(normalizeVietnamese('Mẹ Côi'), 'me coi');
  assert.equal(normalizeVietnamese('Đức Mẹ'), 'duc me');
  assert.equal(ftsQuery('me coi'), '"me" AND "coi"');
});

test('rejects non-song route and deduplicates a repeated source link', () => {
  const html = `
    <a href="/vi/tai-nguyen/thanh-ca/100-nam-me-den-fatima-lm-phuong-anh-epY9pM7Ez61">100 năm Mẹ đến Fatima- Lm. Phương Anh</a>
    <a href="/vi/tai-nguyen/thanh-ca/100-nam-me-den-fatima-lm-phuong-anh-epY9pM7Ez61">100 năm Mẹ đến Fatima- Lm. Phương Anh</a>
  `;
  assert.equal(parseVulehuanListing(html).items.length, 1);
});

test('source parser keeps version URLs distinct even when titles and authors are identical', () => {
  const html = `
    <a href="/vi/tai-nguyen/thanh-ca/ave-maria-lm-kim-long-epY9pM7Ez61">Ave Maria- Lm. Kim Long</a>
    <a href="/vi/tai-nguyen/thanh-ca/ave-maria-lm-kim-long-b68YlZ2g90n">Ave Maria- Lm. Kim Long</a>
  `;
  const parsed = parseVulehuanListing(html);
  assert.equal(parsed.items.length, 2);
  assert.notEqual(parsed.items[0].sourceId, parsed.items[1].sourceId);
});
