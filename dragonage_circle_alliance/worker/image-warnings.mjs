import {fail} from './policy.mjs';
export function imageWarning(warning='normal',warning_text='') {
 if(!['normal','spoiler','sensitive'].includes(warning)||typeof warning_text!=='string'||warning_text.length>160)fail('이미지 주의 설정과 문구(160자 이하)를 확인하세요.');
 return {warning,warning_text:warning_text.trim()};
}
export function attachmentWarnings(value,paths) {
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(path=>!paths.includes(path)))fail('첨부별 주의 설정을 확인하세요.');
 return Object.fromEntries(paths.map(path=>{const entry=value[path]??{};if(typeof entry!=='object'||Array.isArray(entry))fail('첨부별 주의 설정을 확인하세요.');return [path,imageWarning(entry.warning,entry.warning_text)];}));
}
