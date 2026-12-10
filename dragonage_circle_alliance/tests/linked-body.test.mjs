import test from 'node:test';import assert from 'node:assert/strict';import {Window} from 'happy-dom';import {readFile,writeFile,unlink} from 'node:fs/promises';import {compileComponent} from './component-helper.mjs';
test('post/comment body places real preview cards between text blocks and retains emphasis, mentions and safe text when edited',async()=>{
 const window=new Window({url:'http://localhost'}),names=['window','document','Element','HTMLElement','SVGElement','Node','Document','ShadowRoot','history','location','IntersectionObserver'],previous=new Map(names.map(name=>[name,globalThis[name]]));for(const name of names)if(name!=='IntersectionObserver')globalThis[name]=name==='window'?window:window[name];
 globalThis.IntersectionObserver=class{observe(){}disconnect(){}};
 const files=[];let app;
 try{
  const preview=await compileComponent('CommentLinkPreviews','inline-preview',files),mock=new URL('inline-client-'+process.pid+'.mjs',preview);await writeFile(mock,'export const loadCommentPreview=async()=>null;');files.push(mock);
  await writeFile(preview,(await readFile(preview,'utf8')).replace(new URL('../src/comment-preview-client.mjs',import.meta.url).href,mock.href));
  const file=await compileComponent('LinkedBody','inline-body',files);await writeFile(file,(await readFile(file,'utf8')).replace("import('./CommentLinkPreviews.vue')",'import('+JSON.stringify(preview.href)+')'));
  const Body=(await import(file.href)).default,{createApp,h,ref,nextTick}=await import('vue'),{createRouter,createMemoryHistory}=await import('vue-router');
  const id='765b4c5a-c03e-4dbf-892b-ccf7015ef879',text=ref('시작 **굵게**\nhttps://one.example.com/a\n중간 @[앤더스]('+id+')\nhttps://two.example.com/b\n끝 <script>bad()</script>');
  const router=createRouter({history:createMemoryHistory(),routes:[{path:'/:pathMatch(.*)*',component:{render:()=>null}}]});await router.push('/');
  const host=document.createElement('div');document.body.append(host);app=createApp({render:()=>h(Body,{text:text.value,characters:[{id,name:'앤더스',extra:{}}],label:'글 링크 미리보기'})});app.use(router);app.mount(host);
  for(let i=0;i<5;i++){await new Promise(done=>setTimeout(done,10));await nextTick();}
  const children=[...host.querySelector('.linked-body').children];assert.equal(children.length,5);
  assert.match(children[0].textContent,/시작 굵게/);assert.ok(children[0].querySelector('strong'));assert.equal(children[1].querySelector('a').href,'https://one.example.com/a');
  assert.match(children[2].textContent,/중간 @앤더스/);assert.equal(children[2].querySelector('a').getAttribute('href'),'/characters/'+id);assert.equal(children[3].querySelector('a').href,'https://two.example.com/b');assert.match(children[4].textContent,/끝 <script>/);assert.ok(!host.querySelector('script'));
  text.value='https://three.example.com/c\n뒤에 남는 글';await nextTick();await new Promise(done=>setImmediate(done));await nextTick();assert.equal(host.querySelectorAll('.comment-link-card').length,1);assert.equal(host.querySelector('.comment-link-card').href,'https://three.example.com/c');assert.match(host.querySelector('.linked-body').lastElementChild.textContent,/뒤에 남는 글/);
  text.value='이제 링크 없음\n줄바꿈 유지';await nextTick();assert.ok(!host.querySelector('.comment-link-previews'));assert.equal(host.textContent,text.value);
 }finally{app?.unmount();for(const file of files)await unlink(file);await window.happyDOM.abort();window.close();for(const[name,value]of previous)if(value===undefined)delete globalThis[name];else globalThis[name]=value;}
});
