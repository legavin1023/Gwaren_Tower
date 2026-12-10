import {basicPreview,previewProvider,previewImage} from '../src/comment-links.mjs';
const MAX_BYTES=32768;
async function smallJson(response){
 if(Number(response.headers.get('content-length'))>MAX_BYTES)throw new Error('size');
 const reader=response.body.getReader();let size=0,text='';const decoder=new TextDecoder();
 try{while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_BYTES)throw new Error('size');text+=decoder.decode(value,{stream:true});}return JSON.parse(text+decoder.decode());}
 finally{await reader.cancel().catch(()=>{});}
}
const clean=(value,max)=>typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,max):'';
export async function linkPreview(value,{fetcher=fetch,cache=globalThis.caches?.default}={}){
 const base=basicPreview(value);if(!base)return null;
 const provider=previewProvider(value);if(!provider)return base; // Never fetch user-supplied hosts.
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(provider.endpoint));
 const key=new Request('https://circle-preview-cache.invalid/v1/'+Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join(''));
 try{const hit=await cache?.match(key);if(hit){const metadata=await hit.json();return {...base,...metadata,url:base.url};}}catch{/* Cache failure must not break comments. */}
 let metadata={},ttl=300;
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),4500);
 try{
  const response=await fetcher(provider.endpoint,{redirect:'manual',signal:controller.signal,headers:{Accept:'application/json'}});
  if(!response.ok){await response.body?.cancel();throw new Error('provider');}
  const data=await smallJson(response);
  metadata={title:clean(data.title,200)||base.title,description:clean(data.author_name,200)||base.description,image:previewImage(data.thumbnail_url,provider)};
  ttl=86400;
 }catch{/* Unavailable metadata falls back to a useful address card. */}
 finally{clearTimeout(timeout);}
 try{await cache?.put(key,new Response(JSON.stringify(metadata),{headers:{'Content-Type':'application/json','Cache-Control':'public, max-age='+ttl}}));}catch{/* Best effort only. */}
 return {...base,...metadata};
}
export async function linkPreviewRoute(req){
 if(req.method!=='GET')return new Response(JSON.stringify({error:'지원하지 않는 요청입니다.'}),{status:405,headers:{'Content-Type':'application/json',Allow:'GET'}});
 const result=await linkPreview(new URL(req.url).searchParams.get('url'));
 return new Response(JSON.stringify(result||{error:'미리보기할 수 없는 주소입니다.'}),{status:result?200:400,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
}
