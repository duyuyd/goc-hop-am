import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';

const db=process.env.D1_DATABASE_NAME;
if(!db)throw new Error('D1_DATABASE_NAME is required.');
const catalog=JSON.parse(await readFile('public/ban-pho/catalog.json','utf8'));
const rows=catalog.items;
if(!Array.isArray(rows)||rows.length!==3886)throw new Error('Expected exactly 3,886 canonical source rows.');
if(new Set(rows.map(x=>x.id)).size!==3886)throw new Error('Duplicate stable IDs in source.');
const q=v=>v===null||v===undefined?'NULL':"'"+String(v).replace(/'/g,"''")+"'";
const hash=v=>createHash('sha256').update(String(v)).digest('hex');
function count(output){
 const s=output.indexOf('[');
 if(s<0)throw new Error('Wrangler returned no JSON result: '+output.slice(-500));
 const data=JSON.parse(output.slice(s));
 const visit=x=>{
  if(!x||typeof x!=='object')return null;
  if(Array.isArray(x)){for(const y of x){const n=visit(y);if(n!==null)return n;}return null;}
  for(const [k,v] of Object.entries(x)){if(['total','count','COUNT(*)'].includes(k)){const n=Number(v);if(Number.isInteger(n))return n;}}
  for(const v of Object.values(x)){const n=visit(v);if(n!==null)return n;}
  return null;
 };
 const n=visit(data);if(n===null)throw new Error('Unable to parse existing songs count');return n;
}
function execute(args){
 const p=spawnSync('npx',['wrangler','d1','execute',db,'--remote','--config','wrangler.production.toml',...args],{encoding:'utf8',maxBuffer:16*1024*1024});
 if(p.status!==0)throw new Error(p.stderr||p.stdout||'Remote D1 command failed');
 return p.stdout;
}
const before=count(execute(['--command','SELECT COUNT(*) AS total FROM songs;','--json']));
for(let start=0;start<rows.length;start+=30){
 const values=rows.slice(start,start+30).map(row=>{
  const id=String(row.id),title=String(row.title||'').slice(0,300),artist=String(row.author||row.lyricist||'').slice(0,240);
  const slug='sheet-'+hash(id).slice(0,30);
  const source=String(row.source||'catalog').slice(0,100);
  const created=Date.now();
  return '('+[q(id),q(title),q(artist),q(slug),q(''),q(''),0,'NULL',q(source),created].join(',')+')';
 });
 const sql=`INSERT OR IGNORE INTO songs (id,title,artist,slug,chords_text,lyrics_text,has_pdf,pdf_url,source_name,created_at) VALUES ${values.join(',')};`;
 const file=join(tmpdir(),'goc-hop-am-sheet-import-'+start+'.sql');
 await writeFile(file,sql,'utf8');
 execute(['--file',file]);
 console.log('SHEETS_METADATA_BATCH_'+(Math.floor(start/30)+1)+'_APPLIED');
}
const after=count(execute(['--command','SELECT COUNT(*) AS total FROM songs;','--json']));
console.log('CANONICAL_SHEETS_SOURCE_ROWS_'+rows.length);
console.log('D1_SONGS_COUNT_BEFORE_'+before);
console.log('D1_SONGS_COUNT_AFTER_'+after);
if(after<before||after<3886)throw new Error('Idempotent sheet import validation failed');
