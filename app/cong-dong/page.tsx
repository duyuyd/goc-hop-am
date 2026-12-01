import type {Metadata} from 'next';
import {getAccount} from '../../lib/accounts';
import {songThread,threadPath,threadPosts} from '../../lib/community-posts';
import {communityRequest} from './request';
import {managePost,sendPost} from './actions';
import styles from './page.module.css';

export const dynamic = 'force-dynamic';
export const metadata:Metadata = {title:'Cộng đồng · Góc Hợp Âm',robots:{index:false,follow:true}};
const messages:Record<string,string> = {
  saved:'Đã lưu thay đổi.', '400':'Kiểm tra tên bài và nội dung trước khi gửi.',
  '403':'Tài khoản chưa có quyền thực hiện thao tác này.', '404':'Chưa tìm thấy mục này.',
  '409':'Biểu mẫu đã được sử dụng. Vui lòng gửi lại từ trang hiện tại.',
  '429':'Bạn đã gửi nhiều lần. Hãy thử lại sau 15 phút.', unavailable:'Chưa lưu được. Hãy thử lại sau.',
};
type Params = Promise<Record<string,string|string[]|undefined>>;

export default async function CommunityPage({searchParams}:{searchParams:Params}) {
  const params = await searchParams;
  const song = typeof params.song === 'string' ? params.song : '';
  const title = typeof params.title === 'string' ? params.title.slice(0,180) : '';
  const page = Math.max(0,Math.min(2000,Number.parseInt(String(params.page || '0'),10)||0));
  const notice = typeof params.note === 'string' ? Object.hasOwn(messages,params.note) ? messages[params.note] : '' : '';
  const user = await getAccount(await communityRequest());
  const heading = song ? 'Bình luận bài hát' : 'Yêu cầu hợp âm';
  let result;
  try {
    const ref = await songThread(song);
    result = await threadPosts(ref,user?.id || '',page);
  } catch {
    return <main className={styles.page}><a href="/">Góc Hợp Âm</a><h1>{heading}</h1><p>Chưa mở được mục này. Vui lòng thử lại sau.</p></main>;
  }
  const back = threadPath(song,title);
  return <main className={styles.page}>
    <nav><a href="/">Góc Hợp Âm</a><a href="/kham-pha/">Tra cứu âm nhạc</a></nav>
    <h1>{heading}</h1>
    {song && <p><a href={'/?'+new URLSearchParams({song})}>{title || 'Mở lời và hợp âm'}</a></p>}
    {notice && <p role="status">{notice}</p>}
    {user ? <form className={styles.compose} action={sendPost}>
      <input type="hidden" name="id" value={crypto.randomUUID()}/>
      <input type="hidden" name="song" value={song}/><input type="hidden" name="threadTitle" value={title}/>
      {song ? <input type="hidden" name="title" value={title}/> : <label>Tên bài muốn có hợp âm<input name="title" required maxLength={180}/></label>}
      <label>{song?'Bình luận của bạn':'Ca sĩ, nhạc sĩ hoặc phiên bản bạn muốn tập'}<textarea name="content" required maxLength={1500} rows={3}/></label>
      <button type="submit">{song?'Gửi bình luận':'Gửi yêu cầu'}</button>
    </form> : <p><a href={'/dang-nhap?next='+encodeURIComponent(back)}>Đăng nhập để {song?'bình luận':'gửi yêu cầu'}</a></p>}
    <h2>{song?'Thảo luận':'Các bài được yêu cầu'}</h2>
    {result.posts.length === 0 && <p>{song?'Chưa có bình luận.':'Chưa có yêu cầu trên trang này.'}</p>}
    <ul className={styles.posts}>{result.posts.map(post=><li key={post.id}>
      {!song && <strong>{post.title}{post.state==='resolved'?' · Đã xử lý':''}</strong>}
      <p className={styles.content}>{post.content}</p>
      <div className={styles.meta}>{post.name} · <time dateTime={new Date(post.created_at).toISOString()}>{new Date(post.created_at).toLocaleDateString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})}</time></div>
      {(!!post.own || user?.role==='admin') && <form action={managePost} className={styles.tools}>
        <input type="hidden" name="song" value={song}/><input type="hidden" name="threadTitle" value={title}/><input type="hidden" name="id" value={post.id}/>
        <button name="action" value="hide">Ẩn {song?'bình luận':'yêu cầu'}</button>
        {user?.role==='admin' && !song && post.state==='published' && <button name="action" value="resolve">Đánh dấu đã xử lý</button>}
      </form>}
    </li>)}</ul>
    <nav aria-label="Trang thảo luận">{page>0 && <a href={threadPath(song,title,page-1)}>Trang trước</a>}{result.more && <a href={threadPath(song,title,page+1)}>Trang sau</a>}</nav>
  </main>;
}

