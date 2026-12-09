import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';

const db=process.env.D1_DATABASE_NAME;
if(!db)throw new Error('D1_DATABASE_NAME is required');
const catalog=JSON.parse(await readFile(resolve('public/ban-pho/catalog.json'),'utf8'));
const rows=catalog.items;
if(!Array.isArray(rows)||rows.length!==3886)throw new Error('Expected exactly 3,886 catalog metadata rows');
if(new Set(rows.map(x=>x.id)).size!==3886)throw new Error('Duplicate stable IDs in sheet metadata');
const quote=v=>v===null||v===undefined?'NULL':"'"+String(v).replace(/'/g,"''")+"'";
const hash=v=>createHash('sha256').update(String(v)).digest('hex');
function run(sql,batch){
 const file=join(tmpdir(),'goc-hop-am-sheet-metadata-'+batch+'.sql');
 return writeFile(file,sql,'utf8').then(()=>{
  const result=spawnSync('npx',['wrangler','d1','execute',db,'--remote','--config','wrangler.production.toml','--file',file],{encoding:'utf8',maxBuffer:16*1024*1024});
  if(result.status!==0)throw new Error('D1 batch '+batch+' failed: '+(result.stderr||result.stdout||'unknown'));
  console.log('SHEET_METADATA_BATCH_'+batch+'_APPLIED');
 });
}
const now=Date.now();
const batchSize=30;
for(let start=0;start<rows.length;start+=batchSize){
 const tuples=rows.slice(start,start+batchSize).map(row=>{
  const id=String(row.id),title=String(row.title||'').slice(0,300),artist=String(row.author||row.lyricist||'').slice(0,240);
  const slug='ban-pho-'+hash(id).slice(0,24);
  const source=String(row.source||'catalog').slice(0,100);
  const payload=JSON.stringify(row);
  return '('+[quote(id),quote(title),quote(artist),quote(slug),quote(''),quote(''),0,'NULL',quote(source),now].join(',')+')';
 });
 const sql=`INSERT OR IGNORE INTO songs (id,title,artist,slug,chords_text,lyrics_text,has_pdf,pdf_url,source_name,created_at) VALUES ${tuples.join(',')};`;
 await run(sql,Math.floor(start/batchSize)+1);
}
const sourceRows=rows.length;
console.log('CANONICAL_SHEET_ROWS_IMPORTED_'+sourceRows);
