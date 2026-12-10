import {seedLocalDemo,demoRows} from '../worker/demo-data.mjs';
import devWorker from '../worker/dev.mjs';
import {generateKeyPairSync,randomBytes} from 'node:crypto';
import {sendNotifications,notificationEvents} from '../worker/notifications.mjs';
import test from 'node:test';import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';import {readFile} from 'node:fs/promises';import {createHash} from 'node:crypto';import worker from '../worker/index.mjs';
const digest=b=>createHash('sha256').update(b).digest('hex');
class D1 {
 constructor(sql){this.db=new DatabaseSync(':memory:');this.db.exec(sql);}
 prepare(sql){const db=this.db;let values=[];return {bind(...args){values=args;return this;},async first(){return db.prepare(sql).get(...values)||null;},async all(){return {results:db.prepare(sql).all(...values)};},async run(){const r=db.prepare(sql).run(...values);return {meta:{changes:Number(r.changes)},results:[]};},execute(){const stmt=db.prepare(sql);const rows=stmt.columns().length?stmt.all(...values):null;const changes=rows?0:Number(stmt.run(...values).changes);return {results:rows||[],meta:{changes}};}};}
 async batch(stmts){this.db.exec('BEGIN');try{const out=stmts.map(s=>s.execute());this.db.exec('COMMIT');return out;}catch(e){this.db.exec('ROLLBACK');throw e;}}
}
class R2 {constructor(){this.objects=new Map();}async put(k,b,o){this.objects.set(k,{bytes:new Uint8Array(b),...o});}async get(k){const obj=this.objects.get(k);return obj?{size:obj.bytes.length,body:new Blob([obj.bytes]).stream(),httpMetadata:obj.httpMetadata,arrayBuffer:async()=>obj.bytes.buffer}:null;}async head(k){return this.get(k);}}
async function fixture(){const env={AUTH_RATE_LIMITER:{async limit(){return {success:true};}},WRITE_RATE_LIMITER:{async limit(){return {success:true};}},UPLOAD_RATE_LIMITER:{async limit(){return {success:true};}},SITE_ORIGIN:'https://circle.test',BOOTSTRAP_ADMIN_EMAIL:'root@example.test',BACKUP_TOKEN:'backup-test',RESTORE_TOKEN:'restore-test',DB:new D1((await readFile(new URL('../migrations/0001_circle.sql',import.meta.url),'utf8'))+'\n'+(await readFile(new URL('../migrations/0002_representative_character.sql',import.meta.url),'utf8'))+'\n'+(await readFile(new URL('../migrations/0003_notifications.sql',import.meta.url),'utf8'))+'\n'+(await readFile(new URL('../migrations/0004_character_questions.sql',import.meta.url),'utf8'))+'\n'+(await readFile(new URL('../migrations/0005_roleplay.sql',import.meta.url),'utf8'))+'\n'+(await readFile(new URL('../migrations/0006_shared_chat.sql',import.meta.url),'utf8'))+'\n'+(await readFile(new URL('../migrations/0007_roleplay_placeholder.sql',import.meta.url),'utf8'))+'\n'+(await readFile(new URL('../migrations/0008_signed_affection.sql',import.meta.url),'utf8'))+'\n'+(await readFile(new URL('../migrations/0009_affection_history.sql',import.meta.url),'utf8'))+'\n'+(await readFile(new URL('../migrations/0010_activity_bookmarks_image_warnings.sql',import.meta.url),'utf8'))+'\n'+(await readFile(new URL('../migrations/0011_relationship_color.sql',import.meta.url),'utf8'))),MEDIA:new R2()};for(const [id,role]of [['one','member'],['two','member'],['root','admin']]){await env.DB.prepare('INSERT INTO members(id,email,nickname,role,active,created_at,updated_at) VALUES(?,?,?,?,1,?,?)').bind(id,id+'@example.test',id,role,new Date().toISOString(),new Date().toISOString()).run();await env.DB.prepare('INSERT INTO sessions(token_hash,member_id,expires_at) VALUES(?,?,?)').bind(digest(id),id,Date.now()+86400000).run();}return env;}
async function call(env,path,user='one',method='GET',body,headers={}){const request=new Request(env.SITE_ORIGIN+'/api'+path,{method,headers:{Origin:env.SITE_ORIGIN,...(user?{Cookie:'circle_session='+user}:{}),'Content-Type':'application/json',...headers},...(body!==undefined?{body:typeof body==='string'||body instanceof Uint8Array?body:JSON.stringify(body)}:{})});const response=await worker.fetch(request,env);let data;if(response.headers.get('Content-Type')?.includes('json'))data=await response.json();return {status:response.status,data,response};}
test('real SQLite: invite gate, ownership, directional affection, approval, comments, media, soft delete, revision restore',async()=>{
 const env=await fixture();try{
 assert.equal((await call(env,'/data',null)).status,401);
 assert.equal((await call(env,'/characters','one','POST',{name:'마법사 A',faction:'mage'})).status,200);
 const a=(await call(env,'/data')).data.characters[0];const b=(await call(env,'/characters','two','POST',{name:'템플러 B',faction:'templar'})).data;
 assert.equal((await call(env,'/characters','two','POST',{...a,name:'탈취'})).status,403);
 assert.equal((await call(env,'/characters','one','POST',{...a,name:'A 수정'})).status,200);
 assert.equal((await call(env,'/characters','one','POST',{...a,name:'오래된 덮어쓰기'})).status,409);
 assert.equal((await call(env,'/affection','one','POST',{source_id:a.id,target_id:b.id,value:75,note:'신뢰'})).status,200);
 const prior=env.DB.db.prepare('SELECT * FROM affection WHERE source_id=? AND target_id=?').get(a.id,b.id);
 const edited=await call(env,'/affection','one','POST',{id:prior.id,revision:prior.revision,source_id:a.id,target_id:b.id,value:-35,note:'수정된 감정'});
 assert.equal(edited.status,200);assert.equal(edited.data.id,prior.id);assert.equal(edited.data.value,-35);assert.equal(edited.data.note,'수정된 감정');assert.equal(edited.data.revision,prior.revision+1);
 assert.equal((await call(env,'/affection','one','POST',{id:prior.id,revision:prior.revision,value:10})).status,409);
 assert.equal((await call(env,'/affection','two','POST',{id:prior.id,value:10})).status,403);
 assert.equal(env.DB.db.prepare('SELECT COUNT(*) AS n FROM affection WHERE source_id=? AND target_id=?').get(a.id,b.id).n,1);
 assert.equal((await call(env,'/affection','two','POST',{source_id:b.id,target_id:a.id,value:-100})).status,200);
 for(const value of [-105,105,-3,2.5]) assert.equal((await call(env,'/affection','two','POST',{source_id:b.id,target_id:a.id,value})).status,400);
 assert.equal(env.DB.db.prepare('SELECT value FROM affection WHERE source_id=? AND target_id=?').get(b.id,a.id).value,-100);
 assert.equal((await call(env,'/affection','two','POST',{source_id:a.id,target_id:b.id,value:100})).status,403);
 const r=(await call(env,'/relationships','one','POST',{source_id:a.id,target_id:b.id,name:'비밀 동맹',kind:'동료',status:'approved'})).data;assert.equal(r.status,'pending');
 assert.equal((await call(env,'/relationships','one','POST',{...r,status:'approved'})).status,403);
 const approved=(await call(env,'/relationships','two','POST',{...r,status:'approved'})).data;assert.equal(approved.status,'approved');
 const revised=(await call(env,'/relationships','one','POST',{...approved,description:'다시 동의받을 설명'})).data;assert.equal(revised.status,'pending');
 const c=(await call(env,'/comments','two','POST',{target_id:a.id,character_id:b.id,body:'안녕하세요'})).data;assert.equal(c.character_id,b.id);
 assert.equal((await call(env,'/comments','one','POST',{target_id:a.id,character_id:b.id,body:'대리 작성'})).status,403);
 assert.equal((await call(env,'/posts','one','POST',{title:'공지 위장',category:'notice'})).status,403);
 assert.equal((await call(env,'/upload','one','POST',new Uint8Array([137,80,78,71]),{'Content-Type':'image/png'})).status,400);
 const p=(await call(env,'/posts','one','POST',{title:'이야기',category:'story',character_id:a.id,character_ids:[a.id,b.id]})).data;
 assert.deepEqual(p.character_ids,[a.id,b.id]);
 assert.equal((await call(env,'/comments','two','POST',{post_id:p.id,parent_id:c.id,body:'다른 위치 답글'})).status,400);
 const bytes=new TextEncoder().encode('RIFF0000WEBPVP8 test');const upload=(await call(env,'/upload','one','POST',bytes,{'Content-Type':'image/webp'})).data;
 assert.equal((await call(env,'/files/'+encodeURIComponent(upload.path),null)).status,401);
 assert.equal((await call(env,'/files/'+encodeURIComponent(upload.path),'two')).status,200);
 assert.equal((await call(env,'/media','two','POST',{path:upload.path})).status,403);
 assert.equal((await call(env,'/media','one','POST',{path:upload.path,character_id:a.id})).status,200);
 assert.equal((await call(env,'/characters/'+b.id,'one','DELETE')).status,403);
 assert.equal((await call(env,'/characters/'+b.id,'two','DELETE')).status,403);
 assert.equal((await call(env,'/characters/'+b.id,'root','DELETE')).status,200);
 const data=(await call(env,'/data')).data;assert.equal(data.characters.length,1);assert.equal(data.comments[0].character_id,b.id);assert.equal(data.affection.length,2);
 const h=(await call(env,'/history','root')).data.find(h=>h.action==='delete'&&h.record_id===b.id);assert.equal((await call(env,'/history/'+h.id+'/restore','root','POST',{})).status,200);assert.equal((await call(env,'/data')).data.characters.length,2);
 await call(env,'/members','root','POST',{id:'two',email:'two@example.test',nickname:'two',active:false,role:'member'});
 assert.equal((await call(env,'/data','two')).status,401);assert.equal((await call(env,'/files/'+encodeURIComponent(upload.path),'two')).status,401);
 const cross=await call(env,'/characters','one','POST',{name:'CSRF',faction:'mage'},{Origin:'https://evil.test'});assert.equal(cross.status,403);
 }finally{env.DB.db.close();}
});
test('roleplay timeline supports multiple owners, replies to replies, OOC, immutable authors, revisions and idempotent sends',async()=>{
 const env=await fixture();try{
 const a=(await call(env,'/characters','one','POST',{name:'마법사 A',faction:'mage'})).data;
 const b=(await call(env,'/characters','two','POST',{name:'템플러 B',faction:'templar'})).data;
 const c=(await call(env,'/characters','one','POST',{name:'두 번째 캐릭터',faction:'templar'})).data;
 const send=(user,body)=>call(env,'/roleplay/messages',user,'POST',{request_id:crypto.randomUUID(),...body});
 assert.equal((await send(null,{character_id:a.id,body:'비회원'})).status,401);
 assert.equal((await send('one',{character_id:b.id,body:'대리 작성'})).status,403);
 const key=crypto.randomUUID(),first=await send('one',{request_id:key,character_id:a.id,body:'"안녕"\n*창가를 본다.*'});assert.equal(first.status,200);
 const root=first.data;assert.equal(root.thread_id,root.id);assert.equal(root.author_name,a.name);
 const duplicate=await send('one',{request_id:key,character_id:a.id,body:root.body});assert.equal(duplicate.data.id,root.id);
 const concurrentKey=crypto.randomUUID();const concurrent=await Promise.all([send('one',{request_id:concurrentKey,body:'동시 전송'}),send('one',{request_id:concurrentKey,body:'동시 전송'})]);
 assert.equal(concurrent[0].status,200);assert.equal(concurrent[0].data.id,concurrent[1].data.id);
 const reply=(await send('two',{character_id:b.id,parent_id:root.id,body:'답글'})).data;
 const nested=(await send('one',{character_id:c.id,parent_id:reply.id,body:'답글에 답글'})).data;
 assert.equal(nested.parent_id,reply.id);assert.equal(nested.thread_id,root.id);assert.equal(nested.character_id,c.id);
 const ooc=(await send('one',{parent_id:nested.id,body:'내일 이어가요'})).data;assert.equal(ooc.character_id,null);
 assert.equal((await call(env,'/roleplay/messages','two','POST',{...root,body:'무단 수정'})).status,403);
 assert.equal((await call(env,'/roleplay/messages','one','POST',{...root,character_id:c.id,body:'작성자 변경'})).status,400);
 const changed=await call(env,'/roleplay/messages','one','POST',{id:root.id,revision:root.revision,body:'수정 본문'});assert.equal(changed.status,200);
 assert.equal((await call(env,'/roleplay/messages','one','POST',{id:root.id,revision:root.revision,body:'오래된 수정'})).status,409);
 await call(env,'/characters','one','POST',{...a,name:'새 이름'});
 const sync=(await call(env,'/roleplay/sync')).data;
 assert.equal(sync.messages.length,5);assert.equal(sync.messages.find(row=>row.id===root.id).character_id,a.id);
 assert.equal(sync.messages.find(row=>row.id===root.id).author_name,'마법사 A');
 assert.equal((await call(env,'/roleplay/sync?cursor='+sync.cursor)).data.messages.length,0);
 const notifications=(await call(env,'/notifications','one')).data.items;assert.ok(notifications.some(row=>row.url==='#/roleplay/thread/'+root.id));
 assert.equal((await call(env,'/roleplay/messages/'+root.id,'one','DELETE',undefined,{'X-Revision':String(changed.data.revision)})).status,200);
 const removed=(await call(env,'/roleplay/sync?cursor='+sync.cursor)).data.messages.find(row=>row.id===root.id);assert.ok(removed.deleted_at);assert.equal(removed.body,'');assert.deepEqual(removed.attachments,[]);
 const exported=await call(env,'/roleplay/export?thread='+root.id+'&ooc=hide');const log=await exported.response.text();assert.match(log,/답글에 답글/);assert.doesNotMatch(log,/내일 이어가요/);
 const data=(await call(env,'/data')).data;assert.equal(data.relationships.length,0);assert.equal(data.affection.length,0);assert.equal(data.rp_messages,undefined);
 }finally{env.DB.db.close();}
});

