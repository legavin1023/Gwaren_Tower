import test from 'node:test';import assert from 'node:assert/strict';import {readFile,writeFile,mkdir,unlink} from 'node:fs/promises';import {parse,compileScript} from '@vue/compiler-sfc';import {Window} from 'happy-dom';import {canEditRelationship} from '../src/relationship-archive.mjs';
test('relationship editing is limited to both endpoint owners and the current admin mode',()=>{
 const characters=[{id:'a',owner_id:'one'},{id:'b',owner_id:'two'}],relation={source_id:'a',target_id:'b'};
 for(const id of ['one','two'])assert.equal(canEditRelationship({id,role:'member'},relation,characters),true);
 assert.equal(canEditRelationship({id:'outsider',role:'member'},relation,characters),false);assert.equal(canEditRelationship({id:'outsider',role:'admin'},relation,characters),true);
 assert.equal(canEditRelationship({id:'outsider',role:'member',account_role:'superadmin'},relation,characters),false);
 assert.equal(canEditRelationship({id:'one',role:'member',active:false},relation,characters),false);assert.equal(canEditRelationship({id:'one'}, {...relation,deleted_at:'now'},characters),false);
});
test('pair relationship settings expose edit actions to participants and emit the original revision',async()=>{
 const window=new Window({url:'http://localhost:8090'}),names=['window','document','Element','HTMLElement','SVGElement','Node','Document','ShadowRoot','history','location'],previous=new Map(names.map(name=>[name,globalThis[name]]));for(const name of names)globalThis[name]=name==='window'?window:window[name];
 const folder=new URL('../.wrangler/component-tests/',import.meta.url);await mkdir(folder,{recursive:true});const files=[];let app;
 try{
  for(const name of ['Portrait','LogBoard','RoleplayRecords','RelationshipArchive']){
   let code;if(['LogBoard','RoleplayRecords'].includes(name))code='export default {render(){return null;}};';else{const {descriptor}=parse(await readFile(new URL('../src/'+name+'.vue',import.meta.url),'utf8'));code=compileScript(descriptor,{id:name,inlineTemplate:true}).content.replace(/from ['"]\.\/([^'"]+\.mjs)['"]/g,"from '../../src/$1'").replace(/from ['"]\.\/([^'"]+)\.vue['"]/g,(_,name)=>"from './edit-relation-"+name+'-'+process.pid+".mjs'");}
   const file=new URL('edit-relation-'+name+'-'+process.pid+'.mjs',folder);await writeFile(file,code);files.push(file);
  }
  const {createApp,h,ref,nextTick}=await import('vue'),{createRouter,createMemoryHistory}=await import('vue-router'),View=(await import(files[3].href)).default;
  const me=ref({id:'two',role:'member'}),characters=[{id:'a',name:'A',owner_id:'one',extra:{}},{id:'b',name:'B',owner_id:'two',extra:{}}],relationship={id:'r',source_id:'a',target_id:'b',status:'approved',name:'Saved relation',description:'Description',kind:'Friend',revision:4};let edited;
  const router=createRouter({history:createMemoryHistory(),routes:[{path:'/:pathMatch(.*)*',component:{render:()=>null}}]});await router.push('/relationships/r');const host=document.createElement('div');document.body.append(host);app=createApp({render:()=>h(View,{me:me.value,relationshipId:'r',characters,relationships:[relationship],posts:[],media:[],members:[],onEdit:value=>{edited=value;}})});app.use(router);app.mount(host);
  assert.match(host.querySelector('.pair-setting').textContent,/Saved relation/);host.querySelector('.relation-edit-button').click();assert.equal(edited.id,'r');assert.equal(edited.revision,4);
  me.value={id:'outsider',role:'member'};await nextTick();assert.equal(host.querySelector('.relation-edit-button'),null);me.value={id:'outsider',role:'admin'};await nextTick();assert.ok(host.querySelector('.relation-edit-button'));
 }finally{app?.unmount();for(const file of files)await unlink(file);await window.happyDOM.abort();window.close();for(const[name,value]of previous)if(value===undefined)delete globalThis[name];else globalThis[name]=value;}
});
