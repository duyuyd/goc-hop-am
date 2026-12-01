import {transpose,songUrl,songReaderPath,songReferenceId,validSong,parseOfflineSongs,offlineSongStorageKey,offlineSongLimit,toggleOfflineSong,updateWebOfflineSong,findOfflineSongs,catalogItems,libraryBytes,bpmValue,videoId,videoList,videoEmbed} from './logic.js';
const $=id=>document.getElementById(id),pending=new Map();let seq=0;
const native=!!(window.GocAndroid||window.webkit?.messageHandlers?.goc);
window.GocNativeReply=(id,ok,data)=>{const p=pending.get(id);if(!p)return;clearTimeout(p.timer);pending.delete(id);ok?p.resolve(data):p.reject(new Error(String(data||'Chưa thực hiện được.')))};
let metroTimer,metroAudio,metroBeat=0;
function stopWebMetro(){clearInterval(metroTimer);metroTimer=null;metroAudio?.close();metroAudio=null}
function webMetro(bpm,beats){stopWebMetro();metroAudio=new (window.AudioContext||window.webkitAudioContext)();metroBeat=0;const tick=()=>{const oscillator=metroAudio.createOscillator(),gain=metroAudio.createGain();oscillator.frequency.value=metroBeat===0?1100:740;gain.gain.setValueAtTime(.22,metroAudio.currentTime);gain.gain.exponentialRampToValueAtTime(.001,metroAudio.currentTime+.055);oscillator.connect(gain).connect(metroAudio.destination);oscillator.start();oscillator.stop(metroAudio.currentTime+.06);window.GocNativeBeat(metroBeat);metroBeat=(metroBeat+1)%beats};tick();metroTimer=setInterval(tick,60000/bpm)}
function call(action,args={}){
 if(!native){
  if(action==='api'){
   const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),22000);
   return fetch(args.path,{credentials:'omit',headers:{Accept:'application/json'},signal:controller.signal})
    .then(async r=>{const data=await r.json();if(!r.ok)throw new Error(data.error||'Kho bài chưa phản hồi.');return data})
    .catch(error=>{
     if(error.name==='AbortError')throw new Error('Kho trực tuyến phản hồi quá lâu.');
     if(error instanceof TypeError)throw new Error('Chưa kết nối được kho trực tuyến.');
     throw error;
    })
    .finally(()=>clearTimeout(timer));
  }
  if(action==='settingsLoad')return Promise.resolve(localStorage.getItem('goc-follow-v2')||'{}');
  if(action==='settingsSave'){localStorage.setItem('goc-follow-v2',args.value);return Promise.resolve(true)}
  if(action==='speechStop')return Promise.resolve(true);
  if(action==='load'){try{return Promise.resolve(localStorage.getItem(offlineSongStorageKey)||'{}')}catch(error){return Promise.reject(error)}}
  if(action==='save'){try{localStorage.setItem(offlineSongStorageKey,args.value);return Promise.resolve(true)}catch{return Promise.reject(new Error('Thiết bị không còn đủ chỗ lưu.'))}}
  if(action==='metronome'){try{args.running?webMetro(args.bpm,args.beats):stopWebMetro();return Promise.resolve(true)}catch{return Promise.reject(new Error('Chưa phát được nhịp. Hãy kiểm tra âm lượng.'))}}
  if(action==='pianoStudio'){window.location.assign('/piano/index.html');return Promise.resolve(true)}
  if(action==='help'||action==='aiAssistant'){window.open('https://gochopam.pages.dev/'+(action==='aiAssistant'?'ai-free/index.html':'huong-dan'),'_blank','noopener');return Promise.resolve(true)}
  if(action==='share')return navigator.share?navigator.share({title:args.title,text:args.text,url:args.url}):Promise.reject(new Error('Thiết bị chưa hỗ trợ chia sẻ.'));
  return Promise.resolve(true);
 }
 return new Promise((resolve,reject)=>{const id=String(++seq),timer=setTimeout(()=>{pending.delete(id);reject(new Error('Yêu cầu quá lâu. Hãy kiểm tra mạng rồi thử lại.'))},(['recordPermission','recordScreenStart','recordStart','speechStart','readText','readAudio','saveText','printSheet'].includes(action)?180000:25000));pending.set(id,{resolve,reject,timer});const message={id,action,args};try{window.GocAndroid?window.GocAndroid.postMessage(JSON.stringify(message)):window.webkit.messageHandlers.goc.postMessage(message)}catch(error){clearTimeout(timer);pending.delete(id);reject(error)}});
}
let offline=Object.create(null),offlineWritable=false,savingOffline=false,current=null,shift=0,font=20,request=0,opening=0,page=0,hasMore=false,mode='home',tab='library',scrollFrame=0,scrollTime=0,scrollCarry=0,metroRunning=false;
let currentVideo=null,videoRequest=0;
function videoChoices(){const select=$('video-choices');select.replaceChildren();for(const entry of videoList(current||{})){const option=document.createElement('option');option.value=entry.id;option.textContent=entry.label;select.append(option)}select.hidden=!select.options.length;}
function clearVideoUI(){currentVideo=null;$('video-mount').replaceChildren();$('video-mount').hidden=true;$('video-close').hidden=true;$('video-external').hidden=true;$('video-status').textContent='';}
function closeVideo(){++videoRequest;clearVideoUI();if(native)call('videoClose').catch(()=>{});}
window.GocVideoClosed=clearVideoUI;
async function playVideo(value){const id=videoId(value);if(!id){$('video-status').textContent='Hãy nhập liên kết YouTube hợp lệ.';return}const token=++videoRequest;currentVideo=id;songSheet.stop();if(metroRunning){metroRunning=false;updateMetro()}$('video-tools').hidden=false;$('video-status').textContent='Đang mở YouTube…';try{
 if(native){await call('video',{id});if(token!==videoRequest)return;$('video-status').textContent='YouTube · cần mạng';}
 else{const frame=document.createElement('iframe');frame.title='YouTube · '+(current?.title||'Góc Hợp Âm');frame.src='player.html?id='+encodeURIComponent(id);frame.allow='autoplay; encrypted-media; picture-in-picture';frame.referrerPolicy='strict-origin-when-cross-origin';$('video-mount').replaceChildren(frame);$('video-mount').hidden=false;$('video-status').textContent='YouTube · cần mạng';}
 $('video-close').hidden=false;$('video-external').hidden=false;follow.videoReady();
 }catch(error){if(token===videoRequest)$('video-status').textContent='Chưa mở được video. '+error.message;}}
