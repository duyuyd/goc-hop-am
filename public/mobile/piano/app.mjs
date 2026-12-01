import {parseMidi, midiToMusicXml} from './midi.mjs';

const $ = id => document.getElementById(id);
const noteNames = ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
const whiteClasses = new Set([0,2,4,5,7,9,11]);
const dbName = 'goc-hop-am-piano-v1';
let db = null;
const volatileStore = new Map();
let records = [], filter = 'recent', current = null, song = null;
let ctx = null, master = null, capture = null;
let playing = false, audioOrigin = 0, playPosition = 0, nextNote = 0, activeSpeed = 1;
let timer = 0, frame = 0, voices = new Set();
let events = [], eventIndex = 0, lit = new Map(), manual = new Map();
let osmd = null, cursorBeat = -1, xmlSource = '';
let mode = 'listen', groupIndex = 0, remaining = new Set(), expected = [];
let score = 0, recording = null, recordingParts = [], recordingUrl = null;
const keys = [[], []];
const pointers = new Map();
const fileInput = $('midi-file');

const noteName = pitch => noteNames[pitch % 12] + Math.floor(pitch / 12 - 1);
const fmt = seconds => {
  const n = Math.max(0, Math.floor(seconds));
  return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
};
function status(message) { $('practice-status').textContent = message; }
function scoreStatus(message) { $('score-status').textContent = message; }

function openDatabase() {
  return new Promise(resolve => {
    if (!('indexedDB' in window)) {resolve(null);return;}
    let request;
    try {request = indexedDB.open(dbName,1);} catch {resolve(null);return;}
    request.onupgradeneeded = () => {
      const database=request.result;
      if (!database.objectStoreNames.contains('songs')) database.createObjectStore('songs',{keyPath:'id'});
    };
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>resolve(null);
    request.onblocked=()=>resolve(null);
  });
}
function databaseOp(method, value) {
  if (!db) {
    if (method==='getAll') return Promise.resolve([...volatileStore.values()]);
    if (method==='get') return Promise.resolve(volatileStore.get(value));
    if (method==='put') {volatileStore.set(value.id,value);return Promise.resolve(value);}
    if (method==='delete') {volatileStore.delete(value);return Promise.resolve();}
  }
  return new Promise((resolve,reject)=>{
    try {
      const transaction=db.transaction('songs',method==='getAll'||method==='get'?'readonly':'readwrite');
      const request=transaction.objectStore('songs')[method](value);
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error);
    } catch(error){reject(error);}
  });
}
async function refreshLibrary() {
  try {records=(await databaseOp('getAll')).sort((a,b)=>b.addedAt-a.addedAt);}
  catch {records=[];}
  const shown=records.filter(record=>filter!=='favorites'||record.favorite);
  const host=$('library-list');
  host.replaceChildren();
  if (!shown.length) {
    const p=document.createElement('p');
    p.textContent=filter==='favorites'?'Chưa có bài MIDI yêu thích.':'Chưa có MIDI trên thiết bị. Chọn “Mở tệp MIDI” để nhập.';
    host.append(p);
    return;
  }
  shown.forEach(record=>{
    const item=document.createElement('div');item.className='library-item';
    const button=document.createElement('button');button.type='button';button.className='item-open';
    const title=document.createElement('strong');title.textContent=record.name;
    const details=document.createElement('small');
    details.textContent=fmt(record.duration)+' · '+record.notesCount+' nốt'+(record.favorite?' · ♥':'');
    button.append(title,details);button.addEventListener('click',()=>openSaved(record));
    const remove=document.createElement('button');remove.className='remove';remove.type='button';
    remove.textContent='×';remove.title='Xóa bản MIDI đã nhập';
    remove.setAttribute('aria-label','Xóa '+record.name);
    remove.addEventListener('click',async()=>{
      if (!confirm('Xóa bản MIDI '+record.name+' khỏi thư viện trên thiết bị?')) return;
      try {
        await databaseOp('delete',record.id);
        if(current?.id===record.id){current=null;$('favorite').disabled=true;}
        await refreshLibrary();
      } catch {status('Chưa xóa được bản MIDI.');}
    });
    item.append(button,remove);host.append(item);
  });
}
async function hashBuffer(buffer) {
  if (!crypto?.subtle) return Date.now()+'-'+Math.random().toString(36).slice(2);
  const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',buffer));
  return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
}
async function imported(file) {
  if (!file) return;
  if (!/\.(mid|midi)$/i.test(file.name)) {status('Hãy chọn tệp .mid hoặc .midi.');return;}
  try {
    if (file.size>8_000_000) throw Error('MIDI tối đa 8 MB.');
    const raw=await file.arrayBuffer();
    const name=file.name.replace(/\.(mid|midi)$/i,'').slice(0,120);
    const parsed=parseMidi(raw,name);
    const id=await hashBuffer(raw);
    const old=await databaseOp('get',id);
    const record={
      id,name,raw,addedAt:Date.now(),favorite:!!old?.favorite,
      duration:parsed.duration,notesCount:parsed.notes.length
    };
    try {await databaseOp('put',record);}
    catch {status('Không đủ bộ nhớ lưu ngoại tuyến; bản MIDI vẫn có thể phát trong phiên này.');}
    await refreshLibrary();
    await activate(record,parsed);
  } catch(error){status(error.message || 'Chưa đọc được MIDI này.');}
}
async function openSaved(record) {
  try {
    const parsed=parseMidi(record.raw,record.name);
    await activate(record,parsed);
  } catch(error){status(error.message || 'Tệp đã lưu không đọc được.');}
}

