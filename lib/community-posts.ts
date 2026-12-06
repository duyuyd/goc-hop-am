import {db, AppError, requireAccount, rate} from './accounts';
import {communitySongId, songUrl} from '../public/mobile/logic.js';
import {parseCatalogSongRef} from './public-song-ref.mjs';

export interface CommunityPost {
  id:string;
  title:string;
  content:string;
  name:string;
  created_at:number;
  state:'published'|'resolved';
  own:number;
}
export const pageSize = 20;

export async function songThread(input:string) {
  if (!input) return '';
  const catalog = parseCatalogSongRef(input);
  const ref = catalog?.url || songUrl(input);
  if (!ref || (!catalog && ref !== input)) throw new AppError(400,'Liên kết bài hát không hợp lệ.');
  const id = communitySongId(ref);
  if (id && !await db().prepare('SELECT 1 FROM community_songs WHERE id=? AND published=1').bind(id).first()) {
    throw new AppError(404,'Chưa tìm thấy bài hát công khai này.');
  }
  return ref;
}

export async function threadPosts(ref:string, accountId:string, page:number) {
  const result = await db().prepare(`
    SELECT p.id,p.title,p.content,p.state,p.created_at,a.name,(p.account_id=?) AS own
    FROM community_posts p JOIN accounts a ON a.id=p.account_id
    WHERE p.song_ref=? AND p.state IN ('published','resolved')
    ORDER BY p.created_at DESC,p.id DESC LIMIT ? OFFSET ?
  `).bind(accountId,ref,pageSize+1,page*pageSize).all<CommunityPost>();
  return {posts:result.results.slice(0,pageSize), more:result.results.length>pageSize};
}

const uuid = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i;
export async function writePost(request:Request, input:FormData) {
  const member = await requireAccount(request);
  const ref = await songThread(String(input.get('song') || ''));
  const id = String(input.get('id') || '');
  const title = String(input.get('title') || '').trim();
  const content = String(input.get('content') || '').trim();
  if (!uuid.test(id) || title.length > 180 || (!ref && !title) || !content || content.length > 1500) {
    throw new AppError(400,'Kiểm tra tên bài và nội dung từ 1 đến 1.500 ký tự.');
  }
  await rate(request,'community-post:' + member.id,15);
  const result = await db().prepare(`
    INSERT INTO community_posts(id,account_id,song_ref,title,content,created_at)
    VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING
  `).bind(id,member.id,ref,title,content,Date.now()).run();
  if (!result.meta.changes) {
    const matching = await db().prepare(
      'SELECT id FROM community_posts WHERE id=? AND account_id=? AND song_ref=? AND title=? AND content=?'
    ).bind(id,member.id,ref,title,content).first();
    if (!matching) throw new AppError(409,'Biểu mẫu đã được sử dụng. Hãy tải lại trang.');
  }
}

export async function changePost(request:Request,input:FormData) {
  const member = await requireAccount(request);
  const ref = await songThread(String(input.get('song') || ''));
  const id = String(input.get('id') || '');
  const action = input.get('action');
  if (!uuid.test(id)) throw new AppError(400,'Mục không hợp lệ.');
  let changed;
  if (action === 'resolve' && member.role === 'admin' && !ref) {
    changed = await db().prepare("UPDATE community_posts SET state='resolved' WHERE id=? AND song_ref='' AND state IN ('published','resolved') RETURNING id").bind(id).first();
  } else if (action === 'hide') {
    changed = await db().prepare("UPDATE community_posts SET state='hidden' WHERE id=? AND song_ref=? AND (account_id=? OR ?='admin') RETURNING id").bind(id,ref,member.id,member.role).first();
  } else {
    throw new AppError(403,'Tài khoản chưa có quyền thực hiện thao tác này.');
  }
  if (!changed) throw new AppError(404,'Chưa tìm thấy mục có thể cập nhật.');
}

export function threadPath(song:string, title:string, page=0) {
  const p = new URLSearchParams();
  if (song) {p.set('song',song); if (title) p.set('title',title.slice(0,180));}
  if (page) p.set('page',String(page));
  return '/cong-dong' + (p.size?'?'+p:'');
}

