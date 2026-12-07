import test from 'node:test';import assert from 'node:assert/strict';
import {createBoardReadTracker} from '../src/board-new.mjs';
const post=(id,category='story',created_at='2026-12-07T00:00:00Z',owner_id='other')=>({id,category,created_at,owner_id});
test('board NEW follows new posts, persists per member and clears only the visited board',()=>{
 const map=new Map(),storage={getItem:key=>map.get(key)||null,setItem:(key,value)=>map.set(key,value)},tracker=createBoardReadTracker(storage),old=[post('old')];
 assert.deepEqual(tracker.update('me',old),{art:false,story:false,notice:false});
 let rows=[...old,post('new','story','2026-12-07T01:00:00Z'),post('art','art','2026-12-07T02:00:00Z')];
 assert.equal(tracker.update('me',rows).story,true);assert.equal(tracker.update('me',rows).art,true);
 assert.equal(tracker.update('me',rows,'story').story,false);assert.equal(tracker.update('me',rows).art,true);
 const resumed=createBoardReadTracker(storage);assert.equal(resumed.update('me',rows).art,true);assert.equal(resumed.update('me',rows).story,false);
 assert.equal(resumed.update('other-account',rows).art,false);assert.equal(resumed.update('me',rows).art,true);
 resumed.update('me',rows,'art');assert.equal(tracker.update('me',rows).art,true);tracker.reload();assert.equal(tracker.update('me',rows).art,false);
 rows=rows.map(row=>row.id==='new'?{...row,updated_at:'2099-01-01'}:row);assert.equal(tracker.update('me',rows).story,false);
});
test('board NEW handles equal timestamps, deleted posts, self posts, invalid dates and blocked storage',()=>{
 const tracker=createBoardReadTracker({getItem(){throw Error('blocked');},setItem(){throw Error('blocked');}}),old=[post('a')];tracker.update('me',old);
 assert.equal(tracker.update('me',[...old,post('b')]).story,true);
 assert.equal(tracker.update('me',[...old,{...post('deleted'),deleted_at:'now'},post('mine','story','2026-12-08','me'),post('bad','story','invalid')]).story,false);
 assert.equal(tracker.update('me',[...old,post('b')],'story').story,false);assert.equal(tracker.update('me',[...old,post('b')]).story,false);assert.deepEqual(tracker.update(null,old),{});
});
