// Production verification: never conflate a green GitHub build with a live Cloudflare deployment.
const origin = 'https://gochopam.pages.dev';
const checks = [
  {path:'/kham-pha/',must:['Kho bản phổ Góc Hợp Âm','/kham-pha/directory.js?v=3'],mustNot:['Danh mục tại Hợp Âm Việt']},
  {path:'/kham-pha/directory.js?v=3',must:["fetch('/ban-pho/catalog.json'","renderSheetRow(score)"],mustNot:["Danh mục tại Hợp Âm Việt"]},
  {path:'/ban-pho/',must:['Sheet nhạc & bản phổ','id="saved-only"','/ban-pho/library.js?v=9'],mustNot:['Nguồn · hopamviet.vn']},
  {path:'/ban-pho/library.js?v=9',must:["query.get('score')","goc-saved-sheets-v1"],mustNot:[]},
];

async function probe(){
 const failures=[];
 for(const {path,must,mustNot} of checks){
  const url=origin+path+(path.includes('?')?'&':'?')+'verify='+encodeURIComponent(process.env.GITHUB_SHA||'production');
  try{
   const result=await fetch(url,{headers:{'Accept':'text/html,application/javascript,*/*','Cache-Control':'no-cache'},signal:AbortSignal.timeout(15000)});
   const html=await result.text();
   const missing=must.filter(part=>!html.includes(part));
   const forbidden=mustNot.filter(part=>html.includes(part));
   if(!result.ok||missing.length||forbidden.length){
    failures.push({path,http:result.status,missing,forbidden,length:html.length});
   }
  }catch(error){failures.push({path,error:String(error)})}
 }
 return failures;
}

let failures=[];
for(let attempt=1;attempt<=8;attempt++){
 failures=await probe();
 if(!failures.length){
  console.log('PASS: Cloudflare production serves own-branded sheet UI and in-site reader on both routes.');
  process.exit(0);
 }
 console.error('Production not synchronized, attempt '+attempt+'/8:',JSON.stringify(failures));
 if(attempt<8)await new Promise(resolve=>setTimeout(resolve,15000));
}
console.error('FAIL: Cloudflare Pages does not serve code already merged to GitHub main.');
console.error('Inspect the existing Cloudflare Pages project: production branch, connected repo, latest deployment commit, build/output, and redeploy. Do not create a replacement project.');
process.exit(1);
