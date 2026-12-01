import {foldText} from '../text.js';
import {scorePreview} from '../ban-pho/gallery-core.mjs';

const norm = value => foldText(String(value || '')).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const ALLOWED_FORMATS = new Set(['pdf','mxl','png','jpg','jpeg','webp']);
const formatName = format => format === 'pdf' ? 'PDF' : format === 'mxl' ? 'MusicXML' : 'Ảnh khuông nhạc';

export function sheetRecords(catalog) {
  if (!catalog || !Array.isArray(catalog.items)) throw new Error('catalog_unavailable');
  return catalog.items.filter(item =>
    item && typeof item.id === 'string' && /^[a-zA-Z0-9_-]{1,120}$/.test(item.id) &&
    typeof item.title === 'string' && item.title.trim().length &&
    ALLOWED_FORMATS.has(item.format)
  );
}
export function selectSheets(records,{q='',type='title',genre='',page=0,pageSize=30}={}) {
  const terms=norm(q.slice(0,120)).split(' ').filter(Boolean);
  const rows=records.filter(item=>{
    if (genre && item.genre !== genre) return false;
    const haystack=norm(type==='composer' ? [item.author,item.lyricist].filter(Boolean).join(' ') :
      [item.title,item.author,item.lyricist,item.instrument].filter(Boolean).join(' '));
    return terms.every(word=>haystack.includes(word));
  });
  const pages=Math.ceil(rows.length/pageSize);
  const index=Math.max(0,Math.min(Number.isInteger(page)?page:0,Math.max(0,pages-1)));
  return {total:rows.length,page:index,pages,rows:rows.slice(index*pageSize,(index+1)*pageSize),hasMore:index+1<pages};
}
export function internalScoreHref(score) {
  if(!score || typeof score.id !== 'string' || !/^[a-zA-Z0-9_-]{1,120}$/.test(score.id)) return null;
  return '/ban-pho/?score='+encodeURIComponent(score.id);
}
export function renderSheetRow(score,doc=document) {
  const url=internalScoreHref(score);
  if(!url) return null;
  const li=doc.createElement('li');li.className='internal-sheet';
  const preview=scorePreview(score);
  if(preview) {
    const img=doc.createElement('img');
    img.src=preview;img.alt='Trang nhạc: '+score.title;img.loading='lazy';img.decoding='async';
    li.append(img);
  }
  const details=doc.createElement('div');details.className='sheet-summary';
  const title=doc.createElement('strong');title.textContent=score.title;
  const artist=doc.createElement('small');artist.textContent=score.author || 'Chưa có thông tin tác giả';
  const edition=doc.createElement('small');edition.className='edition';edition.textContent=[formatName(score.format),score.genre].filter(Boolean).join(' · ');
  details.append(title,artist,edition);
  const links=doc.createElement('div');links.className='links';
  const read=doc.createElement('a');read.href=url;read.textContent='Đọc bản phổ';
  const chord=doc.createElement('a');chord.href='/?'+new URLSearchParams({q:score.title,type:'title'});
  chord.textContent='Tìm hợp âm';
  links.append(read,chord);
  li.append(details,links);
  return li;
}
