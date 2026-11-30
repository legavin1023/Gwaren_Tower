<template>
 <div class="guarded-image" :class="{'is-covered':covered}">
  <button v-if="covered" type="button" class="secondary-button image-cover" @click.prevent.stop="reveal">{{ warning === 'spoiler' ? '스포일러' : '열람 주의' }}<span v-if="warningText">{{ warningText }}</span><small>눌러서 이미지 보기</small></button>
  <template v-else>
   <a v-if="source" :href="to ? '#'+to : source" :target="to ? undefined : '_blank'" :rel="to ? undefined : 'noopener'" class="guarded-image-link"><img :src="source" :alt="alt" loading="lazy" /></a>
   <span v-else-if="error" role="alert">{{ error }}</span><span v-else>이미지 불러오는 중…</span>
   <button v-if="warning!=='normal'" type="button" class="secondary-button image-rehide" @click.prevent.stop="hide">다시 가리기</button>
  </template>
 </div>
</template>
<script setup>
import {ref,computed,watch,onBeforeUnmount} from 'vue';
import {imageBlob} from './api';
const props=defineProps({path:String,image:String,warning:{type:String,default:'normal'},warningText:{type:String,default:''},alt:{type:String,default:'첨부 이미지'},to:String});
const revealed=ref(false),url=ref(''),error=ref('');let generation=0,disposed=false;
const covered=computed(()=>props.warning!=='normal'&&!revealed.value),source=computed(()=>url.value||props.image||'');
function clear(){generation++;if(url.value)URL.revokeObjectURL(url.value);url.value='';error.value='';}
async function load(){if(covered.value||!props.path||props.image||url.value)return;const token=++generation;try{const value=await imageBlob(props.path);if(disposed||token!==generation||covered.value)URL.revokeObjectURL(value);else url.value=value;}catch(e){if(token===generation)error.value=e.message;}}
function reveal(){revealed.value=true;load();}
function hide(){revealed.value=false;clear();}
watch(()=>[props.path,props.image,props.warning,props.warningText],()=>{revealed.value=false;clear();load();},{immediate:true});
onBeforeUnmount(()=>{disposed=true;clear();});
</script>
