import test from 'node:test';
import assert from 'node:assert/strict';
import {unlink,readFile} from 'node:fs/promises';
import {Window} from 'happy-dom';
import {compileComponent} from './component-helper.mjs';

test('activity and bookmark UI filters, pages, recovers errors, and removes unavailable entries without rendering unsafe input',async()=>{
 const window=new Window({url:'http://localhost:8090'}),names=['window','document','Element','HTMLElement','SVGElement','Node','Document','ShadowRoot','history','location','Event'];
 const previous=new Map(names.map(name=>[name,globalThis[name]]));for(const name of names)globalThis[name]=name==='window'?window:window[name];
 const files=[],requests=[];let app,failed=false,removed=false,statusFailure=false;
 globalThis.__componentApi={request:async(path,options)=>{
  requests.push({path,method:options?.method||'GET'});
  if(path.startsWith('/bookmarks/post/')){if(statusFailure){statusFailure=false;throw Error('Bookmark status unavailable');}if(options?.method==='DELETE'){removed=true;return {saved:false};}return {saved:true};}
  if(failed){failed=false;throw Error('Temporary connection failure');}
  if(path.startsWith('/bookmarks?'))return {items:removed?[]:[{id:'saved',target_type:'post',target_id:'gone',type:'post',unavailable:true,title:'삭제되었거나 열람할 수 없는 콘텐츠',created_at:'2026-11-01T00:00:00Z'}],next:null};
  const query=new URL(path,'https://test').searchParams;
  if(query.get('before'))return {items:[{id:'old',type:'story',title:'Older',url:'/board/story/old',created_at:'2026-10-01T00:00:00Z',character_ids:[]}],next:null};
  return {items:[{id:'first',type:query.get('type')||'art',title:'<img src=x onerror=alert(1)>',url:'/board/art/first',created_at:'2026-11-01T00:00:00Z',character_ids:['a','b']}],next:'cursor-one'};
 }};
 try{
  const file=await compileComponent('ActivityRecords','activity-ui',files,true),Records=(await import(file.href)).default;
  const {createApp,h,ref,nextTick}=await import('vue'),{createRouter,createMemoryHistory}=await import('vue-router');
  const router=createRouter({history:createMemoryHistory(),routes:[{path:'/:pathMatch(.*)*',component:{render:()=>null}}]});await router.push('/characters/a');
  const props=ref({characterId:'a',characters:[{id:'a',name:'A'},{id:'b',name:'B'}],version:0});
  const host=document.createElement('div');document.body.appendChild(host);
  const flush=async()=>{await new Promise(resolve=>setImmediate(resolve));await nextTick();};
  app=createApp({render:()=>h(Records,props.value)});app.use(router);app.mount(host);await flush();
  assert.equal(host.querySelectorAll('.activity-row').length,1);assert.equal(host.querySelector('img'),null);assert.equal(host.querySelector('.activity-characters a').textContent,'B');
  [...host.querySelectorAll('button')].find(button=>button.textContent==='이전 기록 더 보기').click();await flush();assert.equal(host.querySelectorAll('.activity-row').length,2);assert.match(requests.at(-1).path,/before=cursor-one/);
  const select=host.querySelector('select');select.value='story';select.dispatchEvent(new window.Event('change',{bubbles:true}));await flush();assert.match(requests.at(-1).path,/type=story/);assert.ok(!requests.at(-1).path.includes('before='));assert.equal(host.querySelectorAll('.activity-row').length,1);
  failed=true;props.value={...props.value,version:1};await flush();assert.match(host.querySelector('[role=alert]').textContent,/Temporary/);
  host.querySelector('[role=alert] button').click();await flush();assert.equal(host.querySelector('[role=alert]'),null);
  app.unmount();app=null;props.value={bookmarks:true,version:0};
  app=createApp({render:()=>h(Records,props.value)});app.use(router);app.mount(host);await flush();
  assert.equal(host.querySelector('.activity-row a'),null);assert.equal(host.querySelector('img'),null);assert.match(host.querySelector('.activity-row').textContent,/열람할 수 없는/);
  assert.equal(host.querySelector('.bookmark-control button').textContent,'북마크 해제');host.querySelector('.bookmark-control button').click();await flush();
  assert.ok(requests.some(req=>req.path==='/bookmarks/post/gone'&&req.method==='DELETE'));assert.equal(host.querySelector('.activity-row'),null);
  app.unmount();app=null;const buttonFile=files.find(file=>file.href.includes('-BookmarkButton-'));
  const Button=(await import(buttonFile.href)).default;statusFailure=true;
  app=createApp({render:()=>h(Button,{type:'post',targetId:'gone'})});app.mount(host);await flush();
  assert.equal(host.querySelector('.bookmark-control > button').disabled,true);assert.match(host.querySelector('[role=alert]').textContent,/Bookmark status unavailable/);
  host.querySelector('[role=alert] button').click();await flush();assert.equal(host.querySelector('[role=alert]'),null);assert.equal(host.querySelector('.bookmark-control > button').disabled,false);

 }finally{
  app?.unmount();for(const file of new Set(files.map(file=>file.href)))await unlink(new URL(file));delete globalThis.__componentApi;
  await window.happyDOM.abort();window.close();for(const[name,value]of previous)if(value===undefined)delete globalThis[name];else globalThis[name]=value;
 }
});
