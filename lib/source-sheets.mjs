import {safeSongUrl,SOURCE_HEADERS,clean} from './music-catalog.mjs';
import {musicDirectory} from '../public/discovery-options.js';
const origin='https://hopamviet.vn',chunkSize=400000,metadata=new Map(),pdfCache=new Map();
const observed={
 'https://hopamviet.vn/chord/song/diem-xua/W8IU0FD8.html':{title:'Diễm xưa',files:['https://hopamviet.vn/assets/images/sheets/Diem_Xua.pdf']},
 'https://hopamviet.vn/chord/song/ao-anh/W8IU0F8E.html':{title:'Ảo ảnh',files:[],images:[
  'https://hopamviet.vn/assets/images/sheets/AoAnh_YVan_Page_1_zps3ebd2b8c.jpg',
  'https://hopamviet.vn/assets/images/sheets/AoAnh_YVan_Page_2_zps57b94356.jpg',
 ]},
 'https://hopamviet.vn/chord/song/de-nho-mot-thoi-ta-da-yeu/W8IU0FEO.html':{title:'Để nhớ một thời ta đã yêu',files:['https://hopamviet.vn/assets/images/sheets/De_Nho_1_thoi_ta_da_yeu.pdf']},
 'https://hopamviet.vn/chord/song/mot-nha/W8IUWIID.html':{title:'Một nhà',files:['https://hopamviet.vn/assets/images/sheets/mot_nha.PDF']},
 'https://hopamviet.vn/chord/song/ha-trang/W8IU0FE9.html':{title:'Hạ trắng',files:['https://hopamviet.vn/assets/images/sheets/Ha_Trang_.pdf','https://hopamviet.vn/assets/images/sheets/H-Trng-music-tone-nampdf.pdf']}
};
export function safeSheetFile(value){try{const u=new URL(value,origin);return u.origin===origin&&!u.username&&!u.password&&!u.search&&!u.hash&&/^\/assets\/images\/sheets\/[^\r\n]+\.pdf$/i.test(u.pathname)?u.href:null}catch{return null}}
export function sheetPage(value){const url=safeSongUrl(value);if(!url)throw new Error('invalid_song');return url.replace('/chord/song/','/sheet/song/')}
function safeSheetImage(value) {
 try {
  const url = new URL(value, origin);
  return url.origin === origin && !url.username && !url.password && !url.search && !url.hash &&
   /^\/assets\/images\/sheets\/.+\.(?:jpe?g|png|webp)$/i.test(url.pathname) ? url.href : null;
 } catch { return null; }
}
export function parseSourceSheet(html,sourceUrl){
 const files=[];for(const m of html.matchAll(/(?:src|href)\s*=\s*["']([^"']+)["']/gi)){let raw=m[1].replace(/&amp;/g,'&');try{const u=new URL(raw,origin);if(u.hostname==='docs.google.com')raw=u.searchParams.get('url')||raw}catch{}const safe=safeSheetFile(raw);if(safe&&!files.includes(safe))files.push(safe);if(files.length>=12)break}
 const title=clean(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1]||'').replace(/^Sheet nhạc(?: bài)?\s*/i,'');
 const pages = new Map();
 for (const [tag] of html.matchAll(/<img\b[^>]*>/gi)) {
  const label = tag.match(/\balt\s*=\s*["']([^"']*)["']/i)?.[1] || '';
  const number = Number(label.match(/\bTrang\s+(\d+)\b/i)?.[1]);
  if (!Number.isInteger(number) || number < 1 || number > 64) continue;
  const candidates = [...tag.matchAll(/\s(?:src|data-src)\s*=\s*["']([^"']+)["']/gi)];
  const url = candidates.map(match => safeSheetImage(match[1])).find(Boolean);
  if (url && !pages.has(number)) pages.set(number,url);
 }
 const images = [...pages.entries()].sort((a,b) => a[0]-b[0]).map(([,url]) => url);
 return {sourceUrl,title,files,images,imagePages:images.length};
}
export function parseSheetIndex(html) {
 const items = [], seen = new Set();
 const main = html.split(/<aside\b|<footer\b/i)[0];
 const cards = main.matchAll(/<h[23]\b[^>]*>\s*<a\b[^>]*\bhref=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>\s*<\/h[23]>(?:\s*<p\b[^>]*>([\s\S]*?)<\/p>)?/gi);
 for (const [,href,heading,credit] of cards) {
  let page; try { page = new URL(href, origin); } catch { continue; }
  if (!page.pathname.startsWith('/sheet/song/')) continue;
  const url = safeSongUrl(page.href.replace('/sheet/song/','/chord/song/'));
  const title = clean(heading);
  if (!url || !title || seen.has(url)) continue;
  seen.add(url);
  items.push({id:url.split('/').at(-1).slice(0,-5), title, author:clean(credit || ''), url, hasSheet:true});
 }
 return items.slice(0,60);
}
export async function directoryHtml(url, fetcher) {
 const response = await fetcher(url, {headers:SOURCE_HEADERS, redirect:'manual', signal:AbortSignal.timeout(12000)});
 if (!response.ok) throw new Error('source_unavailable');
 const html = await sourceText(response);
 if (/cf-chl-|<title>\s*(Just a moment|Attention Required)/i.test(html)) throw new Error('source_verification');
 return html;
}
export function hasDirectoryPage(html, base, page, sheetList = false) {
 const current = new URL(base);
 const index = sheetList ? page + 2 : page + 1;
 for (const [,href] of html.matchAll(/<a\b[^>]*\bhref\s*=\s*["']([^"']+)["']/gi)) {
  let url; try { url = new URL(href.replace(/&amp;/g, '&'), current); } catch { continue; }
  if (url.origin !== current.origin) continue;
  if (sheetList && url.pathname === current.pathname + '/' + ((page+1)*30) + '.html') return true;
  if (url.pathname !== current.pathname || url.searchParams.get('page') !== String(index)) continue;
  if (['letter','song','type'].every(key => current.searchParams.get(key) === url.searchParams.get(key))) return true;
 }
 return false;
}
async function sourceText(response,max=2500000){const data=await boundedBytes(response,max);return new TextDecoder().decode(data)}
export async function boundedBytes(response,max){const reader=response.body?.getReader();if(!reader)return new Uint8Array();const parts=[];let size=0;for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>max){await reader.cancel();throw new Error('sheet_too_large')}parts.push(value)}const data=new Uint8Array(size);let i=0;for(const p of parts){data.set(p,i);i+=p.length}return data}
export async function sourceSheet(value,fetcher=fetch){const url=safeSongUrl(value);if(!url)throw new Error('invalid_song');const found=metadata.get(url);if(found&&found.until>Date.now())return found.data;let data;
 if(observed[url])data={...observed[url],sourceUrl:sheetPage(url)};
 else{const response=await fetcher(sheetPage(url),{headers:SOURCE_HEADERS,redirect:'manual',signal:AbortSignal.timeout(14000)});if(response.status===404)return {available:false,code:'missing',files:[],reason:'Chưa tìm thấy bản phổ nguồn của bài này. Chưa đủ dữ liệu để tạo đúng nốt, nhịp và dấu nghỉ.'};if(!response.ok)throw new Error('source_unavailable');const html=await sourceText(response);if(/cf-chl-|<title>\s*(Just a moment|Attention Required)/i.test(html))throw new Error('source_verification');data=parseSourceSheet(html,sheetPage(url))}
 const available = !!data.files.length;
 const imagePages = data.images?.length || 0;
 const code = available ? 'source-pdf' : imagePages ? 'source-images' : 'missing';
 const reason = available ? '' : imagePages ? 'Bản phổ gồm '+imagePages+' trang ảnh trong danh mục liên kết.' : 'Chưa tìm thấy tệp bản phổ của bài này.';
 const result = {...data,imagePages,available,code,reason};metadata.set(url,{data:result,until:Date.now()+300000});if(metadata.size>80)metadata.delete(metadata.keys().next().value);return result;
}
export async function sheetIndex(page,fetcher=fetch,genre='') {
 const {url} = musicDirectory(new URLSearchParams({view:'sheets',page:String(page),genre}));
 const html = await directoryHtml(url.href,fetcher);
 const items = parseSheetIndex(html);
 if (!items.length && !/chưa có (?:bản phổ|sheet)|không có (?:bản phổ|sheet)/i.test(clean(html))) throw new Error('source_layout');
 return {items,hasMore:hasDirectoryPage(html,url,page,true),page,sourceUrl:url.href,checkedAt:new Date().toISOString()};
}
export async function sheetPdf(url,index,fetcher=fetch){const sheet=await sourceSheet(url,fetcher),file=sheet.files?.[index];if(!file||!safeSheetFile(file))throw new Error('missing_file');return fetchSheetPdf(file,fetcher,{...SOURCE_HEADERS,Accept:'application/pdf'})}
// Callers must validate the source URL before requesting a PDF.
export async function fetchSheetPdf(file,fetcher=fetch,headers={Accept:'application/pdf'}){
 return cachedFile(file,fetcher,headers,bytes=>new TextDecoder().decode(bytes.slice(0,5))==='%PDF-', 'not_pdf');
}
function imageType(bytes) {
 if (bytes[0]===0xff && bytes[1]===0xd8 && bytes[2]===0xff) return 'image/jpeg';
 if ([137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v)) return 'image/png';
 const head = String.fromCharCode(...bytes.subarray(0,12));
 return head.startsWith('RIFF') && head.slice(8)==='WEBP' ? 'image/webp' : null;
}
export async function sheetImage(url,index,fetcher=fetch) {
 const sheet = await sourceSheet(url,fetcher);
 const file = safeSheetImage(sheet.images?.[index]);
 if (!file) throw new Error('missing_image');
 const bytes = await cachedFile(file,fetcher,{...SOURCE_HEADERS,Accept:'image/jpeg,image/png,image/webp'},imageType,'not_image');
 return {bytes,mime:imageType(bytes)};
}
async function cachedFile(file,fetcher,headers,validate,error) {
 const old=pdfCache.get(file);if(old&&old.until>Date.now())return old.data;
 const response=await fetcher(file,{headers,redirect:'manual',signal:AbortSignal.timeout(18000)});
 if(!response.ok)throw new Error('pdf_unavailable');
 const data=await boundedBytes(response,8000000);
 if(!validate(data))throw new Error(error);
 pdfCache.set(file,{data,until:Date.now()+120000});
 let total=0;for(const value of pdfCache.values())total+=value.data.length;
 while(total>20000000){const first=pdfCache.keys().next().value;total-=pdfCache.get(first).data.length;pdfCache.delete(first)}
 return data;
}
export function pdfChunk(bytes,part){if(!Number.isInteger(part)||part<0||part>=Math.ceil(bytes.length/chunkSize))throw new Error('invalid_part');const slice=bytes.subarray(part*chunkSize,(part+1)*chunkSize);let binary='';for(let i=0;i<slice.length;i+=8192)binary+=String.fromCharCode(...slice.subarray(i,i+8192));return {base64:btoa(binary),part,parts:Math.ceil(bytes.length/chunkSize),totalBytes:bytes.length}}
