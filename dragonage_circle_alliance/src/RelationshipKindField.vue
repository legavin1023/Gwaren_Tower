<template>
 <div class="relationship-kind-field">
  <label>관계 유형<select v-model="selection" class="form-input" aria-label="관계 유형" required @change="choose"><option v-for="kind in options" :key="kind" :value="kind">{{ kind }}</option></select></label>
  <template v-if="selection==='사용자 지정'"><label>직접 입력<input v-model="custom" class="form-input relationship-custom-input" aria-label="사용자 지정 관계 유형" placeholder="예: 악우, 연구 동료" required maxlength="120" @input="update(custom)" /></label>
  <fieldset class="relationship-color-options"><legend>관계 색상</legend><label style="--relationship-color:#777d87"><input type="radio" :name="colorGroup" value="" :checked="!color" @change="emit('update:color',null)" /><span class="relationship-color-dot" aria-hidden="true"></span>선택 안 함 · 회색</label><label v-for="tone in relationshipPalette" :key="tone.value" :style="{'--relationship-color':tone.value}"><input type="radio" :name="colorGroup" :value="tone.value" :checked="color===tone.value" @change="emit('update:color',tone.value)" /><span class="relationship-color-dot" aria-hidden="true"></span>{{ tone.label.split(' · ')[0] }}</label></fieldset></template>
 </div>
</template>
<script setup>
import {ref,watch} from 'vue';
import {relationshipPalette} from './relationship-theme.mjs';
const colorGroup='relationship-color-'+crypto.randomUUID();
const props=defineProps({modelValue:{type:String,default:''},color:{type:String,default:null}}),emit=defineEmits(['update:modelValue','update:color']);
const options=['친구','연인','가족','동료','사제','라이벌','증오','적대','사용자 지정'];
const standard=value=>options.includes(value)&&value!=='사용자 지정';
const selection=ref(!props.color&&standard(props.modelValue)?props.modelValue:'사용자 지정'),custom=ref(!props.color&&standard(props.modelValue)||props.modelValue==='사용자 지정'?'':props.modelValue);
let lastEmitted;
function update(value){lastEmitted=value;emit('update:modelValue',value);}
function choose(){if(selection.value!=='사용자 지정')emit('update:color',null);update(selection.value==='사용자 지정'?custom.value:selection.value);}
watch(()=>props.modelValue,value=>{if(value===lastEmitted)return;selection.value=!props.color&&standard(value)?value:'사용자 지정';custom.value=!props.color&&standard(value)||value==='사용자 지정'?'':value;});
</script>
