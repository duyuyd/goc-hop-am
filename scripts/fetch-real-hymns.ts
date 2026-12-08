import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fetchVulehuanCatalog } from '../lib/thanh-ca-source.mjs';

function option(name: string, fallback: string): string {
  const index = process.argv.indexOf('--' + name);
  return index >= 0 && process.argv[index + 1] ? process.argv[index + 1] : fallback;
}

const output = resolve(option('out', 'data/thanh-ca/real-hymns.json'));
const maxPages = Math.max(1, Math.min(200, Number(process.env.THANH_CA_MAX_PAGES || 160)));
const concurrency = Math.max(1, Math.min(10, Number(process.env.THANH_CA_CONCURRENCY || 6)));

const catalog = await fetchVulehuanCatalog({
  maxPages,
  concurrency,
  onPage: ({ page, itemCount, cumulativeUnique }) => {
    console.log('SOURCE_PAGE_' + page + ' ITEMS_' + itemCount + ' UNIQUE_' + cumulativeUnique);
  },
});

if (catalog.sourceReportedTotal && catalog.uniqueItemCount < catalog.sourceReportedTotal) {
  throw new Error(
    'Thu thập chưa đủ: source công bố ' + catalog.sourceReportedTotal +
    ' nhưng chỉ lấy được ' + catalog.uniqueItemCount + '. Không đánh dấu là hoàn tất.'
  );
}

await mkdir(dirname(output), { recursive: true });
await writeFile(output, JSON.stringify(catalog, null, 2) + '\n', 'utf8');
console.log('SOURCE_REPORTED_TOTAL_' + (catalog.sourceReportedTotal ?? 'UNKNOWN'));
console.log('FETCHED_REAL_HYMN_METADATA_' + catalog.uniqueItemCount);
console.log('RAW_METADATA_JSON_' + output);
