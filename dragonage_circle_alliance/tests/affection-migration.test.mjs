import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFile} from 'node:fs/promises';
test('signed affection migration preserves existing records, revisions and constraints',async()=>{
 const db=new DatabaseSync(':memory:');try{
 db.exec(await readFile(new URL('../migrations/0001_circle.sql',import.meta.url),'utf8'));
 db.exec("INSERT INTO members(id,email,nickname,created_at,updated_at) VALUES('m','m@test','m','now','now'); INSERT INTO characters(id,owner_id,name,faction,created_at,updated_at) VALUES('a','m','A','mage','now','now'),('b','m','B','mage','now','now'); INSERT INTO affection VALUES('score','a','b',75,'note','created','updated',NULL,7);");
 const before=db.prepare('SELECT * FROM affection').get();
 db.exec(await readFile(new URL('../migrations/0008_signed_affection.sql',import.meta.url),'utf8'));
 assert.deepEqual(db.prepare('SELECT * FROM affection').get(),before);
 for(const value of [-100,-5,0,5,100]){db.prepare('UPDATE affection SET value=?').run(value);assert.equal(db.prepare('SELECT value FROM affection').get().value,value);}
 for(const value of [-105,105,-3])assert.throws(()=>db.prepare('UPDATE affection SET value=?').run(value),/CHECK/);
 assert.throws(()=>db.exec("UPDATE affection SET target_id='missing'"),/FOREIGN KEY/);
 assert.throws(()=>db.exec("UPDATE affection SET target_id='a'"),/CHECK/);
 assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
 }finally{db.close();}
});
