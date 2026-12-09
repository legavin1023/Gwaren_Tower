<template>
  <section ref="pageElement" class="rp-page" :class="{'rp-page--detail':detail,'rp-page--bounded':true}" :style="{'--rp-height':viewportHeight+'px'}">
    <div class="rp-mobile-bar">
      <button class="outline-button" :aria-expanded="listOpen" aria-controls="rp-scene-list" @click="listOpen = !listOpen">☰ 역극 목록</button>
      <button v-if="detail" class="text-button" :aria-pressed="peopleOpen" @click="peopleOpen = !peopleOpen">참여 캐릭터 {{ participantCharacters.length }}</button>

    </div>
    <div class="rp-workspace" :class="{'rp-workspace--people':detail && peopleOpen,'rp-workspace--list-open':listOpen}">
    <aside id="rp-scene-list" class="rp-list-panel" aria-label="역극 목록">
    <div class="rp-list-heading"><h3>역극 목록</h3></div>
    <nav class="rp-tabs" aria-label="역극 메뉴">
      <button v-for="item in tabs" :key="item.key" class="outline-button" :aria-pressed="!detail && tab === item.key" @click="navigate(item.key)">{{ item.label }}</button>
    </nav>
    <label class="rp-list-search"><span class="sr-only">역극 검색</span><input v-model="query" class="form-input" placeholder="역극 검색" /></label>
    <details class="rp-list-options"><summary>필터 · 알림 설정</summary>
    <div class="rp-filter-grid">
      <label>등장 캐릭터<select v-model="filterCharacter" class="form-input"><option value="">전체</option><option v-for="character in characters" :key="character.id" :value="character.id">{{ character.name }}</option></select></label>
      <label>소속<select v-model="filterFaction" class="form-input"><option value="">전체</option><option v-for="option in affiliationOptions" :key="option.value" :value="option.value">{{ option.label }}</option></select></label>
      <label>시작일<input v-model="fromDate" type="date" class="form-input" /></label>
      <label>종료일<input v-model="toDate" type="date" class="form-input" /></label>
      <label>정렬<select v-model="sort" class="form-input"><option value="activity">최근 활동순</option><option value="created">최신 작성순</option></select></label>
    </div>
    <div class="rp-preferences">
      <label>역극 알림 <select v-model="preference" class="form-input" @change="savePreference"><option value="all">전체 알림</option><option value="replies">내 글의 답글만</option><option value="mentions">멘션·초대만</option><option value="off">끄기</option></select></label>
      <button class="text-button" :disabled="loading" @click="sync">새로고침</button>
    </div>
    </details>
    <nav class="rp-scene-links" aria-label="자유 역극 목록">
      <router-link v-for="entry in sidebarEntries" :key="entry.path" :to="entry.path" class="rp-list-entry" :aria-current="route.path === entry.path ? 'page' : undefined" @click="listOpen = false">
        <strong>{{ entry.title }}</strong><span>{{ entry.subtitle }}</span><small>{{ entry.people }}</small>
      </router-link>
      <p v-if="!sidebarEntries.length && !loading" class="muted">조건에 맞는 역극이 없습니다.</p>
    </nav>
    </aside>
    <div class="rp-conversation">
    <div ref="transcriptElement" class="rp-transcript">
    <p v-if="error || actionError" class="error" role="alert">{{ actionError || error }}</p>
    <p v-if="notice" class="rp-new-notice" role="status">{{ notice }}</p>


    <template v-if="!detail">
      <div class="rp-feed-heading"><h3>{{ tabs.find(item => item.key === tab)?.label }}</h3><button class="outline-button rp-new-free" aria-label="새 자유 역극 작성" @click="startFree">＋ 새 자유 역극</button></div>
      <template v-if="['timeline','mine'].includes(tab)">
        <article v-for="root in pagedRoots" :key="root.id" class="card rp-thread-card">
          <RoleplayMessage v-if="!root.placeholder_removed_at" :message="root" :characters="characters" :messages="messages" :me="me" :images="images" original preview @edit="openThread(root,true)" @remove="askDelete('messages',root)" />
          <router-link :to="'/roleplay/thread/'+root.id">대화 보기 · 댓글 {{ threadMessages(root.id).filter(item => item.id !== root.id && !item.deleted_at).length }}개</router-link>
        </article>
        <p v-if="!filteredRoots.length && !loading" class="empty-state">아직 역극이 없습니다. 새 이야기를 시작해 보세요.</p>
        <div v-if="rootPages > 1" class="rp-pagination"><button class="outline-button" :disabled="page <= 1" @click="page--">이전</button><span>{{ page }} / {{ rootPages }}</span><button class="outline-button" :disabled="page >= rootPages" @click="page++">다음</button></div>
      </template>

    </template>

    <template v-else-if="currentScene || currentThread">
      <header v-if="currentScene" class="card rp-scene-header">
        <div class="rp-scene-heading"><div><span class="rp-eyebrow">ROLEPLAY · {{ currentScene.location || '자유 장면' }}</span><h2>{{ currentScene.title }}</h2><p class="muted">참여 캐릭터 {{ participantCharacters.length }}명 · {{ statuses[currentScene.status] }}</p></div><div class="rp-scene-header-actions"><BookmarkButton type="scene" :target-id="currentScene.id" :version="version" /><button class="outline-button rp-people-toggle" :aria-pressed="peopleOpen" @click="peopleOpen = !peopleOpen">참여 캐릭터</button></div></div>
        <GuardedImage v-if="currentScene.image_path" :path="currentScene.image_path" :warning="currentScene.image_warning || 'normal'" :warning-text="currentScene.image_warning_text" alt="장면 대표 이미지" class="rp-scene-cover" />
        <p class="prose">{{ currentScene.description }}</p>

      </header>
      <header v-else class="rp-scene-header"><div class="rp-scene-heading"><div><span class="rp-eyebrow">ROLEPLAY · 자유 역극</span><h2>{{ currentThread.author_name }}의 이야기</h2><p class="muted">참여 캐릭터 {{ participantCharacters.length }}명</p></div><button class="outline-button rp-people-toggle" :aria-pressed="peopleOpen" @click="peopleOpen = !peopleOpen">참여 캐릭터</button></div></header>
      <details class="rp-log-options"><summary>대화 보기 · 기록 저장</summary><div class="toolbar rp-log-tools">
        <label><input v-model="hideOoc" type="checkbox" />오너 발언 숨기기</label>
        <button class="outline-button" @click="markRead">여기까지 읽음</button>
        <a class="outline-button" :href="exportUrl('text')">텍스트 저장</a><a class="outline-button" :href="exportUrl('html')">HTML 저장</a>
      </div></details>
      <RoleplayMessage v-if="currentThread && !currentThread.placeholder_removed_at && (!hideOoc || currentThread.character_id)" :message="currentThread" :characters="characters" :messages="messages" :me="me" :images="images" :can-reply="canWrite" original @reply="setReply" @edit="setEdit" @remove="askDelete('messages',$event)" />
      <div class="rp-comments-heading"><strong>{{ currentThread ? '댓글' : '대화' }} {{ visibleMessages.filter(row => !row.deleted_at).length }}</strong><span>댓글별 등록순</span></div>
      <button v-if="canWrite" class="text-button rp-new-message" @click="startMessage">{{ currentThread ? "＋ 댓글 쓰기" : "＋ 대화 쓰기" }}</button>
      <section class="card rp-log" :aria-label="currentThread ? '역극 댓글' : '역극 대화'">
        <template v-for="message in pagedMessages" :key="message.id">
          <RoleplayMessage :message="message" :characters="characters" :messages="messages" :me="me" :images="images" :can-reply="canWrite" :thread-root="currentThread" :nested="message.thread_depth > 0" :style="{'--rp-reply-depth':Math.min(message.thread_depth,4)}" @reply="setReply" @edit="setEdit" @remove="askDelete('messages',$event)" @parent="showParent" />
        </template>
        <p v-if="!visibleMessages.length" class="muted">아직 메시지가 없습니다.</p>
      </section>
      <div v-if="messagePages > 1" class="rp-pagination"><button class="outline-button" :disabled="page <= 1" @click="page--">이전</button><span>{{ page }} / {{ messagePages }}</span><button class="outline-button" :disabled="page >= messagePages" @click="page++">다음</button></div>
      <p v-if="currentScene && !editing" class="muted">이전 장면 기록입니다.</p>
    </template>
    <p v-else-if="!loading" class="empty-state">역극이 삭제되었거나 열람 권한이 없습니다.</p>
    <p v-if="loading" class="muted">역극 기록을 불러오는 중…</p>
    <section v-if="deleteTarget" class="card rp-delete-confirm" role="alertdialog" aria-label="역극 삭제 확인"><p v-if="deleteTarget.hidePlaceholder">이 삭제 안내 표시를 대화에서 제거할까요? 연결된 답글과 복구 기록은 유지됩니다.</p><p v-else>이 {{ deleteTarget.type === 'scenes' ? '장면' : '메시지' }}을 삭제할까요? 기록은 복구를 위해 보관됩니다.</p><button class="secondary-button" :disabled="busy" @click="performDelete">{{ deleteTarget.hidePlaceholder ? '삭제 표시 제거' : '삭제' }}</button> <button class="outline-button" :disabled="busy" @click="deleteTarget = null">취소</button></section>
    </div>
    <div v-if="detail ? (currentScene || currentThread) && ((canWrite && (reply || writing)) || editing) : tab === 'timeline' && writing" class="rp-composer-dock">
      <RoleplayEditor v-if="detail" ref="composer" :key="editorContext" :context="editorContext" :me="me" :actors="sceneActors" :characters="characters" :scene-id="currentScene?.id" :thread-root-id="currentThread?.id" :reply="reply" :editing="editing" compact @cancel="cancelEditor" @saved="afterSave" />
      <template v-else><span class="rp-composer-title">새 자유 역극</span><RoleplayEditor ref="composer" key="timeline-new" context="timeline-new" :me="me" :actors="mine" :characters="characters" compact @cancel="cancelEditor" @saved="afterSave" /></template>
    </div>
    </div>
    <aside v-if="detail && peopleOpen" class="rp-people-panel" aria-label="참여 캐릭터 정보">
      <div class="rp-list-heading"><h3>참여 캐릭터</h3><button class="text-button" aria-label="참여 캐릭터 닫기" @click="peopleOpen = false">×</button></div>
      <router-link v-for="character in participantCharacters" :key="character.id" :to="'/characters/'+character.id" class="rp-person"><Portrait :character="character" /><div><strong>{{ character.name }}</strong><small>{{ [affiliationLabel(character),character.race,character.age].filter(Boolean).join(' · ') }}</small><p v-if="character.affiliation">{{ character.affiliation }}</p></div></router-link>
      <p v-if="!participantCharacters.length" class="muted">오너 대화입니다.</p>
    </aside>
    </div>
  </section>
