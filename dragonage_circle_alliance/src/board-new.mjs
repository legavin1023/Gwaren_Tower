import {ref,watch,onMounted,onBeforeUnmount,unref} from 'vue';
const categories=['art','story','notice'];
export const boardSeenKey=id=>'circle-board-seen:'+encodeURIComponent(id);
function point(rows){let at=0,ids=[];for(const row of rows){const time=Date.parse(row.created_at);if(!Number.isFinite(time))continue;if(time>at){at=time;ids=[row.id];}else if(time===at)ids.push(row.id);}return {at,ids};}
export function createBoardReadTracker(storage){
 const cache=new Map();
 function read(id){if(cache.has(id))return cache.get(id);let state={};try{const raw=JSON.parse((storage||globalThis.localStorage).getItem(boardSeenKey(id))||'{}');for(const category of categories){const value=raw?.[category];if(value&&Number.isFinite(value.at)&&Array.isArray(value.ids)&&value.ids.every(id=>typeof id==='string'))state[category]=value;}}catch{}cache.set(id,state);return state;}
 function persist(id,state){try{(storage||globalThis.localStorage).setItem(boardSeenKey(id),JSON.stringify(state));}catch{}}
 return {reload(){cache.clear();},update(id,posts,activeCategory=''){
  if(!id)return {};const state=read(id),badges={};let changed=false;
  for(const category of categories){const rows=posts.filter(row=>row.category===category&&!row.deleted_at);if(!state[category]||activeCategory===category){state[category]=point(rows);changed=true;}
   const seen=state[category];badges[category]=rows.some(row=>row.owner_id!==id&&(Date.parse(row.created_at)>seen.at||(Date.parse(row.created_at)===seen.at&&!seen.ids.includes(row.id))));
  }
  if(changed)persist(id,state);return badges;
 }};
}
export function useBoardNewBadges({posts,memberId,path,ready}){
 const badges=ref({}),tracker=createBoardReadTracker();
 function sync(){const id=unref(memberId);if(!id||!unref(ready)){badges.value={};return;}const match=String(unref(path)).match(/^\/board\/(art|story|notice)\/?$/);badges.value=tracker.update(id,unref(posts),document.visibilityState!=='hidden'&&match?match[1]:'');}
 function storageChanged(event){if(event.key===boardSeenKey(unref(memberId))||event.key===null){tracker.reload();sync();}}
 watch([posts,memberId,path,ready],sync,{immediate:true});
 onMounted(()=>{window.addEventListener('storage',storageChanged);document.addEventListener('visibilitychange',sync);});
 onBeforeUnmount(()=>{window.removeEventListener('storage',storageChanged);document.removeEventListener('visibilitychange',sync);});
 return badges;
}
