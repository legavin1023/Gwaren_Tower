import {request} from './api';
import {basicPreview,previewProvider} from './comment-links.mjs';
const previews=new Map();
export function loadCommentPreview(url){
 const base=basicPreview(url);if(!base||!previewProvider(url))return Promise.resolve(base);
 const hit=previews.get(url);if(hit&&hit.expires>Date.now())return hit.promise;
 const promise=request('/link-preview?url='+encodeURIComponent(url)).catch(()=>base);
 previews.delete(url);previews.set(url,{promise,expires:Date.now()+300000});
 while(previews.size>100)previews.delete(previews.keys().next().value);
 return promise;
}
