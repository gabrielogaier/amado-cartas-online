// Local notice that the player's turn has begun. Nothing is sent over the network.
export const FLASH_MS=2100;
// Announces each turn once: a pause or reconnection in the middle of it stays silent.
export function turnTracker(){
 let announced=false;
 return (view,connected)=>{
  const g=view?.game;
  if(!g||g.status!=='playing'||g.turnId!==view.me){announced=false;return false;}
  if(announced||!connected||!view.ready)return false;
  return announced=true;
 };
}
// Browsers only allow sound after a touch, and phones suspend it in the background,
// so every gesture makes sure that the audio is ready for the next turn.
let audio=null;
function wakeAudio(){
 try{
  const Context=globalThis.AudioContext||globalThis.webkitAudioContext;if(!Context)return;
  audio??=new Context();
  if(audio.state!=='running')audio.resume().catch(()=>{});
 }catch{/* The visual notice still works. */}
}
export function enableTurnSound(){for(const type of ['pointerup','keydown'])globalThis.addEventListener(type,wakeAudio);}
function note(frequency,start,length){
 const tone=audio.createOscillator(),volume=audio.createGain();
 tone.type='sine';tone.frequency.value=frequency;
 volume.gain.setValueAtTime(.0001,start);
 volume.gain.exponentialRampToValueAtTime(.35,start+.015);
 volume.gain.exponentialRampToValueAtTime(.0001,start+length);
 tone.connect(volume).connect(audio.destination);tone.start(start);tone.stop(start+length);
}
export async function playTurnSound(){
 if(!audio)return;
 const asked=Date.now();
 try{
  if(audio.state!=='running')await audio.resume();
  // Audio released much later would announce a turn that has already passed.
  if(Date.now()-asked>1500)return;
  note(784,audio.currentTime+.02,.35);note(1175,audio.currentTime+.17,.6);
 }catch{/* The visual notice still works. */}
}
