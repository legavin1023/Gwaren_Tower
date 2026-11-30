<template>
  <section :aria-label="compact ? '이 캐릭터를 향한 호감도' : '전체 호감도 기록'" :class="{'affection-list-compact':compact}">
    <p v-if="!compact" class="affection-intro">캐릭터가 누구에게 어떤 감정을 느끼는지 한곳에서 확인합니다. A → B와 B → A는 별개의 기록입니다.</p>
    <div v-if="!compact" class="card affection-filters">
      <label>기록 범위<select v-model="scope" class="form-input" aria-label="호감도 기록 범위"><option value="all">전체 기록</option><option value="sent">내 캐릭터가 보낸 호감도</option><option value="received">내 캐릭터가 받은 호감도</option></select></label>
      <label>보내는 캐릭터<select v-model="sourceId" class="form-input" aria-label="보내는 캐릭터 필터"><option value="">전체 캐릭터</option><option v-for="c in liveCharacters" :key="c.id" :value="c.id">{{ c.name }}</option></select></label>
      <label>받는 캐릭터<select v-model="targetId" class="form-input" aria-label="받는 캐릭터 필터"><option value="">전체 캐릭터</option><option v-for="c in liveCharacters" :key="c.id" :value="c.id">{{ c.name }}</option></select></label>
      <label>정렬<select v-model="sort" class="form-input" aria-label="호감도 정렬"><option value="high">높은 점수순</option><option value="low">낮은 점수순</option><option value="recent">최근 수정순</option></select></label>
      <label class="affection-search">검색<input v-model="search" type="search" class="form-input" aria-label="호감도 검색" placeholder="캐릭터 이름·감정 설명 검색" /></label>
    </div>
    <div class="affection-results-heading"><p class="muted" role="status">{{ filtered.length }}개 기록 <span v-if="filtered.length !== rows.length">/ 전체 {{ rows.length }}개</span></p><button v-if="!compact && (scope!=='all'||sourceId||targetId||search)" class="outline-button" @click="reset">필터 초기화</button></div>
    <div class="affection-list">
      <article v-for="row in filtered" :key="row.id" class="card affection-record">
        <div class="affection-pair">
          <router-link :to="'/characters/'+row.source.id" class="affection-character character-themed" :style="characterTheme(row.source)"><Portrait :character="row.source" /><span><strong>{{ row.source.name }}</strong><small>{{ owner(row.source.owner_id) }} · 보내는 캐릭터</small></span></router-link>
          <span v-if="!compact" class="affection-direction" aria-label="에게">→</span>
          <router-link v-if="!compact" :to="'/characters/'+row.target.id" class="affection-character character-themed" :style="characterTheme(row.target)"><Portrait :character="row.target" /><span><strong>{{ row.target.name }}</strong><small>{{ owner(row.target.owner_id) }} · 받는 캐릭터</small></span></router-link>
          <div class="affection-score"><strong>{{ row.value > 0 ? "프랜들리" : row.value < 0 ? "라이벌리" : "중립" }} · {{ row.value > 0 ? "+" : "" }}{{ row.value }}</strong><div :class="['affection-meter', {'is-negative': row.value < 0}]" role="meter" :aria-label="row.source.name+' → '+row.target.name+' 호감도'" aria-valuemin="-100" aria-valuemax="100" :aria-valuenow="row.value"><span :style="{width:Math.abs(row.value)/2+'%',left:(row.value < 0 ? 50+row.value/2 : 50)+'%'}"></span></div></div>
        </div>
        <p class="affection-note" :class="{muted:!row.note}">{{ row.note || '감정 설명이 없습니다.' }}</p>
        <button v-if="row.source.owner_id===me.id && editing?.id!==row.id" type="button" class="outline-button affection-edit-button" :disabled="pending" @click="beginEdit(row)">호감도 수정</button>
        <form v-if="editing?.id===row.id" class="affection-edit-form" @submit.prevent="submitEdit">
          <strong>{{ editing.value > 0 ? '프랜들리' : editing.value < 0 ? '라이벌리' : '중립' }} · {{ editing.value > 0 ? '+' : '' }}{{ editing.value }}</strong>
          <label>점수<input v-model.number="editing.value" type="range" min="-100" max="100" step="5" aria-label="호감도 수정 점수" :disabled="pending" /></label>
          <p class="muted affection-range-labels"><span>라이벌리 -100</span><span>중립 0</span><span>프랜들리 +100</span></p>
          <label>감정 설명<textarea v-model="editing.note" class="form-textarea" rows="3" aria-label="호감도 수정 설명" :readonly="pending"></textarea></label>
          <p v-if="editError" role="alert" class="error">{{ editError }}</p>
          <div class="toolbar"><button class="primary-button" :disabled="pending">{{ pending ? '저장 중…' : '수정 저장' }}</button><button type="button" class="outline-button" :disabled="pending" @click="editing=null">취소</button></div>
        </form>
        <details class="affection-history" @toggle="toggleHistory(row,$event)">
          <summary>변경 기록</summary>
          <p v-if="histories[row.id]?.error" class="error" role="alert">{{ histories[row.id].error }} <button type="button" class="outline-button" :disabled="histories[row.id]?.loading" @click="loadHistory(row.id)">다시 불러오기</button></p>
          <p v-if="histories[row.id]?.loading" class="muted">기록을 불러오는 중…</p>
          <ol class="affection-history-list">
            <li v-for="entry in histories[row.id]?.items||[]" :key="entry.id">
              <time :datetime="entry.created_at">{{ date(entry.created_at) }}</time>
              <p><span v-if="entry.previous_value!==null">{{ score(entry.previous_value) }} → </span><strong>{{ score(entry.value) }}</strong><small v-if="entry.previous_value===null"> · 최초 등록</small></p>
              <p class="affection-history-note">{{ entry.note || '감정 설명 없음' }}</p>
              <p v-if="entry.previous_note!==null && entry.previous_note!==entry.note" class="muted affection-history-note">이전 설명: {{ entry.previous_note || '없음' }}</p>
              <template v-if="row.source.owner_id===me.id">
                <div v-if="histories[row.id]?.confirmId===entry.id" class="toolbar"><span>이 기록만 삭제할까요? 현재 점수는 유지됩니다.</span><button type="button" class="secondary-button" :disabled="histories[row.id]?.loading" @click="removeHistory(row.id,entry.id)">기록 삭제 확인</button><button type="button" class="outline-button" :disabled="histories[row.id]?.loading" @click="histories[row.id].confirmId=null">취소</button></div>
                <button v-else type="button" class="outline-button affection-history-delete" :disabled="histories[row.id]?.loading" @click="histories[row.id].confirmId=entry.id">기록 삭제</button>
              </template>
            </li>
          </ol>
          <p v-if="histories[row.id] && !histories[row.id].loading && !histories[row.id].items.length && !histories[row.id].error" class="muted">변경 기록이 없습니다.</p>
          <button v-if="histories[row.id]?.next" type="button" class="outline-button" :disabled="histories[row.id]?.loading" @click="loadHistory(row.id,true)">이전 기록 더 보기</button>
        </details>
        <small v-if="row.updated_at" class="affection-updated">{{ date(row.updated_at) }} 수정</small>
      </article>
    </div>
    <p v-if="!filtered.length" class="empty-state">{{ rows.length ? '조건에 맞는 호감도 기록이 없습니다.' : compact ? '아직 이 캐릭터를 향한 호감도 기록이 없습니다.' : '아직 등록된 호감도가 없습니다. 캐릭터 소개에서 호감도를 기록해 주세요.' }}</p>
  </section>
