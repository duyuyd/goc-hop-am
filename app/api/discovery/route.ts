import {env} from 'cloudflare:workers';
import {browseDirectory} from '../../../lib/music-discovery.mjs';
import {publicLimit} from '../../../lib/security';
import {publicCatalog} from '../../../lib/public-song-ref.mjs';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const limited = publicLimit(request, 'discovery', 120);
  if (limited) return limited;
  const headers = {'Cache-Control':'no-store', 'X-Content-Type-Options':'nosniff', 'X-Robots-Tag':'noindex'};
  try {
    const data = await browseDirectory(new URL(request.url).searchParams, env.DB);
    if (!data.stale) headers['Cache-Control'] = 'public, max-age=120';
    return Response.json(new URL(request.url).searchParams.get('surface')==='web'?publicCatalog(data):data, {status:data.status === 'unavailable' ? 503 : 200, headers});
  } catch {
    return Response.json({error:'Bộ lọc hoặc số trang không hợp lệ.'}, {status:400, headers});
  }
}

