import test from 'node:test';
import assert from 'node:assert/strict';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
test('Workers compatibility rejects error redirect mode while manual blocks redirect forwarding',async()=>{
 const calls=[];
 const runtime=new Miniflare(convertV4MiniflareOptions({modules:true,compatibilityDate:'2026-11-16',script:`export default {async fetch(){const result={};for(const mode of ['error','manual']){try{const response=await fetch('https://push.example.test/send',{method:'POST',headers:{Authorization:'test-only'},body:'fake',redirect:mode});result[mode]={status:response.status};}catch(error){result[mode]={error:error.message};}}return Response.json(result);}};`,outboundService:async request=>{calls.push(request.url);return new Response(null,{status:307,headers:{Location:'https://untrusted.example.test/redirect'}});}}));
 try{const response=await runtime.dispatchFetch('http://localhost');const result=await response.json();assert.match(result.error.error,/redirect|error/i);assert.equal(result.manual.status,307);assert.deepEqual(calls,['https://push.example.test/send']);}
 finally{await runtime.dispose();}
});
