import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL(path,import.meta.url));
const text=path=>read(path).toString('utf8');

test('web and native piano assets are byte-for-byte the same',()=>{
  for(const file of ['app.mjs','midi.mjs','index.html','style.css'])
    assert.deepEqual(read('../public/piano/'+file),read('../public/mobile/piano/'+file),file);
  assert.deepEqual(
    read('../public/ban-pho/vendor/opensheetmusicdisplay-2.3.0.min.js'),
    read('../public/mobile/ban-pho/vendor/opensheetmusicdisplay-2.3.0.min.js')
  );
});

test('web, sheet library and mobile practice all link to piano',()=>{
  assert.match(text('../app/route.ts'),/\/piano\/index\.html/);
  assert.match(text('../public/ban-pho/index.html'),/\/piano\/index\.html/);
  assert.match(text('../public/mobile/index.html'),/id="piano-open"/);
  assert.match(text('../public/mobile/app.js'),/call\('pianoStudio'\)/);
  assert.match(text('../public/mobile/bundle.js'),/call\('pianoStudio'\)/);
});

test('native bundle includes working piano file selection and local playback pages',()=>{
  const android=text('../mobile/android/app/src/main/java/vn/gochopam/app/MainActivity.java');
  assert.match(android,/case "pianoStudio"/);
  assert.match(android,/onShowFileChooser/);
  assert.match(android,/piano\/index.html/);
  assert.match(android,/opensheetmusicdisplay/);
  const build=text('../mobile/scripts/build-android.py');
  assert.match(build,/piano\/midi\.mjs/);
  const ios=text('../mobile/ios/MusicViewController.swift');
  assert.match(ios,/case "pianoStudio"/);
  assert.match(ios,/piano\/index\.html/);
  const project=text('../mobile/ios/GocHopAm.xcodeproj/project.pbxproj');
  assert.match(project,/public\/mobile\/piano/);
});
