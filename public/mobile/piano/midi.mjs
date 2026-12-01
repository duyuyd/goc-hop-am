// MIDI format 0/1 parser and polyphonic MusicXML score generator.
// No external services, music samples or third-party song content.
const MAX_MIDI_BYTES = 8_000_000;
const MAX_NOTES = 15000;
const STEPS = 24; // 24 divisions per quarter: binary and triplet rhythm.
const TYPES = [
  [96, 'whole', false, false], [72, 'half', true, false],
  [48, 'half', false, false], [36, 'quarter', true, false],
  [24, 'quarter', false, false], [18, 'eighth', true, false],
  [16, 'quarter', false, true], [12, 'eighth', false, false],
  [8, 'eighth', false, true], [6, '16th', false, false],
  [4, '16th', false, true], [3, '32nd', false, false],
  [2, '32nd', false, true], [1, '64th', false, false],
];
const xmlEsc = value => String(value).replace(/[&<>"']/g, char =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'})[char]);

function variable(bytes, position, end) {
  let value = 0;
  for (let i = 0; i < 4; i++) {
    if (position >= end) throw Error('Dữ liệu thời gian MIDI bị cắt.');
    const b = bytes[position++];
    value = (value << 7) | (b & 127);
    if (!(b & 128)) return [value, position];
  }
  throw Error('MIDI có giá trị thời gian không hợp lệ.');
}

export function parseMidi(input, title = 'Bản nhạc của tôi') {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const name = offset => String.fromCharCode(...bytes.subarray(offset, offset + 4));
  if (bytes.length < 14 || bytes.length > MAX_MIDI_BYTES || name(0) !== 'MThd') {
    throw Error('Chỉ nhận MIDI .mid/.midi hợp lệ, tối đa 8 MB.');
  }
  const header = view.getUint32(4), format = view.getUint16(8);
  const tracks = view.getUint16(10), ppq = view.getUint16(12);
  if (header < 6 || header > 256 || format > 1 || !tracks || tracks > 128 ||
      !ppq || ppq & 0x8000 || (format === 0 && tracks !== 1)) {
    throw Error('Hỗ trợ MIDI loại 0 hoặc 1 với nhịp PPQ.');
  }
  let index = 8 + header;
  const notes = [];
  const tempos = [{tick:0, us:500000}];
  let signature = [4,4], signatureChange = false, maxTick = 0;
  for (let track = 0; track < tracks; track++) {
    if (index + 8 > bytes.length || name(index) !== 'MTrk') throw Error('Track MIDI không hợp lệ.');
    const end = index + 8 + view.getUint32(index + 4);
    if (end > bytes.length) throw Error('Track MIDI chưa đầy đủ.');
    index += 8;
    let tick = 0, running = 0;
    const active = new Map();
    const finish = (channel, pitch, stop) => {
      const key = channel * 128 + pitch;
      const playing = active.get(key);
      if (playing?.length) {
        const note = playing.shift();
        note.endTick = Math.max(note.startTick + 1, stop);
        notes.push(note);
        if (notes.length > MAX_NOTES) throw Error('MIDI vượt quá 15.000 nốt.');
      }
    };
    while (index < end) {
      let delta;
      [delta, index] = variable(bytes, index, end);
      tick += delta;
      if (tick > 200_000_000) throw Error('Thời lượng MIDI vượt giới hạn.');
      if (index >= end) throw Error('Thiếu sự kiện MIDI.');
      let status = bytes[index];
      if (status & 128) {
        index++;
        running = status < 240 ? status : 0;
      } else {
        if (!running) throw Error('MIDI bị thiếu mã sự kiện.');
        status = running;
      }
      if (status === 255 || status === 240 || status === 247) {
        let kind = null;
        if (status === 255) {
          if (index >= end) throw Error('Thiếu loại metadata MIDI.');
          kind = bytes[index++];
        }
        let length;
        [length, index] = variable(bytes, index, end);
        if (index + length > end) throw Error('Metadata MIDI không đầy đủ.');
        if (kind === 0x51 && length === 3) {
          const us = (bytes[index] << 16) | (bytes[index + 1] << 8) | bytes[index + 2];
          if (us > 0) tempos.push({tick, us});
        }
        if (kind === 0x58 && length >= 2) {
          const numerator = bytes[index], denominator = 2 ** bytes[index + 1];
          if (numerator >= 1 && numerator <= 12 && denominator <= 16) {
            if (tick === 0) signature = [numerator, denominator];
            else signatureChange = true;
          }
        }
        index += length;
        continue;
      }
      if (status < 128 || status >= 240) throw Error('Sự kiện MIDI không được hỗ trợ.');
      const type = status >> 4, channel = status & 15;
      const count = type === 12 || type === 13 ? 1 : 2;
      if (index + count > end) throw Error('Sự kiện MIDI bị cắt.');
      const a = bytes[index++], b = count === 2 ? bytes[index++] : 0;
      if (a > 127 || b > 127) throw Error('Byte MIDI không hợp lệ.');
      if (channel === 9) continue; // Drum channel does not map to piano keys.
      if (type === 9 && b > 0) {
        const key = channel * 128 + a;
        if (!active.has(key)) active.set(key, []);
        active.get(key).push({pitch:a, velocity:b, startTick:tick, endTick:tick + 1, track});
      } else if (type === 8 || type === 9) {
        finish(channel, a, tick);
      } else if (type === 11 && a === 123) {
        for (const [key, stack] of active) while (stack.length) finish(Math.floor(key/128), key%128, tick);
      }
    }
    for (const [key, stack] of active) while (stack.length) finish(Math.floor(key/128), key%128, tick);
    maxTick = Math.max(maxTick, tick);
    index = end;
  }
  if (!notes.length) throw Error('Tệp MIDI không có nốt đàn (không tính trống).');
  const changes = new Map();
  for (const value of tempos) changes.set(value.tick, value.us);
  const tempoMap = [...changes].sort((a,b)=>a[0]-b[0])
    .map(([tick,us])=>({tick,us,seconds:0}));
  for (let i=1; i<tempoMap.length; i++) {
    const previous = tempoMap[i-1];
    tempoMap[i].seconds = previous.seconds +
      (tempoMap[i].tick-previous.tick) * previous.us / ppq / 1e6;
  }
  const secondsAt = tick => {
    let low=0, high=tempoMap.length-1;
    while (low<high) {
      const mid=Math.ceil((low+high)/2);
      if (tempoMap[mid].tick<=tick) low=mid;
      else high=mid-1;
    }
    const tempo=tempoMap[low];
    return tempo.seconds+(tick-tempo.tick)*tempo.us/ppq/1e6;
  };
  for (const note of notes) {
    note.start = secondsAt(note.startTick);
    note.end = secondsAt(note.endTick);
  }
  notes.sort((a,b)=>a.start-b.start || a.pitch-b.pitch);
  const duration = secondsAt(maxTick);
  if (duration > 3600) throw Error('MIDI dài hơn một giờ.');
  return {
    title: String(title).slice(0,120), ppq, format, tracks, notes,
    duration, tempoMap, signature, signatureChange
  };
}

const noteNames = ['C','C','D','D','E','F','F','G','G','A','A','B'];
const alters =    [ 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0];
function durationPieces(amount) {
  const pieces=[];
  while (amount > 0) {
    const type=TYPES.find(([steps]) => steps <= amount);
    pieces.push(type);
    amount-=type[0];
  }
  return pieces;
}
function noteXml(pitch, duration, voice, staff, chord, tieBefore, tieAfter) {
  const [steps, type, dotted, triplet] = duration;
  const pitchClass = pitch % 12;
  const pitchXml = '<pitch><step>'+noteNames[pitchClass]+'</step>' +
    (alters[pitchClass] ? '<alter>1</alter>' : '') +
    '<octave>'+Math.floor(pitch/12-1)+'</octave></pitch>';
  const ties = (tieBefore ? '<tie type="stop"/>' : '') + (tieAfter ? '<tie type="start"/>' : '');
  const tied = (tieBefore ? '<tied type="stop"/>' : '') + (tieAfter ? '<tied type="start"/>' : '');
  return '<note>' + (chord ? '<chord/>' : '') + pitchXml +
    '<duration>'+steps+'</duration><voice>'+voice+'</voice><type>'+type+'</type>' +
    (dotted ? '<dot/>' : '') +
    (triplet ? '<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification>' : '') +
    '<stem>'+ (staff === 1 ? 'up' : 'down') + '</stem><staff>'+staff+'</staff>'+ties+
    (tied ? '<notations>'+tied+'</notations>' : '')+'</note>';
}
function restXml(duration, voice, staff) {
  const [steps, type, dotted, triplet]=duration;
  return '<note><rest/><duration>'+steps+'</duration><voice>'+voice+
    '</voice><type>'+type+'</type>'+(dotted ? '<dot/>' : '')+
    (triplet ? '<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification>' : '')+
    '<staff>'+staff+'</staff></note>';
}
export function midiToMusicXml(song, maxBars = 64) {
  const [beats, unit] = song.signature;
  const bar = Math.round(STEPS * beats * 4 / unit);
  const max = bar * Math.min(Math.max(1, maxBars), 96);
  const bars = Array.from({length:Math.max(1, Math.min(Math.ceil(Math.max(...song.notes.map(n=>n.endTick)) / song.ppq * STEPS / bar)+1, max / bar))},
    ()=>[[],[]]);
  let shown = 0;
  for (const n of song.notes) {
    const start = Math.round(n.startTick / song.ppq * STEPS);
    const end = Math.max(start + 1, Math.round(n.endTick / song.ppq * STEPS));
    if (start >= max) break;
    const staff = n.pitch < 60 ? 2 : 1;
    let position = start;
    while (position < Math.min(end,max)) {
      const index = Math.floor(position/bar);
      if (index >= bars.length) break;
      const partEnd = Math.min(end,max,(index+1)*bar);
      bars[index][staff-1].push({
        pitch:n.pitch,start:position-index*bar,duration:partEnd-position,
        tieBefore:position>start,tieAfter:partEnd<end
      });
      position=partEnd;
    }
    shown++;
  }
  const measures=bars.map((staffs,index)=>{
    const fragments=[];
    for (let staff=1; staff<=2; staff++) {
      const items=staffs[staff-1].sort((a,b)=>a.start-b.start || b.duration-a.duration || a.pitch-b.pitch);
      const voices=[];
      for (const item of items) {
        let slot=voices.findIndex(v => v.end <= item.start || v.last &&
          v.last.start===item.start && v.last.duration===item.duration &&
          v.last.tieBefore===item.tieBefore && v.last.tieAfter===item.tieAfter);
        if (slot < 0) {slot=voices.length;voices.push({end:0,groups:[],last:null});}
        const voice=voices[slot];
        if (voice.last?.start === item.start && voice.last.duration === item.duration &&
            voice.last.tieBefore === item.tieBefore && voice.last.tieAfter === item.tieAfter) {
          voice.last.pitches.push(item.pitch);
        } else {
          const group={...item,pitches:[item.pitch]};
          voice.groups.push(group);voice.last=group;
        }
        voice.end=Math.max(voice.end,item.start+item.duration);
      }
      if (!voices.length) voices.push({groups:[]});
      for (const [voiceIndex,voice] of voices.entries()) {
        if (fragments.length) fragments.push('<backup><duration>'+bar+'</duration></backup>');
        const voiceId = staff === 1 ? voiceIndex+1 : voiceIndex+17;
        let cursor=0;
        for (const group of voice.groups) {
          for (const rest of durationPieces(group.start-cursor))
            fragments.push(restXml(rest,voiceId,staff));
          const pieces=durationPieces(group.duration);
          for (const [idx,piece] of pieces.entries()) {
            const before=group.tieBefore || idx>0;
            const after=group.tieAfter || idx<pieces.length-1;
            group.pitches.forEach((pitch,which) =>
              fragments.push(noteXml(pitch,piece,voiceId,staff,which>0,before,after)));
          }
          cursor=group.start+group.duration;
        }
        for (const rest of durationPieces(bar-cursor)) fragments.push(restXml(rest,voiceId,staff));
      }
    }
    const attributes=index===0 ? '<attributes><divisions>'+STEPS+'</divisions><staves>2</staves>'+
      '<time><beats>'+beats+'</beats><beat-type>'+unit+'</beat-type></time>'+
      '<clef number="1"><sign>G</sign><line>2</line></clef>'+
      '<clef number="2"><sign>F</sign><line>4</line></clef></attributes>'+
      '<direction><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>'+
      Math.round(60e6/song.tempoMap[0].us)+'</per-minute></metronome></direction-type></direction>' : '';
    return '<measure number="'+(index+1)+'">'+attributes+fragments.join('')+'</measure>';
  });
  const xml='<?xml version="1.0" encoding="utf-8"?>'+
    '<score-partwise version="4.0"><work><work-title>'+xmlEsc(song.title)+'</work-title></work>'+
    '<movement-title>'+xmlEsc(song.title)+'</movement-title><identification><creator type="software">Góc Hợp Âm · NPT Duy</creator></identification>'+
    '<defaults><scaling><millimeters>7</millimeters><tenths>40</tenths></scaling></defaults>'+
    '<part-list><score-part id="P1"><part-name>Piano</part-name><part-abbreviation>Pno</part-abbreviation>'+
    '<score-instrument id="I1"><instrument-name>Piano</instrument-name></score-instrument></score-part></part-list>'+
    '<part id="P1">'+measures.join('')+'</part></score-partwise>';
  return {xml, shown, truncated:shown<song.notes.length};
}
