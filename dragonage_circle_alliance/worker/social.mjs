import {roleplayPlainText} from '../src/roleplay-domain.mjs';
import {fail} from './policy.mjs';
import {canReadScene} from './roleplay.mjs';
import {publishRealtime,requestClient} from './realtime.mjs';
const json=data=>new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
const parse=(value,fallback=[])=>typeof value==='string'?JSON.parse(value):value??fallback;
const sceneRow=row=>({...row,participant_ids:parse(row.participant_ids),member_ids:parse(row.member_ids),admin_ids:parse(row.admin_ids)});
const rows=async(env,sql,...args)=>(await env.DB.prepare(sql).bind(...args).all()).results;
const typeNames={art:'로그',story:'썰',message:'역극 글',scene:'역극 참여',relationship:'관계'};
function pagination(url){
 const filter=url.searchParams.get('type')||'';
 if(filter&&!['post','art','story','message','scene','relationship'].includes(filter))fail('종류를 확인하세요.');
 let cursor=null;const before=url.searchParams.get('before');
 if(before){try{cursor=JSON.parse(before);}catch{fail('기록 위치를 확인하세요.');}if(!Array.isArray(cursor)||cursor.length!==2||cursor.some(x=>typeof x!=='string'))fail('기록 위치를 확인하세요.');}
 return {filter,cursor};
}
function page(items,url){
 const {filter,cursor}=pagination(url);
 const desc=(a,b)=>a===b?0:a>b?-1:1;
 const sorted=items.filter(item=>(!filter||item.type===filter||(filter==='post'&&['art','story'].includes(item.type)))&&(!cursor||item.created_at<cursor[0]||(item.created_at===cursor[0]&&item.id<cursor[1]))).sort((a,b)=>desc(a.created_at,b.created_at)||desc(a.id,b.id));
 const result=sorted.slice(0,30);return {items:result,next:sorted.length>30?JSON.stringify([result.at(-1).created_at,result.at(-1).id]):null};
}
function resolvedTarget(me,type,row,scene,characters){
 if(!row||row.deleted_at)return null;
 if(type==='post')return ['art','story'].includes(row.category)?{title:row.title,url:'/board/'+row.category+'/'+row.id,type:row.category}:null;
 if((type==='scene'||row.scene_id)&&(!scene||!canReadScene(me,sceneRow(scene),characters)))return null;
 return {type,title:type==='scene'?row.title:(roleplayPlainText(row.body,characters,120)||'이미지 역극'),url:type==='scene'?'/roleplay/scene/'+row.id:row.scene_id?'/roleplay/scene/'+row.scene_id+'?message='+row.id:'/roleplay/thread/'+row.thread_id+'?message='+row.id};
}
async function bookmarkPage(env,me,characters,url){
 const {filter,cursor}=pagination(url),args=[me.id];
 let where='b.member_id=?';
 if(filter){if(['art','story'].includes(filter)){where+=" AND b.target_type='post' AND p.category=?";args.push(filter);}else{where+=' AND b.target_type=?';args.push(filter);}}
 if(cursor){where+=' AND (b.created_at<? OR (b.created_at=? AND b.id<?))';args.push(cursor[0],cursor[0],cursor[1]);}
 const bookmarks=await rows(env,"SELECT b.* FROM bookmarks b LEFT JOIN posts p ON b.target_type='post' AND p.id=b.target_id WHERE "+where+' ORDER BY b.created_at DESC,b.id DESC LIMIT 31',...args);
 const batch=bookmarks.slice(0,30),ids=batch.map(b=>b.target_id),slots=ids.map(()=>'?').join(',');
 if(!ids.length)return {items:[],next:null};
 const records=await env.DB.batch(['posts','rp_messages'].map(table=>env.DB.prepare('SELECT * FROM '+table+' WHERE id IN ('+slots+')').bind(...ids)));
 const posts=new Map(records[0].results.map(r=>[r.id,r])),messages=new Map(records[1].results.map(r=>[r.id,r]));
 const sceneIds=[...new Set([...ids,...records[1].results.map(m=>m.scene_id)].filter(Boolean))];
 const scenes=new Map((await rows(env,'SELECT * FROM rp_scenes WHERE id IN ('+sceneIds.map(()=>'?').join(',')+')',...sceneIds)).map(r=>[r.id,r]));
 const items=batch.map(b=>{
  const row=b.target_type==='post'?posts.get(b.target_id):b.target_type==='message'?messages.get(b.target_id):scenes.get(b.target_id);
  const target=resolvedTarget(me,b.target_type,row,b.target_type==='scene'?row:scenes.get(row?.scene_id),characters);
  return {id:b.id,target_type:b.target_type,target_id:b.target_id,created_at:b.created_at,type:target?.type||b.target_type,...(target||{unavailable:true,title:'삭제되었거나 열람할 수 없는 콘텐츠'})};
 });
 return {items,next:bookmarks.length>30?JSON.stringify([batch.at(-1).created_at,batch.at(-1).id]):null};
}
export async function resolveBookmark(env,me,type,id,characters){
 const table={post:'posts',scene:'rp_scenes',message:'rp_messages'}[type];if(!table)fail('북마크 종류를 확인하세요.');
 const row=await env.DB.prepare('SELECT * FROM '+table+' WHERE id=?').bind(id).first();if(!row||row.deleted_at)return null;
 const scene=type==='scene'?row:row.scene_id?await env.DB.prepare('SELECT * FROM rp_scenes WHERE id=?').bind(row.scene_id).first():null;
 return resolvedTarget(me,type,row,scene,characters);
}

