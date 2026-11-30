import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,unlink} from 'node:fs/promises';
import {parse,compileScript} from '@vue/compiler-sfc';
import {Window} from 'happy-dom';

test('affection list keeps directional and zero scores, filters owned endpoints, searches and sorts',async()=>{
 const window=new Window({url:'http://localhost:8090'});
 const names=['window','document','Element','HTMLElement','SVGElement','Node','Document','ShadowRoot','history','location'];const previous=new Map(names.map(name=>[name,globalThis[name]]));for(const name of names)globalThis[name]=name==='window'?window:window[name];
 const {createApp,h,ref,nextTick}=await import('vue');const {createRouter,createMemoryHistory}=await import('vue-router');
 const folder=new URL('../.wrangler/component-tests/',import.meta.url);await mkdir(folder,{recursive:true});const files=[];let app;
 try{
  for(const [name,sourceName] of [['portrait-'+process.pid,'Portrait'],['affection-'+process.pid,'AffectionList']]){
   const {descriptor}=parse(await readFile(new URL('../src/'+sourceName+'.vue',import.meta.url),'utf8'));
   const code=compileScript(descriptor,{id:name,inlineTemplate:true}).content.replace("import {request} from './api';",'const request=(...args)=>globalThis.__affectionHistoryApi(...args);').replaceAll('"./character-theme.mjs"', '"../../src/character-theme.mjs"').replaceAll("'./character-theme.mjs'","'../../src/character-theme.mjs'").replace("'./Portrait.vue'","'./portrait-"+process.pid+".mjs'");
   const file=new URL(name+'.mjs',folder);await writeFile(file,code);files.push(file);
  }
  const List=(await import(files[1].href)).default,characters=[{id:'a',name:'에이라',owner_id:'me'},{id:'b',name:'네리스',owner_id:'other'},{id:'c',name:'로웬',owner_id:'me'}];
  const affection=ref([{id:'1',revision:7,source_id:'a',target_id:'b',value:75,note:'서고에서 쌓인 신뢰',updated_at:'2026-11-17T01:00:00Z'},{id:'2',source_id:'b',target_id:'a',value:45,note:'조금씩 친해짐',updated_at:'2026-11-17T02:00:00Z'},{id:'3',source_id:'a',target_id:'c',value:0,note:'아직 모르는 사이',updated_at:'2026-11-17T03:00:00Z'},{id:'4',source_id:'removed',target_id:'a',value:100},{id:'5',source_id:'a',target_id:'b',value:100,deleted_at:'now'}]);
  const router=createRouter({history:createMemoryHistory(),routes:[{path:'/:pathMatch(.*)*',component:{render:()=>null}}]});await router.push('/affection');
  const compact=ref(false),targetCharacterId=ref(''),saves=[];let finishSave;
  const host=document.createElement('div');document.body.appendChild(host);app=createApp({render:()=>h(List,{characters,affection:affection.value,members:[],me:{id:'me'},compact:compact.value,targetCharacterId:targetCharacterId.value,onSave:(data,done)=>{saves.push(data);finishSave=done;}})});app.use(router);app.mount(host);
  const historyCalls=[];let historyRemoved=false,failHistoryDelete=true;
  globalThis.__affectionHistoryApi=async(path,options)=>{historyCalls.push({path,options});if(options?.method==='DELETE'){if(failHistoryDelete)throw Error('삭제 실패');historyRemoved=true;return {ok:true};}return {items:historyRemoved?[]:[{id:'history1',value:75,note:'서고에서 쌓인 신뢰',previous_value:0,previous_note:'이전 설명',created_at:'2026-11-17T01:00:00Z'}],next:null};};
  const scores=()=>[...host.querySelectorAll('[role="meter"]')].map(el=>Number(el.getAttribute('aria-valuenow')));
  const change=async(label,value)=>{const select=host.querySelector('[aria-label="'+label+'"]');select.value=value;select.dispatchEvent(new window.Event('change',{bubbles:true}));await nextTick();};
  assert.deepEqual(scores(),[75,45,0]);assert.ok(host.querySelector('a').getAttribute('href').endsWith('/characters/a'));
  assert.equal(host.querySelectorAll('.affection-edit-button').length,2);
  assert.ok(!host.querySelectorAll('.affection-record')[1].querySelector('.affection-edit-button'));
  host.querySelector('.affection-edit-button').click();await nextTick();
  const editValue=host.querySelector('[aria-label="호감도 수정 점수"]'),editNote=host.querySelector('[aria-label="호감도 수정 설명"]');
  assert.equal(editValue.value,'75');assert.equal(editNote.value,'서고에서 쌓인 신뢰');
  editValue.value='-40';editValue.dispatchEvent(new window.Event('input',{bubbles:true}));editNote.value='서로 다른 가치관';editNote.dispatchEvent(new window.Event('input',{bubbles:true}));await nextTick();
  host.querySelector('.affection-edit-form').dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await nextTick();
  assert.deepEqual(saves[0],{id:'1',revision:7,source_id:'a',target_id:'b',value:-40,note:'서로 다른 가치관'});
  assert.ok(host.querySelector('.affection-edit-form .primary-button').disabled);
  finishSave(false,'다른 곳에서 수정되었습니다.');await nextTick();assert.equal(editValue.value,'-40');assert.match(host.querySelector('[role="alert"]').textContent,/다른 곳/);
  host.querySelector('.affection-edit-form').dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));finishSave(true);await nextTick();assert.ok(!host.querySelector('.affection-edit-form'));
  const historyPanel=host.querySelector('.affection-history');historyPanel.open=true;historyPanel.dispatchEvent(new window.Event('toggle'));await new Promise(resolve=>setImmediate(resolve));await nextTick();
  assert.match(historyPanel.textContent,/프랜들리 \+75/);assert.match(historyPanel.textContent,/이전 설명/);assert.ok(!historyPanel.querySelector('script'));
  historyPanel.querySelector('.affection-history-delete').click();await nextTick();assert.match(historyPanel.textContent,/현재 점수는 유지/);
  const confirmDelete=()=>[...historyPanel.querySelectorAll('button')].find(button=>button.textContent==='기록 삭제 확인');confirmDelete().click();await new Promise(resolve=>setImmediate(resolve));await nextTick();assert.match(historyPanel.textContent,/삭제 실패/);assert.equal(historyPanel.querySelectorAll('li').length,1);
  failHistoryDelete=false;confirmDelete().click();await new Promise(resolve=>setImmediate(resolve));await nextTick();assert.equal(historyPanel.querySelectorAll('li').length,0);assert.deepEqual(scores(),[75,45,0]);assert.ok(historyCalls.some(call=>call.path==='/affection/1/changes/history1'&&call.options?.method==='DELETE'));
  const otherHistory=host.querySelectorAll('.affection-history')[1];otherHistory.open=true;otherHistory.dispatchEvent(new window.Event('toggle'));await new Promise(resolve=>setImmediate(resolve));await nextTick();assert.ok(!otherHistory.querySelector('.affection-history-delete'));
  await change('호감도 기록 범위','sent');assert.deepEqual(scores(),[75,0]);
  await change('호감도 기록 범위','received');assert.deepEqual(scores(),[45,0]);
  await change('호감도 기록 범위','all');await change('호감도 정렬','low');assert.deepEqual(scores(),[0,45,75]);
  await change('호감도 정렬','recent');assert.deepEqual(scores(),[0,45,75]);
  await change('보내는 캐릭터 필터','b');assert.deepEqual(scores(),[45]);await change('보내는 캐릭터 필터','');
  const search=host.querySelector('[aria-label="호감도 검색"]');search.value='서고';search.dispatchEvent(new window.Event('input',{bubbles:true}));await nextTick();assert.deepEqual(scores(),[75]);
  search.value='없는 기록';search.dispatchEvent(new window.Event('input',{bubbles:true}));await nextTick();assert.equal(host.querySelectorAll('.affection-record').length,0);assert.match(host.textContent,/조건에 맞는/);
  host.querySelector('.affection-results-heading button').click();await nextTick();
  compact.value=true;targetCharacterId.value='a';await nextTick();assert.deepEqual(scores(),[45]);
  assert.equal(host.querySelector('.affection-filters'),null);assert.equal(host.querySelector('.affection-direction'),null);assert.equal(host.querySelector('.affection-character strong').textContent,'네리스');
  targetCharacterId.value='c';await nextTick();assert.deepEqual(scores(),[0]);
  targetCharacterId.value='b';await nextTick();assert.deepEqual(scores(),[75]);
  affection.value[0].value=-75;await nextTick();assert.deepEqual(scores(),[-75]);
  const meter=host.querySelector('[role="meter"]');assert.equal(meter.getAttribute('aria-valuemin'),'-100');assert.equal(meter.querySelector('span').style.width,'37.5%');assert.equal(meter.querySelector('span').style.left,'12.5%');assert.match(host.textContent,/라이벌리 · -75/);
  compact.value=false;targetCharacterId.value='';await nextTick();await change('호감도 정렬','low');assert.deepEqual(scores(),[-75,0,45]);assert.match(host.textContent,/프랜들리 · \+45/);assert.match(host.textContent,/중립 · 0/);
  compact.value=true;targetCharacterId.value='none';await nextTick();assert.deepEqual(scores(),[]);assert.match(host.textContent,/이 캐릭터를 향한 호감도 기록이 없습니다/);
  compact.value=false;targetCharacterId.value='';affection.value=[];await nextTick();assert.match(host.textContent,/아직 등록된 호감도가 없습니다/);
 }finally{delete globalThis.__affectionHistoryApi;app?.unmount();for(const file of files)await unlink(file);await window.happyDOM.abort();window.close();for(const[name,value]of previous)if(value===undefined)delete globalThis[name];else globalThis[name]=value;}
});
