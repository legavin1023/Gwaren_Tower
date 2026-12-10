import test from 'node:test';import assert from 'node:assert/strict';
import {clipboardImageFiles,handleImagePaste} from '../src/clipboard-images.mjs';
import {validateAttachments} from '../src/image.mjs';
const png=new File(['image'],'clipboard.png',{type:'image/png'}),gif=new File(['GIF89a'],'motion.gif',{type:'image/gif'});
const item=file=>({kind:'file',type:file.type,getAsFile:()=>file});
test('clipboard image items are attached once even when files duplicates them, with a files fallback',()=>{
 assert.deepEqual(clipboardImageFiles({items:[{kind:'string',type:'text/html'},item(png),item(gif)],files:[png,gif]}),[png,gif]);
 assert.deepEqual(clipboardImageFiles({files:[png,new File(['text'],'x.txt',{type:'text/plain'})]}),[png]);
 assert.deepEqual(clipboardImageFiles({items:[{kind:'file',type:'image/png',getAsFile:()=>null}],files:[png]}),[png]);
 assert.deepEqual(clipboardImageFiles(null),[]);
});
test('image paste consumes the image event, keeps normal text pasting and respects previously handled events',()=>{
 let prevented=0,added=[];
 const paste={clipboardData:{items:[item(png)]},preventDefault(){prevented++;}};
 assert.equal(handleImagePaste(paste,files=>added.push(...files)),true);assert.equal(prevented,1);assert.deepEqual(added,[png]);
 for(const data of [{items:[{kind:'string',type:'text/plain'}]},{items:[item(new File(['x'],'note.txt',{type:'text/plain'}))]},null])assert.equal(handleImagePaste({clipboardData:data,preventDefault(){throw Error('must preserve text');}},()=>assert.fail('not an image')),false);
 assert.equal(handleImagePaste({...paste,defaultPrevented:true},()=>assert.fail('already handled')),false);
});
test('pasted and selected images share the ten-image limit and GIF/file validation without partially adding a batch',()=>{
 let files=Array.from({length:9},()=>png),error='';
 const add=batch=>{try{validateAttachments(batch,files.length);files.push(...batch);}catch(e){error=e.message;}};
 const paste=batch=>handleImagePaste({clipboardData:{items:batch.map(item)},preventDefault(){}},add);
 paste([png,gif]);assert.equal(files.length,9);assert.match(error,/10/);
 paste([gif]);assert.equal(files.length,10);assert.equal(files.at(-1),gif);
 paste([png]);assert.equal(files.length,10);
 files.pop();paste([new File(['x'],'image.svg',{type:'image/svg+xml'})]);assert.equal(files.length,9);assert.match(error,/WebP/);
 const large=new File([new Uint8Array(10*1048576+1)],'large.gif',{type:'image/gif'});paste([large]);assert.equal(files.length,9);assert.match(error,/10MB/);
 files.pop();paste([png,gif]);assert.equal(files.length,10);
});