</template>
<script setup>
import {ref,computed} from 'vue';
import {request} from './api';
import Portrait from './Portrait.vue';
import {characterTheme} from './character-theme.mjs';
const props=defineProps({characters:{type:Array,default:()=>[]},affection:{type:Array,default:()=>[]},members:{type:Array,default:()=>[]},me:{type:Object,required:true},targetCharacterId:{type:String,default:''},compact:Boolean});
const emit=defineEmits(['save']);
const editing=ref(null),pending=ref(false),editError=ref('');
function beginEdit(row){if(pending.value||row.source.owner_id!==props.me.id)return;editing.value={id:row.id,revision:row.revision,source_id:row.source_id,target_id:row.target_id,value:row.value,note:row.note||''};editError.value='';}
function submitEdit(){if(pending.value||!editing.value)return;const value={...editing.value};if(!rows.value.some(row=>row.id===value.id&&row.source.owner_id===props.me.id))return;pending.value=true;editError.value='';emit('save',value,(ok,error)=>{pending.value=false;if(ok){editing.value=null;if(histories.value[value.id])loadHistory(value.id);}else editError.value=error||'저장하지 못했습니다. 다시 시도해 주세요.';});}
const histories=ref({});
function score(value){return (value>0?'프랜들리 +':value<0?'라이벌리 ':'중립 ')+value;}
function toggleHistory(row,event){if(event.target.open)loadHistory(row.id);}
async function loadHistory(id,more=false){
 const state=histories.value[id]||{items:[],next:null,loading:false,error:'',confirmId:null};histories.value[id]=state;
 if(state.loading)return;state.loading=true;state.error='';
 try{const data=await request('/affection/'+encodeURIComponent(id)+'/changes'+(more&&state.next?'?before='+encodeURIComponent(state.next):''));state.items=more?[...state.items,...data.items]:data.items;state.next=data.next;}
 catch(e){state.error=e.message;}finally{state.loading=false;histories.value[id]={...state};}
}
async function removeHistory(id,entryId){
 const state=histories.value[id];if(!state||state.loading)return;state.loading=true;state.error='';
 try{await request('/affection/'+encodeURIComponent(id)+'/changes/'+encodeURIComponent(entryId),{method:'DELETE'});state.items=state.items.filter(entry=>entry.id!==entryId);state.confirmId=null;}
 catch(e){state.error=e.message;}finally{state.loading=false;}
}
const scope=ref('all'),sourceId=ref(''),targetId=ref(''),sort=ref('high'),search=ref('');
const liveCharacters=computed(()=>props.characters.filter(c=>!c.deleted_at));
const rows=computed(()=>{
 const byId=new Map(liveCharacters.value.map(c=>[c.id,c]));
 return props.affection.filter(row=>!row.deleted_at&&(!props.targetCharacterId||row.target_id===props.targetCharacterId)&&byId.has(row.source_id)&&byId.has(row.target_id)).map(row=>({...row,source:byId.get(row.source_id),target:byId.get(row.target_id)}));
});
const filtered=computed(()=>{
 const keyword=search.value.trim().toLocaleLowerCase('ko');
 return rows.value.filter(row=>(!sourceId.value||row.source_id===sourceId.value)&&(!targetId.value||row.target_id===targetId.value)&&(scope.value!=='sent'||row.source.owner_id===props.me.id)&&(scope.value!=='received'||row.target.owner_id===props.me.id)&&(!keyword||[row.source.name,row.target.name,row.note||''].join(' ').toLocaleLowerCase('ko').includes(keyword))).sort((a,b)=>{
  const time=(Date.parse(b.updated_at)||0)-(Date.parse(a.updated_at)||0);
  return (sort.value==='high'?b.value-a.value:sort.value==='low'?a.value-b.value:time)||time||a.id.localeCompare(b.id);
 });
});
function owner(id){return props.members.find(member=>member.id===id)?.nickname||'오너';}
function date(value){return new Date(value).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'});}
function reset(){scope.value='all';sourceId.value='';targetId.value='';search.value='';}
</script>
