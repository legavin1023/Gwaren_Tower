import test from 'node:test';import assert from 'node:assert/strict';import {threadComments} from '../src/domain.mjs';
test('nested comments stay next to their parent without hiding descendants, siblings or orphaned replies',()=>{
 const comments=[{id:'root'},{id:'other'},{id:'reply',parent_id:'root'},{id:'sibling',parent_id:'root'},{id:'nested',parent_id:'reply'},{id:'deep',parent_id:'nested'},{id:'orphan',parent_id:'deleted'},{id:'orphan-child',parent_id:'orphan'}],before=JSON.stringify(comments);
 const rows=threadComments(comments);assert.deepEqual(rows.map(row=>row.id),['root','reply','nested','deep','sibling','other','orphan','orphan-child']);assert.deepEqual(rows.slice(0,5).map(row=>row.thread_depth),[0,1,2,3,1]);assert.equal(JSON.stringify(comments),before);
});
test('very deep and malformed legacy threads terminate and never duplicate or lose comments',()=>{
 const comments=Array.from({length:5000},(_,i)=>({id:String(i),parent_id:i?String(i-1):null}));assert.equal(threadComments(comments).at(-1).thread_depth,4999);
 const cycle=threadComments([{id:'a',parent_id:'b'},{id:'b',parent_id:'a'},{id:'self',parent_id:'self'}]);assert.equal(cycle.length,3);assert.equal(new Set(cycle.map(row=>row.id)).size,3);
});