function audioContext() {
  if (ctx) return ctx;
  const Context=window.AudioContext || window.webkitAudioContext;
  if (!Context) throw Error('Trình duyệt không hỗ trợ Web Audio.');
  ctx=new Context();
  master=ctx.createGain();master.gain.value=Number($('volume').value)/100*.48;
  master.connect(ctx.destination);
  capture=ctx.createMediaStreamDestination();
  master.connect(capture);
  return ctx;
}
function stopSounds() {
  for (const voice of voices) try {voice.stop();} catch {}
  voices.clear();
}
function sound(pitch, when, until=null, velocity=94) {
  const engine=audioContext();
  const start=Math.max(engine.currentTime+.004,when);
  const end=Math.max(start+.035,until??(start+8));
  if (voices.size>=90) return ()=>{};
  const instrument=$('instrument').value;
  const amp=engine.createGain();
  const level=Math.min(.24, .11*(velocity/95));
  amp.gain.setValueAtTime(.00001,start);
  amp.gain.exponentialRampToValueAtTime(level,start+.012);
  if (until !== null || instrument==='piano' || instrument==='electric') {
    const tail=instrument==='organ' ? 0.87 : instrument==='strings' ? 0.91 : 0.76;
    amp.gain.exponentialRampToValueAtTime(Math.max(.005,level*tail),end);
  }
  amp.connect(master);
  const nodes=[];
  const frequency=440*Math.pow(2,(pitch-69)/12);
  const specs=instrument==='organ'?[['sine',1,1],['sine',2,.42],['sine',3,.19]]:
    instrument==='strings'?[['sawtooth',1,.52],['triangle',1,.5]]:
    instrument==='synth'?[['square',1,.43],['sawtooth',1,.32]]:
    instrument==='electric'?[['sine',1,1],['sine',2,.28]]:
    [['triangle',1,.75],['sine',2,.22]];
  for (const [wave,multiple,amount] of specs) {
    const oscillator=engine.createOscillator(),partial=engine.createGain();
    oscillator.type=wave;oscillator.frequency.setValueAtTime(frequency*multiple,start);
    partial.gain.value=amount;
    oscillator.connect(partial).connect(amp);
    oscillator.start(start);nodes.push(oscillator);
  }
  const voice={stop(){
    try {
      const release=Math.max(engine.currentTime+.006,start+.01);
      amp.gain.cancelScheduledValues(release);
      amp.gain.setValueAtTime(Math.max(.0001,amp.gain.value),release);
      amp.gain.exponentialRampToValueAtTime(.00001,release+.09);
      nodes.forEach(node=>node.stop(release+.12));
    } catch {}
    voices.delete(voice);
  }};
  voices.add(voice);
  if (until!==null) {
    const release=end;
    amp.gain.setValueAtTime(Math.max(.0001,level*.45),release);
    amp.gain.exponentialRampToValueAtTime(.00001,release+.18);
    nodes.forEach(node=>node.stop(release+.22));
  }
  nodes[0].onended=()=>{voices.delete(voice);amp.disconnect();};
  return voice.stop;
}

