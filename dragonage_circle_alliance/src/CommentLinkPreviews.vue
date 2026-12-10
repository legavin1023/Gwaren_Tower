<template>
 <div ref="container" class="comment-link-previews" :aria-label="label">
  <a v-for="card in cards" :key="card.url" class="comment-link-card" :href="card.url" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">
   <img v-if="card.image&&!failedImages[card.url]" :src="card.image" alt="" loading="lazy" referrerpolicy="no-referrer" @error="failedImages[card.url]=true"/>
   <span v-else class="comment-link-symbol" aria-hidden="true">↗</span>
   <span class="comment-link-copy"><span class="comment-link-site">{{card.site}}</span><strong>{{card.title}}</strong><span class="comment-link-description">{{card.description}}</span></span>
  </a>
 </div>
</template>
<script setup>
import {ref,watch,onMounted,onBeforeUnmount} from 'vue';
import {commentLinks,basicPreview,previewProvider,previewImage} from './comment-links.mjs';
import {loadCommentPreview} from './comment-preview-client.mjs';
const props=defineProps({text:{type:String,default:''},label:{type:String,default:'댓글 링크 미리보기'}});
const cards=ref([]),container=ref(null),failedImages=ref({});
let visible=false,observer,revision=0;
async function enrich(version){
 await Promise.all(cards.value.map(async card=>{
  const result=await loadCommentPreview(card.url);
  if(version!==revision||!result)return;
  const at=cards.value.findIndex(c=>c.url===card.url);
  if(at>=0)cards.value[at]={...card,title:result.title||card.title,description:result.description||card.description,image:previewImage(result.image,previewProvider(card.url))};
 }));
}
watch(()=>props.text,()=>{revision++;failedImages.value={};cards.value=commentLinks(props.text).map(basicPreview);if(visible)enrich(revision);},{immediate:true});
onMounted(()=>{
 if(typeof IntersectionObserver==='undefined'){visible=true;enrich(revision);return;}
 observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){visible=true;observer.disconnect();enrich(revision);}},{rootMargin:'150px'});
 observer.observe(container.value);
});
onBeforeUnmount(()=>{revision++;observer?.disconnect();});
</script>
