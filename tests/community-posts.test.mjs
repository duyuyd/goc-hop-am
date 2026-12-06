import test from 'node:test';
import assert from 'node:assert/strict';
import {testRuntime} from './helpers/runtime.mjs';

test('authenticated requests support retries, private moderation and owner-only hiding', async () => {
  const {sql} = testRuntime();
  const {issueSession} = await import('../lib/accounts.ts');
  const {writePost,changePost,threadPosts,songThread} = await import('../lib/community-posts.ts');
  const origin = 'https://app.test/cong-dong';
  async function member(id,role) {
    sql.prepare('INSERT INTO accounts(id,username,name,password_hash,role,created_at) VALUES(?,?,?,?,?,?)')
      .run(id,id,id,'unused',role,1);
    const res=await issueSession(new Request(origin),{id,username:id,name:id,role,created_at:1});
    return new Request(origin,{headers:{cookie:res.headers.get('set-cookie').split(';')[0]}});
  }
  const owner=await member('author','member'), other=await member('reader','member'), admin=await member('mod','admin');
  const form=new FormData();
  form.set('id',crypto.randomUUID());form.set('title','Yêu cầu hợp âm');form.set('content','Phiên bản cho piano');
  await assert.rejects(writePost(new Request(origin),form),error=>error.status===401);
  await writePost(owner,form);
  await writePost(owner,form);
  assert.equal((await threadPosts('','author',0)).posts.length,1);
  await assert.rejects(writePost(other,form),error=>error.status===409);
  form.set('action','resolve');
  await assert.rejects(changePost(owner,form),error=>error.status===403);
  await changePost(admin,form);
  assert.equal((await threadPosts('','reader',0)).posts[0].state,'resolved');
  form.set('action','hide');
  await assert.rejects(changePost(other,form),error=>error.status===404);
  await changePost(owner,form);
  assert.equal((await threadPosts('','author',0)).posts.length,0);
  await assert.rejects(songThread('goc-song:missing'),error=>error.status===404);

  const oldSongUrl='https://hopamviet.vn/chord/song/nang-tho/W8IU6E0B.html';
  const internalSongRef='goc-bai:nang-tho:W8IU6E0B';
  sql.prepare('INSERT INTO community_posts(id,account_id,song_ref,title,content,created_at) VALUES(?,?,?,?,?,?)')
    .run(crypto.randomUUID(),'author',oldSongUrl,'Nàng thơ','Bình luận đã có',2);
  assert.equal(await songThread(internalSongRef),oldSongUrl);
  const existingThread=await threadPosts(await songThread(internalSongRef),'author',0);
  assert.equal(existingThread.posts[0].content,'Bình luận đã có');
});
