import {foldText} from '../text.js';
import {createSongSheet} from '../mobile/song-sheet.js?v=147';
import {songUrl} from '../mobile/logic.js';
import {filterScores, galleryPage, genreCounts, scorePreview} from './gallery-core.mjs';

const byId = id => document.getElementById(id);
const format = count => count.toLocaleString('vi-VN');
const search = byId('search');
const collection = byId('collection');
const viewer = byId('viewer');
const scoreImage = byId('score-image');
const archive = byId('score-archive');
const pdfHost = byId('score-pdf');
const xmlHost = byId('score-xml');
const xmlStatus = byId('xml-status');
const xmlEdition = byId('xml-edition');
const openScorePages = {
  lieder: 'https://fourscoreandmore.org/openscore/lieder/',
  quartets: 'https://fourscoreandmore.org/openscore/stringquartets/',
  orchestra: 'https://fourscoreandmore.org/openscore/orchestra/',
};
const normalize = value => foldText(value).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const pageSize = 24;
let items = [], filtered = [], page = 0, selected = null, xmlRequest = 0, xmlEngine;
let activeGenre = '', activeSort = 'catalog', savedOnly = false;
const savedKey='goc-saved-sheets-v1';
function readSaved(){try {const data=JSON.parse(localStorage.getItem(savedKey)||'[]');return new Set(Array.isArray(data)?data.filter(x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,120}$/.test(x)).slice(0,1000):[])}catch{return new Set()}}
let savedSheets=readSaved();
function toggleSaved(id){
  if(savedSheets.has(id))savedSheets.delete(id);
  else if(savedSheets.size<1000)savedSheets.add(id);
  try{localStorage.setItem(savedKey,JSON.stringify([...savedSheets]))}catch{}
  filter();
}
const scorePath = score => '/api/open-sheet?' + new URLSearchParams({id: score.id});
const pdfReader = createSongSheet({
  host: pdfHost, getSong: () => selected, rawPdf: true,
  getSheetPath: score => score ? scorePath(score) : '',
  onMetadata(meta) {
    archive.hidden = !meta.archive;
    if (meta.archive) archive.href = meta.archive;
    pdfHost.classList.toggle('has-parts', (meta.files?.length || 0) > 1);
  },
});

function loadXmlEngine() {
  if (!xmlEngine) {
    xmlEngine = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = '/ban-pho/vendor/opensheetmusicdisplay-2.3.0.min.js';
      script.onload = () => {
        const Renderer = window.opensheetmusicdisplay?.OpenSheetMusicDisplay;
        if (Renderer) resolve(Renderer);
        else reject(new Error('Bộ đọc MusicXML chưa sẵn sàng.'));
      };
      script.onerror = () => reject(new Error('Chưa tải được bộ đọc MusicXML.'));
      document.head.append(script);
    }).catch(error => { xmlEngine = null; throw error; });
  }
  return xmlEngine;
}

async function renderXml(score, path, request) {
  xmlStatus.textContent = 'Đang đọc bản phổ MusicXML…';
  try {
    const Renderer = await loadXmlEngine();
    if (request !== xmlRequest) return;
    const notation = document.createElement('div');
    xmlHost.replaceChildren(notation);
    const renderer = new Renderer(notation, {backend: 'svg', autoResize: false, drawTitle: true});
    await renderer.load(path);
    if (request !== xmlRequest || selected !== score) return;
    renderer.render();
    if (!notation.querySelector('svg')) throw new Error('empty_notation');
    xmlStatus.textContent = 'Bản phổ MusicXML đã mở.';
  } catch {
    if (request === xmlRequest) xmlStatus.textContent = 'Chưa hiển thị được bản phổ. Có thể tải MusicXML gốc.';
  }
}

function showXml(score, edition) {
  const path = location.origin + scorePath(score) + '&file=' + edition + '&download=1&v=32&name=' + score.id + '.mxl';
  byId('score-mxl-file').href = path;
  xmlHost.replaceChildren();
  renderXml(score, path, ++xmlRequest);
}

