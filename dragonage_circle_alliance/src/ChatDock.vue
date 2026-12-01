<template>
 <aside v-show="!pageTarget" class="chat-dock" :class="{'chat-dock--open':mode==='open','chat-dock--closed':mode==='closed'}" :style="{'--chat-keyboard-offset':keyboardOffset+'px'}" aria-label="고정 잡담창">
  <button v-if="mode==='closed'" type="button" class="primary-button chat-dock-launch" @click="mode='open'">잡담 열기</button>
  <header v-else class="chat-dock-heading">
   <button type="button" class="chat-dock-toggle" :aria-expanded="mode==='open'" aria-controls="floating-chat-content" @click="mode=mode==='open'?'collapsed':'open'"><strong>잡담</strong><span role="status">{{ presenceLabel }}</span><span aria-hidden="true">{{ mode==='open'?'▾':'▴' }}</span></button>
   <button type="button" class="chat-dock-close" aria-label="고정 잡담창 닫기" @click="mode='closed'">×</button>
  </header>
  <div ref="dockBody" id="floating-chat-content" v-show="mode==='open'" class="chat-dock-body"></div>
 </aside>
 <Teleport v-if="target && active" :to="target">
  <ChatView v-show="!!pageTarget || mode==='open'" :me="me" :members="members" :characters="characters" :floating="!pageTarget" :visible="!!pageTarget || mode==='open'" @state="chatState=$event" />
 </Teleport>
</template>
<script setup>
import {ref,computed,onMounted,onBeforeUnmount} from 'vue';
import ChatView from './ChatView.vue';
const props=defineProps({me:Object,members:Array,characters:Array,pageTarget:{default:null}});
const mode=ref('collapsed'),dockBody=ref(null),keyboardOffset=ref(0),chatState=ref({count:0,status:'connecting'});
const target=computed(()=>props.pageTarget||dockBody.value),active=computed(()=>!!props.pageTarget||mode.value!=='closed');
const presenceLabel=computed(()=>chatState.value.status==='live'?'접속 '+chatState.value.count+'명':({connecting:'접속 확인 중',reconnecting:'재연결 중',offline:'오프라인',unauthorized:'로그인 필요',unavailable:'연결 불가'}[chatState.value.status]||'접속 확인 중'));
function viewportChanged(){const viewport=window.visualViewport;keyboardOffset.value=viewport?Math.max(0,window.innerHeight-viewport.height-viewport.offsetTop):0;}
onMounted(()=>{viewportChanged();window.visualViewport?.addEventListener('resize',viewportChanged);window.visualViewport?.addEventListener('scroll',viewportChanged);});
onBeforeUnmount(()=>{window.visualViewport?.removeEventListener('resize',viewportChanged);window.visualViewport?.removeEventListener('scroll',viewportChanged);});
</script>
