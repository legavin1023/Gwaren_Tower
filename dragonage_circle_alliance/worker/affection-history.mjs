import {fail} from './policy.mjs';
import {publishRealtime,requestClient} from './realtime.mjs';
const json=data=>new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
export async function affectionHistoryRoute(req,env,me,ctx){
 const url=new URL(req.url),parts=url.pathname.replace(/^\/api/,'').split('/').filter(Boolean),affectionId=parts[1],entryId=parts[3];
 const record=await env.DB.prepare('SELECT a.*,c.owner_id FROM affection a JOIN characters c ON c.id=a.source_id JOIN characters t ON t.id=a.target_id WHERE a.id=? AND a.deleted_at IS NULL AND c.deleted_at IS NULL AND t.deleted_at IS NULL').bind(affectionId).first();
 if(!record)fail('호감도 기록을 찾을 수 없습니다.',404);
 if(req.method==='GET'&&!entryId){
  const before=url.searchParams.get('before');let cursor=null;
  if(before){cursor=await env.DB.prepare("SELECT id,created_at FROM history WHERE id=? AND table_name='affection' AND record_id=?").bind(before,affectionId).first();if(!cursor)fail('기록 위치를 찾을 수 없습니다.',400);}
  const rows=(await env.DB.prepare("SELECT h.id,h.created_at,h.before_json,h.after_json FROM history h LEFT JOIN affection_history_hidden d ON d.id=h.id WHERE h.table_name='affection' AND h.record_id=? AND d.id IS NULL"+(cursor?' AND (h.created_at<? OR (h.created_at=? AND h.id<?))':'')+" ORDER BY h.created_at DESC,h.id DESC LIMIT 51").bind(affectionId,...(cursor?[cursor.created_at,cursor.created_at,cursor.id]:[])).all()).results;
  return json({items:rows.slice(0,50).map(h=>{const after=JSON.parse(h.after_json),before=h.before_json?JSON.parse(h.before_json):null;return {id:h.id,value:after.value,note:after.note||'',previous_value:before?.value??null,previous_note:before?.note??null,created_at:h.created_at};}),next:rows.length>50?rows[49].id:null});
 }
 if(req.method==='DELETE'&&entryId){
  if(record.owner_id!==me.id)fail('본인 캐릭터가 보낸 호감도의 기록만 삭제할 수 있습니다.',403);
  const h=await env.DB.prepare("SELECT id FROM history WHERE id=? AND table_name='affection' AND record_id=?").bind(entryId,affectionId).first();if(!h)fail('변경 기록을 찾을 수 없습니다.',404);
  await env.DB.prepare('INSERT OR IGNORE INTO affection_history_hidden(id,member_id,created_at) VALUES(?,?,?)').bind(h.id,me.id,new Date().toISOString()).run();
  await publishRealtime(env,{data:true,actorMember:me.id,actorClient:requestClient(req)},ctx);
  return json({ok:true});
 }
 fail('변경 기록 경로를 찾을 수 없습니다.',404);
}
