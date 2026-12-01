import {headers} from 'next/headers';
import {AppError} from '../../lib/accounts';
import {publicOrigin} from '../../lib/public-address';

export async function communityRequest(write=false) {
  const incoming = await headers();
  const host = incoming.get('host');
  if (!host) throw new AppError(400,'Thiếu địa chỉ website.');
  const url = new URL('https://' + host);
  const request = new Request(url,{headers:incoming});
  if (write) {
    const origin = incoming.get('origin');
    let sameHost = false;
    try {
      const source = new URL(origin || '');
      sameHost = source.host === host && (source.protocol === 'https:' ||
        (source.protocol === 'http:' && ['localhost','127.0.0.1'].includes(source.hostname)));
    } catch {}
    if (!sameHost && origin !== publicOrigin(request)) throw new AppError(403,'Hãy gửi biểu mẫu từ Góc Hợp Âm.');
  }
  return request;
}

