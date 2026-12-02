// Include every live reply, but never profile comments or deleted records.
export function postCommentCounts(comments=[]){
 const counts=new Map();
 for(const comment of comments)if(comment.post_id&&!comment.deleted_at)counts.set(comment.post_id,(counts.get(comment.post_id)||0)+1);
 return counts;
}
