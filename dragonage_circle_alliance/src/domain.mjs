import {relationshipColor} from './relationship-theme.mjs';
import {affiliationType} from './affiliation.mjs';
import {themeColor} from './character-theme.mjs';
export function graphElements(characters, relationships, faction='', type='') {
 const visible=characters.filter(c=>!c.deleted_at && (!faction || affiliationType(c)===faction));
 const ids=new Set(visible.map(c=>c.id));
 return [
 ...visible.map(c=>({data:{id:c.id,label:c.name,faction:affiliationType(c),image:c.image||'',themeColor:themeColor(c)}})),
 ...relationships.filter(r=>!r.deleted_at && r.status==='approved' && ids.has(r.source_id) && ids.has(r.target_id) && (!type || r.kind===type)).map(r=>({data:{id:'r-'+r.id,source:r.source_id,target:r.target_id,label:r.name,directed:r.directed,description:r.description,relationshipColor:relationshipColor(r)}}))
 ];
}
export function mentionParts(text,characters) {
 const byId=new Map(characters.map(c=>[c.id,c]));
 return String(text||'').split(/(@\[[^\]]+\]\([0-9a-f-]{36}\))/gi).filter(Boolean).map(part=>{
 const match=part.match(/^@\[([^\]]+)\]\(([0-9a-f-]{36})\)$/i);
 return match ? (byId.has(match[2]) ? {text:byId.get(match[2]).name,id:match[2]} : {text:'@'+match[1]}) : {text:part};
 });
}

// Explicit character authors keep their identity. Owner comments use the owner's current representative.
export function commentCharacter(comment, characters, members) {
 const owner=members.find(member=>member.id===comment.owner_id);
 const characterId=comment.character_id || owner?.representative_character_id;
 return characters.find(character=>character.id===characterId && !character.deleted_at && character.owner_id===comment.owner_id) || null;
}

// Parent-first traversal, without a recursion limit. Orphans and malformed legacy
// cycles remain visible once each; input records are never modified.
export function threadComments(comments) {
 const ids=new Set(comments.map(row=>row.id)),children=new Map(),roots=[];
 for(const row of comments){if(!row.parent_id||!ids.has(row.parent_id)){roots.push(row);continue;}const siblings=children.get(row.parent_id)||[];siblings.push(row);children.set(row.parent_id,siblings);}
 const seen=new Set(),result=[];
 function walk(start){const stack=start.map(row=>({row,depth:0})).reverse();while(stack.length){const {row,depth}=stack.pop();if(seen.has(row.id))continue;seen.add(row.id);result.push({...row,thread_depth:depth});const replies=children.get(row.id)||[];for(let i=replies.length-1;i>=0;i--)stack.push({row:replies[i],depth:depth+1});}}
 walk(roots);for(const row of comments)if(!seen.has(row.id))walk([row]);return result;
}