async function listen(){if(!current)return;const token=opening,videoToken=++videoRequest;$('video-tools').hidden=false;let videos=videoList(current);if(!videos.length){$('video-status').textContent='Đang tìm bản thu của bài…';try{const data=await call('api',{path:'/api/reader?'+new URLSearchParams({url:current.sourceUrl})});if(token!==opening||videoToken!==videoRequest||!current)return;current={...current,videos:videoList(data.song||{})};videos=videoList(current);}catch{if(token!==opening||videoToken!==videoRequest)return;}}
 if(token!==opening||videoToken!==videoRequest||!current)return;videoChoices();if(videos.length)playVideo(videos[0].id);else $('video-status').textContent='Chưa có bản thu gợi ý. Bạn có thể dán liên kết YouTube bên dưới.';}
function toast(message){$('toast').textContent=message;$('toast').hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('toast').hidden=true,3500)}
function cards(container,items,saved=false){container.replaceChildren();items.forEach((s,index)=>{const ref=s.sourceUrl||s.url;const button=document.createElement('button');button.className='song';const number=document.createElement('span');number.className='number';number.textContent=saved?'♡':String(index+1+page*20).padStart(2,'0');const meta=document.createElement('span');meta.className='meta';const title=document.createElement('strong');title.textContent=s.title;const author=document.createElement('small');author.textContent=s.author||s.singer||'Lời & hợp âm';meta.append(title,author);const arrow=document.createElement('span');arrow.className='arrow';arrow.textContent='›';button.append(number,meta,arrow);button.addEventListener('click',()=>openSong(ref,s));const row=document.createElement('div');row.className='song-row';const sheet=document.createElement('button');sheet.className='song-sheet-launch';sheet.textContent='▤ Sheet';sheet.setAttribute('aria-label','Xem bản phổ '+s.title);sheet.addEventListener('click',()=>openSong(ref,s).then(()=>{if(current?.sourceUrl===ref)songSheet.open()}));row.append(button,sheet);container.append(row)})}
function refreshSaved(){const items=findOfflineSongs(offline);cards($('saved-songs'),items,true);$('saved-empty').hidden=items.length>0;$('storage-info').textContent=`${items.length}/${offlineSongLimit} bài · ${(libraryBytes(offline)/1024).toFixed(0)} KB trên thiết bị này.`}
async function loadCatalog(){
 const id=++request;
 $('songs').replaceChildren();$('status').textContent='Đang tìm giai điệu…';$('previous').hidden=true;$('more').hidden=true;
 const q=$('query').value.trim(),type=$('type').value,params=new URLSearchParams({mode,page:String(page),type});
 if(q)params.set('q',q);else if($('genre').value)params.set('genre',$('genre').value);
 $('list-title').textContent=mode==='sheets'?'Kho bản phổ':q?'Kết quả tìm kiếm':mode==='latest'?'Mới cập nhật':'Khám phá hôm nay';
 await offlineReady;
 if(id!==request)return;
 const saved=page===0&&mode!=='sheets'&&(q||!$('genre').value)?findOfflineSongs(offline,{q,type}):[];
 if(navigator.onLine===false){
  cards($('songs'),saved,true);hasMore=false;$('previous').hidden=page===0;
  $('status').textContent=saved.length?'Ngoại tuyến · Bài đã tải trên thiết bị.':mode==='sheets'?'Tra bản phổ cần kết nối mạng.':'Chưa tìm thấy bài đã tải. Bài chưa lưu cần kết nối mạng.';
  return;
 }
 if(q&&saved.length){cards($('songs'),saved,true);$('status').textContent='Bài đã tải trên thiết bị · Đang tra thêm trực tuyến…';}
 try{
  const data=await call('api',{path:mode==='sheets'?'/api/song-sheet?list=1&page='+page:'/api/catalog?'+params});
  if(id!==request)return;
  const online=catalogItems(data),downloaded=new Set(saved.map(song=>songReferenceId(song.sourceUrl)));
  const items=q&&page===0?[...saved,...online.filter(song=>!downloaded.has(songReferenceId(song.url)))]:online;
  cards($('songs'),items);hasMore=!!data.hasMore;
  let status='';
  if(!items.length)status='Chưa tìm thấy bài. Hãy thử tên ngắn hơn hoặc đổi cách tìm.';
  else if(data.fallback==='unavailable')status='Kho trực tuyến chưa phản hồi. Đang hiển thị bài phù hợp trong dữ liệu đã lưu.';
  else if(data.fallback==='nearby')status='Bài phù hợp hoặc gần đúng trong dữ liệu đã lưu.';
  else if(data.stale)status='Đang hiển thị bản lưu gần nhất.';
  else if(!online.length)status='Kết quả từ bài đã tải trên thiết bị.';
  $('status').textContent=status;
  $('previous').hidden=page===0;$('more').hidden=!hasMore;
 }catch(error){
  if(id!==request)return;
  cards($('songs'),saved,true);hasMore=false;$('previous').hidden=page===0;
  $('status').textContent=saved.length?'Kho trực tuyến chưa phản hồi · Đang dùng bài đã tải trên thiết bị.':error.message+' Bài chưa tải cần mạng. Bài đã tải mở được trong mục Đã lưu.';
 }
}
function lyrics(){songSheet.refresh();follow.refresh();const pre=$('lyrics');pre.replaceChildren();if(!current)return;current.content.split('\n').forEach((text,index)=>{const row=document.createElement('span');row.className='lyric-line';row.dataset.line=index;row.tabIndex=0;const matcher=/\[([A-G](?:#|b)?[^\]\n]{0,24})\]/g;let start=0,match;while((match=matcher.exec(text))){row.append(document.createTextNode(text.slice(start,match.index)));const span=document.createElement('span');span.className='chord';span.textContent='['+transpose(match[1],shift)+']';row.append(span);start=matcher.lastIndex}row.append(document.createTextNode(text.slice(start)||' '));row.addEventListener('click',()=>follow.select(index));pre.append(row)});$('key').textContent=transpose(current.key||'C',shift);$('lyrics').style.setProperty('--font',font+'px');$('font-size').textContent=font+'px'}
function saveLabel(){const saved=current&&offline[songUrl(current.sourceUrl)];$('save-song').textContent=saved?'Đã lưu · Bỏ lưu':'Lưu ngoại tuyến';$('save-song').disabled=!current||savingOffline}
async function openSong(value,summary={}){
 const url=songUrl(value);if(!url)return;const id=++opening;
 closeVideo();$('video-tools').hidden=true;current=null;shift=0;stopScroll();songSheet.setSong();
 $('reader-title').textContent='Đang mở bài…';$('reader-author').textContent='';$('lyrics').replaceChildren();$('credit').textContent='';$('reader-status').textContent='';saveLabel();
 if(!$('reader').open)$('reader').showModal();$('reader-body').scrollTop=0;
 try{
  await offlineReady;
  if(id!==opening||!$('reader').open)return;
  const saved=offline[url];
  if(!saved&&navigator.onLine===false)throw new Error('Bài này chưa tải. Hãy kết nối mạng để mở.');
  const song=saved||(await call('api',{path:songReaderPath(url)})).song;
  if(id!==opening||!$('reader').open)return;
  if(!validSong(song)||songUrl(song.sourceUrl)!==url)throw new Error('Bài hát chưa có nội dung hợp lệ.');
  current={...song,singer:song.singer||summary.singer||''};
  songSheet.setSong();follow.onSong(current);document.body.classList.add('reader-open');videoChoices();
  $('reader-title').textContent=song.title;$('reader-author').textContent=song.author||'Lời & hợp âm';$('reader-status').textContent=saved?'Bản ngoại tuyến trên thiết bị.':'';
  $('credit').textContent='Sáng tác: '+(song.author||'Chưa có thông tin')+'. Hợp âm dùng để tham khảo và luyện tập.';
  lyrics();saveLabel();call('awake',{enabled:true}).catch(()=>{});
 }catch(error){if(id!==opening)return;$('reader-title').textContent='Chưa mở được bài';$('reader-status').textContent=error.message}
}
async function toggleSaved(){
 const song=current;if(!song||savingOffline)return;
 const url=songUrl(song.sourceUrl);savingOffline=true;saveLabel();
 try{
  if(!offlineWritable)throw new Error('Chưa đọc được thư viện cũ. Hãy mở lại ứng dụng rồi thử lại.');
  const next=native?toggleOfflineSong(offline,song):await updateWebOfflineSong(song,localStorage,navigator.locks);
  if(native)await call('save',{value:JSON.stringify(next)});
  offline=next;refreshSaved();toast(offline[url]?'Đã lưu. Bài này mở được khi mất mạng.':'Đã bỏ lưu bài trên thiết bị.');
 }catch(error){toast(error.message)}finally{savingOffline=false;saveLabel()}
}
function stopScroll(){cancelAnimationFrame(scrollFrame);scrollFrame=0;scrollTime=0;scrollCarry=0;$('scroll').setAttribute('aria-pressed','false');$('scroll').textContent='▶ Cuộn đều'}
function scrollStep(time){if(!scrollFrame)return;if(scrollTime){scrollCarry+=(time-scrollTime)/1000*Number($('scroll-speed').value);const pixels=Math.floor(scrollCarry);if(pixels){$('reader-body').scrollTop+=pixels;scrollCarry-=pixels}}scrollTime=time;if($('reader-body').scrollTop+$('reader-body').clientHeight>=$('reader-body').scrollHeight-1){stopScroll();return}scrollFrame=requestAnimationFrame(scrollStep)}
function closeReader(){songSheet.stop();++opening;follow.stop();document.body.classList.remove('reader-open');$('reader-options').open=false;closeVideo();stopScroll();call('awake',{enabled:metroRunning}).catch(()=>{});if($('reader').open)$('reader').close()}
window.GocBack=()=>{if($('reader').open){closeReader();return true}if(tab!=='library'){showTab('library');return true}return false};
function showTab(id){tab=id;document.querySelectorAll('.screen').forEach(el=>el.hidden=el.id!==id);document.querySelectorAll('[data-tab]').forEach(el=>{el.dataset.tab===id?el.setAttribute('aria-current','page'):el.removeAttribute('aria-current')});window.scrollTo(0,0);if(id==='saved'||id==='about')refreshSaved()}
function beatLights(){const wrap=$('beat-lights');wrap.replaceChildren();for(let i=0;i<Number($('beats').value);i++)wrap.append(document.createElement('span'))}
window.GocNativeBeat=beat=>{[...$('beat-lights').children].forEach((el,index)=>el.classList.toggle('on',index===beat))};
function metroLabel(){ $('metro-toggle').textContent=metroRunning?'■ Dừng nhịp':'▶ Bắt đầu';$('metro-toggle').setAttribute('aria-pressed',String(metroRunning));if(!metroRunning)beatLights()}
async function updateMetro(){const bpm=bpmValue($('bpm').value);$('bpm').value=bpm;$('bpm-output').textContent=bpm;try{await call('metronome',{running:metroRunning,bpm,beats:Number($('beats').value)});call('awake',{enabled:metroRunning||$('reader').open}).catch(()=>{});metroLabel()}catch(error){metroRunning=false;metroLabel();toast(error.message)}}
document.querySelectorAll('[data-tab]').forEach(el=>el.addEventListener('click',()=>showTab(el.dataset.tab)));
$('search').addEventListener('submit',e=>{e.preventDefault();page=0;mode='hot';$('query').blur();loadCatalog()});
$('genre').addEventListener('change',()=>{$('query').value='';page=0;mode='hot';loadCatalog()});$('type').addEventListener('change',()=>{if($('query').value.trim()){page=0;loadCatalog()}});
$('sheet-catalog').addEventListener('click',()=>{$('query').value='';$('genre').value='';mode='sheets';page=0;loadCatalog()});
$('latest').addEventListener('click',()=>{$('query').value='';$('genre').value='';mode='latest';page=0;loadCatalog()});
$('more').addEventListener('click',()=>{if(hasMore){page++;loadCatalog()}});$('previous').addEventListener('click',()=>{if(page){page--;loadCatalog()}});
$('close-reader').addEventListener('click',closeReader);$('reader').addEventListener('cancel',e=>{e.preventDefault();closeReader()});$('save-song').addEventListener('click',toggleSaved);
$('listen').addEventListener('click',listen);$('video-close').addEventListener('click',closeVideo);$('video-choices').addEventListener('change',()=>playVideo($('video-choices').value));$('video-form').addEventListener('submit',e=>{e.preventDefault();$('video-link').blur();playVideo($('video-link').value)});$('video-external').addEventListener('click',()=>{if(!currentVideo)return;if(native)call('videoExternal',{id:currentVideo}).catch(error=>toast(error.message));else window.open('https://www.youtube.com/watch?v='+currentVideo,'_blank','noopener')});
$('tone-down').addEventListener('click',()=>{if(current){shift--;lyrics()}});$('tone-up').addEventListener('click',()=>{if(current){shift++;lyrics()}});$('tone-reset').addEventListener('click',()=>{shift=0;lyrics()});
$('font-down').addEventListener('click',()=>{font=Math.max(14,font-2);lyrics()});$('font-up').addEventListener('click',()=>{font=Math.min(36,font+2);lyrics()});
$('scroll').addEventListener('click',()=>{if(scrollFrame)stopScroll();else if(current){$('scroll').setAttribute('aria-pressed','true');$('scroll').textContent='Ⅱ Dừng cuộn';scrollFrame=requestAnimationFrame(scrollStep)}});
$('share').addEventListener('click',()=>{if(current)call('share',{title:current.title,text:current.title+(current.author?' — '+current.author:'')+' · Góc Hợp Âm',url:'https://gochopam.pages.dev/?song='+encodeURIComponent(current.sourceUrl)}).catch(error=>toast(error.message))});
$('bpm').addEventListener('input',updateMetro);$('beats').addEventListener('change',()=>{beatLights();updateMetro()});$('bpm-down').addEventListener('click',()=>{$('bpm').value=bpmValue(Number($('bpm').value)-5);updateMetro()});$('bpm-up').addEventListener('click',()=>{$('bpm').value=bpmValue(Number($('bpm').value)+5);updateMetro()});$('metro-toggle').addEventListener('click',()=>{metroRunning=!metroRunning;updateMetro()});
let taps=[];$('tap-tempo').addEventListener('click',()=>{const now=Date.now();if(taps.length&&now-taps.at(-1)>2000)taps=[];taps.push(now);taps=taps.slice(-6);if(taps.length>1){$('bpm').value=bpmValue(60000*(taps.length-1)/(now-taps[0]));updateMetro()}});
$('help').addEventListener('click',()=>call('help').catch(error=>toast(error.message)));
$('ai-open').addEventListener('click',()=>call('aiAssistant').catch(error=>toast(error.message)));
$('piano-open').addEventListener('click',()=>call('pianoStudio').catch(error=>toast(error.message)));
$('clear-saved').addEventListener('click',()=>$('clear-confirm').hidden=false);$('cancel-clear').addEventListener('click',()=>$('clear-confirm').hidden=true);$('confirm-clear').addEventListener('click',async()=>{try{await call('save',{value:'{}'});offline=Object.create(null);refreshSaved();saveLabel();$('clear-confirm').hidden=true;toast('Đã xóa bài ngoại tuyến trên thiết bị.')}catch(error){toast(error.message)}});
function pause(){if(studio.permissionPending||follow.permissionPending||musicTools.permissionPending)return;songSheet.stop();follow.stop();studio.onHide();closeVideo();stopScroll();metroRunning=false;stopWebMetro();call('metronome',{running:false,bpm:80,beats:4}).catch(()=>{});call('awake',{enabled:false}).catch(()=>{});metroLabel()}
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});window.addEventListener('nativePause',pause);window.addEventListener('pagehide',pause);
beatLights();
const offlineReady=call('load').then(value=>{
 offline=parseOfflineSongs(value);offlineWritable=true;refreshSaved();
}).catch(()=>toast('Chưa đọc được thư viện ngoại tuyến.'));
if(!native){
 if(window.isSecureContext&&'serviceWorker' in navigator)navigator.serviceWorker.register('/service-worker.js').catch(()=>{});
 window.addEventListener('storage',e=>{if(e.key===offlineSongStorageKey){try{offline=parseOfflineSongs(e.newValue);offlineWritable=true;refreshSaved();saveLabel()}catch{offlineWritable=false;}}});
}
loadCatalog();

const follow=createFollow({call,native,toast,getSong:()=>current,getVideo:()=>currentVideo,stopRegular:stopScroll,onClear(){document.querySelectorAll('#lyrics .active').forEach(el=>el.classList.remove('active'))},onHighlight(index){document.querySelectorAll('.lyric-line').forEach(el=>el.classList.toggle('active',Number(el.dataset.line)===index));const el=document.querySelector('.lyric-line[data-line="'+index+'"]'),body=$('reader-body');if(el)body.scrollTo({top:Math.max(0,el.getBoundingClientRect().top-body.getBoundingClientRect().top+body.scrollTop-body.clientHeight*.35),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})}});
window.GocVideoTick=event=>{if(event&&event.id===currentVideo&&Number.isFinite(event.time)){follow.onTick(event);if(event.error)$('video-status').textContent=event.error+' · thử Mở YouTube'}};
window.addEventListener('message',event=>{const frame=$('video-mount').querySelector('iframe');if(event.origin===location.origin&&frame&&event.source===frame.contentWindow&&event.data?.type==='goc:tick')window.GocVideoTick(event.data)});
const studio=createStudio({call,native,toast,beforeRecord(){stopWebMetro();metroRunning=false;metroLabel()}});
$('reader-options-close').addEventListener('click',()=>$('reader-options').open=false);


$('share-app').addEventListener('click',()=>call('share',{title:'Góc Hợp Âm',text:'Cùng tìm hợp âm và tập hát trên Góc Hợp Âm · NPT Duy',url:'https://gochopam.pages.dev/'}).catch(error=>toast(error.message)));

const musicTools=createMusicTools({native,call,toast,getSong:()=>current,getShift:()=>shift,onFindPdf(){if(current)songSheet.open();else{showTab('library');$('sheet-catalog').click()}}});
const songSheet=createSongSheet({host:$('reader-body'),getSong:()=>current,getShift:()=>shift,native,call,toast,onPlay(){follow.stop();stopScroll();musicTools.stop();if(native)call('videoPause').catch(()=>{});else $('video-mount').querySelector('iframe')?.contentWindow.postMessage({type:'goc:command',command:'pause'},location.origin)},onShow(show){$('lyrics').hidden=false;$('reader-sheet').setAttribute('aria-pressed',String(show));follow.refresh()}});
$('music-open').addEventListener('click',()=>musicTools.open());$('reader-make-sheet').addEventListener('click',()=>musicTools.open());$('reader-sheet').addEventListener('click',()=>songSheet.open());

if(!native&&'serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('/service-worker.js').catch(()=>{});

function videoSize(){const size=Math.max(200,Math.min(420,Number($('video-size-mobile').value)||200));if(native)call('videoLayout',{size}).catch(error=>toast(error.message));else{$('video-mount').style.height=size+'px';$('video-mount').style.aspectRatio='auto'}}
$('video-size-mobile').addEventListener('input',videoSize);$('video-compact-mobile').addEventListener('click',()=>{$('video-size-mobile').value=200;videoSize();$('reader-options').open=false;$('video-options').open=false});