function speed() {return Number($('speed').value)/100;}
function positionNow() {
  return playing ? Math.min(song.duration,playPosition+(ctx.currentTime-audioOrigin)*activeSpeed) : playPosition;
}
function indexFromTime(position) {
  let left=0,right=song.notes.length;
  while(left<right) {
    const mid=Math.floor((left+right)/2);
    if(song.notes[mid].start < position) left=mid+1;
    else right=mid;
  }
  return left;
}
function updateEventPosition(position) {
  eventIndex=0;lit=new Map();
  while(eventIndex<events.length && events[eventIndex].t<=position+0.001) {
    const event=events[eventIndex++];
    lit.set(event.pitch,Math.max(0,(lit.get(event.pitch)||0)+event.delta));
  }
  highlightKeys();
}
function highlightKeys() {
  const litPitches=new Set([...lit].filter(([,count])=>count>0).map(([pitch])=>pitch));
  for (const set of keys) for (const button of set) {
    const pitch=Number(button.dataset.pitch);
    button.classList.toggle('lit',litPitches.has(pitch)||manual.has(pitch));
    button.classList.toggle('needed',mode==='follow'&&remaining.has(pitch));
  }
}
function syncScore(position) {
  const cursor=osmd?.cursor;
  if (!cursor || !song) return;
  const beat=(positionToTick(position)/song.ppq);
  try {
    if (beat < cursorBeat) {cursor.reset();cursor.show();cursorBeat=0;}
    let moves=0;
    while (moves++<2000 && cursor.iterator?.CurrentTimestamp?.RealValue*4 + .0001 < beat) {
      if (cursor.iterator.EndReached) break;
      const before=cursor.iterator.CurrentTimestamp.RealValue;
      cursor.next();
      const after=cursor.iterator?.CurrentTimestamp?.RealValue;
      if (after===before || !Number.isFinite(after)) break;
    }
    cursorBeat=beat;
  } catch {cursorBeat=-1;}
}
function positionToTick(seconds) {
  const map=song.tempoMap;
  let low=0,high=map.length-1;
  while(low<high) {
    const mid=Math.ceil((low+high)/2);
    if(map[mid].seconds<=seconds) low=mid;else high=mid-1;
  }
  return map[low].tick+(seconds-map[low].seconds)*1e6/map[low].us*song.ppq;
}
function paintClock(position) {
  $('seek').value=String(Math.round(position/song.duration*1000)||0);
  $('clock').textContent=fmt(position)+' / '+fmt(song.duration);
}
function animate() {
  if (!playing) return;
  const at=positionNow();
  paintClock(at);
  while(eventIndex<events.length && events[eventIndex].t<=at+.001) {
    const event=events[eventIndex++];
    lit.set(event.pitch,Math.max(0,(lit.get(event.pitch)||0)+event.delta));
  }
  highlightKeys();
  syncScore(at);
  if (at >= song.duration) {stopPlayback(false);return;}
  frame=requestAnimationFrame(animate);
}
function schedule() {
  if (!playing || !song) return;
  const at=positionNow();
  const threshold=at+.17*activeSpeed;
  while(nextNote<song.notes.length && song.notes[nextNote].start<=threshold) {
    const n=song.notes[nextNote++];
    if(n.end<=at || n.start<playPosition) continue;
    const starts=audioOrigin+(n.start-playPosition)/activeSpeed;
    const ends=audioOrigin+(n.end-playPosition)/activeSpeed;
    sound(n.pitch,starts,ends,n.velocity);
  }
}
async function play() {
  if (!song || mode!=='listen') return;
  try {
    audioContext();
    await ctx.resume();
    if (playPosition>=song.duration) playPosition=0;
    stopSounds();
    nextNote=indexFromTime(playPosition);
    updateEventPosition(playPosition);
    activeSpeed=speed();audioOrigin=ctx.currentTime;
    playing=true;$('play').textContent='Ⅱ Tạm dừng';
    $('play').setAttribute('aria-label','Tạm dừng MIDI');
    timer=setInterval(schedule,35);
    schedule();animate();status('Đang phát MIDI · các phím sáng theo nốt đang phát.');
  } catch(error){status(error.message);}
}
function stopPlayback(reset=false) {
  if (playing) playPosition=positionNow();
  playing=false;
  clearInterval(timer);cancelAnimationFrame(frame);timer=0;frame=0;
  stopSounds();
  $('play').textContent='▶ Phát';$('play').setAttribute('aria-label','Phát MIDI');
  if (reset) playPosition=0;
  if(song) {paintClock(playPosition);updateEventPosition(playPosition);syncScore(playPosition);}
}
function setPosition(seconds) {
  stopPlayback();
  playPosition=Math.max(0,Math.min(song.duration,seconds));
  paintClock(playPosition);updateEventPosition(playPosition);
  cursorBeat=-1;syncScore(playPosition);
}
function setupEvents() {
  events=song.notes.flatMap(n=>[
    {t:n.start,pitch:n.pitch,delta:1},
    {t:n.end,pitch:n.pitch,delta:-1}
  ]).sort((a,b)=>a.t-b.t || a.delta-b.delta);
  eventIndex=0;lit=new Map();
}
function setExpected(start=0) {
  expected=[];
  for (const note of song?.notes || []) {
    const last=expected.at(-1);
    if(last && last.tick===note.startTick) last.pitches.add(note.pitch);
    else expected.push({tick:note.startTick,time:note.start,pitches:new Set([note.pitch])});
  }
  groupIndex=Math.min(start,Math.max(0,expected.length-1));
  score=0;
  nextExpected();
}
function nextExpected() {
  const group=expected[groupIndex];
  remaining=new Set(group?.pitches || []);
  if(group) {
    playPosition=group.time;
    paintClock(playPosition);cursorBeat=-1;syncScore(playPosition);
    status('Chạm các nốt sáng viền cam: '+[...remaining].map(noteName).join(' · ')+' (nhóm '+(groupIndex+1)+'/'+expected.length+').');
  } else {status('Hoàn thành bài luyện! '+score+' nhóm nốt đã đánh đúng.');}
  lit.clear();highlightKeys();
}
function notePracticed(pitch) {
  if(mode!=='follow'||!song||!remaining.has(pitch)) return;
  remaining.delete(pitch);
  if(!remaining.size) {
    score++;groupIndex++;nextExpected();
  } else {
    status('Còn '+[...remaining].map(noteName).join(', ')+' để hoàn thành nhóm nốt.');
    highlightKeys();
  }
}
function renderKeyboard(host,playerIndex) {
  const count=Number($('key-count').value);
  const start=count===23?60:count===61?36:48;
  const pitches=Array.from({length:count},(_,i)=>start+i);
  const whites=pitches.filter(n=>whiteClasses.has(n%12));
  host.replaceChildren();keys[playerIndex]=[];
  let whitesSeen=0;
  pitches.forEach(pitch=>{
    const isWhite=whiteClasses.has(pitch%12);
    const button=document.createElement('button');
    button.type='button';button.dataset.pitch=String(pitch);
    button.className='key '+(isWhite?'white':'black');
    button.setAttribute('aria-label','Phím '+noteName(pitch));
    button.title=noteName(pitch);
    if(isWhite) {
      if(pitch%12===0) button.textContent=noteName(pitch);
      whitesSeen++;
    } else {
      const unit=100/whites.length;
      button.style.width=(unit*.66)+'%';
      button.style.left=(unit*whitesSeen-unit*.33)+'%';
    }
    button.addEventListener('pointerdown',event=>press(event,pitch));
    button.addEventListener('pointerup',release);
    button.addEventListener('pointercancel',release);
    button.addEventListener('lostpointercapture',release);
    host.append(button);keys[playerIndex].push(button);
  });
  highlightKeys();
}
function drawKeyboards() {
  renderKeyboard($('keyboard-1'),0);
  if ($('two-player').checked) renderKeyboard($('keyboard-2'),1);
  $('keyboard-2').hidden=!$('two-player').checked;
}
function press(event,pitch) {
  if(event.button!==0 && event.pointerType==='mouse') return;
  event.preventDefault();
  const element=event.currentTarget;
  try {element.setPointerCapture(event.pointerId);} catch {}
  const id=event.pointerId+'-'+(element.closest('#keyboard-2')?'2':'1');
  if(pointers.has(id)) return;
  try {
    const engine=audioContext();engine.resume();
    const stop=sound(pitch,engine.currentTime+.005,null,95);
    pointers.set(id,{stop,pitch});
    manual.set(pitch,(manual.get(pitch)||0)+1);
    notePracticed(pitch);highlightKeys();
  } catch(error){status(error.message);}
}
function release(event) {
  const element=event.currentTarget;
  const id=event.pointerId+'-'+(element.closest('#keyboard-2')?'2':'1');
  const pointer=pointers.get(id);
  if(!pointer) return;
  pointers.delete(id);
  manual.set(pointer.pitch,Math.max(0,(manual.get(pointer.pitch)||1)-1));
  if(!$('sustain').checked) pointer.stop();
  else setTimeout(pointer.stop,700);
  highlightKeys();
}
function clearManual() {
  for (const pointer of pointers.values()) pointer.stop();
  pointers.clear();manual.clear();highlightKeys();
}