test('roleplay private scenes enforce read, speaking and image permissions including revocation and explicit admin access',async()=>{
 const env=await fixture();try{
 const a=(await call(env,'/characters','one','POST',{name:'A',faction:'mage'})).data,b=(await call(env,'/characters','two','POST',{name:'B',faction:'templar'})).data,c=(await call(env,'/characters','root','POST',{name:'C',faction:'mage'})).data;
 let scene=(await call(env,'/roleplay/scenes','one','POST',{title:'비공개 도서관',visibility:'participants',join_policy:'invite',participant_ids:[a.id,b.id]})).data;
 const send=(user,body)=>call(env,'/roleplay/messages',user,'POST',{request_id:crypto.randomUUID(),scene_id:scene.id,...body});
 assert.equal((await call(env,'/roleplay/sync','root')).data.scenes.length,0);
 assert.equal((await call(env,'/roleplay/scenes/'+scene.id+'/history','root')).status,404);
 assert.equal((await call(env,'/roleplay/export?scene='+scene.id,'root')).status,404);
 assert.equal((await send('root',{character_id:c.id,body:'몰래 발언'})).status,404);
 const bytes=new TextEncoder().encode('RIFF0000WEBPVP8 test');
 const image=await call(env,'/roleplay/upload?scene='+scene.id,'one','POST',bytes,{'Content-Type':'image/webp'});assert.equal(image.status,200);
 assert.equal((await call(env,'/files/'+encodeURIComponent(image.data.path),'root')).status,404);
 assert.equal((await call(env,'/files/'+encodeURIComponent(image.data.path),'two')).status,200);
 const root=(await send('one',{character_id:a.id,body:'비밀 대화',attachments:[image.data.path]})).data;
 assert.equal((await send('two',{character_id:b.id,body:'답글',parent_id:root.id})).status,200);
 assert.equal((await call(env,'/roleplay/messages','one','POST',{request_id:crypto.randomUUID(),body:'비공개 첨부를 타임라인에 재사용',attachments:[image.data.path]})).status,403);
 const outsiderCursor=(await call(env,'/roleplay/sync','root')).data.cursor;
 scene=(await call(env,'/roleplay/scenes/'+scene.id+'/invite','two','POST',{id:scene.id,revision:scene.revision,participant_ids:[c.id]})).data;
 assert.ok((await call(env,'/roleplay/sync?cursor='+outsiderCursor,'root')).data.newly_visible.includes(scene.id));
 assert.equal((await call(env,'/roleplay/scenes/'+scene.id+'/history','root')).data.messages.length,2);
 assert.equal((await send('root',{character_id:c.id,body:'세 번째 참여자'})).status,200);
 const sceneBefore=scene;
 scene=(await call(env,'/roleplay/scenes','one','POST',{...scene,participant_ids:[a.id,b.id]})).data;
 assert.equal((await call(env,'/files/'+encodeURIComponent(image.data.path),'root')).status,404);
 assert.equal((await call(env,'/roleplay/sync','root')).data.messages.length,0);
 assert.equal((await call(env,'/roleplay/scenes','one','POST',{...sceneBefore,title:'오래된 수정'})).status,409);
 scene=(await call(env,'/roleplay/scenes','one','POST',{...scene,admin_ids:['root']})).data;
 assert.equal((await call(env,'/roleplay/scenes/'+scene.id+'/history','root')).status,200);
 assert.equal((await send('root',{character_id:c.id,body:'운영자도 미참여면 발언 불가'})).status,403);
 assert.equal((await call(env,'/roleplay/messages','root','POST',{id:root.id,revision:root.revision,body:'타인의 글 수정'})).status,403);
 const prefs=await call(env,'/roleplay/preferences','two','POST',{mode:'off'});assert.equal(prefs.status,200);
 const before=(await env.DB.prepare("SELECT COUNT(*) n FROM notifications WHERE member_id='two'").first()).n;
 await send('one',{character_id:a.id,body:'알림 끈 참여자',parent_id:root.id});
 assert.equal((await env.DB.prepare("SELECT COUNT(*) n FROM notifications WHERE member_id='two'").first()).n,before);
 assert.equal((await call(env,'/roleplay/read','two','POST',{message_id:root.id})).status,200);
 assert.equal((await call(env,'/roleplay/sync','two')).data.reads.length,1);
 const exported=await call(env,'/roleplay/export?scene='+scene.id+'&format=html','two');assert.equal(exported.status,200);assert.match(await exported.response.text(),/비밀 대화/);
 assert.equal((await call(env,'/roleplay/scenes/'+scene.id,'one','DELETE',undefined,{'X-Revision':String(scene.revision)})).status,200);
 assert.equal((await call(env,'/files/'+encodeURIComponent(image.data.path),'two')).status,404);
 assert.ok((await env.DB.prepare('SELECT deleted_at FROM rp_scenes WHERE id=?').bind(scene.id).first()).deleted_at);
 assert.equal((await env.DB.prepare('SELECT COUNT(*) n FROM rp_messages').first()).n,4);
 }finally{env.DB.db.close();}
});

test('roleplay public reading is separate from participation; ended scenes retain messages and can reopen',async()=>{
 const env=await fixture();try{
 const a=(await call(env,'/characters','one','POST',{name:'A',faction:'mage'})).data,b=(await call(env,'/characters','two','POST',{name:'B',faction:'templar'})).data;
 let scene=(await call(env,'/roleplay/scenes','one','POST',{title:'전체 공개 초대 장면',visibility:'members',join_policy:'invite',participant_ids:[a.id]})).data;
 const post=()=>call(env,'/roleplay/messages','two','POST',{request_id:crypto.randomUUID(),scene_id:scene.id,character_id:b.id,body:'참여'});
 assert.equal((await call(env,'/roleplay/sync','two')).data.scenes.length,1);assert.equal((await post()).status,403);
 assert.equal((await call(env,'/roleplay/scenes/'+scene.id+'/join','two','POST',{id:scene.id,revision:scene.revision,character_id:b.id})).status,403);
 scene=(await call(env,'/roleplay/scenes','one','POST',{...scene,join_policy:'open'})).data;
 assert.equal((await call(env,'/roleplay/scenes/'+scene.id+'/join','one','POST',{id:scene.id,revision:scene.revision,character_id:b.id})).status,403);
 scene=(await call(env,'/roleplay/scenes/'+scene.id+'/join','two','POST',{id:scene.id,revision:scene.revision,character_id:b.id})).data;
 const message=(await post()).data;assert.equal(message.character_id,b.id);
 scene=(await call(env,'/roleplay/scenes','one','POST',{...scene,status:'ended'})).data;
 assert.equal((await post()).status,400);
 assert.equal((await call(env,'/roleplay/messages','two','POST',{id:message.id,revision:message.revision,body:'종료 후 오타 수정'})).status,200);
 scene=(await call(env,'/roleplay/scenes','one','POST',{...scene,status:'active'})).data;assert.equal((await post()).status,200);
 const snapshot=(await call(env,'/backup/snapshot',null,'GET',undefined,{Authorization:'Bearer backup-test'})).data;
 assert.equal(snapshot.tables.rp_scenes.length,1);assert.equal(snapshot.tables.rp_messages.length,2);assert.ok(snapshot.tables.history.some(row=>row.table_name==='rp_messages'));
 assert.equal(snapshot.tables.relationships.length,0);assert.equal(snapshot.tables.affection.length,0);
 }finally{env.DB.db.close();}
});

test('roleplay history permissions, safe HTML exports, mention/invite preferences and backup restoration remain durable',async()=>{
 const env=await fixture(),fresh=await fixture();try{
 const a=(await call(env,'/characters','one','POST',{name:'A',faction:'mage'})).data,b=(await call(env,'/characters','two','POST',{name:'B',faction:'templar'})).data;
 await call(env,'/roleplay/preferences','two','POST',{mode:'mentions'});
 let scene=(await call(env,'/roleplay/scenes','one','POST',{title:'비공개 기록',visibility:'participants',join_policy:'invite',participant_ids:[a.id]})).data;
 scene=(await call(env,'/roleplay/scenes/'+scene.id+'/invite','one','POST',{id:scene.id,revision:scene.revision,participant_ids:[b.id]})).data;
 assert.ok((await env.DB.prepare("SELECT * FROM notifications WHERE member_id='two'").all()).results.some(row=>row.title.includes('초대')));
 const bytes=new TextEncoder().encode('RIFF0000WEBPVP8 test');
 const image=(await call(env,'/roleplay/upload?scene='+scene.id,'one','POST',bytes,{'Content-Type':'image/webp'})).data;
 let message=(await call(env,'/roleplay/messages','one','POST',{request_id:crypto.randomUUID(),scene_id:scene.id,character_id:a.id,body:'<script>alert(1)</script> @['+b.name+']('+b.id+')',attachments:[image.path]})).data;
 const notificationCount=(await env.DB.prepare("SELECT COUNT(*) n FROM notifications WHERE member_id='two'").first()).n;assert.equal(notificationCount,2);
 message=(await call(env,'/roleplay/messages','one','POST',{id:message.id,revision:message.revision,body:'수정된 본문'})).data;
 const history=(await env.DB.prepare("SELECT * FROM history WHERE table_name='rp_messages' AND action='update'").all()).results[0];
 assert.equal((await call(env,'/history','root')).data.some(row=>row.id===history.id),false);
 assert.equal((await call(env,'/history/'+history.id+'/restore','root','POST',{})).status,403);
 scene=(await call(env,'/roleplay/scenes','one','POST',{...scene,admin_ids:['root']})).data;
 assert.equal((await call(env,'/history/'+history.id+'/restore','root','POST',{})).status,200);
 const output=await call(env,'/roleplay/export?scene='+scene.id+'&format=html','two');const html=await output.response.text();assert.match(html,/&lt;script&gt;/);assert.doesNotMatch(html,/<script>/);
 const snapshot=(await call(env,'/backup/snapshot',null,'GET',undefined,{Authorization:'Bearer backup-test'})).data;
 assert.equal((await call(fresh,'/backup/restore-file',null,'POST',bytes,{Authorization:'Bearer restore-test','Content-Type':'image/webp','X-Object-Key':image.path,'X-Sha256':digest(bytes)})).status,200);
 assert.equal((await call(fresh,'/backup/restore',null,'POST',snapshot,{Authorization:'Bearer restore-test'})).status,200);
 assert.equal((await fresh.DB.prepare('SELECT COUNT(*) n FROM rp_messages').first()).n,1);
 assert.equal((await fresh.DB.prepare('SELECT COUNT(*) n FROM rp_assets').first()).n,1);
 assert.equal((await fresh.DB.prepare("SELECT mode FROM rp_preferences WHERE id='two'").first()).mode,'mentions');
 await fresh.DB.prepare('INSERT INTO sessions(token_hash,member_id,expires_at) VALUES(?,?,?)').bind(digest('two'),'two',Date.now()+86400000).run();
 assert.equal((await call(fresh,'/files/'+encodeURIComponent(image.path),'two')).status,200);
 assert.equal((await call(fresh,'/roleplay/sync','two')).data.messages.length,1);
 }finally{env.DB.db.close();fresh.DB.db.close();}
});

