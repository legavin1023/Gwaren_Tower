import test from 'node:test';import assert from 'node:assert/strict';
import {postCommentCounts} from '../src/post-comment-counts.mjs';
test('board counts include nested replies and exclude deleted and profile comments',()=>{
 const rows=[{post_id:'log'},{post_id:'log',parent_id:'first'},{post_id:'story'},{post_id:'log',deleted_at:'deleted'},{target_id:'character'}];
 assert.deepEqual([...postCommentCounts(rows)],[['log',2],['story',1]]);assert.equal(postCommentCounts().size,0);assert.equal(postCommentCounts(rows).get('empty')||0,0);
});
