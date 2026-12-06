import {env} from 'cloudflare:workers';
import {browseDirectory} from '../../../lib/music-discovery.mjs';
import {sourceSheet,sheetPdf,sheetImage,pdfChunk} from '../../../lib/source-sheets.mjs';
import {publicLimit} from '../../../lib/security';
import {parseCatalogSongRef,publicCatalog} from '../../../lib/public-song-ref.mjs';
export const dynamic='force-dynamic';
export async function GET(request:Request){
 const limited=publicLimit(request,'song-sheet',160);if(limited)return limited;
 const query=new URL(request.url).searchParams;
 try{
  if(query.get('list')==='1'){
   const page=Number(query.get('page')||0);
   if(!Number.isInteger(page)||page<0||page>2000)return Response.json({error:'Trang không hợp lệ.'},{status:400});
   const data=await browseDirectory(new URLSearchParams({view:'sheets',page:String(page)}),env.DB);
   const result={...data,error:data.status==='unavailable'?'Chưa tải được danh mục bản phổ.':undefined};
   return Response.json(query.get('surface')==='web'?publicCatalog(result):result,{status:data.status==='unavailable'?503:200,headers:{'Cache-Control':data.stale?'no-store':'public, max-age=120'}});
  }
  const reference=query.get('url')||'',catalogSong=parseCatalogSongRef(reference);
  const url=catalogSong?.url||reference;
  if(!/^https:\/\/hopamviet\.vn\/chord\/song\/[a-z0-9-]+\/[A-Za-z0-9]+\.html$/.test(url))return Response.json({error:'Bài hát không hợp lệ.'},{status:400});
  if(query.has('image')) {
   const index = Number(query.get('image'));
   if (!Number.isInteger(index) || index < 0 || index >= 64) return Response.json({error:'Trang ảnh không hợp lệ.'},{status:400});
   try {
    const {bytes,mime} = await sheetImage(url,index);
    const headers = {'Cache-Control':'public, max-age=300','X-Content-Type-Options':'nosniff'};
    if (!query.has('part')) return new Response(bytes,{headers:{...headers,'Content-Type':mime!}});
    const part = Number(query.get('part'));
    try { return Response.json({...pdfChunk(bytes,part),mime},{headers}); } catch {
     return Response.json({error:'Phần dữ liệu không hợp lệ.'},{status:400});
    }
   } catch(error) {
    const status = error instanceof Error && error.message === 'missing_image' ? 404 : 502;
    return Response.json({error:'Chưa tải được trang ảnh của bản phổ.'},{status,headers:{'Cache-Control':'no-store'}});
   }
  }
  if(query.has('file')){const file=Number(query.get('file'));if(!Number.isInteger(file)||file<0||file>11)return Response.json({error:'Bản phổ không hợp lệ.'},{status:400});const bytes=await sheetPdf(url,file);
   if(query.get('download')==='1')return new Response(bytes,{headers:{'Content-Type':'application/pdf','Content-Disposition':'inline; filename="Goc_Hop_Am_Ban_Pho.pdf"','Cache-Control':'public, max-age=300','X-Content-Type-Options':'nosniff'}});
   return Response.json(pdfChunk(bytes,Number(query.get('part')||0)),{headers:{'Cache-Control':'public, max-age=300'}});
  }
  const data=await sourceSheet(url),{sourceUrl,credit,...safeData}=data;
  const publicCredit=typeof credit==='string'&&/hợp\s*âm\s*việt|hopamviet\.vn/i.test(credit)
    ?'Thông tin tác giả và người chép được giữ trong bản phổ.':credit;
  return Response.json({...safeData,credit:publicCredit,images:undefined,files:data.files.map((file:string,index:number)=>({index,name:decodeURIComponent(file.split('/').at(-1)||'Bản phổ')}))},{headers:{'Cache-Control':data.available||data.imagePages?'public, max-age=300':'no-store'}});
 }catch{return Response.json({available:false,code:'unavailable',files:[],error:'Chưa đọc được bản phổ từ nguồn lúc này. Thử lại sau; ứng dụng không tạo nốt thay thế.',reason:'Chưa đọc được bản phổ từ nguồn lúc này. Thử lại sau; ứng dụng không tạo nốt thay thế.'},{headers:{'Cache-Control':'no-store'}})}
}
