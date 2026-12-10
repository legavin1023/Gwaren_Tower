export function publicLink(value){
 try{
  if(typeof value!=='string'||value.length>2048)return null;
  const url=new URL(value),host=url.hostname;
  if(!['http:','https:'].includes(url.protocol)||url.username||url.password||url.port||!host.includes('.')||host.includes(':')||/^\d+\.\d+\.\d+\.\d+$/.test(host)||/\.(?:localhost|local|internal|test|invalid)$/.test(host))return null;
  return url;
 }catch{return null;}
}
export function commentLinks(text){
 const result=[];
 for(const match of String(text||'').matchAll(/https?:\/\/[^\s<>"']+/gi)){
  let value=match[0].replace(/[.,!?;:*~]+$/g,'');
  for(const [open,close] of [['(',')'],['[',']'],['{','}']])while(value.endsWith(close)&&value.split(close).length>value.split(open).length)value=value.slice(0,-1);
  const url=publicLink(value);
  if(url&&!result.includes(url.href))result.push(url.href);
  if(result.length===3)break;
 }
 return result;
}
export function basicPreview(value){
 const url=publicLink(value);
 if(!url)return null;
 let path;try{path=decodeURIComponent(url.pathname);}catch{path=url.pathname;}
 return {url:url.href,site:url.hostname.replace(/^www\./,''),title:url.hostname.replace(/^www\./,''),description:path==='/'?'링크 열기':path.slice(0,200),image:null};
}
export function previewProvider(value){
 const url=publicLink(value);if(!url)return null;
 const host=url.hostname;
 let canonical,endpoint,images;
 if(['www.youtube.com','youtube.com','m.youtube.com','youtu.be'].includes(host)){
  const video=host==='youtu.be'?url.pathname.slice(1):url.pathname==='/watch'?url.searchParams.get('v'):/^\/(?:shorts|embed|live)\/([^/]+)\/?$/.exec(url.pathname)?.[1];
  if(!/^[\w-]{11}$/.test(video||''))return null;
  canonical='https://www.youtube.com/watch?v='+video;endpoint='https://www.youtube.com/oembed';images=['i.ytimg.com'];
 }else if(['vimeo.com','www.vimeo.com'].includes(host)&&/^\/\d+(?:\/[a-zA-Z0-9]+)?\/?$/.test(url.pathname)){
  canonical='https://vimeo.com'+url.pathname;endpoint='https://vimeo.com/api/oembed.json';images=['i.vimeocdn.com'];
 }else if(host==='open.spotify.com'&&/^\/(?:intl-[a-z]{2}\/)?(?:track|album|artist|playlist|episode|show)\/[a-zA-Z0-9]+\/?$/.test(url.pathname)){
  canonical='https://open.spotify.com'+url.pathname;endpoint='https://open.spotify.com/oembed';images=['i.scdn.co','image-cdn-ak.spotifycdn.com','image-cdn-fa.spotifycdn.com'];
 }else return null;
 const request=new URL(endpoint);request.searchParams.set('url',canonical);request.searchParams.set('format','json');
 return {endpoint:request.href,images};
}
export function previewImage(value,provider){
 const url=publicLink(value);
 return url&&url.protocol==='https:'&&provider?.images.includes(url.hostname)?url.href:null;
}


// Keep the text intact, inserting cards after the line containing each first URL.
// The three-card limit and deduplication apply to the entire post/comment.
export function linkPreviewBlocks(value){
 const blocks=[],seen=new Set();let lines=[];
 for(const line of String(value||'').replace(/\r\n?/g,'\n').split('\n')){
  lines.push(line);
  const links=[];
  if(seen.size<3)for(const url of commentLinks(line)){
   if(!seen.has(url)){seen.add(url);links.push(url);}
   if(seen.size===3)break;
  }
  if(links.length){blocks.push({text:lines.join('\n'),links});lines=[];}
 }
 if(lines.length)blocks.push({text:lines.join('\n'),links:[]});
 return blocks;
}
