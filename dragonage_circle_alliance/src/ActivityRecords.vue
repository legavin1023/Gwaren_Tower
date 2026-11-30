<template>
 <section class="activity-records card" :class="{'bookmark-page':bookmarks}" :aria-label="bookmarks ? '내 북마크' : '교류 기록'">
  <header class="activity-records-heading">
   <div><h3><CodexIcon v-if="bookmarks" name="bookmark"/>{{ bookmarks ? '내 북마크' : '교류 기록' }}</h3><p v-if="bookmarks" class="muted">다시 보고 싶은 이야기와 역극을 모아 둡니다.</p></div>
   <label class="activity-kind-filter">종류<select v-model="kind" class="form-input"><option value="">전체</option><option value="art">로그</option><option value="story">썰</option><option value="message">역극 글</option><option value="scene">{{ bookmarks ? '역극 장면' : '역극 참여' }}</option><option v-if="!bookmarks" value="relationship">승인된 관계</option><option v-if="bookmarks" value="post">로그·썰 전체</option></select></label>
  </header>
  <p v-if="error" role="alert" class="error">{{ error }} <button class="secondary-button" @click="load(false)">다시 시도</button></p>
  <p v-if="loading" role="status" class="muted">{{ bookmarks ? '북마크 불러오는 중…' : '기록 불러오는 중…' }}</p>
  <div v-if="!loading&&!error&&!items.length" class="activity-empty" :class="{'empty-state':bookmarks}"><CodexIcon v-if="bookmarks" name="bookmark"/><p class="muted">{{ bookmarks ? (kind ? '이 종류로 저장한 북마크가 없습니다.' : '아직 저장한 북마크가 없습니다.') : '아직 기록이 없습니다.' }}</p><p v-if="bookmarks&&!kind" class="muted">글이나 역극에서 북마크 버튼을 눌러 저장해 보세요.</p></div>
  <div :class="{'bookmark-list':bookmarks}">
  <article v-for="item in items" :key="item.id" class="activity-row" :class="{'bookmark-row':bookmarks,'bookmark-row--unavailable':bookmarks&&item.unavailable}">
   <template v-if="bookmarks">
    <div class="bookmark-row-content">
     <div class="bookmark-row-meta"><span class="badge">{{ labels[item.type] }}</span><span v-if="item.unavailable" class="bookmark-unavailable-label">열람 불가</span><time :datetime="item.created_at">저장 {{ date(item.created_at) }}</time></div>
     <h4 class="bookmark-row-title"><router-link v-if="item.url" :to="item.url">{{ item.title }}</router-link><span v-else>{{ item.title }}</span></h4>
    </div>
    <BookmarkButton :type="item.target_type" :target-id="item.target_id" :version="version" compact />
   </template>
   <template v-else>
   <time :datetime="item.created_at">{{ date(item.created_at) }}</time><span class="badge">{{ item.label || labels[item.type] }}</span>
   <router-link v-if="item.url" :to="item.url">{{ item.title }}</router-link><span v-else>{{ item.title }}</span>
   <div v-if="!bookmarks" class="activity-characters"><router-link v-for="id in (item.character_ids||[]).filter(id=>id!==characterId&&byId(id))" :key="id" :to="'/characters/'+id">{{ byId(id).name }}</router-link></div>
   </template>
  </article>
  </div>
  <div v-if="next" class="activity-records-more"><button class="outline-button" :disabled="loading" @click="load(true)">{{ bookmarks ? '북마크 더 보기' : '이전 기록 더 보기' }}</button></div>
 </section>
</template>
<script setup>
import {ref,watch,onMounted,onBeforeUnmount} from 'vue';
import {request} from './api';
import BookmarkButton from './BookmarkButton.vue';
import CodexIcon from './CodexIcon.vue';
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
