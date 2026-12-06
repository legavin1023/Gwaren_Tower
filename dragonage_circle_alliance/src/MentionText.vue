<template>
 <span class="prose"><component v-for="(segment,i) in segments" :key="i" :is="segment.kind==='strong'?'strong':segment.kind==='em'?'em':'span'"><template v-for="(part,j) in mentionParts(segment.text,characters||[])" :key="j"><router-link v-if="part.id" :to="'/characters/'+part.id" class="character-themed character-name character-mention" :style="characterTheme((characters||[]).find(c=>c.id===part.id))">@{{part.text}}</router-link><template v-else>{{part.text}}</template></template></component></span>
</template>
<script setup>
import {computed} from 'vue';
import {characterTheme} from './character-theme.mjs';
import {mentionParts} from './domain.mjs';
import {inlineRoleplay} from './roleplay-domain.mjs';
const props=defineProps({text:String,characters:Array});
const segments=computed(()=>inlineRoleplay(String(props.text||'')));
</script>