test('roleplay incremental API bounds change pages and catches up without missing or duplicating records',async()=>{
 const env=await fixture();try{
 const at=new Date().toISOString();
 for(let i=0;i<205;i++) {
  const id='rp-'+String(i).padStart(4,'0');
  await env.DB.batch([
   env.DB.prepare('INSERT INTO rp_messages(id,owner_id,thread_id,author_name,body,request_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)').bind(id,'one',id,'one','message '+i,'request-'+i,at,at),
   env.DB.prepare('INSERT INTO rp_changes(record_type,record_id,created_at) VALUES(?,?,?)').bind('rp_messages',id,at),
  ]);
 }
 const first=(await call(env,'/roleplay/sync')).data;assert.equal(first.messages.length,200);assert.equal(first.has_more,true);
 const second=(await call(env,'/roleplay/sync?cursor='+first.cursor)).data;assert.equal(second.messages.length,5);assert.equal(second.has_more,false);
 assert.equal(new Set([...first.messages,...second.messages].map(row=>row.id)).size,205);
 assert.equal((await call(env,'/roleplay/sync?cursor='+second.cursor)).data.messages.length,0);
 assert.equal((await call(env,'/roleplay/sync?cursor=-1')).status,400);
 }finally{env.DB.db.close();}
});

test('admins can use member mode without changing account roles, and mode headers never promote ordinary members',async()=>{
 const env=await fixture();try{
 const memberMode={'X-Circle-Mode':'member'},adminMode={'X-Circle-Mode':'admin'};
 const own=(await call(env,'/characters','root','POST',{name:'관리자의 캐릭터',faction:'mage'})).data;
 const other=(await call(env,'/characters','one','POST',{name:'다른 오너 캐릭터',faction:'templar'})).data;
 const me=(await call(env,'/me','root','GET',undefined,memberMode)).data;
 assert.equal(me.role,'member');assert.equal(me.account_role,'superadmin');
 const data=(await call(env,'/data','root','GET',undefined,memberMode)).data;
 assert.equal(data.members.find(row=>row.id==='one').email,undefined);
 assert.equal((await call(env,'/history','root','GET',undefined,memberMode)).status,403);
 assert.equal((await call(env,'/export','root','GET',undefined,memberMode)).status,403);
 assert.equal((await call(env,'/characters/'+own.id,'root','DELETE',undefined,memberMode)).status,403);
 assert.equal((await call(env,'/characters','root','POST',{...other,name:'무단 수정'},memberMode)).status,403);
 assert.equal((await call(env,'/posts','root','POST',{title:'공지',category:'notice'},memberMode)).status,403);
 assert.equal((await call(env,'/members','root','POST',{email:'invite@example.test',nickname:'초대',role:'member'},memberMode)).status,403);
 assert.equal((await call(env,'/characters','root','POST',{...own,name:'회원처럼 내 캐릭터 수정'},memberMode)).status,200);
 const profile=(await call(env,'/profile','root','POST',{nickname:'오너처럼 사용'},memberMode)).data;
 assert.equal(profile.role,'member');assert.equal(profile.account_role,'superadmin');
 assert.equal((await env.DB.prepare("SELECT role FROM members WHERE id='root'").first()).role,'admin');
 assert.equal((await call(env,'/me','root','GET',undefined,adminMode)).data.role,'superadmin');
 assert.equal((await call(env,'/history','root','GET',undefined,adminMode)).status,200);
 assert.equal((await call(env,'/characters','root','POST',{...other,name:'관리자 모드에서 수정'},adminMode)).status,200);
 assert.equal((await call(env,'/me','one','GET',undefined,adminMode)).data.role,'member');
 assert.equal((await call(env,'/export','one','GET',undefined,adminMode)).status,403);
 assert.equal((await call(env,'/characters/'+own.id,'one','DELETE',undefined,adminMode)).status,403);
 const scene=(await call(env,'/roleplay/scenes','one','POST',{title:'허가한 운영자만',visibility:'participants',participant_ids:[other.id],admin_ids:['root']})).data;
 assert.equal((await call(env,'/roleplay/sync','root','GET',undefined,memberMode)).data.scenes.some(row=>row.id===scene.id),false);
 assert.equal((await call(env,'/roleplay/sync','root','GET',undefined,adminMode)).data.scenes.some(row=>row.id===scene.id),true);
 }finally{env.DB.db.close();}
});

test('character deletion is reserved for admins while owners retain profile editing',async()=>{
 const env=await fixture();try{
 const character=(await call(env,'/characters','one','POST',{name:'보호할 캐릭터',faction:'mage'})).data;
 assert.equal((await call(env,'/characters/'+character.id,'one','DELETE')).status,403);
 assert.equal((await call(env,'/characters/'+character.id,'two','DELETE')).status,403);
 const edited=await call(env,'/characters','one','POST',{...character,name:'오너가 수정'});
 assert.equal(edited.status,200);
 assert.equal((await call(env,'/data')).data.characters.find(row=>row.id===character.id).name,'오너가 수정');
 await env.DB.prepare("UPDATE members SET role='admin' WHERE id='two'").run();
 assert.equal((await call(env,'/characters/'+character.id,'two','DELETE')).status,200);
 assert.equal((await call(env,'/data')).data.characters.some(row=>row.id===character.id),false);
 }finally{env.DB.db.close();}
});

test('portrait changes retain images, support reuse and deletion, and enforce ownership and revisions',async()=>{
 const env=await fixture();try{
 const bytes=new TextEncoder().encode('RIFF0000WEBPVP8 test');
 const upload=async user=>(await call(env,'/upload',user,'POST',bytes,{'Content-Type':'image/webp'})).data.path;
 const first=await upload('one'),second=await upload('one'),foreign=await upload('two');
 let character=(await call(env,'/characters','one','POST',{name:'이미지 이력',faction:'mage',image_path:first,extra:{theme_color:'#397e81'}})).data;
 assert.deepEqual(character.extra.portrait_history.map(image=>image.path),[first]);
 const stale=structuredClone(character);
 character=(await call(env,'/characters','one','POST',{...character,image_path:second})).data;
 assert.equal(character.image_path,second);
 assert.deepEqual(new Set(character.extra.portrait_history.map(image=>image.path)),new Set([first,second]));
 assert.equal(character.extra.theme_color,'#397e81');
 assert.equal((await call(env,'/characters','one','POST',{...stale,image_path:first})).status,409);
 assert.equal((await call(env,'/characters','two','POST',{...character,image_path:foreign})).status,403);
 assert.equal((await call(env,'/characters','one','POST',{...character,extra:{portrait_history:[{path:foreign}]}})).status,403);
 assert.equal((await call(env,'/characters','one','POST',{...character,extra:{portrait_history:'invalid'}})).status,400);
 character=(await call(env,'/characters','one','POST',{...character,image_path:first})).data;
 assert.equal(character.image_path,first);assert.equal(character.extra.portrait_history.length,2);
 character=(await call(env,'/characters','one','POST',{...character,extra:{...character.extra,portrait_history:character.extra.portrait_history.filter(image=>image.path!==second)}})).data;
 assert.deepEqual(character.extra.portrait_history.map(image=>image.path),[first]);
 character=(await call(env,'/characters','one','POST',{...character,image_path:null,extra:{...character.extra,portrait_history:[]}})).data;
 assert.equal(character.image_path,null);assert.deepEqual(character.extra.portrait_history,[]);
 // Legacy profiles gain history when their image is replaced.
 await env.DB.prepare('UPDATE characters SET image_path=?,extra=? WHERE id=?').bind(first,'{}',character.id).run();
 character=(await call(env,'/characters','one','POST',{id:character.id,revision:character.revision,image_path:second})).data;
 assert.deepEqual(new Set(character.extra.portrait_history.map(image=>image.path)),new Set([first,second]));
 // Removing the current image while uploading a replacement must not resurrect it.
 character=(await call(env,'/characters','one','POST',{...character,image_path:first,extra:{portrait_history:[]}})).data;
 assert.deepEqual(character.extra.portrait_history.map(image=>image.path),[first]);
 const loaded=(await call(env,'/data')).data.characters.find(row=>row.id===character.id);
 assert.deepEqual(loaded.extra.portrait_history,character.extra.portrait_history);
 }finally{env.DB.db.close();}
});

test('snapshot + R2 restore roundtrip, read-only backup key and rollback on invalid DB',async()=>{
 const env=await fixture(),fresh=await fixture();try{
 const a=(await call(env,'/characters','one','POST',{name:'보존된 캐릭터',faction:'mage',secrets:'비밀',extra:{습관:'독서',circle_faction:'중립',quote:'한 마디',other:'기타 설정',relationship_direction:'동료'}})).data;
 const bytes=new TextEncoder().encode('RIFF0000WEBPVP8 test');const file=(await call(env,'/upload','one','POST',bytes,{'Content-Type':'image/webp'})).data;
 await call(env,'/media','one','POST',{path:file.path,character_id:a.id});
 await call(env,'/backup/status',null,'POST',{status:'complete',details:'previous backup'},{Authorization:'Bearer backup-test'});
 await env.DB.prepare('INSERT INTO chat_messages(member_id,client_message_id,body,created_at) VALUES(?,?,?,?)').bind('one','backup-chat-message','보관되는 잡담',new Date().toISOString()).run();
 const backup=(await call(env,'/backup/snapshot',null,'GET',undefined,{Authorization:'Bearer backup-test'})).data;
 assert.equal(backup.tables.backup_runs.length,1);assert.equal(backup.tables.chat_messages[0].body,'보관되는 잡담');
 assert.equal((await call(fresh,'/backup/restore',null,'POST',backup,{Authorization:'Bearer backup-test'})).status,403);
 assert.equal((await call(fresh,'/backup/restore-file',null,'POST',bytes,{Authorization:'Bearer restore-test','Content-Type':'image/webp','X-Object-Key':file.path,'X-Sha256':digest(bytes)})).status,200);
 assert.equal((await call(fresh,'/backup/restore',null,'POST',backup,{Authorization:'Bearer restore-test'})).status,200);
 assert.equal((await fresh.DB.prepare('SELECT body FROM chat_messages').first()).body,'보관되는 잡담');
 assert.equal((await fresh.DB.prepare('SELECT count(*) n FROM backup_runs').first()).n,1);assert.equal((await fresh.DB.prepare('SELECT secrets FROM characters WHERE id=?').bind(a.id).first()).secrets,'비밀');assert.equal((await fresh.DB.prepare('SELECT count(*) n FROM sessions').first()).n,0);
 const broken=structuredClone(backup);broken.tables.characters[0].name='변경되면 안 됨';broken.tables.media[0].owner_id='missing';assert.equal((await call(fresh,'/backup/restore',null,'POST',broken,{Authorization:'Bearer restore-test'})).status,400);assert.equal((await fresh.DB.prepare('SELECT name FROM characters WHERE id=?').bind(a.id).first()).name,'보존된 캐릭터');
 }finally{env.DB.db.close();fresh.DB.db.close();}
});

test('art attachments cap at ten, can be replaced, and GIF originals remain intact', async () => {
  const env = await fixture();
  try {
    const post = (await call(env,'/posts','one','POST',{category:'art',title:'이미지 열 장'})).data;
    const bytes = new TextEncoder().encode('GIF89a original animated bytes');
    const upload = await call(env,'/upload','one','POST',bytes,{'Content-Type':'image/gif'});
    assert.equal(upload.status,200); assert.ok(upload.data.path.endsWith('.gif'));
    const response = (await call(env,'/files/'+encodeURIComponent(upload.data.path),'one')).response;
    assert.equal(response.headers.get('Content-Type'),'image/gif');
    assert.deepEqual(new Uint8Array(await response.arrayBuffer()), bytes);
    let first;
    for (let i=0; i<10; i++) {
      const file=(await call(env,'/upload','one','POST',bytes,{'Content-Type':'image/gif'})).data;
      const attached=await call(env,'/media','one','POST',{post_id:post.id,path:file.path});
      assert.equal(attached.status,200); first ||= attached.data;
    }
    assert.equal((await call(env,'/media','one','POST',{post_id:post.id,path:upload.data.path})).status,400);
    assert.equal((await call(env,'/media','one','POST',{...first,caption:'기존 이미지 수정'})).status,200);
    assert.equal((await call(env,'/media/'+first.id,'one','DELETE')).status,200);
    assert.equal((await call(env,'/media','one','POST',{post_id:post.id,path:upload.data.path})).status,200);
  } finally { env.DB.db.close(); }
});

