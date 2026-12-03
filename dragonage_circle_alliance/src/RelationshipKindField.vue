<template>
 <div class="relationship-kind-field">
  <label>관계 유형<select v-model="selection" class="form-input" aria-label="관계 유형" required @change="choose"><option v-for="kind in options" :key="kind" :value="kind">{{ kind }}</option></select></label>
  <label v-if="selection==='사용자 지정'">직접 입력<input v-model="custom" class="form-input" aria-label="사용자 지정 관계 유형" placeholder="예: 악우, 연구 동료" required maxlength="120" @input="update(custom)" /></label>
 </div>
</template>
<script setup>
import {ref,watch} from 'vue';
const props=defineProps({modelValue:{type:String,default:''}}),emit=defineEmits(['update:modelValue']);
const options=['친구','연인','가족','동료','사제','라이벌','적대','사용자 지정'];
const standard=value=>options.includes(value)&&value!=='사용자 지정';
const selection=ref(standard(props.modelValue)?props.modelValue:'사용자 지정'),custom=ref(standard(props.modelValue)||props.modelValue==='사용자 지정'?'':props.modelValue);
let lastEmitted;
function update(value){lastEmitted=value;emit('update:modelValue',value);}
function choose(){update(selection.value==='사용자 지정'?custom.value:selection.value);}
watch(()=>props.modelValue,value=>{if(value===lastEmitted)return;selection.value=standard(value)?value:'사용자 지정';custom.value=standard(value)||value==='사용자 지정'?'':value;});
</script>
