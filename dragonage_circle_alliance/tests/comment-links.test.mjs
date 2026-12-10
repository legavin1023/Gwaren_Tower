import test from 'node:test';import assert from 'node:assert/strict';
import {commentLinks,publicLink,previewProvider,previewImage} from '../src/comment-links.mjs';
import {linkPreview,linkPreviewRoute} from '../worker/link-preview.mjs';
import {limitMemberWrite} from '../worker/security.mjs';
const youtube='https://www.youtube.com/watch?v=dQw4w9WgXcQ';
test('comment links deduplicate, cap at three, handle markdown punctuation and reject unsafe addresses',()=>{
 assert.deepEqual(commentLinks('**https://example.com/a** (https://example.com/a). https://example.org/b_(c) https://example.net/c https://fourth.com'),['https://example.com/a','https://example.org/b_(c)','https://example.net/c']);
 for(const value of ['javascript:alert(1)','file:///etc/passwd','https://user:pass@example.com','http://localhost','http://127.0.0.1','http://[::1]','http://2130706433','http://0x7f000001','http://169.254.169.254/latest','http://foo.internal','https://example.com:8443',null,'x'.repeat(2100)])assert.equal(publicLink(value),null,String(value));
 assert.equal(previewProvider('https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ'),null);
 assert.equal(previewProvider('https://www.youtube.com/redirect?url=http://localhost'),null);
 assert.equal(previewImage('https://i.ytimg.com.evil.com/x',previewProvider(youtube)),null);
 assert.equal(previewImage('http://i.ytimg.com/x',previewProvider(youtube)),null);
});
test('metadata uses fixed endpoints, never forwards credentials or follows redirects, and caches canonical videos',async()=>{
 let calls=0;const entries=new Map(),cache={async match(key){return entries.get(key.url)?.clone();},async put(key,res){entries.set(key.url,res);}};
 const fetcher=async(url,options)=>{calls++;assert.equal(new URL(url).origin,'https://www.youtube.com');assert.equal(new URL(url).pathname,'/oembed');assert.equal(options.redirect,'manual');assert.deepEqual(options.headers,{Accept:'application/json'});return Response.json({title:'영상 제목',author_name:'작가',thumbnail_url:'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',html:'<script>bad()</script>'});};
 const result=await linkPreview(youtube,{fetcher,cache});assert.equal(result.title,'영상 제목');assert.ok(result.image);assert.ok(!('html' in result));
 const short='https://youtu.be/dQw4w9WgXcQ?t=10';assert.equal((await linkPreview(short,{fetcher,cache})).url,short);assert.equal(calls,1);
 for(const url of ['http://127.0.0.1','https://example.com/private','https://youtube.com.evil.com/','https://www.youtube.com/redirect?url=http://127.0.0.1'])await linkPreview(url,{fetcher,cache});assert.equal(calls,1);
});
test('unavailable, redirected, malformed and oversized metadata leave an address card without unsafe thumbnails',async()=>{
 for(const response of [new Response(null,{status:302,headers:{Location:'http://127.0.0.1'}}),new Response('bad json'),new Response('x'.repeat(32769)),Response.json({title:'<img onerror=bad()>',thumbnail_url:'https://evil.com/image'})]){
  const result=await linkPreview(youtube,{fetcher:async()=>response,cache:null});assert.equal(result.url,youtube);assert.equal(result.image,null);
 }
 const result=await linkPreview(youtube,{fetcher:async()=>{throw new Error('offline');},cache:null});assert.equal(result.title,'youtube.com');
 for(const [value,endpoint] of [['https://vimeo.com/1234','https://vimeo.com/api/oembed.json'],['https://open.spotify.com/track/abc123','https://open.spotify.com/oembed']]){
  await linkPreview(value,{cache:null,fetcher:async url=>{assert.equal(url.split('?')[0],endpoint);return Response.json({title:'제목',thumbnail_url:'https://evil.com/no'});}});
 }
 assert.equal((await linkPreviewRoute(new Request('https://circle.test/api/link-preview?url=javascript:alert(1)'))).status,400);
 assert.equal((await linkPreviewRoute(new Request('https://circle.test/api/link-preview',{method:'POST'}))).status,405);
});
test('preview metadata reads are rate limited while normal site reads remain available',async()=>{
 let calls=0;const env={WRITE_RATE_LIMITER:{async limit(){calls++;return {success:false};}}};
 await limitMemberWrite(new Request('https://circle.test/api/data'),env,'/data',{id:'one'});assert.equal(calls,0);
 await assert.rejects(()=>limitMemberWrite(new Request('https://circle.test/api/link-preview'),env,'/link-preview',{id:'one'}),r=>r.status===429);assert.equal(calls,1);
});


test('link cards follow their own line, preserving intervening text, blank lines, deduplication and the global limit',async()=>{
 const {linkPreviewBlocks}=await import('../src/comment-links.mjs');
 assert.deepEqual(linkPreviewBlocks('앞말\nhttps://one.example.com/a\n\n중간 **글**\nhttps://two.example.com/b\n끝말'),[
  {text:'앞말\nhttps://one.example.com/a',links:['https://one.example.com/a']},
  {text:'\n중간 **글**\nhttps://two.example.com/b',links:['https://two.example.com/b']},
  {text:'끝말',links:[]},
 ]);
 const blocks=linkPreviewBlocks('https://one.example.com\r\nhttps://one.example.com\r\nhttps://two.example.com https://three.example.com\r\nhttps://four.example.com\r\n끝');
 assert.equal(blocks.flatMap(b=>b.links).length,3);assert.equal(blocks[1].text,'https://one.example.com\nhttps://two.example.com https://three.example.com');assert.equal(blocks.at(-1).text,'https://four.example.com\n끝');
 assert.deepEqual(linkPreviewBlocks('일반 글\n\n끝'),[{text:'일반 글\n\n끝',links:[]}]);
 assert.deepEqual(linkPreviewBlocks('http://localhost javascript:alert(1)'),[{text:'http://localhost javascript:alert(1)',links:[]}]);
});
