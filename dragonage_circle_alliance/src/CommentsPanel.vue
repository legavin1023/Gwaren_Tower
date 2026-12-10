<template>
 <section class="comments-panel">
  <article v-for="c in threaded" :id="'comment-'+c.id" :key="c.id" class="card comment-row" :class="{reply:c.parent_id}" :data-comment-id="c.id" :style="{'--comment-depth':Math.min(c.thread_depth,4)}">
   <header class="comment-meta">
    <router-link v-if="authorCharacter(c)" :to="'/characters/'+authorCharacter(c).id" class="comment-author character-themed character-name" :style="characterTheme(authorCharacter(c))" :aria-label="authorCharacter(c).name+' 캐릭터 소개 보기'"><Portrait :character="authorCharacter(c)"/>{{c.character_id?authorCharacter(c).name:owner(c.owner_id)}}</router-link>
    <span v-else class="muted">{{c.character_id?'삭제된 캐릭터 · ':''}}{{owner(c.owner_id)}}</span>
    <time v-if="c.created_at" class="comment-created-at" :datetime="c.created_at" :title="'작성 일시 · '+date(c.created_at)">{{date(c.created_at)}}</time>
   </header>
   <p v-if="c.parent_id" class="comment-reply-context">{{replyContext(c)}}<span v-if="replyPreview(c)" class="comment-parent-preview">{{replyPreview(c)}}</span></p>
   <p><MentionText :text="c.body" :characters="characters"/></p>
   <CommentLinkPreviews v-if="/https?:\/\//i.test(c.body)" :text="c.body"/>
   <div class="toolbar"><button type="button" class="outline-button comment-reply-button" :disabled="pending" @click="beginReply(c)">답글</button><template v-if="c.owner_id===me.id||['admin','superadmin'].includes(me.role)"><button type="button" class="outline-button" :disabled="pending" @click="edit(c)">수정</button><button type="button" class="secondary-button" :disabled="pending" @click="$emit('remove',c.id)">삭제</button></template></div>
   <div :id="editorSlot(c.id)" class="comment-editor-slot"></div>
  </article>
  <p v-if="!comments.length" class="muted">아직 남겨진 교류 기록이 없습니다.</p>
  <Teleport :to="editorTarget||'body'" :disabled="!editorTarget">
   <form class="card comment-form" :data-reply-to="reply?.id||''" @submit.prevent="submit">
    <p v-if="reply" class="comment-selected-parent">{{replyAuthor(reply)}}님의 댓글에 답글: {{preview(reply.body)}} <button type="button" :disabled="pending" @click="cancelReply">취소</button></p>
    <h4>{{draft.id?'댓글 수정':reply?'답글 남기기':'교류 기록 남기기'}}</h4>
    <select v-model="draft.character_id" class="form-input" aria-label="댓글 작성 캐릭터" :disabled="pending"><option :value="null">오너 이름으로 작성</option><option v-for="c in mine" :key="c.id" :value="c.id">{{c.name}}</option></select>
    <textarea ref="textarea" v-model="draft.body" class="form-textarea" required maxlength="20000" rows="4" aria-label="댓글 내용" :readonly="pending"></textarea>
    <div class="toolbar"><select class="form-input" aria-label="멘션할 캐릭터" :disabled="pending" @change="mention"><option value="">캐릭터 멘션 추가</option><option v-for="c in characters" :key="c.id" :value="c.id">{{c.name}}</option></select><button class="primary-button" :disabled="pending">{{pending?'저장 중…':draft.id?'수정 저장':reply?'답글 남기기':'댓글 남기기'}}</button><button v-if="draft.id" class="secondary-button" type="button" :disabled="pending" @click="reset">취소</button></div>
    <p class="muted">같은 이름의 캐릭터도 고유 ID로 구분됩니다. 링크를 붙여 넣으면 댓글 아래에 미리보기가 표시됩니다.</p>
   </form>
  </Teleport>
 </section>
</template>
<script setup>
import {ref,computed,nextTick,watch,defineAsyncComponent} from 'vue';
const CommentLinkPreviews=defineAsyncComponent(()=>import('./CommentLinkPreviews.vue'));
import {characterTheme} from './character-theme.mjs';
import {commentCharacter,threadComments} from './domain.mjs';
import {mentionText} from './mention-text.mjs';
import Portrait from './Portrait.vue';import MentionText from './MentionText.vue';
const props=defineProps({comments:Array,characters:Array,members:Array,mine:Array,me:Object});
const emit=defineEmits(['submit','remove']),draft=ref({character_id:null,body:''}),reply=ref(null),pending=ref(false),textarea=ref(null),panelId=crypto.randomUUID();
const threaded=computed(()=>threadComments(props.comments));
const editorSlot=id=>'comment-editor-'+panelId+'-'+id;
const editorTarget=computed(()=>{const id=draft.value.id||reply.value?.id;return id&&props.comments.some(c=>c.id===id)?'#'+editorSlot(id):null;});
function date(value){const parsed=new Date(value);return Number.isFinite(parsed.getTime())?parsed.toLocaleString('ko-KR',{timeZone:'Asia/Seoul',year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'2-digit',second:'2-digit'}):'';}
function authorCharacter(comment){return commentCharacter(comment,props.characters,props.members);}
function byId(id){return props.characters.find(c=>c.id===id);}
function owner(id){return props.members.find(m=>m.id===id)?.nickname||'오너';}
function replyAuthor(c){return (c.character_id?authorCharacter(c)?.name:null)||owner(c.owner_id);}
function preview(body){const text=mentionText(body);return text.length>90?text.slice(0,90)+'…':text;}
function parent(c){return props.comments.find(row=>row.id===c.parent_id);}
function replyContext(c){const target=parent(c);return target?replyAuthor(target)+'님의 댓글에 답글':'삭제된 댓글에 대한 답글';}
function replyPreview(c){return parent(c)?preview(parent(c).body):'';}
async function focusEditor(){await nextTick();textarea.value?.focus({preventScroll:true});textarea.value?.closest('form')?.scrollIntoView?.({block:'nearest'});}
function beginReply(c){if(pending.value)return;draft.value={character_id:draft.value.character_id||null,body:draft.value.id?'':draft.value.body};reply.value=c;focusEditor();}
function edit(c){if(pending.value)return;draft.value={...c};reply.value=null;focusEditor();}
function cancelReply(){if(!pending.value)reply.value=null;}
function reset(){draft.value={character_id:null,body:''};reply.value=null;pending.value=false;}
function mention(e){const c=byId(e.target.value);if(c)draft.value.body+=' @['+c.name.replace(/\]/g,'')+']('+c.id+')';e.target.value='';}
function submit(){
 if(pending.value)return;
 const parentId=draft.value.id?draft.value.parent_id||null:reply.value?.id||null;
 if(parentId&&!props.comments.some(c=>c.id===parentId))return;
 const payload={...draft.value,parent_id:parentId};pending.value=true;
 emit('submit',payload,(ok,saved)=>{if(ok){reset();if(saved?.id)nextTick(()=>document.getElementById('comment-'+saved.id)?.scrollIntoView?.({block:'nearest'}));}else pending.value=false;});
}
watch(()=>props.comments,()=>{if(!pending.value&&reply.value&&!props.comments.some(c=>c.id===reply.value.id))reply.value=null;});
</script>
