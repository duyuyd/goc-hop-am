import {clean, parseCatalog, safeSongUrl} from './music-catalog.mjs';
import {musicSnapshot} from './music-cache.mjs';
import {savedCatalogItems} from './catalog-search.mjs';
import {parseCatalogSongRef} from './public-song-ref.mjs';
import {directoryHtml, hasDirectoryPage, sheetIndex} from './source-sheets.mjs';
import {GENRES, rhythms, musicDirectory} from '../public/discovery-options.js';
import {SHEET_PAGES} from '../public/sheet/sources.mjs';
import {fold} from '../public/sheet/registry.mjs';
import {singleFlight} from './single-flight.mjs';

const knownSheets = SHEET_PAGES.filter(entry => entry.sourceId === 'hav');
const verifiedSongs = new Set(knownSheets.map(entry => entry.url.replace('/sheet/song/', '/chord/song/')));

export function peopleIndex(html, view) {
  const people = new Map();
  for (const [, attrs, body] of html.matchAll(/<a\b([^>]+)>([\s\S]*?)<\/a>/gi)) {
    if (!/\bcomposer-card\b/.test(attrs)) continue;
    const href = attrs.match(/\bhref=["']([^"']+)["']/i)?.[1];
    let url; try { url = new URL(href, 'https://hopamviet.vn'); } catch { continue; }
    if (url.origin !== 'https://hopamviet.vn' || url.username || url.password ||
        !new RegExp('^/(?:chord|info)/' + view + '/\\d+/[^/]+$').test(url.pathname)) continue;
    const name = clean(body.match(/<span\b[^>]*class=["'][^"']*\bfont-bold\b[^"']*["'][^>]*>([\s\S]*?)<\/span>/i)?.[1] || '');
    if (!name || name.length > 180) continue;
    const count = clean(body).match(/([\d.,]+)\s*(?:bài hát|tác phẩm)/i)?.[1];
    people.set(url.pathname, {name, count:count ? Number(count.replace(/\D/g,'')) : null});
  }
  return Array.from(people.values()).slice(0,120);
}

function selectedSheets(params) {
  const genre = GENRES.find(entry => String(entry.id) === params.get('genre'));
  const text = fold(params.get('q'));
  return knownSheets.filter(entry =>
    (text || !genre || entry.genre === genre.name) &&
    (!text || fold(params.get('type') === 'composer' ? entry.composer : entry.title).includes(text))
  ).map(entry => {
    const url = safeSongUrl(entry.url.replace('/sheet/song/', '/chord/song/'));
    return {id:url.split('/').at(-1).slice(0,-5), title:entry.title, author:entry.composer, url, hasSheet:true};
  });
}

async function savedDirectory(params, view, database) {
  if (view === 'sheets') return selectedSheets(params);
  const people = new Map(), songs = new Map();
  const rhythm = rhythms[Number(params.get('rhythm') || 1)-1];
  const letter = params.get('letter');
  for (const item of await savedCatalogItems(database)) {
    const savedUrl = typeof item?.sourceUrl === 'string' && safeSongUrl(item.sourceUrl) ? item.sourceUrl : parseCatalogSongRef(item?.url)?.url || item?.url;
    const url = safeSongUrl(savedUrl);
    if (!url || !item?.title) continue;
    if (view === 'rhythm') {
      if (item.rhythm && fold(item.rhythm) === fold(rhythm)) {
        songs.set(url,{id:url.split('/').at(-1).slice(0,-5),url,title:item.title,author:item.author,hasSheet:verifiedSongs.has(url)});
      }
      continue;
    }
    for (const credit of String(view === 'composer' ? item.author || '' : item.singer || '').split(',')) {
      const name = credit.trim(), key = fold(name);
      if (!key || (letter && !(letter === '0-9' ? /^\d/.test(key) : key.startsWith(fold(letter))))) continue;
      if (!people.has(key)) people.set(key,{name, songs:new Set()});
      people.get(key).songs.add(url);
    }
  }
  if (view === 'rhythm') return [...songs.values()];
  return [...people.values()].map(({name,songs})=>({name,count:songs.size}))
    .sort((a,b)=>a.name.localeCompare(b.name,'vi'));
}

export async function browseDirectory(params, database, fetcher = fetch) {
  const {view, page, url, sheetList} = musicDirectory(params);
  const retrieve = () => singleFlight('directory:' + url.href, async () => {
    if (sheetList) return sheetIndex(page, fetcher, params.get('genre') || '');
    const html = await directoryHtml(url.href, fetcher);
    let items;
    if (view === 'singer' || view === 'composer') {
      items = peopleIndex(html, view);
      if (!items.length && !/không (?:tìm thấy|có) (?:ca sĩ|nhạc sĩ|kết quả)/i.test(clean(html))) throw new Error('source_layout');
    } else {
      const data = parseCatalog(html, url.href, page, view === 'sheets' ? 'search' : 'browse');
      if (!data.items.length && !/không tìm thấy|không có kết quả|0<\/strong>\s*kết quả/i.test(html)) throw new Error('source_layout');
      items = view === 'sheets' ? data.items.filter(item => item.hasSheet || verifiedSongs.has(item.url)) : data.items;
    }
    return {items, page, hasMore:hasDirectoryPage(html,url,page), sourceUrl:url.href, checkedAt:new Date().toISOString()};
  });
  try {
    const data = database ? await musicSnapshot(database, 'directory:v1:' + url.href, retrieve) : await retrieve();
    return {...data, stale:!!data.stale, status:data.stale ? 'stale' : 'ok'};
  } catch {
    const saved = await savedDirectory(params,view,database);
    const items = saved.slice(page*30,(page+1)*30);
    if (items.length) return {items,page,hasMore:(page+1)*30<saved.length,sourceUrl:url.href,checkedAt:null,stale:true,status:'curated'};
    return {items:[], page, hasMore:false, sourceUrl:url.href, checkedAt:null, stale:true, status:'unavailable'};
  }
}

