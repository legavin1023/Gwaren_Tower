import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';

test('activity migration preserves legacy content, revisions and image bytes with normal defaults and database deduplication',async()=>{
 const db=new DatabaseSync(':memory:');
 try{
  const directory=new URL('../migrations/',import.meta.url);
  for(const name of (await readdir(directory)).filter(name=>name.endsWith('.sql')&&!name.startsWith('0010')).sort())db.exec(await readFile(new URL(name,directory),'utf8'));
  db.exec(`INSERT INTO members(id,email,nickname,created_at,updated_at) VALUES('member','a@test','Member','original','original');
   INSERT INTO posts(id,owner_id,category,title,body,created_at,updated_at,revision) VALUES('post','member','art','Legacy post','Legacy body','original','edited',7);
   INSERT INTO media(id,owner_id,post_id,path,bytes,mime,created_at,updated_at,revision) VALUES('image','member','post','legacy.gif',55,'image/gif','original','edited',3);
   INSERT INTO rp_scenes(id,owner_id,title,image_path,created_at,updated_at,revision) VALUES('scene','member','Legacy scene','cover.gif','original','edited',5);
   INSERT INTO rp_messages(id,owner_id,thread_id,author_name,body,attachments,request_id,created_at,updated_at,revision) VALUES('message','member','message','Author','Legacy message','["legacy.gif"]','legacy-request','original','edited',4);`);
  const before=Object.fromEntries(['posts','media','rp_scenes','rp_messages'].map(table=>[table,db.prepare('SELECT * FROM '+table).get()]));
  db.exec(await readFile(new URL('0010_activity_bookmarks_image_warnings.sql',directory),'utf8'));
  for(const table of Object.keys(before)){const row=db.prepare('SELECT * FROM '+table).get();for(const [key,value]of Object.entries(before[table]))assert.equal(row[key],value,table+'.'+key);}
  assert.equal(db.prepare('SELECT warning FROM media').get().warning,'normal');
  assert.equal(db.prepare('SELECT attachment_warnings FROM rp_messages').get().attachment_warnings,'{}');
  assert.equal(db.prepare('SELECT image_warning FROM rp_scenes').get().image_warning,'normal');
  db.exec("INSERT INTO bookmarks(id,member_id,target_type,target_id,created_at) VALUES('b','member','post','post','saved')");
  assert.throws(()=>db.exec("INSERT INTO bookmarks(id,member_id,target_type,target_id,created_at) VALUES('duplicate','member','post','post','new')"),/UNIQUE/);
  assert.throws(()=>db.exec("UPDATE media SET warning='invalid'"),/CHECK/);
  assert.throws(()=>db.exec("INSERT INTO bookmarks(id,member_id,target_type,target_id,created_at) VALUES('foreign','missing','scene','scene','saved')"),/FOREIGN KEY/);
 }finally{db.close();}
});
