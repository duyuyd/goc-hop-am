import { view } from './view';
import {getAccount} from '../lib/accounts';
import {protectionHeaders} from '../lib/security';
import {publicSeo} from '../lib/search-metadata.mjs';
import {option} from '../lib/store';
import {publicOrigin} from '../lib/public-address';
import {env} from 'cloudflare:workers';
export const dynamic = 'force-dynamic';
export async function GET(request:Request) {
 let member=false;try{member=!!await getAccount(request)}catch{}
 let verification=env.GOOGLE_SITE_VERIFICATION||'';try{verification=(await option('google_site_verification'))||verification}catch{}
 const readerActions = view.replace('<div class="reader-actions">', '<div class="reader-actions"><form action="/tao-ban-pho"><button type="submit" id="reader-audio-sheet">Tạo Sheet bằng AI</button></form>');
 const discovery=readerActions.replace('<section class="featured-section">',
  '<section id="popular-home" class="popular-home" aria-labelledby="popular-title"><div class="popular-heading"><div><span class="eyebrow">BÀI HÁT THỊNH HÀNH</span><h2 id="popular-title">↗ Mọi người hay xem</h2><p>10 bài đầu trong danh sách thịnh hành của kho hợp âm trực tuyến</p></div><a href="/?mode=hot">Xem tất cả ›</a></div><ol id="popular-home-list" aria-live="polite"><li>Đang tải xếp hạng…</li></ol></section><section class="featured-section">');
 const html=publicSeo(discovery.replace('data-page="library"',`data-page="library" data-membership="${member?'member':'guest'}"`),publicOrigin(request),'/',verification);
  const enhanced=html.replace('</head>','<link rel="stylesheet" href="/popular-home.css?v=1"><script src="https://js.puter.com/v2/" defer></script><script src="/puter-assistant.js" defer></script></head>').replace('<button id="music-open">','<a class="directory-launch" href="/piano/index.html">🎹 Mở phòng đàn Piano</a><button id="music-open">').replace('<button id="reader-sheet">','<a id="reader-chord-chart" href="/chord-chart" class="reader-chord-link">♫ Biểu đồ hợp âm</a><button id="reader-sheet">');
  return new Response(enhanced,{headers:{...protectionHeaders,'Permissions-Policy':'camera=(self), microphone=(self), display-capture=(self), geolocation=()','Content-Type':'text/html; charset=utf-8','Cache-Control':member?'private, no-store':'public, max-age=60','Content-Security-Policy':"frame-src 'self' https://www.youtube-nocookie.com https://www.youtube.com; object-src 'none'; base-uri 'self'; frame-ancestors 'self' https://chatgpt.com https://*.chatgpt.com"}});
}