function openScore(score) {
  ++xmlRequest;
  selected = score;
  pdfReader.setSong();
  const isPdf = score.format === 'pdf';
  const isXml = score.format === 'mxl';
  const isImage = !isPdf && !isXml;
  const isOpenScore = Object.hasOwn(openScorePages, score.source);
  byId('score-title').textContent = score.title;
  byId('score-credit').textContent = [score.author, score.lyricist, score.license || (isOpenScore ? 'CC0 1.0' : '')].filter(Boolean).join(' · ');
  byId('score-source').href = score.sourceUrl || openScorePages[score.source] ||
    'https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=' + score.id.slice('mutopia-'.length);
  const license = byId('score-license');
  license.hidden = !score.licenseUrl && !isOpenScore;
  if (!license.hidden) license.href = score.licenseUrl || 'https://creativecommons.org/publicdomain/zero/1.0/';
  const imageLink = byId('score-image-file');
  archive.hidden = true;
  pdfHost.classList.remove('has-parts');
  imageLink.hidden = scoreImage.hidden = !isImage;
  xmlHost.hidden = xmlStatus.hidden = byId('score-mxl-file').hidden = !isXml;
  byId('xml-edition-field').hidden = !isXml || !score.parts?.length;
  xmlHost.replaceChildren();
  if (isImage) {
    scoreImage.alt = 'Bản phổ ' + score.title;
    imageLink.href = scoreImage.src = new URL(score.asset, location.origin + '/ban-pho/').href;
  }
  viewer.showModal();
  if (isPdf) pdfReader.open();
  if (isXml) {
    xmlEdition.replaceChildren(new Option('Tổng phổ', '0'), ...(score.parts || []).map((part, index) => new Option(part.name, String(index+1))));
    showXml(score, 0);
  }
}
xmlEdition.onchange = () => { if (selected?.format === 'mxl') showXml(selected, Number(xmlEdition.value)); };

const localViewer = byId('local-viewer');
const localFile = byId('local-file');
const localButton = byId('mo-pdf');
const localReader = createSongSheet({host: byId('local-score-pdf')});
localViewer.onclose = localReader.setSong;
localButton.onclick = () => localFile.click();
localFile.onchange = async () => {
  const file = localFile.files?.[0];
  localFile.value = '';
  if (!file) return;
  localButton.disabled = true;
  byId('local-status').textContent = '';
  try {
    if (file.size > 8000000) throw new Error('Chọn PDF tối đa 8 MB.');
    const bytes = await file.arrayBuffer();
    localViewer.showModal();
    await localReader.openLocal(bytes, file.name);
  } catch (error) {
    localViewer.close();
    byId('local-status').textContent = error.message || 'Chưa mở được PDF.';
  } finally { localButton.disabled = false; }
};

viewer.onclose = () => {
  if (viewer.open) return;
  ++xmlRequest;
  pdfReader.setSong();
  xmlHost.replaceChildren();
  scoreImage.removeAttribute('src');
  selected = null;
};

