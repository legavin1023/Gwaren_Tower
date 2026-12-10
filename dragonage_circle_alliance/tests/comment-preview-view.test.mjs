import test from 'node:test';import assert from 'node:assert/strict';import {Window} from 'happy-dom';import {readFile,writeFile,unlink} from 'node:fs/promises';import {compileComponent} from './component-helper.mjs';
test('comment preview loads only when visible, renders safe linked cards and ignores stale results after editing',async()=>{
 const window=new Window({url:'http://localhost'}),names=['window','document','Element','HTMLElement','SVGElement','Node','Document','ShadowRoot','IntersectionObserver'],previous=new Map(names.map(name=>[name,globalThis[name]]));for(const name of names)if(name!=='IntersectionObserver')globalThis[name]=name==='window'?window:window[name];
 let observerCallback,disconnects=0,calls=0,resolve;globalThis.IntersectionObserver=class{constructor(cb){observerCallback=cb;}observe(){}disconnect(){disconnects++;}};
 globalThis.__loadCommentPreview=()=>{calls++;return new Promise(done=>{resolve=done;});};
 const files=[];let app;
 try{
  const file=await compileComponent('CommentLinkPreviews','preview',files),mock=new URL('preview-client-'+process.pid+'.mjs',file);await writeFile(mock,'export const loadCommentPreview=(url)=>globalThis.__loadCommentPreview(url);');files.push(mock);
  const client=new URL('../src/comment-preview-client.mjs',import.meta.url).href;await writeFile(file,(await readFile(file,'utf8')).replace(client,mock.href));
  const Preview=(await import(file.href)).default,{createApp,h,ref,nextTick}=await import('vue');const text=ref('https://youtu.be/dQw4w9WgXcQ');const host=document.createElement('div');document.body.append(host);app=createApp({render:()=>h(Preview,{text:text.value})});app.mount(host);
  assert.equal(calls,0);assert.equal(host.querySelector('a').getAttribute('target'),'_blank');assert.equal(host.querySelector('a').getAttribute('rel'),'noopener noreferrer');
  observerCallback([{isIntersecting:true}]);assert.equal(calls,1);resolve({title:'<script>not HTML</script>',description:'작성자',image:'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg'});await new Promise(done=>setImmediate(done));await nextTick();assert.ok(!host.querySelector('script'));assert.match(host.textContent,/<script>/);assert.ok(host.querySelector('img'));
  text.value='https://example.com/changed';await nextTick();assert.equal(calls,2);const stale=resolve;
  text.value='https://example.org/new';await nextTick();stale({title:'old response'});await new Promise(done=>setImmediate(done));await nextTick();assert.equal(host.querySelector('strong').textContent,'example.org');
  text.value='javascript:alert(1) http://127.0.0.1';await nextTick();assert.ok(!host.querySelector('a'));
 }finally{app?.unmount();assert.ok(disconnects>=1);for(const file of files)await unlink(file);delete globalThis.__loadCommentPreview;await window.happyDOM.abort();window.close();for(const[name,value]of previous)if(value===undefined)delete globalThis[name];else globalThis[name]=value;}
});
