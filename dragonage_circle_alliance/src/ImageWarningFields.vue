<template>
 <div class="image-warning-fields">
  <label>이미지 안내<select class="form-input" :value="modelValue.warning||'normal'" @change="update('warning',$event.target.value)"><option value="normal">일반</option><option value="spoiler">스포일러</option><option value="sensitive">열람 주의</option></select></label>
  <label>주의 문구 (선택)<input class="form-input" :value="modelValue.warning_text||''" maxlength="160" @input="update('warning_text',$event.target.value)" /></label>
  <small class="muted">열람 전 안내입니다. 공개 범위는 글·장면의 열람 설정을 따릅니다.</small>
 </div>
</template>
<script setup>
const props=defineProps({modelValue:{type:Object,default:()=>({})}}),emit=defineEmits(['update:modelValue']);
function update(key,value){emit('update:modelValue',{...props.modelValue,[key]:value});}
</script>
