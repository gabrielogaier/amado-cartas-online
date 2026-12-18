// Session records are isolated by role/room/token and by browser tab. The host's
// full snapshot never leaves its browser. Newly opened tabs can resume the latest
// record, while a reload keeps that tab's exact identity.
const PREFIX='amado-cartas-session-v3:';
const POINTER='amado-cartas-current-v3';
const MAX_AGE=7*24*60*60*1000;
let memory=null;
const idOf=s=>PREFIX+s.role+':'+s.code+(s.role==='guest'?':'+s.token:'');
const valid=s=>s?.version===3&&Date.now()-s.savedAt<MAX_AGE&&/^(R|P)[A-F0-9]{24}$/.test(s.code)&&
  (s.role==='host'&&s.room||s.role==='guest'&&/^[A-F0-9]{48}$/.test(s.token));
function tabKey(){try{return sessionStorage.getItem(POINTER);}catch{return null;}}
function record(key){try{return JSON.parse(localStorage.getItem(key)||'null');}catch{return null;}}
export function loadSavedSession(){
  if(valid(memory))return memory;
  try{
    const key=tabKey()||localStorage.getItem(POINTER),s=key&&record(key);
    if(valid(s))return s;
    if(key?.startsWith(PREFIX))localStorage.removeItem(key);
  }catch{}
  return null;
}
export function saveSession(value){
  memory={...value,version:3,savedAt:Date.now()};
  const key=idOf(memory);
  try{
    const previous=tabKey();
    if(previous?.startsWith(PREFIX)&&previous!==key)localStorage.removeItem(previous);
    localStorage.setItem(key,JSON.stringify(memory));localStorage.setItem(POINTER,key);
    try{sessionStorage.setItem(POINTER,key);}catch{}
    // Only a small number of recent local records; no persistent storage in relay.
    const keys=Array.from({length:localStorage.length},(_,i)=>localStorage.key(i)).filter(k=>k?.startsWith(PREFIX));
    for(const k of keys)if(k!==key&&!valid(record(k)))localStorage.removeItem(k);
    return true;
  }catch{return false;}
}
export function forgetSession(){
  const s=loadSavedSession();memory=null;
  try{
    const key=s&&idOf(s);
    if(key){localStorage.removeItem(key);if(localStorage.getItem(POINTER)===key)localStorage.removeItem(POINTER);}
    try{sessionStorage.removeItem(POINTER);}catch{}
  }catch{}
}
