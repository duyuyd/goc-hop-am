import {GENRES, rhythms, letters, musicDirectory} from '../discovery-options.js';
import {songUrl} from '../mobile/logic.js';
import {sheetRecords,selectSheets,renderSheetRow} from './internal-sheets.mjs';

const byId = id => document.getElementById(id);
const form = byId('filters');
const fields = form.elements;
const entries = byId('entries');
const views = {sheets:'Bản phổ có nốt', rhythm:'Bài hát theo điệu', composer:'Danh bạ nhạc sĩ', singer:'Danh bạ ca sĩ'};
let active, request, projectScores;
async function localCatalog(){
  if(!projectScores) projectScores=fetch('/ban-pho/catalog.json',{headers:{Accept:'application/json'}})
    .then(async response=>{if(!response.ok)throw new Error('catalog_unavailable');return sheetRecords(await response.json())})
    .catch(error=>{projectScores=null;throw error});
  return projectScores;
}

function options(name, rows) {
  for (const [value, text] of rows) fields[name].add(new Option(text, value));
}
options('genre', [['','Tất cả thể loại'], ...GENRES.map(item => [item.id, item.name])]);
options('rhythm', rhythms.map((name,index) => [index + 1,name]));
options('letter', [['','Tất cả chữ cái'], ...letters.map(value => [value,value])]);

function link(label, href) {
  const a = document.createElement('a');
  a.textContent = label;
  a.href = href;
  return a;
}
function row(item, view, saved) {
  const person = view === 'singer' || view === 'composer';
  const ref = person ? null : songUrl(item.url);
  if (person ? !item.name : !ref) return null;
  const li = document.createElement('li');
  const text = document.createElement('div');
  const title = document.createElement('strong');
  title.textContent = person ? item.name : item.title;
  text.append(title);
  const sub = person ? (item.count == null ? '' : item.count.toLocaleString('vi-VN') + (saved?' bài đã lưu':' bài')) : item.author;
  if (sub) { const meta = document.createElement('small'); meta.textContent = sub; text.append(meta); }
  const actions = document.createElement('div');
  actions.className = 'links';
  if (person) {
    actions.append(link('Danh sách bài hát','/?' + new URLSearchParams({type:view,q:item.name})));
  } else {
    const p = new URLSearchParams({song:ref});
    const chord = link('Lời & hợp âm','/?' + p);
    if (view === 'sheets' || item.hasSheet) {
      p.set('panel','sheet');
      actions.append(link('Đọc bản phổ','/?' + p));
    }
    actions.append(chord);
  }
  li.append(text, actions);
  return li;
}
function navigate(params) {
  const url = new URL(location.href);
  url.search = params.toString();
  if (url.href !== location.href) history.pushState(null,'',url);
  refresh();
}
function formParams() {
  const p = new URLSearchParams({view:active.view});
  if (active.view === 'sheets') {
    const query = fields.q.value.trim();
    if (query) { p.set('q',query); p.set('type',fields.type.value); }
    else if (fields.genre.value) p.set('genre',fields.genre.value);
  } else if (active.view === 'rhythm') p.set('rhythm',fields.rhythm.value);
  else if (fields.letter.value) p.set('letter',fields.letter.value);
  return p;
}
async function refresh() {
  request?.abort();
  const controller = request = new AbortController();
  let params = new URLSearchParams(location.search);
  try { active = musicDirectory(params); } catch { params = new URLSearchParams(); active = musicDirectory(params); }
  const {view,page,url} = active;
  for (const a of document.querySelectorAll('[data-view]')) {
    if (a.dataset.view === view) a.setAttribute('aria-current','page'); else a.removeAttribute('aria-current');
  }
  fields.genre.value = params.get('genre') || '';
  fields.rhythm.value = params.get('rhythm') || '1';
  fields.letter.value = params.get('letter') || '';
  fields.type.value = params.get('type') === 'composer' ? 'composer' : 'title';
  fields.q.value = params.get('q') || '';
  byId('genre-field').hidden = byId('type-field').hidden = byId('query-field').hidden = byId('submit').hidden = view !== 'sheets';
  byId('rhythm-field').hidden = view !== 'rhythm';
  byId('letter-field').hidden = view !== 'singer' && view !== 'composer';
  byId('heading').textContent = view === 'rhythm' ? fields.rhythm.selectedOptions[0].text : views[view];
  byId('source').href = '/ban-pho/';
  byId('status').textContent = 'Đang tải danh mục…';
  byId('retry').hidden = true;
  const paging = document.querySelector('.paging'); paging.hidden = true;
  entries.replaceChildren(); entries.setAttribute('aria-busy','true');
  let more = false;
  try {
    if(view === 'sheets'){
      const rows=await localCatalog();
      if(controller.signal.aborted)return;
      const selectedGenre=GENRES.find(g=>String(g.id)===params.get('genre'))?.name || '';
      const result=selectSheets(rows,{q:params.get('q')||'',type:params.get('type')||'title',genre:selectedGenre,page});
      active.page=result.page;more=result.hasMore;
      for(const score of result.rows){const item=renderSheetRow(score);if(item)entries.append(item)}
      byId('status').textContent=result.total.toLocaleString('vi-VN')+' bản phổ thực trong kho Góc Hợp Âm · Trang '+(result.page+1)+' / '+Math.max(1,result.pages)+'.';
      byId('retry').hidden=true;
    } else {
    params.set('surface','web');
    const response = await fetch('/api/discovery?' + params, {signal:controller.signal});
    if (!response.ok) throw new Error('unavailable');
    const data = await response.json();
    if (controller.signal.aborted) return;
    const items = Array.isArray(data.items) ? data.items : [];
    for (const item of items) { const result = row(item,view,data.status === 'curated'); if (result) entries.append(result); }
    more = data.hasMore === true;
    const count = entries.childElementCount;
    const summary = count ? count + ' kết quả trên trang này.' : 'Trang này chưa có kết quả phù hợp.';
    byId('status').textContent = data.status === 'curated' ? 'Nguồn đang gián đoạn. Đang hiển thị danh mục đã lưu. ' + summary :
      data.stale ? 'Đang dùng danh mục lưu ngày ' + new Date(data.cachedAt).toLocaleDateString('vi-VN') + '. ' + summary : summary;
    byId('retry').hidden = !data.stale;
    }
  } catch {
    if (controller.signal.aborted) return;
    byId('status').textContent = 'Chưa tải được danh mục. Bạn có thể thử lại hoặc mở kho bản phổ Góc Hợp Âm.';
    byId('retry').hidden = false;
  } finally {
    if (!controller.signal.aborted) {
      entries.removeAttribute('aria-busy');
      paging.hidden = !active.page && !more;
      byId('page').textContent = 'Trang ' + (active.page + 1);
      byId('prev').disabled = active.page === 0;
      byId('next').disabled = !more;
    }
  }
}
form.addEventListener('submit', event => { event.preventDefault(); navigate(formParams()); });
for (const name of ['genre','rhythm','letter','type']) fields[name].addEventListener('change', () => {
  if (name === 'genre') fields.q.value = '';
  navigate(formParams());
});
for (const [id, delta] of [['prev',-1],['next',1]]) byId(id).onclick = () => {
  const p = new URLSearchParams(location.search); p.set('page',String(active.page + delta)); navigate(p);
};
byId('retry').onclick = refresh;
window.addEventListener('popstate', refresh);
refresh();

