import { env } from 'cloudflare:workers';
import { catalog,sourceFor } from '../../../lib/music-catalog.mjs';
import { savedCatalogSearch } from '../../../lib/catalog-search.mjs';
import { searchCommunityCatalog } from '../../../lib/community-catalog.mjs';
import { musicSnapshot } from '../../../lib/music-cache.mjs';
import { foldText } from '../../../public/text.js';
import {publicLimit} from '../../../lib/security';
import {publicCatalog} from '../../../lib/public-song-ref.mjs';
export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
 const limited=publicLimit(request,'catalog',180);if(limited)return limited;
 const params=new URL(request.url).searchParams,source=sourceFor(params),keyUrl=new URL(source.url);
 if(source.q)keyUrl.searchParams.set('song',foldText(source.q));
 const headers={'X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex'};
 const present=(value:unknown)=>params.get('surface')==='web'?publicCatalog(value):value;
 const ownedSearch=searchCommunityCatalog(env.DB,source);
 let data;
 try {
  data=env.DB?await musicSnapshot(env.DB,'catalog:'+keyUrl.href,()=>catalog(params)):await catalog(params);
 } catch (error) {
  console.error('Catalogue retrieval failed:',error instanceof Error?error.name:'unknown');
 }
 const owned=await ownedSearch;
 if (!data?.items?.length) {
  const items=[...owned,...await savedCatalogSearch(env.DB,source)];
  if(items.length){const result={items,checkedAt:data?.checkedAt??null,stale:!data||!!data.stale,status:!data?'unavailable':data.stale?'stale':'ok',total:items.length,hasMore:false,page:source.page,query:source.q,type:source.type,fallback:!data||data.stale?'unavailable':'nearby'};
   return Response.json(present(result),{headers:{...headers,'Cache-Control':'no-store'}});
  }
 }
 if (!data)return Response.json({items:[],checkedAt:null,stale:true,status:'unavailable',error:'Kho bài hát chưa phản hồi. Vui lòng thử lại sau.'},{status:502,headers:{...headers,'Cache-Control':'no-store'}});
 const result={...data,status:data.stale?'stale':'ok',stale:!!data.stale,checkedAt:data.checkedAt??null};
 if (owned.length){const combined={...result,items:[...owned,...data.items],total:data.total==null?null:data.total+owned.length};
  return Response.json(present(combined),{headers:{...headers,'Cache-Control':'no-store'}});
 }
 return Response.json(present(result),{headers:{...headers,'Cache-Control':data.stale?'no-store':'public, max-age=60'}});
}