test('representative character is saved per member, protected by ownership, and included in backup', async () => {
 const env=await fixture();
 try {
  const own=(await call(env,'/characters','one','POST',{name:'대표 후보',faction:'mage'})).data;
  const second=(await call(env,'/characters','one','POST',{name:'두 번째 후보',faction:'templar'})).data;
  const other=(await call(env,'/characters','two','POST',{name:'다른 오너 캐릭터',faction:'mage'})).data;
  assert.equal((await call(env,'/profile','one','POST',{nickname:'오너',representative_character_id:other.id})).status,403);
  const profile=(await call(env,'/profile','one','POST',{nickname:'오너',representative_character_id:own.id})).data;
  assert.equal(profile.representative_character_id,own.id);
  assert.equal((await call(env,'/me')).data.representative_character_id,own.id);
  const publicMember=(await call(env,'/data','two')).data.members.find(m=>m.id==='one');
  assert.equal(publicMember.representative_character_id,own.id); assert.equal(publicMember.email,undefined);
  assert.equal((await call(env,'/profile','one','POST',{nickname:'이름만 수정'})).data.representative_character_id,own.id);
  assert.equal((await call(env,'/profile','one','POST',{nickname:'오너',representative_character_id:second.id})).data.representative_character_id,second.id);
  const backup=(await call(env,'/backup/snapshot',null,'GET',undefined,{Authorization:'Bearer backup-test'})).data;
  assert.equal(backup.tables.members.find(m=>m.id==='one').representative_character_id,second.id);
  const restored=await fixture();
  try {
   assert.equal((await call(restored,'/backup/restore',null,'POST',backup,{Authorization:'Bearer restore-test'})).status,200);
   assert.equal((await restored.DB.prepare('SELECT representative_character_id FROM members WHERE id=?').bind('one').first()).representative_character_id,second.id);
  } finally {restored.DB.db.close();}

  assert.equal((await call(env,'/profile','one','POST',{nickname:'오너',representative_character_id:null})).data.representative_character_id,null);
  await call(env,'/characters/'+own.id,'root','DELETE');
  assert.equal((await call(env,'/profile','one','POST',{nickname:'오너',representative_character_id:own.id})).status,400);
 } finally {env.DB.db.close();}
});

test('only the pinned highest admin can export, access history, restore, and assign admin roles', async()=>{
 const env=await fixture();
 try {
  assert.equal((await call(env,'/me','root')).data.role,'superadmin');
  assert.equal((await call(env,'/members','root','POST',{id:'two',email:'two@example.test',nickname:'관리자',role:'admin'})).status,200);
  assert.equal((await call(env,'/me','two')).data.role,'admin');
  assert.equal((await call(env,'/members','two','POST',{email:'invite@test.example',nickname:'초대 회원'})).status,200);
  const notice=await call(env,'/posts','two','POST',{title:'일반 관리자의 공지',category:'notice'});assert.equal(notice.status,200);
  for(const user of ['one','two']) {
   assert.equal((await call(env,'/export',user)).status,403);
   assert.equal((await call(env,'/history',user)).status,403);
   assert.equal((await call(env,'/history/fake/restore',user,'POST',{})).status,403);
   assert.equal((await call(env,'/backup/snapshot',user)).status,403);
   assert.equal((await call(env,'/backup/restore',user,'POST',{})).status,403);
  }
  assert.equal((await call(env,'/export','root')).status,200);
  const history=await call(env,'/history','root');assert.equal(history.status,200);
  assert.equal((await call(env,'/members','two','POST',{id:'one',email:'one@example.test',nickname:'탈취',role:'admin'})).status,403);
  assert.equal((await call(env,'/members','two','POST',{id:'two',email:'two@example.test',nickname:'탈취',role:'superadmin'})).status,403);
  assert.equal((await call(env,'/members','two','POST',{id:'root',email:'root@example.test',nickname:'차단',active:false})).status,403);
  assert.equal((await call(env,'/members','root','POST',{id:'two',email:'two@example.test',nickname:'두 번째 최고관리자',role:'superadmin'})).status,403);
  assert.equal((await call(env,'/members','root','POST',{id:'root',email:'root@example.test',nickname:'최고관리자',role:'member'})).status,403);
  assert.equal((await call(env,'/members','root','POST',{id:'root',email:'root@example.test',nickname:'최고관리자',active:false})).status,403);
  assert.equal((await call(env,'/profile','root','POST',{nickname:'최고 관리자'})).data.role,'superadmin');
  assert.equal((await call(env,'/data','one')).data.members.find(m=>m.id==='root').role,'superadmin');
  const item=(await call(env,'/characters','one','POST',{name:'회원의 캐릭터',faction:'mage'})).data;
  const edited=await call(env,'/characters','root','POST',{...item,name:'최고 관리자의 수정'});assert.equal(edited.status,200);
  assert.equal((await call(env,'/characters','two','POST',{...edited.data,name:'일반 관리자의 수정'})).status,200);
  assert.equal((await call(env,'/members','root','POST',{id:'two',email:'two@example.test',nickname:'다시 회원',role:'member'})).status,200);
  assert.equal((await call(env,'/me','two')).data.role,'member');
  assert.equal((await call(env,'/members','two','POST',{email:'blocked@test.example',nickname:'실패'})).status,403);
 }finally{env.DB.db.close();}
});

test('notification inbox targets all owners, deduplicates tags, skips self and edits, and scopes read status',async()=>{
 const env=await fixture();
 try {
  const a=(await call(env,'/characters','one','POST',{name:'내 캐릭터',faction:'mage'})).data;
  const b=(await call(env,'/characters','two','POST',{name:'태그 대상',faction:'templar'})).data;
  const c=(await call(env,'/characters','root','POST',{name:'나중에 태그',faction:'mage'})).data;
  let post=(await call(env,'/posts','one','POST',{title:'새 글',category:'art',character_ids:[b.id,b.id],body:'@[태그 대상]('+b.id+')'})).data;
  assert.equal((await call(env,'/notifications','one')).data.unread,0);
  let inbox=(await call(env,'/notifications','two')).data;
  assert.equal(inbox.unread,1);assert.deepEqual(inbox.items[0].reasons,['new_post','tag']);
  assert.equal(inbox.items[0].url,'#/board/art/'+post.id);
  const foreign=inbox.items[0].id;
  await call(env,'/notifications/read','one','POST',{ids:[foreign]});
  assert.equal((await call(env,'/notifications','two')).data.unread,1);
  await call(env,'/notifications/read','two','POST',{ids:[foreign]});
  assert.equal((await call(env,'/notifications','two')).data.unread,0);
  post=(await call(env,'/posts','one','POST',{...post,body:'내용만 수정'})).data;
  assert.equal((await call(env,'/notifications','two')).data.items.length,1);
  post=(await call(env,'/posts','one','POST',{...post,character_ids:[b.id,c.id]})).data;
  const rootInbox=(await call(env,'/notifications','root')).data;
  assert.equal(rootInbox.items.length,2);assert.equal(rootInbox.items.filter(n=>n.kind==='tag').length,1);
  const comment=(await call(env,'/comments','two','POST',{post_id:post.id,body:'@[내 캐릭터]('+a.id+') 댓글'})).data;
  const ownInbox=(await call(env,'/notifications','one')).data;
  assert.equal(ownInbox.items.length,1);assert.deepEqual(ownInbox.items[0].reasons,['new_comment','tag','own_comment']);
  assert.ok(ownInbox.items[0].body.includes('@내 캐릭터'));assert.ok(!ownInbox.items[0].body.includes(a.id));
  await call(env,'/comments','two','POST',{...comment,body:'댓글 수정'});
  assert.equal((await call(env,'/notifications','one')).data.items.length,1);
  await call(env,'/comments','root','POST',{post_id:post.id,parent_id:comment.id,body:'답글'});
  assert.equal((await call(env,'/notifications','two')).data.items.filter(n=>n.kind==='own_comment').length,1);
  await call(env,'/notifications/read','two','POST',{all:true});
  assert.equal((await call(env,'/notifications','two')).data.unread,0);
  assert.ok((await call(env,'/notifications','one')).data.unread>0);
  assert.equal((await call(env,'/notifications',null)).status,401);
  assert.equal((await call(env,'/notifications/read','one','POST',{all:true},{Origin:'https://evil.test'})).status,403);
  const backup=(await call(env,'/backup/snapshot',null,'GET',undefined,{Authorization:'Bearer backup-test'})).data;
  assert.ok(backup.tables.notifications.length>0);assert.equal(backup.tables.push_subscriptions,undefined);
 }finally{env.DB.db.close();}
});

function pushKeypair(){const keys=generateKeyPairSync('ec',{namedCurve:'prime256v1'});const jwk=keys.privateKey.export({format:'jwk'});return {privateKey:jwk.d,publicKey:Buffer.concat([Buffer.from([4]),Buffer.from(jwk.x,'base64url'),Buffer.from(jwk.y,'base64url')]).toString('base64url')};}
test('device push uses encrypted payloads, rejects endpoint takeover/SSRF, cleans expired endpoints and logout',async()=>{
 const env=await fixture();
 try {
  const server=pushKeypair(),device=pushKeypair();
  const subscription={endpoint:'https://fcm.googleapis.com/fcm/send/test-device',expirationTime:null,keys:{p256dh:device.publicKey,auth:randomBytes(16).toString('base64url')}};
  assert.equal((await call(env,'/push/subscribe','two','POST',{subscription})).status,503);
  env.PUSH_VAPID_PUBLIC_KEY=server.publicKey;env.PUSH_VAPID_PRIVATE_KEY=server.privateKey;
  const config=(await call(env,'/push/config','two')).data;assert.equal(config.publicKey,server.publicKey);assert.ok(!JSON.stringify(config).includes(server.privateKey));
  const prefs={new_post:false,new_comment:false,tag:true,own_comment:true};
  assert.equal((await call(env,'/push/subscribe','two','POST',{subscription,preferences:prefs})).status,200);
  assert.equal((await call(env,'/push/subscribe','one','POST',{subscription})).status,403);
  assert.equal((await call(env,'/push/state','one','POST',{endpoint:subscription.endpoint})).data.subscribed,false);
  await call(env,'/push/unsubscribe','one','POST',{endpoint:subscription.endpoint});
  assert.equal((await call(env,'/push/state','two','POST',{endpoint:subscription.endpoint})).data.subscribed,true);
  for(const endpoint of ['http://fcm.googleapis.com/test','https://127.0.0.1/test','https://fcm.googleapis.com.evil.test/test','https://evil.test/test','https://fcm.googleapis.com:444/test']){
   assert.equal((await call(env,'/push/subscribe','two','POST',{subscription:{...subscription,endpoint}})).status,400);
  }
  assert.equal((await call(env,'/push/subscribe','two','POST',{subscription:{...subscription,keys:{p256dh:'invalid',auth:'invalid'}}})).status,400);
  let sent=[];
  const event={id:'test-event',member_id:'two',reasons:['new_post','tag'],title:'내 캐릭터 태그',body:'비밀 알림 본문',url:'#/home'};
  await sendNotifications(env,[event],async(endpoint,payload)=>{sent.push({endpoint,payload});return new Response(null,{status:201});});
  assert.equal(sent.length,1);assert.equal(sent[0].payload.headers['content-encoding'],'aes128gcm');
  assert.ok(sent[0].payload.headers.authorization.startsWith('vapid '));
  assert.ok(!Buffer.from(sent[0].payload.body).toString().includes('비밀 알림 본문'));
  assert.equal(sent[0].payload.redirect,'manual');
  const redirectCalls=[];
  const redirectResult=await sendNotifications(env,[event],async(url,init)=>{redirectCalls.push(url);assert.equal(init.redirect,'manual');return new Response(null,{status:307,headers:{Location:'https://evil.test/steal'}});});
  assert.equal(redirectCalls.length,1);assert.equal(redirectCalls[0],subscription.endpoint);assert.equal(redirectResult.accepted,0);assert.deepEqual(redirectResult.errors,['HTTP_307']);
  await sendNotifications(env,[{...event,reasons:['new_post']}],async()=>{throw Error('disabled event must not send');});
  assert.equal((await call(env,'/push/state','two','POST',{endpoint:subscription.endpoint})).data.preferences.new_post,false);
  await sendNotifications(env,[event],async()=>new Response(null,{status:410}));
  assert.equal((await call(env,'/push/state','two','POST',{endpoint:subscription.endpoint})).data.subscribed,false);
  await call(env,'/push/subscribe','two','POST',{subscription});
  await call(env,'/auth/logout','two','POST',{});
  assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM push_subscriptions').first()).n,0);
  sent=[];await sendNotifications(env,[event],async()=>{sent.push('unexpected');return new Response(null,{status:201});});assert.equal(sent.length,0);
 }finally{env.DB.db.close();}
});