let rendererPromise=null;
function loadRenderer() {
  if(!rendererPromise) rendererPromise=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='/ban-pho/vendor/opensheetmusicdisplay-2.3.0.min.js';
    script.onload=()=>{
      const Renderer=window.opensheetmusicdisplay?.OpenSheetMusicDisplay;
      Renderer?resolve(Renderer):reject(Error('Không tìm thấy bộ hiển thị khuông nhạc.'));
    };
    script.onerror=()=>reject(Error('Chưa tải được bộ vẽ khuông nhạc.'));
    document.head.append(script);
  }).catch(error=>{rendererPromise=null;throw error;});
  return rendererPromise;
}
async function drawNotation(source,parsed) {
  $('notation').replaceChildren();
  osmd=null;cursorBeat=-1;
  scoreStatus('Đang dựng khuông nhạc từ MIDI…');
  try {
    const Renderer=await loadRenderer();
    if(song!==parsed) return;
    const renderer=new Renderer($('notation'),{
      backend:'svg',autoResize:false,drawTitle:true,drawCursor:true,
      drawingParameters:'compact',pageFormat:'Endless'
    });
    await renderer.load(source.xml);
    if(song!==parsed) return;
    renderer.zoom=window.innerWidth<700?.65:.82;
    renderer.render();
    if(!$('notation').querySelector('svg')) throw Error('Không có khuông nhạc SVG.');
    osmd=renderer;osmd.cursor?.show();
    scoreStatus(source.truncated?
      'Đang hiển thị '+source.shown+' nốt ở các ô nhịp đầu. Âm thanh MIDI vẫn phát đầy đủ.':
      'Khuông nhạc chuyển đổi từ MIDI. Nốt phức hợp có thể cần hiệu chỉnh trong trình biên tập.');
  } catch(error){
    scoreStatus('Chưa dựng được khuông nhạc: '+(error?.message||'không rõ nguyên nhân')+'. Phần đàn MIDI vẫn dùng được.');
  }
}

