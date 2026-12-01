import test from 'node:test';
import assert from 'node:assert/strict';
import {parseMidi,midiToMusicXml} from '../public/piano/midi.mjs';

const header=(format,tracks,ppq=480)=>[
  0x4d,0x54,0x68,0x64,0,0,0,6,0,format,0,tracks,ppq>>8,ppq&255
];
const track=bytes=>[0x4d,0x54,0x72,0x6b,0,0,0,bytes.length,...bytes];
const end=[0,255,47,0];
const bytes=(...tracks)=>Uint8Array.from([
  ...header(tracks.length===1?0:1,tracks.length),
  ...tracks.flatMap(part=>track(part))
]);

test('MIDI polyphony: two simultaneous notes, tempo 120 and running status',()=>{
  const source=bytes([
    0,255,81,3,7,161,32,
    0,255,88,4,4,2,24,8,
    0,144,60,100,0,64,80,
    0x83,0x60,128,60,0,
    0,64,0,...end
  ]);
  const result=parseMidi(source,'Hợp âm đôi');
  assert.equal(result.notes.length,2);
  assert.equal(result.duration,0.5);
  assert.deepEqual(result.notes.map(n=>n.pitch),[60,64]);
  assert.ok(result.notes.every(n=>Math.abs(n.end-0.5)<1e-7));
  const generated=midiToMusicXml(result);
  assert.match(generated.xml,/<staves>2<\/staves>/);
  assert.match(generated.xml,/<chord\/>/);
  assert.match(generated.xml,/<movement-title>Hợp âm đôi<\/movement-title>/);
  assert.equal(generated.truncated,false);
});

test('MIDI format 1 tempo changes must affect second note and duration',()=>{
  const source=bytes(
    [0,255,81,3,7,161,32,0x83,0x60,255,81,3,15,66,64,...end],
    [0,144,60,80,0x83,0x60,128,60,0,0,144,64,80,0x83,0x60,128,64,0,...end]
  );
  const result=parseMidi(source,'Tempo thay đổi');
  assert.equal(result.format,1);
  assert.equal(result.notes.length,2);
  assert.equal(result.notes[1].start,0.5);
  assert.equal(result.notes[1].end,1.5);
  assert.equal(result.duration,1.5);
  assert.match(midiToMusicXml(result).xml,/<score-partwise/);
});

test('invalid/corrupt MIDI does not silently produce placeholder notes',()=>{
  assert.throws(()=>parseMidi(new Uint8Array([1,2,3])),/MIDI/);
  assert.throws(()=>parseMidi(bytes([0,255,47,0])),/không có nốt/);
  const corrupted=bytes([0,144,60,80,0x83]);
  assert.throws(()=>parseMidi(corrupted),/cắt|thời gian/);
});

test('XML escaping prevents title text from changing the score structure',()=>{
  const source=bytes([0,144,60,64,0x83,0x60,128,60,0,...end]);
  const data=parseMidi(source,'A & <B>');
  const output=midiToMusicXml(data);
  assert.match(output.xml,/A &amp; &lt;B&gt;/);
  assert.equal(output.shown,1);
});
