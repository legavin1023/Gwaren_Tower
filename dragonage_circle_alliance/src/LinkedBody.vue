<template>
 <div class="linked-body">
  <template v-for="(block,index) in blocks" :key="index">
   <MentionText :text="block.text" :characters="characters"/>
   <CommentLinkPreviews v-if="block.links.length" :text="block.links.join('\n')" :label="label"/>
  </template>
 </div>
</template>
<script setup>
import {computed,defineAsyncComponent} from 'vue';
import MentionText from './MentionText.vue';
import {linkPreviewBlocks} from './comment-links.mjs';
const CommentLinkPreviews=defineAsyncComponent(()=>import('./CommentLinkPreviews.vue'));
const props=defineProps({text:{type:String,default:''},characters:{type:Array,default:()=>[]},label:{type:String,default:'링크 미리보기'}});
const blocks=computed(()=>linkPreviewBlocks(props.text));
</script>
