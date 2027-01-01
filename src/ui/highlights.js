// Visual feedback is derived only from the player's existing public projection.
// No private hand information is sent to other players.
export const recentLabels=Object.freeze({stock:'Do monte',discard:'Do lixo',dead:'Do morto',meld:'Recém-baixada'});
export const emptyHighlights=()=>({hand:new Map(),meld:new Set(),received:[]});
const cardIds=cards=>new Set(cards.map(c=>c.id));
const tableIds=g=>cardIds(g.teams.flatMap(t=>t.melds.flat()));
const trashCount=g=>g.discardCount??g.discard.length;

// Initial distribution, resume and a new round or room are baselines, not movements.
export function sameRound(previous,next){
 const a=previous?.game,b=next?.game;
 return Boolean(a&&b)&&previous.code===next.code&&previous.me===next.me&&a.round===b.round&&!(a.status!=='playing'&&b.status==='playing');
}
export function updateHighlights(previous,next,current=emptyHighlights()){
 const a=previous?.game,b=next?.game;
 // After missed revisions, a visible card is not evidence that it was just received.
 if(!sameRound(previous,next)||
    next.revision<previous.revision||next.revision>previous.revision+1)return emptyHighlights();
 if(next.revision===previous.revision)return {...current,received:[]};
 const oldHand=cardIds(a.hand),newHand=cardIds(b.hand),oldTable=tableIds(a),newTable=tableIds(b);
 const startedTurn=(a.phase==='draw'&&(b.phase!=='draw'||a.turnId!==b.turnId||a.status!==b.status))||
    (a.turnId!==b.turnId&&b.phase==='play');
 // Keep the previous player's additions visible after their discard.
 // The next confirmed draw clears them, even if no new meld is made.
 const meld=startedTurn?new Set():new Set([...current.meld].filter(id=>newTable.has(id)));
 for(const id of newTable)if(!oldTable.has(id))meld.add(id);

 // Keep received cards marked until the player's next acquisition; remove
 // markers as cards leave their hand. An indirect dead hand remains marked.
 const ownStart=startedTurn&&a.turnId===next.me;
 const received=[...newHand].filter(id=>!oldHand.has(id));
 const hand=ownStart||received.length?new Map():new Map([...current.hand].filter(([id])=>newHand.has(id)));
 if(received.length){
  const tookDead=!a.teams[b.team].deadTaken&&b.teams[b.team].deadTaken;
  const source=tookDead?'dead':trashCount(b)<trashCount(a)?'discard':'stock';
  for(const id of received)hand.set(id,source);
 }
 return {hand,meld,received};
}