function fileKind(format) {
  return format === 'pdf' ? 'PDF' : format === 'mxl' ? 'MusicXML' : 'ẢNH';
}
function sourceLabel(source) {
  return {commons: 'Bản phổ tiếng Việt', mutopia: 'Mutopia',
    lieder: 'Thanh nhạc', quartets: 'Tứ tấu', orchestra: 'Tổng phổ'}[source] || 'Bản phổ';
}
function render() {
  const pagination = galleryPage(filtered, page, pageSize);
  page = pagination.page;
  const rows = pagination.rows.map(score => {
    const li = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'score';
    button.setAttribute('aria-label', 'Mở bản phổ ' + score.title + ' · ' + fileKind(score.format));
    const preview = document.createElement('span');
    preview.className = 'score-preview';
    const asset = scorePreview(score);
    if (asset) {
      const img = document.createElement('img');
      img.src = asset; img.alt = 'Ảnh bản phổ gốc: ' + score.title;
      img.loading = 'lazy'; img.decoding = 'async';
      preview.append(img);
    } else {
      const blank = document.createElement('span');
      blank.className = 'score-preview-empty';
      const icon = document.createElement('span');
      icon.className = 'score-document-icon';
      icon.textContent = '▤';
      icon.setAttribute('aria-hidden', 'true');
      const hint = document.createElement('span');
      hint.textContent = 'Mở ' + fileKind(score.format) + ' để xem bản gốc';
      blank.append(icon, hint); preview.append(blank);
    }
    const badge = document.createElement('span');
    badge.className = 'badge ' + (score.format === 'mxl' ? 'format-mxl' : score.format === 'pdf' ? 'format-pdf' : 'format-image');
    badge.textContent = fileKind(score.format);
    preview.append(badge);
    const details = document.createElement('span');
    details.className = 'score-info';
    const heading = document.createElement('span');
    heading.className = 'score-title';
    heading.textContent = score.title;
    const author = document.createElement('span');
    author.className = 'score-details';
    author.textContent = [score.author, score.instrument].filter(Boolean).join(' · ');
    const footer = document.createElement('span');
    footer.className = 'score-footer';
    const origin = document.createElement('span');
    origin.textContent = sourceLabel(score.source);
    const cta = document.createElement('strong');
    cta.textContent = 'Xem bản phổ';
    footer.append(origin, cta);
    details.append(heading, author, footer);
    button.append(preview, details);
    button.onclick = () => openScore(score);
    li.className = 'gallery-card';
    const chordLink = document.createElement('a');
    chordLink.className = 'score-chord-link';
    chordLink.href = '/?q=' + encodeURIComponent(score.title) + '&type=title';
    chordLink.textContent = '♫ Tra hợp âm';
    chordLink.setAttribute('aria-label', 'Tìm hợp âm bài ' + score.title + ' trên Góc Hợp Âm');
    const saveButton = document.createElement('button');
    saveButton.type='button';saveButton.className='score-save';
    saveButton.setAttribute('aria-pressed',String(savedSheets.has(score.id)));
    saveButton.setAttribute('aria-label',(savedSheets.has(score.id)?'Bỏ lưu ':'Lưu bản phổ ')+score.title);
    saveButton.textContent=savedSheets.has(score.id)?'♥ Đã lưu':'♡ Lưu bản phổ';
    saveButton.onclick=()=>toggleSaved(score.id);
    li.append(button, saveButton, chordLink);
    return li;
  });
  if (!rows.length) {
    const empty = document.createElement('li');
    empty.className = 'gallery-empty';
    empty.textContent = 'Chưa có bản phổ phù hợp trong kho hiện tại. Thử thể loại hoặc từ khóa khác.';
    rows.push(empty);
  }
  byId('scores').replaceChildren(...rows);
  byId('count').textContent = filtered.length ? format(filtered.length) + ' bản phổ có trong danh mục' : 'Không có bản phổ khớp bộ lọc.';
  const nav = byId('pagination'), previous = byId('previous'), next = byId('next'), label = byId('page');
  nav.hidden = pagination.totalPages <= 1;
  previous.disabled = page === 0;
  next.disabled = page + 1 >= pagination.totalPages;
  label.textContent = 'Trang ' + (page + 1) + ' / ' + Math.max(1, pagination.totalPages);
  const numbered = pagination.indexes.map(index => {
    const control = document.createElement('button');
    control.type = 'button'; control.textContent = String(index + 1);
    control.setAttribute('aria-label', 'Đến trang ' + (index + 1));
    if (index === page) control.setAttribute('aria-current', 'page');
    control.onclick = () => { page = index; render(); byId('results-title').scrollIntoView({block: 'start'}); };
    return control;
  });
  nav.replaceChildren(previous, ...numbered, next, label);
  document.querySelectorAll('[data-sort]').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.sort === activeSort));
  });
  const savedControl=byId('saved-only');
  savedControl.setAttribute('aria-pressed',String(savedOnly));
  savedControl.textContent=(savedOnly?'♥':'♡')+' Sheet đã lưu ('+savedSheets.size+')';
}
function filter() {
  filtered = filterScores(items, {
    query: search.value, source: collection.value, genre: activeGenre, sort: activeSort,
  });
  if(savedOnly)filtered=filtered.filter(score=>savedSheets.has(score.id));
  page = 0;
  render();
}
function setupGenres() {
  const host = byId('genre-options');
  if (!host) return;
  const all = [{name: '', count: items.length}, ...genreCounts(items)];
  const buttons = all.map(({name, count}) => {
    const control = document.createElement('button');
    control.type = 'button';
    control.dataset.genre = name;
    control.dataset.selected = String(activeGenre === name);
    control.disabled = !!name && count === 0;
    const label = document.createElement('span');
    label.textContent = name || 'Tất cả Sheet';
    const number = document.createElement('span');
    number.className = 'genre-count';
    number.textContent = format(count);
    control.append(label, number);
    control.onclick = () => {
      activeGenre = name;
      collection.value = '';
      search.value = '';
      for (const button of host.querySelectorAll('[data-genre]'))
        button.dataset.selected = String(button.dataset.genre === name);
      filter();
      byId('results-title').scrollIntoView({block: 'start'});
    };
    return control;
  });
  host.replaceChildren(...buttons);
}
function sortGallery(next) {
  if (!['catalog', 'az', 'za'].includes(next)) return;
  activeSort = next;
  filter();
}
document.querySelectorAll('[data-sort]').forEach(button => {
  button.onclick = () => sortGallery(button.dataset.sort);
});
byId('saved-only').onclick=()=>{savedOnly=!savedOnly;filter()};
window.addEventListener('storage',event=>{if(event.key===savedKey){savedSheets=readSaved();filter()}});
search.oninput = collection.onchange = () => {
  activeGenre = '';
  setupGenres();
  filter();
};
for (const [id, direction] of [['previous', -1], ['next', 1]]) {
  byId(id).onclick = () => {
    page += direction;
    render();
    byId('results-title').scrollIntoView({block: 'start'});
  };
}
const themeButton = byId('gallery-theme');
function applyTheme(dark) {
  document.body.classList.toggle('dark-library', !!dark);
  themeButton.textContent = dark ? '☀' : '☾';
  themeButton.setAttribute('aria-pressed', String(dark));
  themeButton.setAttribute('aria-label', dark ? 'Bật giao diện sáng' : 'Bật giao diện tối');
}
try { applyTheme(localStorage.getItem('goc-gallery-theme') === 'dark'); } catch { applyTheme(false); }
themeButton.onclick = () => {
  const dark = !document.body.classList.contains('dark-library');
  applyTheme(dark);
  try { localStorage.setItem('goc-gallery-theme', dark ? 'dark' : 'light'); } catch {}
};
async function loadTrending() {
  const host = byId('trending-list');
  if (!host) return;
  try {
    const response = await fetch('/api/catalog?mode=hot', {headers: {Accept: 'application/json'}});
    if (!response.ok) throw new Error('catalog_unavailable');
    const data = await response.json();
    const verified = Array.isArray(data?.items) ? data.items.filter(song =>
      typeof song.title === 'string' && song.title.trim() &&
      typeof song.url === 'string' && songUrl(song.url)
    ).slice(0, 10) : [];
    if (!verified.length) throw new Error('no_hot_items');
    const rows = verified.map((song, index) => {
      const li = document.createElement('li');
      const link = document.createElement('a');
      link.href = '/?song=' + encodeURIComponent(songUrl(song.url));
      const rank = document.createElement('span');
      rank.className = 'rank-number'; rank.textContent = String(index + 1);
      const title = document.createElement('span');
      const strong = document.createElement('strong');
      strong.textContent = song.title;
      const author = document.createElement('small');
      author.textContent = song.author || song.singer || 'Tác giả chưa rõ';
      title.append(strong, author); link.append(rank, title); li.append(link);
      return li;
    });
    host.replaceChildren(...rows);
  } catch {
    const message = document.createElement('li');
    message.textContent = 'Chưa lấy được danh sách thịnh hành. Bạn vẫn có thể tìm bản phổ ở trên.';
    host.replaceChildren(message);
  }
}