function relationshipEvents(histories,current,characterId){
 const events=[],approved=new Map();
 for(const h of histories){
  const after=parse(h.after_json,{}),before=h.before_json?parse(h.before_json,{}):null;
  if(after.status!=='approved'||after.deleted_at)continue;
  const previous=approved.get(h.record_id);approved.set(h.record_id,after);
  const changed=!previous||['name','kind','description','directed'].some(key=>(key==='directed'?!!previous[key]!==!!after[key]:previous[key]!==after[key]));
  if(!changed||h.action==='restore'||!current.has(h.record_id)||![after.source_id,after.target_id].includes(characterId))continue;
  const action=previous?'관계 변경 수락':before?.status==='pending'?'관계 제안 수락':'관계 등록';
  events.push({id:'relationship:'+h.id,type:'relationship',label:action,title:after.name,created_at:h.created_at,character_ids:[after.source_id,after.target_id],url:'/relationships/'+h.record_id});
 }
 return events;
}
export async function socialRoute(req,env,me,ctx){
 const url=new URL(req.url),path=url.pathname.replace(/^\/api/,'');
 const characters=await rows(env,'SELECT id,owner_id,name,deleted_at FROM characters');
 if(path.startsWith('/bookmarks')){
  const match=path.match(/^\/bookmarks(?:\/(post|message|scene)\/([^/]+))?$/);if(!match)fail('북마크 경로를 확인하세요.',404);
  const [,type,targetId]=match;
  if(req.method==='GET'&&!type){
   return json(await bookmarkPage(env,me,characters,url));
  }
  if(!type)fail('북마크 대상을 확인하세요.',405);
  if(req.method==='GET'){const b=await env.DB.prepare('SELECT id FROM bookmarks WHERE member_id=? AND target_type=? AND target_id=?').bind(me.id,type,targetId).first();return json({saved:!!b});}
  if(req.method==='PUT'){
   if(!await resolveBookmark(env,me,type,targetId,characters))fail('콘텐츠를 찾을 수 없거나 열람 권한이 없습니다.',404);
   await env.DB.prepare('INSERT OR IGNORE INTO bookmarks(id,member_id,target_type,target_id,created_at) VALUES(?,?,?,?,?)').bind(crypto.randomUUID(),me.id,type,targetId,new Date().toISOString()).run();
  }else if(req.method==='DELETE')await env.DB.prepare('DELETE FROM bookmarks WHERE member_id=? AND target_type=? AND target_id=?').bind(me.id,type,targetId).run();
  else fail('지원하지 않는 요청입니다.',405);
  await publishRealtime(env,{data:true,actorMember:me.id,actorClient:requestClient(req)},ctx);return json({saved:req.method==='PUT'});
 }
 if(req.method!=='GET')fail('지원하지 않는 요청입니다.',405);
 const characterId=path.split('/')[2];if(!characters.some(c=>c.id===characterId&&!c.deleted_at))fail('캐릭터를 찾을 수 없습니다.',404);
 const posts=await rows(env,"SELECT * FROM posts WHERE deleted_at IS NULL AND category IN ('art','story') AND (character_id=? OR EXISTS(SELECT 1 FROM json_each(character_ids) WHERE value=?))",characterId,characterId);
 const scenes=(await rows(env,"SELECT s.* FROM rp_scenes s WHERE s.deleted_at IS NULL AND (EXISTS(SELECT 1 FROM json_each(s.participant_ids) WHERE value=?) OR EXISTS(SELECT 1 FROM rp_messages m WHERE m.scene_id=s.id AND m.character_id=? AND m.deleted_at IS NULL))",characterId,characterId)).map(sceneRow).filter(scene=>canReadScene(me,scene,characters));
 const visible=new Map(scenes.map(scene=>[scene.id,scene]));
 const messages=(await rows(env,`SELECT m.*,
 (SELECT json_group_array(DISTINCT peer.character_id) FROM rp_messages peer WHERE peer.deleted_at IS NULL AND peer.character_id IS NOT NULL AND (CASE WHEN m.scene_id IS NOT NULL THEN peer.scene_id=m.scene_id ELSE peer.thread_id=m.thread_id END)) AS peer_ids
 FROM rp_messages m WHERE m.deleted_at IS NULL AND m.character_id=?`,characterId)).filter(m=>!m.scene_id||visible.has(m.scene_id));
 const items=posts.map(p=>({id:'post:'+p.id,type:p.category,label:typeNames[p.category],title:p.title,created_at:p.created_at,character_ids:[...new Set([p.character_id,...parse(p.character_ids)].filter(Boolean))],url:'/board/'+p.category+'/'+p.id}));
 const sceneHistories=await rows(env,"SELECT h.* FROM history h JOIN rp_scenes s ON s.id=h.record_id WHERE h.table_name='rp_scenes' AND s.deleted_at IS NULL AND EXISTS(SELECT 1 FROM json_each(s.participant_ids) WHERE value=?) ORDER BY h.created_at,h.id",characterId);
 for(const scene of scenes)if(scene.participant_ids.includes(characterId)){
  // Participation dates come from the first actual join/invitation, never updated_at.
  const histories=sceneHistories.filter(h=>h.record_id===scene.id);
  const joined=histories.find(h=>parse(parse(h.after_json,{}).participant_ids).includes(characterId));
  items.push({id:'scene:'+scene.id,type:'scene',label:typeNames.scene,title:scene.title,created_at:joined?.created_at||scene.created_at,character_ids:scene.participant_ids,url:'/roleplay/scene/'+scene.id});
 }
 for(const m of messages.filter(m=>m.character_id===characterId)){
  const peers=parse(m.peer_ids);
  items.push({id:'message:'+m.id,type:'message',label:typeNames.message,title:visible.get(m.scene_id)?.title||roleplayPlainText(m.body,characters,120)||'이미지 역극',created_at:m.created_at,character_ids:[...new Set(peers)],url:m.scene_id?'/roleplay/scene/'+m.scene_id+'?message='+m.id:'/roleplay/thread/'+m.thread_id+'?message='+m.id});
 }
 const relationships=await rows(env,"SELECT r.id FROM relationships r JOIN characters s ON s.id=r.source_id JOIN characters t ON t.id=r.target_id WHERE r.deleted_at IS NULL AND r.status='approved' AND s.deleted_at IS NULL AND t.deleted_at IS NULL AND (r.source_id=? OR r.target_id=?)",characterId,characterId);
 const histories=await rows(env,"SELECT h.* FROM history h JOIN relationships r ON r.id=h.record_id WHERE h.table_name='relationships' AND (r.source_id=? OR r.target_id=?) ORDER BY h.created_at,CAST(json_extract(h.after_json,'$.revision') AS INTEGER),h.id",characterId,characterId);
 items.push(...relationshipEvents(histories,new Set(relationships.map(r=>r.id)),characterId));
 // Legacy approved records without audit history retain their original registration date.
 for(const r of await rows(env,"SELECT * FROM relationships WHERE status='approved' AND deleted_at IS NULL AND (source_id=? OR target_id=?)",characterId,characterId))if(relationships.some(x=>x.id===r.id)&&!histories.some(h=>h.record_id===r.id))items.push({id:'relationship:'+r.id,type:'relationship',label:'관계 등록',title:r.name,created_at:r.created_at,character_ids:[r.source_id,r.target_id],url:'/relationships/'+r.id});
 return json(page(items,url));
}