test('local development login is loopback-only, separate from production, and uses local sessions',async()=>{
 const env=await fixture();env.LOCAL_DEVELOPMENT='1';
 try{
  const login=await devWorker.fetch(new Request('http://127.0.0.1:8787/api/auth/login'),env);
  assert.equal(login.status,302);assert.equal(login.headers.get('Location'),'http://localhost:8090/#/home');
  const cookie=login.headers.get('Set-Cookie').split(';')[0];
  const meResponse=await devWorker.fetch(new Request('http://localhost:8090/api/me',{headers:{Cookie:cookie}}),env);
  assert.equal(meResponse.status,200);const me=await meResponse.json();assert.equal(me.role,'superadmin');assert.equal(me.email,'developer@circle.local');
  const data=await devWorker.fetch(new Request('http://localhost:8090/api/data',{headers:{Cookie:cookie}}),env);assert.equal(data.status,200);
  assert.equal((await devWorker.fetch(new Request('https://circle.test/api/auth/login'),env)).status,403);
  assert.equal((await devWorker.fetch(new Request('http://localhost:8090/api/auth/login',{headers:{Origin:'https://evil.test'}}),env)).status,403);
  assert.equal((await devWorker.fetch(new Request('http://localhost:8090/api/auth/login',{headers:{'Sec-Fetch-Site':'cross-site'}}),env)).status,403);
  assert.equal((await devWorker.fetch(new Request('http://localhost:8090/api/auth/login'),{...env,LOCAL_DEVELOPMENT:undefined})).status,403);
  for(const frontend of ['http://localhost:8090','http://127.0.0.1:8090','http://[::1]:8090']){
   const entry=await devWorker.fetch(new Request(frontend+'/api/auth/login',{headers:{Origin:frontend}}),env);
   assert.equal(entry.status,302);assert.equal(entry.headers.get('Location'),frontend+'/#/home');
   const localCookie=entry.headers.get('Set-Cookie').split(';')[0];
   const exit=await devWorker.fetch(new Request(frontend+'/api/auth/logout',{method:'POST',headers:{Origin:frontend,Cookie:localCookie}}),env);
   assert.equal(exit.status,200);
   assert.equal((await devWorker.fetch(new Request(frontend+'/api/me',{headers:{Cookie:localCookie}}),env)).status,401);
  }
  for(const foreign of ['http://localhost:8091','http://127.0.0.1.evil.test:8090','http://192.168.1.2:8090'])assert.equal((await devWorker.fetch(new Request('http://localhost:8090/api/auth/login',{headers:{Origin:foreign}}),env)).status,403);
  assert.equal((await call(env,'/auth/login',null)).status,503);
  env.PUSH_VAPID_PUBLIC_KEY='should-not-be-used';env.PUSH_VAPID_PRIVATE_KEY='should-not-be-used';
  const push=await devWorker.fetch(new Request('http://localhost:8090/api/push/config',{headers:{Cookie:cookie}}),env);assert.equal((await push.json()).configured,false);
 }finally{env.DB.db.close();}
});

test('local demo covers populated screens, stores real images, and preserves edits on repeated seed',async()=>{
 const env=await fixture();
 try{
  await assert.rejects(seedLocalDemo(env),/outside local development/);
  env.LOCAL_DEVELOPMENT='1';const result=await seedLocalDemo(env);assert.equal(result.seeded,true);
  assert.equal(result.characters,6);assert.equal(result.posts,7);assert.equal(result.images,23);
  const demo=demoRows();
  assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM media WHERE post_id=?').bind(demo.posts[4].id).first()).n,10);
  assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM relationships WHERE status=?').bind('pending').first()).n,2);
  assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM characters WHERE owner_id=?').bind('local-developer').first()).n,3);
  assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM notifications WHERE member_id=? AND read_at IS NULL').bind('local-developer').first()).n,4);
  const sessionCount=(await env.DB.prepare('SELECT COUNT(*) AS n FROM sessions').first()).n;
  await env.DB.prepare('UPDATE characters SET name=? WHERE id=?').bind('이름 편집 유지',demo.characters[0].id).run();
  assert.equal((await seedLocalDemo(env)).seeded,false);
  assert.equal((await env.DB.prepare('SELECT name FROM characters WHERE id=?').bind(demo.characters[0].id).first()).name,'이름 편집 유지');
  assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM sessions').first()).n,sessionCount);
  for(const upload of (await env.DB.prepare('SELECT * FROM uploads').all()).results){const image=await env.MEDIA.get(upload.path);assert.equal(image.size,upload.bytes);assert.equal(digest(new Uint8Array(await image.arrayBuffer())),upload.sha256);assert.equal(image.httpMetadata.contentType,'image/png');}
  assert.equal((await env.DB.prepare('PRAGMA foreign_key_check').all()).results.length,0);
 }finally{env.DB.db.close();}
});


test('writes publish committed changes and notification recipients; reads and rejected writes do not publish',async()=>{
 const env=await fixture(),events=[];
 env.REALTIME={idFromName:name=>name,get:()=>({async fetch(url,options){events.push(JSON.parse(options.body));return new Response(null,{status:204});}})};
 try{
  await call(env,'/data');await call(env,'/notifications');assert.equal(events.length,0);
  assert.equal((await call(env,'/posts','one','POST',{title:'Realtime',category:'story',body:'Event-driven'},{'X-Circle-Client-Id':'writer'})).status,200);
  assert.equal(events.length,1);assert.equal(events[0].data,true);assert.equal(events[0].actorClient,'writer');assert.equal(events[0].actorMember,'one');assert.deepEqual(new Set(events[0].notificationMembers),new Set(['two','root']));
  assert.equal((await call(env,'/posts','one','POST',{title:'Forbidden',category:'notice'})).status,403);assert.equal(events.length,1);
  assert.equal((await call(env,'/notifications/read','two','POST',{all:true},{'X-Circle-Client-Id':'reader'})).status,200);
  assert.deepEqual(events[1],{notificationMembers:['two'],actorMember:'two',actorClient:'reader'});
  await call(env,'/auth/logout','one','POST',{});assert.deepEqual(events[2],{revokeSession:digest('one')});
 }finally{env.DB.db.close();}
});

test('character theme survives save, updates and backup; malformed colors and foreign edits are rejected',async()=>{
 const env=await fixture();try{
  const created=await call(env,'/characters','one','POST',{name:'Theme',faction:'mage',extra:{theme_color:'#AA6384',other:'Preserve settings'}});
  assert.equal(created.status,200);assert.equal(created.data.extra.theme_color,'#aa6384');
  assert.equal((await call(env,'/data')).data.characters[0].extra.theme_color,'#aa6384');
  const snapshot=(await call(env,'/backup/snapshot',null,'GET',undefined,{Authorization:'Bearer backup-test'})).data;
  assert.equal(JSON.parse(snapshot.tables.characters[0].extra).theme_color,'#aa6384');
  for(const color of ['red','#fff','#123456;color:red',123])assert.equal((await call(env,'/characters','one','POST',{...created.data,extra:{theme_color:color}})).status,400);
  assert.equal((await call(env,'/characters','two','POST',{...created.data,extra:{theme_color:'#123456'}})).status,403);
  const cleared=await call(env,'/characters','one','POST',{...created.data,extra:{...created.data.extra,theme_color:''}});
  assert.equal(cleared.status,200);assert.equal(cleared.data.extra.theme_color,'');assert.equal(cleared.data.extra.other,'Preserve settings');
 }finally{env.DB.db.close();}
});

test('recruitment status and question lifecycle enforce owner permissions, revisions, notifications and backup',async()=>{
 const env=await fixture(),fresh=await fixture();try{
  const target=(await call(env,'/characters','two','POST',{name:'Target',faction:'mage',extra:{recruitment_status:'specific',recruitment_note:'A rival'}})).data;
  for(const extra of [{recruitment_status:'wrong'},{recruitment_status:'specific'},{recruitment_note:123},{recruitment_note:'x'.repeat(501)}])assert.equal((await call(env,'/characters','two','POST',{...target,extra})).status,400);
  assert.equal((await call(env,'/data')).data.characters[0].extra.recruitment_status,'specific');
  assert.equal((await call(env,'/questions',null,'POST',{character_id:target.id,body:'Question'})).status,401);
  assert.equal((await call(env,'/questions','two','POST',{character_id:target.id,body:'Own question'})).status,400);
  assert.equal((await call(env,'/questions','one','POST',{character_id:target.id,body:'Question',answer:'Fake'})).status,403);
  const question=(await call(env,'/questions','one','POST',{character_id:target.id,body:'What if it rains?',owner_id:'two',answered_by:'root'})).data;
  assert.equal(question.owner_id,'one');assert.equal(question.answer,'');assert.equal(question.answered_by,null);
  assert.equal((await call(env,'/notifications','two')).data.items.filter(item=>item.kind==='question').length,1);
  assert.equal((await call(env,'/questions','root','POST',{id:question.id,answer:'Impersonated answer'})).status,403);
  assert.equal((await call(env,'/questions','one','POST',{id:question.id,answer:'Impersonated answer'})).status,403);
  assert.equal((await call(env,'/questions','two','POST',{id:question.id,body:'Changed question',answer:'Answer'})).status,403);
  const revised=(await call(env,'/questions','one','POST',{id:question.id,revision:question.revision,body:'What if it snows?'})).data;
  assert.equal((await call(env,'/questions','two','POST',{id:question.id,revision:question.revision,answer:'Stale'})).status,409);
  const answered=(await call(env,'/questions','two','POST',{id:question.id,revision:revised.revision,answer:'Find shelter.'})).data;
  assert.equal(answered.answered_by,'two');assert.ok(answered.answered_at);assert.equal(answered.body,'What if it snows?');
  assert.equal((await call(env,'/questions','one','POST',{id:question.id,body:'Change after answer'})).status,403);
  assert.equal((await call(env,'/notifications','one')).data.items.filter(item=>item.kind==='answer').length,1);
  assert.equal((await call(env,'/data')).data.questions[0].answer,'Find shelter.');
  const backup=(await call(env,'/backup/snapshot',null,'GET',undefined,{Authorization:'Bearer backup-test'})).data;
  assert.equal(backup.tables.questions[0].answer,'Find shelter.');
  assert.equal((await call(fresh,'/backup/restore',null,'POST',backup,{Authorization:'Bearer restore-test'})).status,200);
  assert.equal((await fresh.DB.prepare('SELECT answer FROM questions').first()).answer,'Find shelter.');
  assert.equal((await call(env,'/questions/'+question.id,'two','DELETE')).status,200);
  assert.equal((await call(env,'/data')).data.questions.length,0);
  const history=(await call(env,'/history','root')).data.find(row=>row.record_id===question.id&&row.action==='delete');
  assert.equal((await call(env,'/history/'+history.id+'/restore','root','POST',{})).status,200);
  assert.equal((await call(env,'/data')).data.questions[0].answered_by,'two');
  const legacy=structuredClone(backup);delete legacy.tables.questions;
  assert.equal((await call(fresh,'/backup/restore',null,'POST',legacy,{Authorization:'Bearer restore-test'})).status,200);
 }finally{env.DB.db.close();fresh.DB.db.close();}
});

test('character affiliation supports four choices and preserves legacy profile settings without a schema change',async()=>{
 const env=await fixture();try{
  for(const type of ['mage','templar','chantry','tranquil']){
   const result=await call(env,'/characters','one','POST',{name:type,faction:'mage',extra:{affiliation_type:type,affiliation:'기존 소속 메모',other:'유지'}});
   assert.equal(result.status,200);assert.equal(result.data.extra.affiliation_type,type);assert.equal(result.data.extra.affiliation,'기존 소속 메모');assert.equal(result.data.faction,type==='templar'?'templar':'mage');
  }
  assert.equal((await call(env,'/characters','one','POST',{name:'Invalid',extra:{affiliation_type:'invalid'}})).status,400);
  const rows=(await call(env,'/data')).data.characters;assert.deepEqual(rows.map(row=>row.extra.affiliation_type).sort(),['chantry','mage','templar','tranquil']);
 }finally{env.DB.db.close();}
});

