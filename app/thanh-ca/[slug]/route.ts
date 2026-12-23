import { GET as hymnApi } from '../../api/hymns/route';

export const dynamic = 'force-dynamic';
const esc = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch] ?? ch));

export async function GET(request: Request, context:{params:Promise<{slug:string}>}) {
  const {slug}=await context.params;
  const apiUrl=new URL('/api/hymns',request.url);apiUrl.searchParams.set('slug',slug);
  const response=await hymnApi(new Request(apiUrl,{headers:request.headers}));
  if(!response.ok)return new Response('Không tìm thấy bài Thánh Ca.',{status:response.status,headers:{'Content-Type':'text/plain; charset=utf-8'}});
  const {hymn}=await response.json() as {hymn:{title:string;author?:string;lyrics:string;chords:string;source_url:string;rights_status:string}};
  const pending=!hymn.lyrics&&!hymn.chords;
  const canonical = new URL('/thanh-ca/'+encodeURIComponent(slug), request.url).href;
  const descriptionText = [hymn.title, hymn.author || 'Thánh Ca', hymn.lyrics || '', hymn.chords || '']
    .join(' ').replace(/\\s+/g, ' ').trim().slice(0, 280);
  const description = esc(descriptionText || ('Tra cứu lời và hợp âm bài '+hymn.title+' trên Góc Hợp Âm.'));
  const lyricsHtml = pending
    ? '<section class="pending" role="status">Bản phổ này đang chờ cập nhật lời/hợp âm. <a href="/cong-dong">Đóng góp ngay</a></section>'
    : '<pre>'+esc(hymn.lyrics)+'\\n'+esc(hymn.chords)+'</pre>';
  const body='<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Hợp âm '+esc(hymn.title)+' · '+esc(hymn.author||'Thánh Ca')+' | Góc Hợp Âm</title><meta name="description" content="'+description+'"><meta name="robots" content="'+(pending?'noindex,follow':'index,follow,max-image-preview:large')+'"><link rel="canonical" href="'+esc(canonical)+'"><meta property="og:type" content="article"><meta property="og:title" content="'+esc('Hợp âm '+hymn.title+' | Góc Hợp Âm')+'"><meta property="og:description" content="'+description+'"><meta property="og:url" content="'+esc(canonical)+'"><style>body{font:16px/1.7 system-ui;margin:0;background:#21192e;color:#f8f2fc}main{max-width:850px;margin:auto;padding:24px}.pending{padding:20px;background:#30233b;border:1px solid #796486;border-radius:12px}a{color:#f0c985}pre{white-space:pre-wrap;overflow-wrap:anywhere}</style></head><body><main><p><a href="/thanh-ca">← Danh mục Thánh Ca</a></p><h1>'+esc(hymn.title)+'</h1><p>'+esc(hymn.author||'Chưa rõ tác giả')+'</p>'+lyricsHtml+'<p><a href="'+esc(hymn.source_url)+'" rel="noopener noreferrer">Xem nguồn dữ liệu</a></p></main></body></html>';
  return new Response(body,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
}
