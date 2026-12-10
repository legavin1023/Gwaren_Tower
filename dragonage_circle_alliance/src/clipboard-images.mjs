// Clipboard items and files often describe the same image. Read one source only.
export function clipboardImageFiles(data){
 if(!data)return [];
 const items=Array.from(data.items||[]).filter(item=>item.kind==='file'&&item.type?.startsWith('image/')).map(item=>item.getAsFile()).filter(Boolean);
 return items.length?items:Array.from(data.files||[]).filter(file=>file.type?.startsWith('image/'));
}
export function handleImagePaste(event,addImages){
 if(event.defaultPrevented)return false;
 const files=clipboardImageFiles(event.clipboardData);
 if(!files.length)return false; // Keep ordinary text and links available to the textarea.
 event.preventDefault();
 addImages(files);
 return true;
}
