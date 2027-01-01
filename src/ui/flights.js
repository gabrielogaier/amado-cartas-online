// Presentation of card movements. Every render rebuilds the table, so flying cards are
// copies on a separate layer and the real card stays transparent until its copy lands.
const FLIGHT=520,STAGGER=70,MAX_SPREAD=560,STEP=260,SLIDE=280,MAX_HIDDEN=6;
const EASE='cubic-bezier(.3,.7,.25,1)';
const arriving=new Map();
const still=()=>document.hidden||!Element.prototype.animate||matchMedia('(prefers-reduced-motion: reduce)').matches;
const box=(left,top,width,height)=>({left,top,width,height});
const face=zone=>zone?.querySelector('.card,.card-back,.empty-pile');

// Position of every identified card, pile and player currently on screen.
function survey(root){
 const cards=new Map(),zones=new Map(),players=new Map();
 for(const zone of root.querySelectorAll('[data-zone]')){
  const r=zone.getBoundingClientRect(),name=zone.dataset.zone;
  if(!zones.has(name))zones.set(name,{el:zone,rect:r});
  for(const el of zone.querySelectorAll('[data-card]')){
   const c=el.getBoundingClientRect();
   // Positions inside the zone ignore page scrolling and banners that push it down.
   cards.set(name+':'+el.dataset.card,{el,rect:c,x:c.left-r.left,y:c.top-r.top+zone.scrollTop});
  }
 }
 for(const el of root.querySelectorAll('[data-player]'))players.set(el.dataset.player,el.getBoundingClientRect());
 return {cards,zones,players};
}
export function beforeRender(root){
 if(still())return null;
 const state=survey(root),top=face(state.zones.get('discard')?.el);
 state.piles=Object.fromEntries(['stock','discard','dead'].map(name=>[name,face(state.zones.get(name)?.el)?.getBoundingClientRect()]));
 state.oldTop=top?.classList.contains('card')?copyOf(top):null;
 return state;
}
function copyOf(el){const c=document.createElement('span');c.className=el.className.replace('selected','');c.innerHTML=el.innerHTML;return c;}
function cardBack(){const c=document.createElement('span');c.className='card-back';c.innerHTML='<span>♠</span>';return c;}
// A hand card scrolled out of sight leaves from, or arrives at, the edge of the hand.
function insideHand(r,hand){
 if(!hand)return r;
 return box(r.left,Math.min(Math.max(r.top,hand.top),hand.top+hand.height-r.height),r.width,r.height);
}
const atPlayer=r=>r&&box(r.left+8,r.top+r.height/2-17,24,34);
function place(base,...nodes){
 const el=document.createElement('div');el.className='flight';
 el.style.cssText=`left:${base.left+scrollX}px;top:${base.top+scrollY}px;width:${base.width}px;height:${base.height}px`;
 el.append(...nodes);document.getElementById('flights').append(el);return el;
}
function fly({from,to,base,nodes,flip,fade,delay,land}){
 const el=place(base,...nodes),at=r=>`translate(${r.left-base.left}px,${r.top-base.top}px) scale(${r.width/base.width})`;
 const timing={duration:FLIGHT,delay,easing:EASE,fill:'both'};
 const motion=el.animate([{transform:at(from),opacity:fade==='in'?0:1},{opacity:1,offset:fade==='out'?.75:.25},{transform:at(to),opacity:fade==='out'?0:1}],timing);
 if(flip){
  el.classList.add('flip');
  nodes[0].animate([{transform:'perspective(600px) rotateY(180deg)'},{transform:'perspective(600px) rotateY(0)'}],timing);
  nodes[1].animate([{transform:'perspective(600px) rotateY(0)'},{transform:'perspective(600px) rotateY(-180deg)'}],timing);
 }
 const done=()=>{el.remove();land?.();};motion.finished.then(done,done);
}
const keep=(root,key,hide)=>{const el=survey(root).cards.get(key)?.el;if(el)el.style.opacity=hide?'0':'';};

export function afterRender(root,before,moves=[]){
 if(!before)return;
 const now=survey(root),hand=now.zones.get('hand')?.rect,played=new Set();
 const offset=Math.min(STAGGER,MAX_SPREAD/Math.max(1,moves.length)),steps={};
 let hidden=0,cover=null;
 for(const {card,from,to,step,actor} of moves){
  if(!card&&++hidden>MAX_HIDDEN)continue;
  const key=card&&to+':'+card.id,target=key&&now.cards.get(key),player=atPlayer(now.players.get(actor));
  const start=from==='hand'?insideHand(before.cards.get('hand:'+card.id)?.rect||before.zones.get('hand')?.rect,before.zones.get('hand')?.rect)
   :from==='player'?player:before.piles[from];
  let end=target?.rect||(to==='player'?player:null);
  if(!start||!end)continue;
  if(to==='hand')end=insideHand(end,hand);
  const order=steps[step]=(steps[step]??-1)+1,delay=step*STEP+order*offset;
  if(!card){fly({from:start,to:end,base:start,nodes:[cardBack()],fade:'out',delay});continue;}
  // Starting from an unknown place in the hand (a prepared opening) keeps the card's own size.
  const origin=start.width>end.width*2.5?box(start.left+start.width/2-end.width/2,start.top,end.width,end.height):start;
  const flip=from==='stock'||from==='dead',nodes=flip?[copyOf(target.el),cardBack()]:[copyOf(target.el)];
  // The previous top stays in the pile, under the counter, until the new card lands.
  if(to==='discard'&&before.oldTop){cover=before.oldTop;cover.classList.add('cover');target.el.before(cover);}
  arriving.set(key,(arriving.get(key)||0)+1);played.add(key);
  const under=to==='discard'?cover:null;
  fly({from:origin,to:end,base:end,nodes,flip,fade:from==='player'?'in':null,delay,land(){
   const left=arriving.get(key)-1;if(left)arriving.set(key,left);else{arriving.delete(key);keep(root,key,false);}
   under?.remove();
  }});
 }
 // Flights outlive re-renders: keep hiding the cards that have not landed yet.
 for(const key of arriving.keys()){const el=now.cards.get(key)?.el;if(el)el.style.opacity='0';}
 for(const [key,{el,x,y}] of now.cards){
  const old=before.cards.get(key);if(!old||played.has(key)||!/^(hand|meld)/.test(key))continue;
  const dx=old.x-x,dy=old.y-y;
  if(Math.abs(dx)+Math.abs(dy)>2)el.animate([{translate:`${dx}px ${dy}px`},{translate:'0 0'}],{duration:SLIDE,easing:EASE});
 }
}
