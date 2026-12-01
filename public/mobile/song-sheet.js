let sourcePdfLoader;
function loadSheetPdf(){if(globalThis.GocPdf)return Promise.resolve(globalThis.GocPdf);if(sourcePdfLoader)return sourcePdfLoader;sourcePdfLoader=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=new URL('vendor/pdf-engine.js',document.querySelector('script[src*="bundle.js"]')?.src||new URL('/mobile/bundle.js',location.href)).href;script.onload=()=>globalThis.GocPdf?resolve(globalThis.GocPdf):reject(new Error('Chưa mở được bộ đọc PDF.'));script.onerror=()=>{sourcePdfLoader=null;reject(new Error('Chưa tải được bộ đọc bản phổ.'))};document.head.append(script)});return sourcePdfLoader}
const defaultSheetPath=song=>song?.sourceUrl?'/api/song-sheet?'+new URLSearchParams({url:song.sourceUrl}):'';
export function createSongSheet({host,getSong,native=false,call=async()=>true,toast=()=>{},onShow=()=>{},getSheetPath=defaultSheetPath,rawPdf=false,onMetadata=()=>{}}){
 const panel=document.createElement('section');panel.className='song-sheet';panel.hidden=true;panel.innerHTML='<div class="sheet-song-head"><strong>Bản phổ của bài đang mở</strong><button data-ss="close">Thu gọn bản phổ</button></div><p class="sheet-origin">Đọc bản phổ PDF hoặc bản chụp từng trang. Tông của bản phổ có thể khác tông hợp âm bạn đang xem.</p><div class="ss-options" data-ss="options"><label>Chọn bản phổ<select data-ss="files"></select></label></div><div class="ss-actions"><button data-ss="reload">↻ Tìm lại bản phổ</button><button data-ss="previous">← Trang trước</button><span data-ss="page"></span><button data-ss="next">Trang sau →</button><button data-ss="zoom-out">−</button><button data-ss="zoom-in">＋</button><button data-ss="pdf">PDF / In</button></div><p data-ss="status" role="status" aria-live="polite"></p><div class="ss-real-score"><canvas data-ss="canvas" aria-label="Trang bản phổ PDF"></canvas><div data-ss="images" hidden></div></div><p class="ss-source" data-ss="source"></p><p><a data-ss="original" target="_blank" rel="noopener noreferrer" hidden>Trang bản phổ tại Hợp Âm Việt</a></p>';
 host.prepend(panel);const q=name=>panel.querySelector('[data-ss="'+name+'"]');let song,documentPdf,pdfTask,page=1,zoom=1,ticket=0,renderTicket=0,rendering,local=false,imageCount=0,visibleImage=null;
 const path=()=>getSheetPath(song)+'&file='+encodeURIComponent(q('files').value||'0');
 async function api(value){const result=native?await call('api',{path:value}):await fetch(value).then(async r=>{const data=await r.json();if(!r.ok)throw new Error(data.error||'Chưa đọc được bản phổ.');return data});if(result.error)throw new Error(result.error);return result}
 function originalLink(verified=false) {
  const link=q('original');
  link.hidden=true;
  if(native || !song?.sourceUrl) return;
  let url;
  try{url=new URL(song.sourceUrl)}catch{return}
  if(url.origin!=='https://hopamviet.vn'||url.username||url.password||!/^\/chord\/song\/[a-z0-9-]+\/[A-Za-z0-9]+\.html$/.test(url.pathname))return;
  url.search='';url.hash='';
  if(verified)url.pathname=url.pathname.replace('/chord/song/','/sheet/song/');
  link.href=url.href;
  link.textContent=verified?'Đọc bản phổ tại Hợp Âm Việt':'Thông tin bài hát tại Hợp Âm Việt';
  link.hidden=false;
 }
 function status(text){q('status').textContent=text}
 function pageCount(){return documentPdf?.numPages || imageCount}
 function buttons(){
  const count=pageCount();
  q('previous').disabled=page<=1 || !count;
  q('next').disabled=page>=count;
  q('pdf').disabled=!documentPdf;
  q('page').textContent=count?'Trang '+page+' / '+count:'';
 }
 function clearPdf(){
  ++renderTicket;rendering?.cancel();rendering=null;
  pdfTask?.destroy().catch(()=>{});pdfTask=null;documentPdf=null;
  imageCount=0;visibleImage=null;q('images').replaceChildren();q('images').hidden=true;q('canvas').style.display='';
  q('canvas').width=1;q('canvas').height=1;buttons();
 }
 async function render(){
  if(imageCount){await renderImage();return}
  const pdf=documentPdf;if(!pdf)return;
  const token=++renderTicket;rendering?.cancel();
  try{
   const current=await pdf.getPage(page);if(token!==renderTicket)return;
   const base=current.getViewport({scale:1}),scale=Math.min(2,Math.max(.8,Math.min(1400,Math.max(700,host.clientWidth-30))/base.width))*zoom;
   const viewport=current.getViewport({scale}),canvas=q('canvas');
   canvas.style.width=(zoom*100)+'%';canvas.width=Math.floor(viewport.width);canvas.height=Math.floor(viewport.height);
   rendering=current.render({canvasContext:canvas.getContext('2d'),viewport});await rendering.promise;
   if(token!==renderTicket)return;
   buttons();status((local?'Bản phổ PDF trên thiết bị':'Bản phổ PDF nguồn')+' · '+pdf.numPages+' trang · giữ nguyên ký hiệu trong tệp.');
  }catch(e){if(token===renderTicket&&e.name!=='RenderingCancelledException')status('Chưa hiển thị được bản phổ. Có thể dùng nút PDF / In.')}
 }
 async function readParts(url, current) {
  const first=await api(url+'&part=0');
  if(!current())return;
  if(!Number.isInteger(first.parts) || first.parts<1 || first.parts>20 ||
     !Number.isInteger(first.totalBytes) || first.totalBytes<1 || first.totalBytes>8000000) {
   throw new Error('Chưa nhận được tệp bản phổ đầy đủ.');
  }
  const bytes=new Uint8Array(first.totalBytes);
  let offset=0;
  for(let part=0;part<first.parts;part++){
   const chunk=part===0?first:await api(url+'&part='+part);
   if(!current())return;
   const data=atob(chunk.base64);
   if(!data.length || chunk.part!==part || chunk.parts!==first.parts || chunk.totalBytes!==bytes.length || offset+data.length>bytes.length) {
    throw new Error('Các phần của bản phổ không khớp.');
   }
   for(let i=0;i<data.length;i++)bytes[offset++]=data.charCodeAt(i);
   status('Đang tải bản phổ '+Math.round((part+1)/first.parts*100)+'%');
  }
  if(offset!==bytes.length)throw new Error('Tệp bản phổ chưa tải đủ.');
  return {bytes,mime:first.mime};
 }
 async function renderImage() {
  const token=++renderTicket;
  buttons();
  if(visibleImage?.page===page){visibleImage.element.style.width=zoom*100+'%';return}
  visibleImage=null;
  const frame=q('images');
  frame.replaceChildren();frame.hidden=false;q('canvas').style.display='none';
  const url=getSheetPath(song)+'&image='+(page-1);
  const image=document.createElement('img');
  image.alt='Bản phổ '+(song?.title||'')+' · Trang '+page;
  image.style.display='block';
  status('Đang tải trang '+page+'…');
  try {
   if(native){
    const file=await readParts(url,()=>token===renderTicket);
    if(!file)return;
    if(!['image/jpeg','image/png','image/webp'].includes(file.mime))throw new Error('Định dạng ảnh không hợp lệ.');
    const reader=new FileReader();
    const source=await new Promise((resolve,reject)=>{
     reader.onload=()=>resolve(reader.result);
     reader.onerror=()=>reject(new Error('Chưa đọc được ảnh bản phổ.'));
     reader.readAsDataURL(new Blob([file.bytes],{type:file.mime}));
    });
    if(token!==renderTicket)return;
    image.src=source;
   }else{image.src=url}
   await image.decode();
   if(token!==renderTicket)return;
   image.style.width=zoom*100+'%';
   frame.replaceChildren(image);
   visibleImage={page,element:image};
   status('Bản phổ dạng ảnh · '+imageCount+' trang');
  } catch {
   if(token===renderTicket)status('Chưa hiển thị được trang ảnh. Hãy bấm Tìm lại bản phổ.');
  }
 }
 async function loadFile(){
  if(!getSheetPath(song))return;
  const token=++ticket,pdfPath=path();clearPdf();status('Đang đọc bản phổ thật của bài…');
  try{
   let bytes;
   if(rawPdf){
    const response=await fetch(pdfPath+'&download=1');
    if(!response.ok||!response.headers.get('content-type')?.startsWith('application/pdf'))throw new Error('Chưa tải được bản PDF. Hãy thử lại hoặc mở trang nguồn.');
    bytes=new Uint8Array(await response.arrayBuffer());if(token!==ticket)return;
   }else{
    const file=await readParts(pdfPath,()=>token===ticket);
    if(!file)return;
    bytes=file.bytes;
   }
   await installPdf(bytes,token);
  }catch(error){if(token===ticket)status(error.message)}
 }
 async function installPdf(bytes,token){
  const engine=await loadSheetPdf();if(token!==ticket)return;
  pdfTask=engine.getDocument({data:bytes,isEvalSupported:false,useWasm:false,useSystemFonts:true,disableAutoFetch:true});
  const pdf=await pdfTask.promise;if(token!==ticket)return;
  documentPdf=pdf;page=1;buttons();await render();
 }
 async function openLocal(buffer,name){
  const bytes=new Uint8Array(buffer);
  if(bytes.length>8000000)throw new Error('Chọn PDF tối đa 8 MB.');
  if(new TextDecoder().decode(bytes.subarray(0,5))!=='%PDF-')throw new Error('Tệp đã chọn cần ở định dạng PDF.');
  const token=++ticket;clearPdf();song=null;local=true;zoom=1;
  q('options').hidden=true;q('original').hidden=true;
  q('reload').hidden=q('pdf').hidden=true;
  q('source').textContent=String(name||'PDF trên thiết bị').slice(0,180);
  panel.hidden=false;onShow(true);status('Đang mở PDF trên thiết bị…');
  try{await installPdf(bytes,token)}catch(error){if(token===ticket)status(error.message||'Chưa mở được PDF.')}
 }
 async function load(){
  song=getSong();const token=++ticket;clearPdf();originalLink(!!song?.hasSheet);q('files').replaceChildren();q('source').textContent='';
  if(!getSheetPath(song)){status('Chưa có liên kết bài hát để tìm bản phổ.');return}
  if(song?.sourceUrl?.startsWith('goc-song:')){status('Bài trong kho riêng chưa có bản phổ được gắn.');return}
  if(globalThis.navigator?.onLine===false){status('Tra bản phổ PDF cần mạng. Lời và hợp âm đã tải vẫn mở được.');return}
  status('Đang tìm bản phổ đã có của bài…');
  try{
   const meta=await api(getSheetPath(song));if(token!==ticket)return;
   onMetadata(meta);
   originalLink(meta.available || meta.code==='source-images' || !!song?.hasSheet);
   q('options').hidden=(meta.files?.length||0)<2;
   for(const file of meta.files||[]){const option=document.createElement('option');option.value=file.index;option.textContent=file.name;q('files').append(option)}
   q('source').textContent=meta.credit||(meta.available?'Tác giả và người chép được ghi trong bản phổ.':'');
   if(meta.code==='source-images' && Number.isInteger(meta.imagePages) && meta.imagePages>0 && meta.imagePages<=64){
    imageCount=meta.imagePages;page=1;zoom=1;await render();return;
   }
   if(!meta.available){status(meta.reason||'Chưa có bản phổ của bài này. Không đủ dữ liệu để tự tạo đúng nốt và nhịp nghỉ.');return}
   await loadFile();
  }catch(error){if(token===ticket)status(error.message)}
 }
 function reset(){++ticket;clearPdf();song=null;local=false;panel.hidden=true;onShow(false);
  q('original').hidden=true;q('options').hidden=false;q('reload').hidden=q('pdf').hidden=false;}
 q('close').onclick=()=>{if(local)reset();else{panel.hidden=true;onShow(false)}};q('reload').onclick=load;q('files').onchange=loadFile;q('previous').onclick=()=>{if(page>1){page--;render()}};q('next').onclick=()=>{if(page<pageCount()){page++;render()}};q('zoom-in').onclick=()=>{zoom=Math.min(2,zoom+.2);render()};q('zoom-out').onclick=()=>{zoom=Math.max(.6,zoom-.2);render()};q('pdf').onclick=()=>{const pdfPath=path()+'&download=1';if(native)call('sheetExternal',{path:pdfPath}).catch(e=>toast(e.message));else window.open(pdfPath,'_blank','noopener')};buttons();
 return {setSong:reset,openLocal,open(){panel.hidden=false;onShow(true);panel.scrollIntoView({block:'start'});if(pageCount())render();else load()},stop(){},refresh(){},highlightLine(){},get isOpen(){return !panel.hidden}};
}