</template>
<script setup>
import {affiliationOptions,affiliationType,affiliationLabel} from './affiliation.mjs';
import {ref,computed,watch,onMounted,onBeforeUnmount,nextTick} from 'vue';
import {useRoute,useRouter} from 'vue-router';
import {request} from './api';
import {useRoleplayFeed} from './roleplay-client.mjs';
import {roleplayPlainText} from './roleplay-domain.mjs';
import {threadComments} from './domain.mjs';
import GuardedImage from './GuardedImage.vue';
import BookmarkButton from './BookmarkButton.vue';
import Portrait from './Portrait.vue';
import RoleplayEditor from './RoleplayEditor.vue';
import RoleplayMessage from './RoleplayMessage.vue';
const props=defineProps({me:Object,characters:Array,members:Array,version:Number,liveStatus:String});
const route=useRoute(),router=useRouter(),{scenes,messages,images,reads,error,loading,sync}=useRoleplayFeed();
const tabs=[{key:'timeline',label:'전체 타임라인'},{key:'mine',label:'내가 참여한 역극'}];
const statuses={active:'진행 중',paused:'일시 중단',ended:'종료',archived:'보관'};
const pageElement=ref(null),transcriptElement=ref(null),composer=ref(null),viewportHeight=ref(680),listOpen=ref(false),peopleOpen=ref(false),writing=ref(false);
const tab=ref('timeline'),query=ref(''),filterCharacter=ref(''),filterFaction=ref(''),fromDate=ref(''),toDate=ref(''),sort=ref('activity'),page=ref(1),hideOoc=ref(false),reply=ref(null),editing=ref(null),busy=ref(false),actionError=ref(''),notice=ref(''),preference=ref('all'),deleteTarget=ref(null);
let pendingEdit=null;
const mine=computed(()=>props.characters.filter(character=>character.owner_id===props.me.id));
const detail=computed(()=>/^\/roleplay\/(scene|thread)\//.test(route.path));
const currentScene=computed(()=>route.path.includes('/scene/')?scenes.value.find(scene=>scene.id===route.path.split('/')[3]):null);
const currentThread=computed(()=>route.path.includes('/thread/')?messages.value.find(message=>message.id===route.path.split('/')[3]&&!message.scene_id):null);
const canWrite=computed(()=>!currentScene.value&&!!currentThread.value);
const sceneActors=computed(()=>currentScene.value?mine.value.filter(character=>currentScene.value.participant_ids.includes(character.id)):mine.value);
const editorContext=computed(()=>['scene',currentScene.value?.id||'thread',currentThread.value?.id||'',editing.value?'edit:'+editing.value.id:reply.value?'reply:'+reply.value.id:'new'].join(':'));
const allCurrentMessages=computed(()=>messages.value.filter(message=>currentScene.value?message.scene_id===currentScene.value.id:currentThread.value?message.thread_id===currentThread.value.id: false).sort(chronological));
const participantCharacters=computed(()=>[...new Set([...(currentScene.value?.participant_ids||[]),...allCurrentMessages.value.map(row=>row.character_id)].filter(Boolean))].map(byId).filter(Boolean));
// Group before hiding records so replies retain their original thread position.
const visibleMessages=computed(()=>threadComments(allCurrentMessages.value.filter(message=>message.id!==currentThread.value?.id)).filter(message=>!message.placeholder_removed_at&&(!hideOoc.value||message.character_id)));
const messagePages=computed(()=>Math.max(1,Math.ceil(visibleMessages.value.length/50)));
const pagedMessages=computed(()=>visibleMessages.value.slice((page.value-1)*50,page.value*50));
function byId(id){return props.characters.find(character=>character.id===id);}
function chronological(a,b){return a.created_at.localeCompare(b.created_at)||a.id.localeCompare(b.id);}
function date(value){return new Date(value).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});}
function threadMessages(id){return messages.value.filter(message=>message.thread_id===id);}
function activity(item){return messages.value.filter(message=>item.thread_id?message.thread_id===item.id:message.scene_id===item.id).reduce((at,message)=>message.updated_at>at?message.updated_at:at,item.updated_at);}
function matches(item,rows) {
 const ids=new Set([...(item.participant_ids||[]),...rows.map(message=>message.character_id)].filter(Boolean));
 const words=[item.title,item.location,item.description,...rows.filter(message=>!message.deleted_at).map(message=>message.body)].join(' ').toLowerCase();
 const dateRows=rows.length?rows:[item];
 return (!query.value||words.includes(query.value.toLowerCase()))&&(!filterCharacter.value||ids.has(filterCharacter.value))&&(!filterFaction.value||[...ids].some(id=>affiliationType(byId(id))===filterFaction.value))&&(!fromDate.value||dateRows.some(row=>row.created_at.slice(0,10)>=fromDate.value))&&(!toDate.value||dateRows.some(row=>row.created_at.slice(0,10)<=toDate.value));
}
const filteredRoots=computed(()=>messages.value.filter(message=>!message.scene_id&&!message.parent_id&&(!message.deleted_at||threadMessages(message.id).some(row=>!row.deleted_at))&&matches(message,threadMessages(message.id))&&(tab.value!=='mine'||threadMessages(message.id).some(row=>row.owner_id===props.me.id))).sort((a,b)=>(sort.value==='created'?b.created_at:activity(b)).localeCompare(sort.value==='created'?a.created_at:activity(a))));
const rootPages=computed(()=>Math.max(1,Math.ceil(filteredRoots.value.length/20))),pagedRoots=computed(()=>filteredRoots.value.slice((page.value-1)*20,page.value*20));
const sidebarEntries=computed(()=>filteredRoots.value.map(root=>({path:'/roleplay/thread/'+root.id,title:root.deleted_at?'삭제된 원글의 대화':roleplayPlainText(root.body,props.characters,50)||'이미지 역극',subtitle:'자유 역극',people:[...new Set(threadMessages(root.id).map(row=>byId(row.character_id)?.name||row.author_name))].filter(Boolean).join(' · '),at:activity(root)})));
function navigate(key){cancelEditor();tab.value=key;page.value=1;listOpen.value=false;router.push('/roleplay');}
function cancelEditor(){writing.value=false;reply.value=null;editing.value=null;}
async function focusComposer(){await nextTick();composer.value?.focus();}
async function startFree(){if(route.path!=='/roleplay'){await router.push('/roleplay');await nextTick();}tab.value='timeline';listOpen.value=false;writing.value=true;focusComposer();}
function startMessage(){cancelEditor();writing.value=true;focusComposer();}
function setReply(message){if(message.id===currentThread.value?.id){startMessage();return;}writing.value=false;editing.value=null;reply.value=message;focusComposer();}
function setEdit(message){writing.value=false;reply.value=null;editing.value=message;focusComposer();}
function openThread(message,edit=false){pendingEdit=edit?message:null;router.push('/roleplay/thread/'+message.thread_id);}
async function afterSave(saved){cancelEditor();await sync();if(detail.value){const index=visibleMessages.value.findIndex(message=>message.id===saved?.id);if(index>=0){page.value=Math.floor(index/50)+1;await nextTick();document.getElementById('rp-message-'+saved.id)?.scrollIntoView?.({block:'nearest'});}}else notice.value='역극을 저장했습니다.';}
async function act(fn){if(busy.value)return;busy.value=true;actionError.value='';try{await fn();await sync();}catch(e){actionError.value=e.message;}finally{busy.value=false;}}
function askDelete(type,row){deleteTarget.value={type,row,hidePlaceholder:type==='messages'&&!!row.deleted_at};}
async function performDelete(){await act(async()=>{const {type,row,hidePlaceholder}=deleteTarget.value;await request('/roleplay/'+type+'/'+row.id+(hidePlaceholder?'/hide-placeholder':''),{method:hidePlaceholder?'POST':'DELETE',headers:{'X-Revision':String(row.revision)}});deleteTarget.value=null;cancelEditor();if(type==='scenes')await router.push('/roleplay');});}
async function savePreference(){await act(()=>request('/roleplay/preferences',{method:'POST',body:JSON.stringify({mode:preference.value})}));}
async function markRead(){const last=allCurrentMessages.value.at(-1);if(last)await act(()=>request('/roleplay/read',{method:'POST',body:JSON.stringify({message_id:last.id})}));}
function exportUrl(format){return '/api/roleplay/export?'+(currentScene.value?'scene='+currentScene.value.id:'thread='+currentThread.value.id)+'&format='+format+(hideOoc.value?'&ooc=hide':'');}
async function showParent(message){if(hideOoc.value&&!message.character_id){hideOoc.value=false;await nextTick();}const index=visibleMessages.value.findIndex(row=>row.id===message.id);if(index>=0)page.value=Math.floor(index/50)+1;await nextTick();document.getElementById('rp-message-'+message.id)?.scrollIntoView({block:'center'});}
watch(()=>route.path,async()=>{page.value=1;writing.value=false;reply.value=null;editing.value=pendingEdit;pendingEdit=null;notice.value='';listOpen.value=false;await nextTick();measureViewport();if(transcriptElement.value)transcriptElement.value.scrollTop=0;});
let locatedMessage='';
watch(()=>[route.fullPath,allCurrentMessages.value],async()=>{
 const target=route.query.message,key=route.fullPath;
 if(typeof target!=='string'){locatedMessage='';return;}
 if(locatedMessage===key)return;
 const message=allCurrentMessages.value.find(row=>row.id===target&&!row.deleted_at);
 if(!message)return;
 locatedMessage=key;if(hideOoc.value&&!message.character_id)hideOoc.value=false;
 await nextTick();const index=visibleMessages.value.findIndex(row=>row.id===target);
 if(index>=0)page.value=Math.floor(index/50)+1;
 await nextTick();document.getElementById('rp-message-'+target)?.scrollIntoView?.({block:'center'});
},{immediate:true});
watch(tab,async()=>{await nextTick();measureViewport();});
watch([query,filterCharacter,filterFaction,fromDate,toDate,sort,hideOoc],()=>{page.value=1;});
watch(()=>props.version,async()=>{const before=new Set(messages.value.map(message=>message.id));await sync();const count=messages.value.filter(message=>!before.has(message.id)&&message.owner_id!==props.me.id).length;if(count)notice.value='새 메시지 '+count+'개가 도착했습니다. 읽던 위치는 그대로 유지됩니다.';});
watch([messagePages,rootPages],()=>{page.value=Math.min(page.value,detail.value?messagePages.value:rootPages.value);});
let mounted=true;
function measureViewport(){if(!pageElement.value)return;const viewport=window.visualViewport;viewportHeight.value=Math.max(120,(viewport?.height||window.innerHeight)+(viewport?.offsetTop||0)-pageElement.value.getBoundingClientRect().top-12);}
onMounted(async()=>{measureViewport();window.addEventListener('resize',measureViewport);window.visualViewport?.addEventListener('resize',measureViewport);await sync();if(!mounted)return;try{preference.value=(await request('/roleplay/preferences')).mode;}catch{}if(!mounted)return;});
onBeforeUnmount(()=>{mounted=false;window.removeEventListener('resize',measureViewport);window.visualViewport?.removeEventListener('resize',measureViewport);});
</script>
