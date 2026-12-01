export function transpose(chord,shift=0){
 const sharps=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
 const flats=['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
 const aliases={Db:1,Eb:3,Gb:6,Ab:8,Bb:10,Cb:11,Fb:4,'E#':5,'B#':0};
 return chord.replace(/(^|\/)([A-G][#b]?)/g,(_,prefix,note)=>{
  const index=aliases[note]??sharps.indexOf(note);
  const names=note.includes('b')?flats:sharps;
  return prefix+names[((index+shift)%12+12)%12];
 });
}

export function shiftToKey(from, to) {
 const match = /^([A-G])([#b]?)(m?)$/;
 const a = match.exec(from), b = match.exec(to);
 if (!a || !b || a[3] !== b[3]) return null;
 const pitch = key => ({C:0,D:2,E:4,F:5,G:7,A:9,B:11})[key[1]] + (key[2]==='#'?1:key[2]==='b'?-1:0);
 return ((pitch(b) - pitch(a) + 18) % 12) - 6;
}
