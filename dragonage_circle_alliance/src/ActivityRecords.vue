<template>
 <section class="activity-records card" :aria-label="bookmarks ? '내 북마크' : '교류 기록'">
  <h3>{{ bookmarks ? '내 북마크' : '교류 기록' }}</h3>
  <label>종류<select v-model="kind" class="form-input"><option value="">전체</option><option value="art">로그</option><option value="story">썰</option><option value="message">역극 글</option><option value="scene">{{ bookmarks ? '역극 장면' : '역극 참여' }}</option><option v-if="!bookmarks" value="relationship">승인된 관계</option><option v-if="bookmarks" value="post">로그·썰 전체</option></select></label>
  <p v-if="error" role="alert" class="error">{{ error }} <button class="secondary-button" @click="load(false)">다시 시도</button></p>
  <p v-if="loading" role="status">기록 불러오는 중…</p>
  <p v-if="!loading&&!error&&!items.length" class="muted">아직 기록이 없습니다.</p>
  <article v-for="item in items" :key="item.id" class="activity-row">
   <time :datetime="item.created_at">{{ date(item.created_at) }}</time><span class="badge">{{ item.label || labels[item.type] }}</span>
   <router-link v-if="item.url" :to="item.url">{{ item.title }}</router-link><span v-else>{{ item.title }}</span>
   <div v-if="!bookmarks" class="activity-characters"><router-link v-for="id in (item.character_ids||[]).filter(id=>id!==characterId&&byId(id))" :key="id" :to="'/characters/'+id">{{ byId(id).name }}</router-link></div>
   <BookmarkButton v-if="bookmarks" :type="item.target_type" :target-id="item.target_id" :version="version" />
  </article>
  <button v-if="next" class="secondary-button" :disabled="loading" @click="load(true)">이전 기록 더 보기</button>
 </section>
</template>
<script setup>
import {ref,watch,onMounted,onBeforeUnmount} from 'vue';
import {request} from './api';
import BookmarkButton from './BookmarkButton.vue';
const props=defineProps({characterId:String,characters:{type:Array,default:()=>[]},bookmarks:Boolean,version:Number});
const kind=ref(''),items=ref([]),next=ref(null),loading=ref(false),error=ref('');let generation=0,disposed=false;
const labels={art:'로그',story:'썰',message:'역극 글',scene:'역극 장면',post:'로그·썰'};
const byId=id=>props.characters.find(c=>c.id===id);
const date=value=>new Date(value).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'});
async function load(more=false){const token=++generation;loading.value=true;error.value='';if(!more){items.value=[];next.value=null;}try{const data=await request((props.bookmarks?'/bookmarks':'/characters/'+encodeURIComponent(props.characterId)+'/activity')+'?'+new URLSearchParams({type:kind.value,...(more&&next.value?{before:next.value}:{})}));if(disposed||token!==generation)return;items.value=more?[...items.value,...data.items.filter(item=>!items.value.some(old=>old.id===item.id))]:data.items;next.value=data.next;}catch(e){if(token===generation)error.value=e.message;}finally{if(token===generation)loading.value=false;}}
const reset=()=>load(false);
watch(()=>[props.characterId,props.bookmarks,props.version,kind.value],reset,{immediate:true});
onMounted(()=>{if(props.bookmarks)window.addEventListener('circle-bookmarks-changed',reset);});
onBeforeUnmount(()=>{disposed=true;generation++;window.removeEventListener('circle-bookmarks-changed',reset);});
</script>
