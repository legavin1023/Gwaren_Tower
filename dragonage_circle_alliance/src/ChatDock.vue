<template>
 <aside v-show="!pageOpen" class="chat-dock" :class="{'chat-dock--open':mode==='open'}" :style="{'--chat-keyboard-offset':keyboardOffset+'px'}" aria-label="고정 잡담창">
  <div v-if="toast" class="chat-toast" role="status" aria-live="polite" @mouseenter="pauseToast" @mouseleave="scheduleToast" @focusin="pauseToast" @focusout="scheduleToast">
   <button type="button" class="chat-notice-open" @click="openChat"><strong>{{ toast.nickname }}님의 새 채팅</strong><span>{{ toast.body }}</span><small>눌러서 대화 보기</small></button>
   <button type="button" class="chat-notice-dismiss" aria-label="토스트 알림 닫기" @click="dismissToast">×</button>
  </div>
  <div v-if="notice && mode==='collapsed'" class="chat-dock-notice" role="status" aria-live="polite">
   <button type="button" class="chat-notice-open" @click="openChat"><strong>{{ notice.nickname }}님의 새 채팅</strong><span>{{ notice.body }}</span><small>눌러서 대화 보기</small></button>
   <button type="button" class="chat-notice-dismiss" aria-label="채팅 알림 닫기" @click="notice=null">×</button>
  </div>
  <header class="chat-dock-heading">
   <button type="button" class="chat-dock-toggle" :aria-expanded="mode==='open'" aria-controls="floating-chat-content" @click="mode=mode==='open'?'collapsed':'open'"><strong>잡담</strong><span v-if="unread" class="chat-unread" :aria-label="'새 메시지 '+unread+'개'">{{ unread>99 ? '99+' : unread }}</span><span role="status">{{ presenceLabel }}</span><span aria-hidden="true">{{ mode==='open'?'▾':'▴' }}</span></button>
   <button type="button" class="chat-dock-close" aria-label="잡담창 접기" @click="mode='collapsed'">×</button>
  </header>
  <div id="floating-chat-content" v-show="mode==='open'" class="chat-dock-body">
   <ChatView v-if="!pageOpen" v-show="mode==='open'" :me="me" :members="members" :characters="characters" floating :visible="mode==='open'" @state="chatState=$event" @incoming="notifyIncoming" />
  </div>
 </aside>

</template>
<script setup>
import {ref,computed,onMounted,onBeforeUnmount,onUnmounted,watch} from 'vue';
import ChatView from './ChatView.vue';
import {clearChatDraft} from './chat-draft.mjs';
const props=defineProps({me:Object,members:Array,characters:Array,pageOpen:Boolean});
const emit=defineEmits(['state']);
const unread=ref(0),notice=ref(null),toast=ref(null);
let toastTimer=null;
function pauseToast(){if(toastTimer!==null)window.clearTimeout(toastTimer);toastTimer=null;}
function dismissToast(){pauseToast();toast.value=null;}
function scheduleToast(){pauseToast();if(toast.value)toastTimer=window.setTimeout(()=>{toast.value=null;toastTimer=null;},5000);}
const mode=ref('collapsed'),keyboardOffset=ref(0),chatState=ref({count:0,status:'connecting'});
const presenceLabel=computed(()=>chatState.value.status==='live'?'접속 '+chatState.value.count+'명':({connecting:'접속 확인 중',reconnecting:'재연결 중',offline:'오프라인',unauthorized:'로그인 필요',unavailable:'연결 불가'}[chatState.value.status]||'접속 확인 중'));
watch(chatState,value=>emit('state',value),{immediate:true});
function openChat(){mode.value='open';unread.value=0;notice.value=null;dismissToast();}
function notifyIncoming(value){unread.value+=value.count;notice.value={nickname:String(value.nickname||'회원'),body:String(value.body||'').replace(/\s+/g,' ').slice(0,120)};toast.value={...notice.value};scheduleToast();}
watch(mode,value=>{if(value==='open'){unread.value=0;notice.value=null;dismissToast();}});
watch(()=>props.pageOpen,value=>{if(value){unread.value=0;notice.value=null;dismissToast();}});
function viewportChanged(){const viewport=window.visualViewport;keyboardOffset.value=viewport?Math.max(0,window.innerHeight-viewport.height-viewport.offsetTop):0;}
onMounted(()=>{viewportChanged();window.visualViewport?.addEventListener('resize',viewportChanged);window.visualViewport?.addEventListener('scroll',viewportChanged);});
onUnmounted(()=>clearChatDraft(props.me.id));
onBeforeUnmount(()=>{pauseToast();window.visualViewport?.removeEventListener('resize',viewportChanged);window.visualViewport?.removeEventListener('scroll',viewportChanged);});
</script>
