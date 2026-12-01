import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile,writeFile,mkdir,unlink} from 'node:fs/promises';
import {parse,compileScript} from '@vue/compiler-sfc';
import {Window} from 'happy-dom';

test('device notification test requires existing consent and uses the service worker',async()=>{
 const apiCalls=[],shown=[],notification={permission:'default'},context={window:{isSecureContext:true,PushManager:{},Notification:notification,matchMedia:()=>({matches:false})},navigator:{userAgent:'desktop',serviceWorker:{register:async()=>({active:true,showNotification:async(...args)=>shown.push(args)})}},Notification:notification,setTimeout,clearTimeout,apiCalls};
 const source=(await readFile(new URL('../src/push.mjs',import.meta.url),'utf8')).replace(/import[^;]+;/,'const request=async(...args)=>{apiCalls.push(args);return {accepted:true};};').replaceAll('export ','');
 vm.createContext(context);vm.runInContext(source+';globalThis.test=showPushTest;globalThis.serverTest=testServerPush;',context);
 await assert.rejects(context.test(),/먼저 허용/);assert.equal(shown.length,0);
 notification.permission='granted';await context.test();assert.equal(shown.length,1);assert.equal(shown[0][1].data.url,'#/home');
 assert.equal(apiCalls.length,0);await context.serverTest({endpoint:'https://fcm.googleapis.com/device'});assert.equal(apiCalls.length,1);assert.equal(apiCalls[0][0],'/push/test');assert.equal(JSON.parse(apiCalls[0][1].body).endpoint,'https://fcm.googleapis.com/device');assert.equal(shown.length,1);
 notification.permission='denied';await assert.rejects(context.serverTest({endpoint:'device'}),/먼저 허용/);await assert.rejects(context.test(),/먼저 허용/);assert.equal(shown.length,1);
});

test('notification panel exposes device consent directly, enables only on click, tests and disables',async()=>{
 const window=new Window({url:'https://circle.test'}),names=['window','document','Element','HTMLElement','SVGElement','Node','Document','ShadowRoot','history','location'];
 const previous=new Map(names.map(name=>[name,globalThis[name]]));for(const name of names)globalThis[name]=name==='window'?window:window[name];
 const folder=new URL('../.wrangler/component-tests/',import.meta.url);await mkdir(folder,{recursive:true});const file=new URL('device-push-'+process.pid+'.mjs',folder);let app,enables=0,tests=0,disables=0;
 const prefs=()=>({new_post:true,new_comment:true,tag:true,own_comment:true});
 globalThis.__devicePush={request:async path=>path==='/push/config'?{configured:true,publicKey:'public'}:{items:[],unread:0},defaultPreferences:prefs,environmentMessage:()=>'',currentPushState:async()=>({subscribed:false,preferences:prefs()}),enablePush:async(key,selected)=>{assert.equal(key,'public');assert.equal(selected.new_post,true);enables++;return {};},disablePush:async()=>{disables++;},savePushPreferences:async()=>{},testServerPush:async()=>{tests++;}};
 try{
 const {descriptor}=parse(await readFile(new URL('../src/NotificationCenter.vue',import.meta.url),'utf8'));
 let source=compileScript(descriptor,{id:'device-push',inlineTemplate:true}).content.replace(/import CodexIcon from [^;]+;/,'const CodexIcon={render:()=>null};').replace(/import \{request\} from [^;]+;/,'const {request}=globalThis.__devicePush;').replace(/import \{([^}]+)\} from ['"]\.\/push.mjs['"];?/,'const {$1}=globalThis.__devicePush;').replaceAll("'./mention-text.mjs'","'../../src/mention-text.mjs'");
 await writeFile(file,source);const Center=(await import(file.href)).default;
 const {createApp,h,nextTick}=await import('vue'),{createRouter,createMemoryHistory}=await import('vue-router');const router=createRouter({history:createMemoryHistory(),routes:[{path:'/:pathMatch(.*)*',component:{render:()=>null}}]});await router.push('/');
 const host=document.createElement('div');document.body.appendChild(host);app=createApp({render:()=>h(Center,{version:0,status:'live'})});app.use(router);app.mount(host);
 const flush=async()=>{await new Promise(resolve=>setImmediate(resolve));await nextTick();};await flush();assert.equal(enables,0);
 host.querySelector('[aria-label="알림"]').click();await flush();assert.equal(host.querySelector('.push-settings').tagName,'SECTION');
 const button=()=>[...host.querySelectorAll('button')].find(el=>el.textContent==='이 기기 알림 허용');assert.ok(button());assert.equal(button().disabled,false);button().click();await flush();assert.equal(enables,1);assert.match(host.textContent,/이 기기 알림 켜짐/);
 host.querySelector('.push-test-button').click();await flush();assert.equal(tests,1);
 [...host.querySelectorAll('button')].find(el=>el.textContent==='이 기기 알림 해제').click();await flush();assert.equal(disables,1);assert.ok(button());
 }finally{app?.unmount();await unlink(file).catch(()=>{});delete globalThis.__devicePush;await window.happyDOM.abort();window.close();for(const[name,value]of previous)if(value===undefined)delete globalThis[name];else globalThis[name]=value;}
});
