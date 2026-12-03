import test from 'node:test';
import assert from 'node:assert/strict';
import {unlink,readFile} from 'node:fs/promises';
import {Window} from 'happy-dom';
import {compileComponent} from './component-helper.mjs';

test('image covers never request or render originals until reveal, reset per attachment, and discard late loads after hiding',async()=>{
 const window=new Window({url:'http://localhost:8090'}),names=['window','document','Element','HTMLElement','SVGElement','Node','Document','ShadowRoot','history','location'];
 const previous=new Map(names.map(name=>[name,globalThis[name]]));for(const name of names)globalThis[name]=name==='window'?window:window[name];
 const files=[],calls=[],revoked=[],revoke=URL.revokeObjectURL;let pending=null,delay=false,app;
 URL.revokeObjectURL=url=>revoked.push(url);
 globalThis.__componentApi={imageBlob:async path=>{calls.push(path);if(delay)return new Promise(resolve=>pending=resolve);return 'blob:'+path;}};
 try{
  const file=await compileComponent('GuardedImage','guard-behavior',files,true),SliderFile=await compileComponent('ImageSlider','guard-slider',files,true),GalleryFile=await compileComponent('CharacterMiniGallery','guard-gallery',files,true);
  const Image=(await import(file.href)).default,Slider=(await import(SliderFile.href)).default,Gallery=(await import(GalleryFile.href)).default;
  const {createApp,h,ref,nextTick}=await import('vue');
  const flush=async()=>{await new Promise(resolve=>setImmediate(resolve));await nextTick();};
  const host=document.createElement('div');document.body.appendChild(host);
  const props=ref({path:'secret',warning:'sensitive',warningText:'<script>blood</script>',alt:'Sensitive image'});
  app=createApp({render:()=>h(Image,props.value)});app.mount(host);await flush();
  assert.equal(calls.length,0);assert.equal(host.querySelector('img'),null);assert.equal(host.querySelector('a'),null);assert.equal(host.querySelector('script'),null);assert.match(host.textContent,/<script>blood/);
  delay=true;host.querySelector('.image-cover').click();await flush();assert.deepEqual(calls,['secret']);
  host.querySelector('.image-rehide').click();await flush();pending('blob:late');await flush();assert.equal(host.querySelector('img'),null);assert.ok(revoked.includes('blob:late'));
  delay=false;host.querySelector('.image-cover').click();await flush();assert.equal(host.querySelector('img').getAttribute('src'),'blob:secret');
  host.querySelector('.image-rehide').click();await flush();assert.equal(host.querySelector('img'),null);assert.ok(revoked.includes('blob:secret'));
  props.value={...props.value,path:'another',warning:'spoiler'};await flush();assert.equal(calls.length,2);
  props.value={...props.value,warning:'normal'};await flush();assert.equal(calls.at(-1),'another');assert.equal(host.querySelector('.image-rehide'),null);
  app.unmount();app=null;
  const start=calls.length;
  app=createApp({render:()=>h(Slider,{items:[{id:'s1',path:'same-file',warning:'spoiler',warning_text:'Ending'},{id:'s2',path:'same-file',warning:'sensitive',warning_text:'Blood'}]})});app.mount(host);await flush();
  assert.equal(calls.length,start);assert.equal(host.querySelectorAll('img').length,0);assert.equal(host.querySelectorAll('.image-slider-thumb img').length,0);
  host.querySelector('.image-cover').click();await flush();assert.equal(host.querySelector('img').getAttribute('src'),'blob:same-file');
  host.querySelector('.image-slider-next').click();await flush();assert.equal(calls.length,start+1);assert.equal(host.querySelectorAll('img').length,0);assert.match(host.textContent,/Blood/);
  host.querySelector('.image-slider-prev').click();await flush();assert.equal(host.querySelectorAll('img').length,0);assert.match(host.textContent,/Ending/);
  app.unmount();app=null;
  const galleryStart=calls.length;
  app=createApp({render:()=>h(Gallery,{items:[{id:'normal',path:'same',image:'blob:normal',caption:'Normal'},{id:'guarded',path:'same',warning:'spoiler',warning_text:'Spoiler'}]})});app.mount(host);await flush();
  assert.equal(calls.length,galleryStart);assert.equal(host.querySelectorAll('img').length,1);assert.ok(host.querySelector('.image-cover'));
  host.querySelector('.image-cover').click();await flush();assert.equal(host.querySelectorAll('img').length,2);assert.equal(calls.length,galleryStart+1);
  // The parent data refresh excludes covered attachments, including after an image is reclassified.
  const shell=await readFile(new URL('../src/Shell.vue',import.meta.url),'utf8');assert.match(shell,/data\.media\s*\.filter\(\s*\(?m\)?\s*=>\s*!m\.warning\s*\|\|\s*m\.warning\s*===\s*['"]normal['"]\s*\)/);
  const view=await readFile(new URL('../src/RoleplayView.vue',import.meta.url),'utf8');assert.ok(!view.includes('watch(visibleImagePaths'));assert.ok(!view.includes('setInterval('));
 }finally{
  app?.unmount();for(const file of new Set(files.map(file=>file.href)))await unlink(new URL(file));URL.revokeObjectURL=revoke;delete globalThis.__componentApi;
  await window.happyDOM.abort();window.close();for(const[name,value]of previous)if(value===undefined)delete globalThis[name];else globalThis[name]=value;
 }
});