test('rate rejection precedes OAuth DB writes, content changes and upload reads; errors and redirects have security headers',async()=>{
 const env=await fixture();try{
  env.GOOGLE_CLIENT_ID='test.apps.googleusercontent.com';env.GOOGLE_CLIENT_SECRET='test-only';
  env.AUTH_RATE_LIMITER={async limit(){return {success:false};}};
  const login=await call(env,'/auth/login',null);
  assert.equal(login.status,429);assert.equal(login.response.headers.get('Retry-After'),'60');
  assert.equal((await env.DB.prepare('SELECT COUNT(*) n FROM oauth_states').first()).n,0);
  env.WRITE_RATE_LIMITER={async limit(){return {success:false};}};
  assert.equal((await call(env,'/posts','one','POST',{category:'story',title:'blocked'})).status,429);
  assert.equal((await env.DB.prepare('SELECT COUNT(*) n FROM posts').first()).n,0);
  env.UPLOAD_RATE_LIMITER={async limit(){return {success:false};}};
  for(const path of ['/upload','/roleplay/upload'])assert.equal((await call(env,path,'one','POST',new Uint8Array(0))).status,429);
  assert.equal(env.MEDIA.objects.size,0);
  assert.equal((await call(env,'/data')).status,200);
  const unauthorized=await call(env,'/data',null);assert.equal(unauthorized.status,401);assert.equal(unauthorized.response.headers.get('X-Frame-Options'),'DENY');
  assert.equal((await call(env,'/auth/logout','one','POST')).status,200);
 }finally{env.DB.db.close();}
});
test('Google authorization code and PKCE callback still create a protected member session with security headers',async()=>{
 const env=await fixture(),originalFetch=globalThis.fetch;try{
  env.GOOGLE_CLIENT_ID='test.apps.googleusercontent.com';env.GOOGLE_CLIENT_SECRET='test-only';
  const login=await call(env,'/auth/login',null),location=new URL(login.response.headers.get('Location'));
  assert.equal(login.status,302);assert.equal(location.origin,'https://accounts.google.com');assert.equal(location.searchParams.get('scope'),'openid email profile');assert.equal(location.searchParams.get('code_challenge_method'),'S256');
  const state=location.searchParams.get('state'),oauthCookie=login.response.headers.get('Set-Cookie').split(';')[0];
  const verifier=(await env.DB.prepare('SELECT verifier FROM oauth_states WHERE id=?').bind(state).first()).verifier;
  globalThis.fetch=async(url,options)=>{
   if(String(url)==='https://oauth2.googleapis.com/token'){assert.equal(options.body.get('code_verifier'),verifier);return Response.json({access_token:'test-google-token'});}
   assert.equal(String(url),'https://openidconnect.googleapis.com/v1/userinfo');assert.equal(options.headers.Authorization,'Bearer test-google-token');return Response.json({email:'one@example.test',email_verified:true,sub:'google-one'});
  };
  const callback=await call(env,'/auth/callback?code=test-code&state='+state,null,'GET',undefined,{Cookie:oauthCookie});
  assert.equal(callback.status,302);assert.equal(callback.response.headers.get('Location'),env.SITE_ORIGIN+'/#/home');
  const cookies=callback.response.headers.get('Set-Cookie');assert.match(cookies,/circle_session=/);assert.match(cookies,/HttpOnly/);assert.match(cookies,/Secure/);assert.match(cookies,/SameSite=Lax/);assert.equal(callback.response.headers.get('X-Frame-Options'),'DENY');
  assert.equal((await env.DB.prepare('SELECT COUNT(*) n FROM oauth_states').first()).n,0);
  const retry=await call(env,'/auth/callback?code=test-code&state='+state,null,'GET',undefined,{Cookie:oauthCookie});assert.match(retry.response.headers.get('Location'),/auth_error=1/);
 }finally{globalThis.fetch=originalFetch;env.DB.db.close();}
});

test('all ordinary comments accept nested replies while thread locations, ownership and reply notifications stay protected',async()=>{
 const env=await fixture();try{
  const post=(await call(env,'/posts','one','POST',{category:'story',title:'Nested comments'})).data;
  const root=(await call(env,'/comments','one','POST',{post_id:post.id,body:'Root'})).data;
  const reply=(await call(env,'/comments','two','POST',{post_id:post.id,parent_id:root.id,body:'Reply'})).data;
  const nestedResponse=await call(env,'/comments','one','POST',{post_id:post.id,parent_id:reply.id,body:'Reply to reply'});assert.equal(nestedResponse.status,200);const nested=nestedResponse.data;assert.equal(nested.parent_id,reply.id);
  let parent=nested;for(let depth=0;depth<6;depth++){const response=await call(env,'/comments','two','POST',{post_id:post.id,parent_id:parent.id,body:'Depth '+depth});assert.equal(response.status,200);parent=response.data;}
  const notifications=(await call(env,'/notifications','two')).data.items;assert.ok(notifications.some(item=>item.event_key.startsWith('comments:'+nested.id+':')&&item.reasons.includes('own_comment')));
  const other=(await call(env,'/posts','one','POST',{category:'story',title:'Other thread'})).data;assert.equal((await call(env,'/comments','one','POST',{post_id:other.id,parent_id:reply.id,body:'Wrong thread'})).status,400);
  assert.equal((await call(env,'/comments','one','POST',{...nested,parent_id:root.id,body:'Move reply'})).status,400);
  assert.equal((await call(env,'/comments','two','POST',{...nested,body:'Foreign edit'})).status,403);
  assert.equal((await call(env,'/comments','one','POST',{...nested,body:'Edited reply'})).status,200);
  await call(env,'/comments/'+root.id,'one','DELETE');assert.equal((await call(env,'/comments','two','POST',{post_id:post.id,parent_id:nested.id,body:'Parent still visible'})).status,200);
  assert.equal((await call(env,'/comments','one','POST',{post_id:post.id,parent_id:root.id,body:'Deleted parent'})).status,400);
 }finally{env.DB.db.close();}
});

test('registered relation edits keep endpoints, preserve revisions and require approval again',async()=>{
 const env=await fixture();try{
  const source=(await call(env,'/characters','one','POST',{name:'Source',faction:'mage'})).data,target=(await call(env,'/characters','two','POST',{name:'Target',faction:'mage'})).data;
  let relation=(await call(env,'/relationships','one','POST',{source_id:source.id,target_id:target.id,name:'Original',kind:'Friend',description:'Before'})).data;
  relation=(await call(env,'/relationships','two','POST',{...relation,status:'approved'})).data;assert.equal(relation.status,'approved');
  const changed=await call(env,'/relationships','two','POST',{...relation,name:'Updated',description:'After'});assert.equal(changed.status,200);assert.equal(changed.data.status,'pending');assert.equal(changed.data.revision,relation.revision+1);assert.equal(changed.data.source_id,source.id);assert.equal(changed.data.target_id,target.id);
  assert.equal((await call(env,'/relationships','one','POST',{...relation,description:'Stale'})).status,409);
  assert.equal((await call(env,'/relationships','one','POST',{...changed.data,target_id:source.id})).status,400);
 }finally{env.DB.db.close();}
});

test('operators remove deleted roleplay placeholders without deleting replies or bypassing private scenes',async()=>{
 const env=await fixture();try{
  const send=(user,body)=>call(env,'/roleplay/messages',user,'POST',{request_id:crypto.randomUUID(),...body});
  const root=(await send('one',{body:'Original message'})).data,reply=(await send('two',{parent_id:root.id,body:'Preserved reply'})).data;
  assert.equal((await call(env,'/roleplay/messages/'+root.id+'/hide-placeholder','root','POST',{}, {'X-Revision':String(root.revision)})).status,400);
  await call(env,'/roleplay/messages/'+root.id,'one','DELETE',undefined,{'X-Revision':String(root.revision)});
  const before=(await call(env,'/roleplay/sync')).data,deleted=before.messages.find(row=>row.id===root.id),headers={'X-Revision':String(deleted.revision)};
  assert.equal((await call(env,'/roleplay/messages/'+root.id+'/hide-placeholder','one','POST',{},headers)).status,403);
  assert.equal((await call(env,'/roleplay/messages/'+root.id+'/hide-placeholder','root','POST',{}, {...headers,'X-Circle-Mode':'member'})).status,403);
  assert.equal((await call(env,'/roleplay/messages/'+root.id+'/hide-placeholder','root','POST',{}, {'X-Revision':'0'})).status,409);
  assert.equal((await call(env,'/roleplay/messages/'+root.id+'/hide-placeholder','root','POST',{},headers)).status,200);
  const sync=(await call(env,'/roleplay/sync?cursor='+before.cursor)).data,removed=sync.messages.find(row=>row.id===root.id);assert.ok(removed.placeholder_removed_at);assert.equal(removed.body,'');assert.deepEqual(removed.attachments,[]);
  const child=await env.DB.prepare('SELECT * FROM rp_messages WHERE id=?').bind(reply.id).first();assert.equal(child.parent_id,root.id);assert.equal(child.body,'Preserved reply');assert.equal(child.deleted_at,null);
  assert.deepEqual((await env.DB.prepare('PRAGMA foreign_key_check').all()).results,[]);
  const history=(await call(env,'/history','root')).data.find(row=>row.record_id===root.id&&JSON.parse(row.after_json).placeholder_removed_at);
  assert.ok(history);assert.equal((await call(env,'/history/'+history.id+'/restore','root','POST',{})).status,200);assert.equal((await env.DB.prepare('SELECT placeholder_removed_at FROM rp_messages WHERE id=?').bind(root.id).first()).placeholder_removed_at,null);
  const scene=(await call(env,'/roleplay/scenes','one','POST',{title:'Private',visibility:'participants',join_policy:'invite',participant_ids:[]})).data;
  const privateMessage=(await send('one',{scene_id:scene.id,body:'Private message'})).data;await call(env,'/roleplay/messages/'+privateMessage.id,'one','DELETE',undefined,{'X-Revision':String(privateMessage.revision)});
  assert.equal((await call(env,'/roleplay/messages/'+privateMessage.id+'/hide-placeholder','root','POST',{}, {'X-Revision':String(privateMessage.revision+1)})).status,404);
 }finally{env.DB.db.close();}
});
test('older snapshots without placeholder fields restore messages to the saved visible state',async()=>{
 const env=await fixture(),fresh=await fixture();try{
  const message=(await call(env,'/roleplay/messages','one','POST',{request_id:crypto.randomUUID(),body:'Saved message'})).data;
  const snapshot=(await call(env,'/backup/snapshot',null,'GET',undefined,{Authorization:'Bearer backup-test'})).data;
  delete snapshot.tables.rp_messages[0].placeholder_removed_at;
  await fresh.DB.prepare('INSERT INTO rp_messages(id,owner_id,thread_id,author_name,body,request_id,created_at,updated_at,deleted_at,placeholder_removed_at,revision) VALUES(?,?,?,?,?,?,?,?,?,?,?)').bind(message.id,'one',message.id,'one','Deleted copy','old-request','now','now','now','now',1).run();
  assert.equal((await call(fresh,'/backup/restore',null,'POST',snapshot,{Authorization:'Bearer restore-test'})).status,200);
  const restored=await fresh.DB.prepare('SELECT * FROM rp_messages WHERE id=?').bind(message.id).first();assert.equal(restored.body,'Saved message');assert.equal(restored.placeholder_removed_at,null);assert.equal(restored.deleted_at,null);
 }finally{env.DB.db.close();fresh.DB.db.close();}
});