async function activate(record,parsed) {
  stopPlayback(true);clearManual();
  current=record;song=parsed;playPosition=0;mode=$('mode').value;
  $('song-title').textContent=record.name;
  $('song-details').textContent=parsed.notes.length.toLocaleString('vi-VN')+' nốt · '+fmt(parsed.duration)+
    ' · MIDI '+parsed.format+' · '+parsed.tracks+' track';
  $('favorite').disabled=false;$('favorite').setAttribute('aria-pressed',String(record.favorite));
  $('favorite').textContent=record.favorite?'♥ Yêu thích':'♡ Yêu thích';
  for (const id of ['play','stop','restart','seek','download-xml']) $(id).disabled=false;
  $('play').disabled=mode!=='listen';
  setupEvents();paintClock(0);
  if(mode==='follow') setExpected();
  else {expected=[];remaining.clear();status('Đã mở MIDI: '+record.name);}
  try {
    const source=midiToMusicXml(parsed);
    xmlSource=source.xml;
    await drawNotation(source,parsed);
  } catch(error){
    xmlSource='';$('download-xml').disabled=true;
    scoreStatus(error.message||'Chưa chuyển được MIDI thành khuông nhạc.');
  }
}

function download(name,data,mime) {
  const blob=data instanceof Blob?data:new Blob([data],{type:mime});
  const url=URL.createObjectURL(blob);
  const link=document.createElement('a');
  link.href=url;link.download=name;document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),15000);
}
async function toggleRecording() {
  try {
    if(recording?.state==='recording') {
      recording.stop();
      $('record').textContent='⏺ Ghi âm đàn';$('record').setAttribute('aria-pressed','false');
      return;
    }
    const engine=audioContext();await engine.resume();
    if(!window.MediaRecorder) throw Error('Trình duyệt chưa hỗ trợ ghi âm.');
    const type=['audio/webm;codecs=opus','audio/webm','audio/mp4'].find(m=>MediaRecorder.isTypeSupported(m));
    recordingParts=[];
    recording=new MediaRecorder(capture.stream,type?{mimeType:type}:undefined);
    recording.ondataavailable=event=>{if(event.data.size) recordingParts.push(event.data);};
    recording.onstop=()=>{
      if(recordingUrl) URL.revokeObjectURL(recordingUrl);
      if(!recordingParts.length){status('Bản ghi trống.');return;}
      const blob=new Blob(recordingParts,{type:recording.mimeType});
      recordingUrl=URL.createObjectURL(blob);
      $('download-record').hidden=false;
      $('download-record').onclick=()=>{
        const link=document.createElement('a');link.href=recordingUrl;
        link.download='Goc_Hop_Am_Piano_'+Date.now()+(blob.type.includes('mp4')?'.m4a':'.webm');
        document.body.append(link);link.click();link.remove();
      };
      status('Đã ghi âm phần đàn. Chọn “Tải bản ghi” để lưu xuống máy.');
    };
    recording.start(250);
    $('download-record').hidden=true;
    $('record').textContent='■ Dừng ghi âm';$('record').setAttribute('aria-pressed','true');
    status('Đang ghi âm âm thanh piano trong phòng đàn.');
  } catch(error){status(error.message||'Không thể ghi âm.');}
}

