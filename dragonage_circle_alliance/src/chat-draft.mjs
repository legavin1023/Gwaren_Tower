// In-memory and member-scoped: preserve unsent text when switching chat views.
const drafts=new Map();
export function getChatDraft(memberId){return drafts.get(memberId)||{body:'',requestId:'',pendingBody:''};}
export function saveChatDraft(memberId,value){drafts.set(memberId,{...value});}
export function clearChatDraft(memberId){drafts.delete(memberId);}