test('affection change history is scoped, owner-removable, paginated and included in backups',async()=>{
 const env=await fixture();try{
 const a=(await call(env,'/characters','one','POST',{name:'A',faction:'mage'})).data,b=(await call(env,'/characters','two','POST',{name:'B',faction:'mage'})).data;
 let score=(await call(env,'/affection','one','POST',{source_id:a.id,target_id:b.id,value:25,note:'처음'})).data;
 score=(await call(env,'/affection','one','POST',{...score,value:-50,note:'<script>literal</script>'})).data;
 const historyPath='/affection/'+score.id+'/changes';
 assert.equal((await call(env,historyPath,null)).status,401);
 const changes=(await call(env,historyPath,'two')).data;assert.equal(changes.items.length,2);assert.equal(changes.next,null);const changed=changes.items.find(row=>row.value===-50);
 assert.equal(changed.previous_value,25);assert.equal(changed.previous_note,'처음');assert.equal(changed.note,'<script>literal</script>');assert.equal(changed.actor_id,undefined);assert.equal(changed.before_json,undefined);
 assert.equal((await call(env,historyPath+'/'+changed.id,'two','DELETE')).status,403);
 assert.equal((await call(env,historyPath+'/'+changed.id,'one','DELETE')).status,200);
 assert.equal((await call(env,historyPath+'/'+changed.id,'one','DELETE')).status,200);
 assert.equal((await call(env,historyPath)).data.items.length,1);
 assert.equal(env.DB.db.prepare('SELECT value FROM affection WHERE id=?').get(score.id).value,-50);
 assert.ok(env.DB.db.prepare('SELECT id FROM history WHERE id=?').get(changed.id));
 const foreign=(await call(env,'/affection','two','POST',{source_id:b.id,target_id:a.id,value:10})).data;
 assert.equal((await call(env,historyPath+'/'+(await call(env,'/affection/'+foreign.id+'/changes')).data.items[0].id,'one','DELETE')).status,404);
 assert.equal((await call(env,historyPath+'?before=missing')).status,400);
 // More than one page, all with deterministic distinct timestamps.
 for(let i=0;i<55;i++){const value={...score,revision:i+10,value:5,note:'page '+i};await env.DB.prepare('INSERT INTO history(id,table_name,record_id,actor_id,action,after_json,created_at) VALUES(?,?,?,?,?,?,?)').bind('page-'+String(i).padStart(2,'0'),'affection',score.id,'one','update',JSON.stringify(value),'2099-01-01T00:00:'+String(i).padStart(2,'0')+'Z').run();}
 const first=(await call(env,historyPath)).data,second=(await call(env,historyPath+'?before='+first.next)).data;assert.equal(first.items.length,50);assert.equal(second.items.length,6);assert.equal(second.next,null);assert.equal(new Set([...first.items,...second.items].map(row=>row.id)).size,56);
 const snapshot=(await call(env,'/export','root')).data;assert.equal(snapshot.tables.affection_history_hidden.length,1);
 env.DB.db.exec('DELETE FROM affection_history_hidden');
 assert.equal((await call(env,'/backup/restore','root','POST',snapshot,{Authorization:'Bearer restore-test'})).status,200);
 assert.equal(env.DB.db.prepare('SELECT COUNT(*) AS n FROM affection_history_hidden').get().n,1);
 }finally{env.DB.db.close();}
});

test('bookmarks are durable, idempotent and always scoped to the authenticated member',async()=>{
 const env=await fixture();try{
 const post=(await call(env,'/posts','one','POST',{category:'story',title:'Saved story',body:'content'})).data;
 const path='/bookmarks/post/'+post.id;
 assert.equal((await call(env,path,null,'PUT')).status,401);
 assert.equal((await call(env,path,'one','PUT',{member_id:'two'})).status,200);
 assert.equal((await call(env,path,'one','PUT')).status,200);
 assert.equal((await call(env,'/bookmarks','one')).data.items.length,1);
 assert.equal((await call(env,'/bookmarks?member_id=one','two')).data.items.length,0);
 assert.equal((await call(env,path,'two')).data.saved,false);
 await call(env,path,'two','DELETE');assert.equal((await call(env,path,'one')).data.saved,true);
 await call(env,path,'two','PUT');
 const mine=(await call(env,'/bookmarks','one')).data.items[0];assert.equal(mine.title,'Saved story');assert.ok(mine.created_at);assert.equal(mine.url,'/board/story/'+post.id);
 assert.equal((await env.DB.prepare('SELECT COUNT(*) n FROM bookmarks').first()).n,2);
 await call(env,'/posts/'+post.id,'one','DELETE');
 const gone=(await call(env,'/bookmarks','one')).data.items[0];assert.equal(gone.unavailable,true);assert.equal(gone.url,undefined);assert.ok(!JSON.stringify(gone).includes('Saved story'));assert.ok(!JSON.stringify(gone).includes('content'));
 assert.equal((await call(env,path,'one','PUT')).status,404);
 assert.equal((await call(env,path,'one','DELETE')).status,200);assert.equal((await call(env,'/bookmarks','one')).data.items.length,0);
 assert.equal((await call(env,'/bookmarks','two')).data.items.length,1);
 assert.equal((await call(env,'/bookmarks/post/missing','one','PUT')).status,404);
 assert.equal((await call(env,'/bookmarks/member/one','one','PUT')).status,404);
 assert.equal((await call(env,'/bookmarks?before=garbage')).status,400);
 }finally{env.DB.db.close();}
});

test('private scene bookmarks never grant access and redact content after revocation, including admin member mode',async()=>{
 const env=await fixture();try{
 const character=(await call(env,'/characters','two','POST',{name:'Invited character',faction:'mage'})).data;
 let scene=(await call(env,'/roleplay/scenes','one','POST',{title:'Hidden scene title',description:'Hidden description',visibility:'participants',join_policy:'invite',participant_ids:[character.id],admin_ids:['root']})).data;
 const message=(await call(env,'/roleplay/messages','one','POST',{request_id:crypto.randomUUID(),scene_id:scene.id,body:'Hidden message body'})).data;
 for(const type of ['scene','message'])assert.equal((await call(env,'/bookmarks/'+type+'/'+(type==='scene'?scene.id:message.id),'two','PUT')).status,200);
 assert.equal((await call(env,'/bookmarks/scene/'+scene.id,'root','PUT',undefined,{'X-Circle-Mode':'member'})).status,404);
 assert.equal((await call(env,'/bookmarks/scene/'+scene.id,'root','PUT',undefined,{'X-Circle-Mode':'admin'})).status,200);
 scene=(await call(env,'/roleplay/scenes','one','POST',{...scene,participant_ids:[],admin_ids:[]})).data;
 const result=(await call(env,'/bookmarks','two')).data;
 assert.equal(result.items.length,2);assert.ok(result.items.every(item=>item.unavailable&&!item.url));assert.ok(!JSON.stringify(result).includes('Hidden'));
 assert.equal((await call(env,'/roleplay/scenes/'+scene.id+'/history','two')).status,404);
 assert.equal((await call(env,'/bookmarks/message/'+message.id,'two','PUT')).status,404);
 for(const item of result.items)assert.equal((await call(env,'/bookmarks/'+item.target_type+'/'+item.target_id,'two','DELETE')).status,200);
 assert.equal((await call(env,'/bookmarks','two')).data.items.length,0);
 }finally{env.DB.db.close();}
});

test('activity deduplicates author tags, uses creation and join dates, hides deleted and private records, and filters pages',async()=>{
 const env=await fixture();try{
 const a=(await call(env,'/characters','one','POST',{name:'Activity A',faction:'mage'})).data;
 const b=(await call(env,'/characters','two','POST',{name:'Activity B',faction:'templar'})).data;
 const post=(await call(env,'/posts','one','POST',{category:'art',title:'One activity',character_id:a.id,character_ids:[a.id,b.id,a.id]})).data;
 await call(env,'/posts','one','POST',{...post,title:'Updated title'});
 let scene=(await call(env,'/roleplay/scenes','one','POST',{title:'Private activity',visibility:'participants',join_policy:'invite',participant_ids:[a.id]})).data;
 const message=(await call(env,'/roleplay/messages','one','POST',{request_id:crypto.randomUUID(),scene_id:scene.id,character_id:a.id,body:'Secret line'})).data;
 const api='/characters/'+a.id+'/activity';
 let data=(await call(env,api)).data;
 assert.equal(data.items.filter(item=>item.id==='post:'+post.id).length,1);assert.equal(data.items.find(item=>item.id==='post:'+post.id).created_at,post.created_at);
 const joined=data.items.find(item=>item.id==='scene:'+scene.id).created_at;
 scene=(await call(env,'/roleplay/scenes','one','POST',{...scene,title:'Revised private title'})).data;
 data=(await call(env,api)).data;assert.equal(data.items.find(item=>item.id==='scene:'+scene.id).created_at,joined);
 assert.ok(data.items.some(item=>item.url.includes('message='+message.id)));
 const outsider=(await call(env,api,'two')).data;assert.equal(outsider.items.length,1);assert.ok(!JSON.stringify(outsider).includes('Private'));assert.ok(!JSON.stringify(outsider).includes('Secret'));
 assert.equal((await call(env,api+'?type=art')).data.items.length,1);assert.equal((await call(env,api+'?type=story')).data.items.length,0);
 await call(env,'/posts/'+post.id,'one','DELETE');assert.equal((await call(env,api+'?type=art')).data.items.length,0);
 await call(env,'/roleplay/messages/'+message.id,'one','DELETE',undefined,{'X-Revision':String(message.revision)});assert.equal((await call(env,api+'?type=message')).data.items.length,0);
 const stamp='2026-01-01T00:00:00.000Z';
 for(let i=0;i<35;i++)await env.DB.prepare("INSERT INTO posts(id,owner_id,character_id,category,title,created_at,updated_at) VALUES(?,'one',?,'story',?,?,?)").bind('page-'+String(i).padStart(2,'0'),a.id,'Page '+i,stamp,stamp).run();
 const first=(await call(env,api+'?type=story')).data;assert.equal(first.items.length,30);assert.ok(first.next);
 const second=(await call(env,api+'?type=story&before='+encodeURIComponent(first.next))).data;assert.equal(second.items.length,5);assert.equal(second.next,null);assert.equal(new Set([...first.items,...second.items].map(item=>item.id)).size,35);
 assert.equal((await call(env,api+'?type=bad')).status,400);assert.equal((await call(env,'/characters/missing/activity')).status,404);
 }finally{env.DB.db.close();}
});

test('relationship activity distinguishes accepted proposals and approved changes, ignoring pending and timestamp-only edits',async()=>{
 const env=await fixture();try{
 const a=(await call(env,'/characters','one','POST',{name:'Relation A',faction:'mage'})).data,b=(await call(env,'/characters','two','POST',{name:'Relation B',faction:'mage'})).data;
 const api='/characters/'+a.id+'/activity?type=relationship';
 let relation=(await call(env,'/relationships','one','POST',{source_id:a.id,target_id:b.id,name:'Initial',kind:'friend'})).data;
 assert.equal((await call(env,api)).data.items.length,0);
 relation=(await call(env,'/relationships','two','POST',{...relation,status:'approved'})).data;
 let records=(await call(env,api)).data.items;assert.equal(records.length,1);assert.equal(records[0].label,'관계 제안 수락');
 relation=(await call(env,'/relationships','two','POST',{...relation})).data;
 assert.equal((await call(env,api)).data.items.length,1);
 relation=(await call(env,'/relationships','one','POST',{...relation,name:'Changed'})).data;
 assert.equal(relation.status,'pending');assert.equal((await call(env,api)).data.items.length,0);
 relation=(await call(env,'/relationships','two','POST',{...relation,status:'approved'})).data;
 records=(await call(env,api)).data.items;assert.equal(records.length,2);assert.ok(records.some(item=>item.label==='관계 변경 수락'&&item.title==='Changed'));
 // Equal timestamps still use record revisions when interpreting history.
 await env.DB.prepare("UPDATE history SET created_at='2026-01-01T00:00:00.000Z' WHERE table_name='relationships'").run();
 assert.equal((await call(env,api)).data.items.length,2);
 await call(env,'/relationships/'+relation.id,'one','DELETE');assert.equal((await call(env,api)).data.items.length,0);
 const c=(await call(env,'/characters','one','POST',{name:'Relation C',faction:'mage'})).data;
 await call(env,'/relationships','one','POST',{source_id:a.id,target_id:c.id,name:'Same owner',kind:'friend'});
 assert.equal((await call(env,api)).data.items[0].label,'관계 등록');
 }finally{env.DB.db.close();}
});