fileInput.onchange=async()=>{const file=fileInput.files?.[0];fileInput.value='';await imported(file);};
document.querySelectorAll('[data-filter]').forEach(button=>button.addEventListener('click',()=>{
  filter=button.dataset.filter;
  document.querySelectorAll('[data-filter]').forEach(item=>
    item.setAttribute('aria-pressed',String(item===button)));
  refreshLibrary();
}));
$('favorite').onclick=async()=>{
  if(!current) return;
  current.favorite=!current.favorite;
  try {await databaseOp('put',current);} catch {status('Không thể lưu yêu thích.');return;}
  $('favorite').textContent=current.favorite?'♥ Yêu thích':'♡ Yêu thích';
  $('favorite').setAttribute('aria-pressed',String(current.favorite));refreshLibrary();
};
$('play').onclick=()=>playing?stopPlayback():play();
$('stop').onclick=()=>{stopPlayback(true);status('Đã dừng.');};
$('restart').onclick=()=>{setPosition(0);if(mode==='follow')setExpected();};
$('seek').oninput=()=>{if(!song)return;setPosition(song.duration*Number($('seek').value)/1000);};
$('mode').onchange=()=>{
  mode=$('mode').value;stopPlayback();clearManual();
  $('play').disabled=!song||mode!=='listen';
  if(mode==='follow'&&song){setExpected();return;}
  remaining.clear();highlightKeys();
  status(mode==='free'?'Chế độ đàn tự do.':'Chế độ nghe và nhìn nốt sáng.');
};
$('speed').oninput=()=>{
  const was=playing;
  if(was) stopPlayback();
  $('speed-label').textContent=$('speed').value+'%';
  if(was) play();
};
$('volume').oninput=()=>{
  $('volume-label').textContent=$('volume').value+'%';
  if(master) master.gain.value=Number($('volume').value)/100*.48;
};
$('key-count').onchange=drawKeyboards;
$('two-player').onchange=drawKeyboards;
$('record').onclick=toggleRecording;
$('download-xml').onclick=()=>{
  if(xmlSource) download((current?.name||'Goc_Hop_Am')+'.musicxml',xmlSource,'application/vnd.recordare.musicxml+xml');
};
$('fullscreen').onclick=()=>{
  if(document.fullscreenElement) document.exitFullscreen?.();
  else document.querySelector('.score-panel').requestFullscreen?.().catch(()=>status('Thiết bị chưa hỗ trợ chế độ toàn màn hình.'));
};
document.addEventListener('visibilitychange',()=>{if(document.hidden){stopPlayback();clearManual();}});
window.addEventListener('pagehide',()=>{stopPlayback();clearManual();});
async function init() {
  db=await openDatabase();
  drawKeyboards();await refreshLibrary();
  status(db?'Đã sẵn sàng. MIDI được lưu trên thiết bị.':'Đã sẵn sàng. Bộ nhớ dài hạn không khả dụng trong chế độ hiện tại.');
}
init();
