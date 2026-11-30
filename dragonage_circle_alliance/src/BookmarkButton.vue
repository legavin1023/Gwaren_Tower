<template>
 <span class="bookmark-control" :class="{'bookmark-control--compact':compact}">
  <button type="button" class="bookmark-button" :class="compact ? 'text-button' : 'outline-button'" :disabled="busy||loading||!ready" :aria-pressed="saved" :aria-busy="busy||loading" @click="toggle"><CodexIcon name="bookmark"/><span>{{ saved ? '북마크 해제' : '북마크' }}</span></button>
  <span v-if="error" class="bookmark-error" role="alert">{{ error }} <button type="button" class="text-button" :disabled="busy||loading" @click="load">다시 확인</button></span>
 </span>
</template>
<script setup>
import {ref,watch,onMounted,onBeforeUnmount} from 'vue';
import {request} from './api';
import CodexIcon from './CodexIcon.vue';
const props=defineProps({type:String,targetId:String,version:Number,compact:Boolean});
const saved=ref(false),ready=ref(false),busy=ref(false),loading=ref(false),error=ref('');let generation=0,disposed=false;
const path=()=>'/bookmarks/'+props.type+'/'+encodeURIComponent(props.targetId);
async function load(){const token=++generation;loading.value=true;ready.value=false;error.value='';try{const data=await request(path());if(!disposed&&token===generation){saved.value=data.saved;ready.value=true;}}catch(e){if(!disposed&&token===generation)error.value=e.message;}finally{if(token===generation)loading.value=false;}}
async function toggle(){busy.value=true;error.value='';try{saved.value=(await request(path(),{method:saved.value?'DELETE':'PUT'})).saved;window.dispatchEvent(new Event('circle-bookmarks-changed'));}catch(e){error.value=e.message;}finally{busy.value=false;}}
watch(()=>[props.type,props.targetId,props.version],load,{immediate:true});
onMounted(()=>{window.addEventListener('circle-bookmarks-changed',load);window.addEventListener('circle-bookmarks-refresh',load);});
onBeforeUnmount(()=>{disposed=true;generation++;window.removeEventListener('circle-bookmarks-changed',load);window.removeEventListener('circle-bookmarks-refresh',load);});
</script>