test('image notices validate on the server, remain attachment-specific and survive edits, retries and backup restore',async()=>{
 const env=await fixture();try{
 const bytes=new TextEncoder().encode('RIFF0000WEBPVP8 test');
 const upload=(await call(env,'/upload','one','POST',bytes,{'Content-Type':'image/webp'})).data;
 const post=(await call(env,'/posts','one','POST',{category:'story',title:'Warning story'})).data;
 let media=(await call(env,'/media','one','POST',{post_id:post.id,path:upload.path,warning:'spoiler',warning_text:'Plot ending'})).data;
 assert.equal(media.warning,'spoiler');
 assert.equal((await call(env,'/media','one','POST',{...media,warning:'unknown'})).status,400);
 assert.equal((await call(env,'/media','one','POST',{...media,warning_text:'x'.repeat(161)})).status,400);
 assert.equal((await call(env,'/media','two','POST',{...media,warning:'normal'})).status,403);
 media=(await call(env,'/media','one','POST',{id:media.id,revision:media.revision,caption:'Changed caption'})).data;assert.equal(media.warning,'spoiler');assert.equal(media.warning_text,'Plot ending');
 const path=(await call(env,'/roleplay/upload','one','POST',bytes,{'Content-Type':'image/webp'})).data.path;
 const send=body=>call(env,'/roleplay/messages','one','POST',{request_id:crypto.randomUUID(),body:'Attached',attachments:[path],...body});
 const first=(await send({attachment_warnings:{[path]:{warning:'sensitive',warning_text:'Blood'}}})).data;
 const second=(await send({})).data;assert.equal(second.attachment_warnings[path].warning,'normal');assert.equal(first.attachment_warnings[path].warning,'sensitive');
 const changed=(await call(env,'/roleplay/messages','one','POST',{id:first.id,revision:first.revision,body:'Edited'})).data;assert.equal(changed.attachment_warnings[path].warning_text,'Blood');
 assert.equal((await send({attachment_warnings:{[path]:{warning:'bad'}}})).status,400);
 assert.equal((await send({attachment_warnings:{'other/path':{warning:'spoiler'}}})).status,400);
 assert.equal((await send({attachment_warnings:{[path]:'spoiler'}})).status,400);
 assert.equal((await send({attachment_warnings:[]})).status,400);
 let scene=(await call(env,'/roleplay/scenes','one','POST',{title:'Warning scene',image_warning:'spoiler',image_warning_text:'Ending'})).data;
 assert.equal((await call(env,'/roleplay/scenes','one','POST',{...scene,image_warning:'bad'})).status,400);
 scene=(await call(env,'/roleplay/scenes','one','POST',{id:scene.id,revision:scene.revision,title:'Edited scene'})).data;assert.equal(scene.image_warning,'spoiler');
 await call(env,'/bookmarks/post/'+post.id,'one','PUT');await call(env,'/bookmarks/message/'+first.id,'one','PUT');
 const snapshot=(await call(env,'/backup/snapshot',null,'GET',undefined,{Authorization:'Bearer backup-test'})).data;
 assert.equal(snapshot.tables.bookmarks.length,2);assert.equal(snapshot.tables.media[0].warning,'spoiler');assert.equal(JSON.parse(snapshot.tables.rp_messages.find(m=>m.id===first.id).attachment_warnings)[path].warning,'sensitive');
 const restored=await fixture();try{
  for(const entry of env.MEDIA.objects)restored.MEDIA.objects.set(...entry);
  const result=await call(restored,'/backup/restore',null,'POST',snapshot,{Authorization:'Bearer restore-test'});assert.equal(result.status,200);
  assert.equal((await restored.DB.prepare('SELECT COUNT(*) n FROM bookmarks WHERE member_id=?').bind('one').first()).n,2);
  assert.equal((await restored.DB.prepare('SELECT warning FROM media WHERE id=?').bind(media.id).first()).warning,'spoiler');
 }finally{restored.DB.db.close();}
 await call(env,'/roleplay/messages/'+changed.id,'one','DELETE',undefined,{'X-Revision':String(changed.revision)});
 const deleted=(await call(env,'/roleplay/sync')).data.messages.find(m=>m.id===changed.id);assert.deepEqual(deleted.attachments,[]);assert.deepEqual(deleted.attachment_warnings,{});
 }finally{env.DB.db.close();}
});

test('pre-notice snapshots restore without losing old rows and normalize omitted settings to normal',async()=>{
 const env=await fixture();try{
 const bytes=new TextEncoder().encode('RIFF0000WEBPVP8 test');
 const path=(await call(env,'/upload','one','POST',bytes,{'Content-Type':'image/webp'})).data.path;
 await call(env,'/media','one','POST',{path,warning:'spoiler',warning_text:'Old setting'});
 await call(env,'/roleplay/scenes','one','POST',{title:'Legacy',image_warning:'sensitive'});
 await call(env,'/roleplay/messages','one','POST',{request_id:crypto.randomUUID(),body:'Legacy message'});
 const snapshot=(await call(env,'/backup/snapshot',null,'GET',undefined,{Authorization:'Bearer backup-test'})).data;
 delete snapshot.tables.bookmarks;
 for(const row of snapshot.tables.media){delete row.warning;delete row.warning_text;}
 for(const row of snapshot.tables.rp_scenes){delete row.image_warning;delete row.image_warning_text;}
 for(const row of snapshot.tables.rp_messages)delete row.attachment_warnings;
 assert.equal((await call(env,'/backup/restore',null,'POST',snapshot,{Authorization:'Bearer restore-test'})).status,200);
 assert.equal((await env.DB.prepare('SELECT warning FROM media').first()).warning,'normal');
 assert.equal((await env.DB.prepare('SELECT image_warning FROM rp_scenes').first()).image_warning,'normal');
 assert.equal((await env.DB.prepare('SELECT attachment_warnings FROM rp_messages').first()).attachment_warnings,'{}');
 }finally{env.DB.db.close();}
});

test('bookmark pagination is stable across equal dates, unavailable targets and filters without one query per saved entry',async()=>{
 const env=await fixture();try{
 for(let i=0;i<67;i++){
  const key='saved-'+String(i).padStart(3,'0'),type=i%2?'art':'story';
  await env.DB.prepare('INSERT INTO posts(id,owner_id,category,title,created_at,updated_at,deleted_at) VALUES(?,?,?,?,?,?,?)').bind(key,'one',type,'Title '+i,'2026-01-01','2026-01-01',i%3===0?'2026-02-01':null).run();
  await env.DB.prepare('INSERT INTO bookmarks(id,member_id,target_type,target_id,created_at) VALUES(?,?,?,?,?)').bind(key,'one','post',key,'2026-03-01').run();
 }
 let queryCount=0;const original=env.DB.prepare.bind(env.DB);env.DB.prepare=sql=>{queryCount++;return original(sql);};
 let path='/bookmarks',items=[],pages=0;
 do{const response=await call(env,path);assert.equal(response.status,200);items.push(...response.data.items);pages++;path=response.data.next?'/bookmarks?before='+encodeURIComponent(response.data.next):null;}while(path);
 assert.equal(pages,3);assert.equal(items.length,67);assert.equal(new Set(items.map(item=>item.id)).size,67);assert.ok(queryCount<30);assert.equal(items.filter(item=>item.unavailable).length,23);
 const filtered=(await call(env,'/bookmarks?type=art')).data;assert.equal(filtered.items.length,30);assert.ok(filtered.items.every(item=>item.type==='art'||item.unavailable));assert.ok(filtered.next);
 const second=(await call(env,'/bookmarks?type=art&before='+encodeURIComponent(filtered.next))).data;assert.equal(second.items.length,3);
 assert.equal((await call(env,'/bookmarks?type=message')).data.items.length,0);
 }finally{env.DB.db.close();}
});

test('server push test targets only the current member device and reports provider and encryption failures',async()=>{
 const env=await fixture(),originalFetch=globalThis.fetch;try{
 const server=pushKeypair(),device=pushKeypair();env.PUSH_VAPID_PUBLIC_KEY=server.publicKey;env.PUSH_VAPID_PRIVATE_KEY=server.privateKey;
 const endpoint='https://fcm.googleapis.com/fcm/send/private-device',subscription={endpoint,keys:{p256dh:device.publicKey,auth:randomBytes(16).toString('base64url')}};
 await call(env,'/push/subscribe','two','POST',{subscription,preferences:{new_post:false,new_comment:false,tag:false,own_comment:false}});
 await call(env,'/push/subscribe','two','POST',{subscription:{...subscription,endpoint:endpoint+'-other'}});
 const sent=[];globalThis.fetch=async(url,payload)=>{sent.push({url,payload});return new Response(null,{status:201});};
 assert.equal((await call(env,'/push/test',null,'POST',{endpoint})).status,401);
 assert.equal((await call(env,'/push/test','one','POST',{endpoint})).status,404);assert.equal(sent.length,0);
 const accepted=await call(env,'/push/test','two','POST',{endpoint});assert.equal(accepted.status,200);assert.equal(accepted.data.accepted,true);assert.equal(sent.length,1);assert.equal(sent[0].url,endpoint);assert.equal(sent[0].payload.headers['content-encoding'],'aes128gcm');
 assert.equal(env.DB.db.prepare('SELECT COUNT(*) AS n FROM notifications').get().n,0);
 globalThis.fetch=async()=>new Response(null,{status:403});const rejected=await call(env,'/push/test','two','POST',{endpoint});assert.equal(rejected.status,502);assert.match(JSON.stringify(rejected.data),/HTTP_403/);assert.ok(!JSON.stringify(rejected.data).includes(endpoint));
 env.PUSH_VAPID_PRIVATE_KEY='invalid';const invalid=await call(env,'/push/test','two','POST',{endpoint});assert.equal(invalid.status,502);assert.match(JSON.stringify(invalid.data),/ENCRYPT_FAILED/);env.PUSH_VAPID_PRIVATE_KEY=server.privateKey;
 globalThis.fetch=async()=>new Response(null,{status:410});assert.equal((await call(env,'/push/test','two','POST',{endpoint})).status,410);assert.equal((await call(env,'/push/state','two','POST',{endpoint})).data.subscribed,false);
 assert.equal((await call(env,'/push/state','two','POST',{endpoint:endpoint+'-other'})).data.subscribed,true);
 }finally{globalThis.fetch=originalFetch;env.DB.db.close();}
});

test('relationship custom colors validate, persist, require consent on edit and survive backups',async()=>{
 const env=await fixture();try{
 const a=(await call(env,'/characters','one','POST',{name:'A',faction:'mage'})).data,b=(await call(env,'/characters','two','POST',{name:'B',faction:'mage'})).data;
 let r=(await call(env,'/relationships','one','POST',{source_id:a.id,target_id:b.id,name:'연구',kind:'연구 동료',color:'#c45b8a'})).data;assert.equal(r.color,'#c45b8a');
 r=(await call(env,'/relationships','two','POST',{...r,status:'approved'})).data;assert.equal(r.status,'approved');
 r=(await call(env,'/relationships','one','POST',{...r,color:'#bd444d'})).data;assert.equal(r.status,'pending');assert.equal(r.color,'#bd444d');
 assert.equal((await call(env,'/relationships','root','POST',{...r,color:'url(evil)'})).status,400);
 assert.equal((await call(env,'/relationships','one','POST',{...r,color:'#000000'})).status,400);
 const snapshot=(await call(env,'/export','root')).data;assert.equal(snapshot.tables.relationships[0].color,'#bd444d');
 assert.equal((await call(env,'/backup/restore','root','POST',snapshot,{Authorization:'Bearer restore-test'})).status,200);assert.equal(env.DB.db.prepare('SELECT color FROM relationships WHERE id=?').get(r.id).color,'#bd444d');
 delete snapshot.tables.relationships[0].color;
 assert.equal((await call(env,'/backup/restore',null,'POST',snapshot,{Authorization:'Bearer restore-test'})).status,200);assert.equal(env.DB.db.prepare('SELECT color FROM relationships WHERE id=?').get(r.id).color,null);
 }finally{env.DB.db.close();}
});


test('comment preview API requires an active session, validates URLs and honors member limits',async()=>{
 const env=await fixture();try{
  const path='/link-preview?url='+encodeURIComponent('https://example.com/story');
  assert.equal((await call(env,path,null)).status,401);
  const result=await call(env,path);assert.equal(result.status,200);assert.equal(result.data.site,'example.com');assert.equal(result.data.image,null);
  assert.equal((await call(env,'/link-preview?url=http://127.0.0.1')).status,400);
  await env.DB.prepare('UPDATE members SET active=0 WHERE id=?').bind('two').run();assert.equal((await call(env,path,'two')).status,401);
  env.WRITE_RATE_LIMITER={async limit(){return {success:false};}};assert.equal((await call(env,path)).status,429);
  assert.equal((await call(env,'/data')).status,200);
 }finally{env.DB.db.close();}
});
