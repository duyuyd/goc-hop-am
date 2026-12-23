import { GET as hymnApi } from '../api/hymns/route';
import { GENRES } from '../../public/discovery-options.js';

export const dynamic = 'force-dynamic';

const esc = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch] ?? ch));
function positiveInt(value: string | null, fallback: number, max: number): number {
  if (value == null) return fallback;
  if (!/^[1-9]\\d*$/.test(value)) return fallback;
  return Math.min(Number(value), max);
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const apiUrl = new URL('/api/hymns', url);
  apiUrl.search = url.search;
  if (url.searchParams.has('page')) apiUrl.searchParams.set('page', String(positiveInt(url.searchParams.get('page'), 1, 100000)));
  const response = await hymnApi(new Request(apiUrl, {headers:request.headers}));
  if (!response.ok) return new Response('Không tải được danh mục Thánh Ca.', {status:response.status,headers:{'Content-Type':'text/plain; charset=utf-8'}});
  const payload = await response.json() as {total:number;page:number;limit:number;data:Array<{title:string;author?:string;slug:string;source_url:string;lyrics:string;chords:string;rights_status:string}>;hasMore:boolean;query:string};
  if (request.headers.get('accept')?.includes('application/json')) return Response.json(payload,{headers:{'Cache-Control':'no-store'}});
  const canonical = new URL('/thanh-ca', url);
  if (url.searchParams.has('page') || url.searchParams.has('q')) canonical.search = '';
  const genreLinks = GENRES.map(genre => '<a href="'+esc(genre.href || '/kham-pha/?genre='+genre.id)+'">'+esc(genre.name)+'</a>').join('');
  const cards = payload.data.map(hymn => '<article class="hymn-card"><h2>'+esc(hymn.title)+'</h2><p>'+esc(hymn.author||'Chưa rõ tác giả')+'</p><a href="/thanh-ca/'+encodeURIComponent(hymn.slug)+'">Mở bài</a></article>').join('');
  const pageDescription = payload.data.length
    ? 'Danh mục Thánh Ca: '+payload.data.slice(0,5).map(h=>h.title).join(', ')+'. Tra cứu '+payload.total+' bài theo tên, tác giả và chủ đề trên Góc Hợp Âm.'
    : 'Tra cứu thư viện Thánh Ca Việt Nam theo tên bài, tác giả và chủ đề trên Góc Hợp Âm.';
  const pageTitle = payload.query ? 'Kết quả Thánh Ca cho '+payload.query+' | Góc Hợp Âm' : 'Thánh Ca Việt Nam · Tra cứu lời và hợp âm | Góc Hợp Âm';
  const body = '<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(pageTitle)+'</title><meta name="description" content="'+esc(pageDescription)+'"><meta name="robots" content="index,follow,max-image-preview:large"><link rel="canonical" href="'+esc(canonical.href)+'"><meta property="og:type" content="website"><meta property="og:title" content="Thánh Ca Việt Nam · Góc Hợp Âm"><meta property="og:description" content="Tra cứu thư viện Thánh Ca Việt Nam theo tên bài, tác giả và chủ đề."><meta property="og:url" content="'+esc(canonical)+'"><style>body{font:16px/1.6 system-ui;margin:0;background:#21192e;color:#f8f2fc}main{max-width:1000px;margin:auto;padding:20px}a{color:#f0c985}.hymn-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px}.hymn-card{padding:16px;border:1px solid #65536f;border-radius:12px;background:#2b2038}.hymn-card h2{font-size:18px;margin:0}.hymn-card p{color:#d6cadf}.search{display:flex;gap:8px;margin:18px 0}.search input{flex:1;min-width:0;padding:12px;border-radius:8px}.search button{padding:12px 18px;border-radius:8px}nav{display:flex;gap:12px;margin:20px 0}</style></head><body><main><nav><a href="/">Góc Hợp Âm</a><a href="/ban-pho/">Bản phổ</a></nav><nav aria-label="Thể loại">'+genreLinks+'</nav><h1>Nhạc Thánh Ca</h1><p>'+payload.total+' bài trong danh mục</p><form class="search" method="get"><input name="q" value="'+esc(payload.query)+'" placeholder="Tìm Thánh Ca, ví dụ: Mẹ"><button>Tìm</button></form><section class="hymn-grid">'+cards+'</section><nav>'+(payload.page>1?'<a href="?page='+(payload.page-1)+'&limit='+payload.limit+'&q='+encodeURIComponent(payload.query)+'">‹ Trước</a>':'')+'<span>Trang '+payload.page+'</span>'+(payload.hasMore?'<a href="?page='+(payload.page+1)+'&limit='+payload.limit+'&q='+encodeURIComponent(payload.query)+'">Sau ›</a>':'')+'</nav></main></body></html>';
  return new Response(body,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
}
