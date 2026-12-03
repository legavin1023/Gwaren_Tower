import test from 'node:test';import assert from 'node:assert/strict';
import {Window} from 'happy-dom';import {unlink,readFile} from 'node:fs/promises';import {compileComponent} from './component-helper.mjs';
test('custom relationship kinds are editable, legacy values survive and directional relations remain available',async()=>{
 const window=new Window(),names=['window','document','Element','HTMLElement','SVGElement','Node','Document','ShadowRoot'];const previous=new Map(names.map(name=>[name,globalThis[name]]));for(const name of names)globalThis[name]=name==='window'?window:window[name];
 const files=[];let app;try{
 const file=await compileComponent('RelationshipKindField','kind',files),Field=(await import(file.href)).default;
 const {createApp,h,ref,nextTick}=await import('vue'),value=ref('일방적 감정'),host=document.createElement('div');document.body.append(host);
 app=createApp({render:()=>h(Field,{modelValue:value.value,'onUpdate:modelValue':next=>{value.value=next;}})});app.mount(host);
 const select=()=>host.querySelector('select'),input=()=>host.querySelector('input');
 assert.ok(![...select().options].some(option=>option.value==='일방적 감정'));assert.equal(select().value,'사용자 지정');assert.equal(input().value,'일방적 감정');assert.equal(value.value,'일방적 감정');
 input().value='악우';input().dispatchEvent(new window.Event('input',{bubbles:true}));await nextTick();assert.equal(value.value,'악우');
 select().value='친구';select().dispatchEvent(new window.Event('change',{bubbles:true}));await nextTick();assert.equal(value.value,'친구');assert.ok(!input());
 select().value='사용자 지정';select().dispatchEvent(new window.Event('change',{bubbles:true}));await nextTick();assert.equal(input().value,'악우');assert.equal(value.value,'악우');assert.ok(input().required);assert.equal(input().maxLength,120);
 input().value='동료';input().dispatchEvent(new window.Event('input',{bubbles:true}));await nextTick();assert.equal(select().value,'사용자 지정');assert.ok(input());assert.equal(value.value,'동료');
 value.value='적대';await nextTick();assert.equal(select().value,'적대');assert.ok(!input());
 const shell=await readFile(new URL('../src/Shell.vue',import.meta.url),'utf8');assert.match(shell,/v-model="draft.directed"/);assert.match(shell,/방향이 있는/);
 }finally{app?.unmount();for(const file of files)await unlink(file);await window.happyDOM.abort();window.close();for(const[name,value]of previous)if(value===undefined)delete globalThis[name];else globalThis[name]=value;}
});
