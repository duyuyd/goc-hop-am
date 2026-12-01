'use server';
import {redirect} from 'next/navigation';
import {AppError} from '../../lib/accounts';
import {writePost,changePost,threadPath} from '../../lib/community-posts';
import {communityRequest} from './request';
import {songUrl} from '../../public/mobile/logic.js';

async function submit(data:FormData,moderate:boolean) {
  const song = songUrl(String(data.get('song') || '')) || '';
  const path = threadPath(song,String(data.get('threadTitle') || ''));
  let notice = 'saved';
  try {
    const request = await communityRequest(true);
    if (moderate) await changePost(request,data); else await writePost(request,data);
  } catch (error) {
    if (error instanceof AppError && error.status === 401) redirect('/dang-nhap?next=' + encodeURIComponent(path));
    notice = error instanceof AppError ? String(error.status) : 'unavailable';
  }
  redirect(path + (path.includes('?')?'&':'?') + 'note=' + notice);
}
export async function sendPost(data:FormData) {await submit(data,false);}
export async function managePost(data:FormData) {await submit(data,true);}