async function load() {
  try {
    const response = await fetch('/ban-pho/catalog.json');
    if (!response.ok) throw new Error('catalog_unavailable');
    const catalog = await response.json();
    items = catalog.items.map(score => ({
      ...score, searchText: normalize([score.title, score.author, score.lyricist, score.opus, score.instrument, score.genre].filter(Boolean).join(' ')),
    }));
    for (const option of collection.options) {
      const count = !option.value ? items.length : option.value === 'nhac-tre' ?
        items.filter(score => score.genre === 'Nhạc Trẻ').length : option.value === 'commons' ?
          items.filter(score => score.source === 'commons' && score.genre !== 'Nhạc Trẻ').length :
          items.filter(score => score.source === option.value).length;
      option.textContent += ' · ' + format(count);
    }
    const query = new URLSearchParams(location.search);
    search.value = (query.get('q') || '').slice(0, 120);
    if ([...collection.options].some(option => option.value === query.get('source'))) collection.value = query.get('source');
    const wantedGenre = query.get('genre');
    if (genreCounts(items).some(entry => entry.name === wantedGenre && entry.count > 0)) activeGenre = wantedGenre;
    setupGenres();
    filter();
    // Stable, same-origin links from the music directory open the actual catalog item.
    const scoreId=query.get('score');
    if(scoreId && /^[a-zA-Z0-9_-]{1,120}$/.test(scoreId)){
      const matched=items.find(score=>score.id===scoreId);
      if(matched)openScore(matched);
    }
  } catch {
    byId('count').textContent = 'Chưa tải được danh mục. Hãy tải lại trang.';
  }
}
load();
loadTrending();
