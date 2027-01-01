// Which cards changed place between two consecutive projections of the same player.
// Cards this player is not allowed to see travel as null and are drawn face down.
import {sameRound} from './highlights.js';
const pile=g=>g.discardCount??g.discard.length;
const table=g=>g.teams.flatMap(t=>t.melds.flat());

export function cardMoves(previous,next){
 if(!sameRound(previous,next)||next.revision!==previous.revision+1||previous.game.status!=='playing')return [];
 const a=previous.game,b=next.game,actor=a.turnId,mine=actor===next.me;
 const held=new Set(a.hand.map(c=>c.id)),laid=new Set(table(a).map(c=>c.id));
 const oldTop=a.discard.at(-1),newTop=b.discard.at(-1),moves=[];
 const own=c=>held.has(c.id)?'hand':'player';
 for(const card of table(b))if(!laid.has(card.id))moves.push({card,from:card.id===oldTop?.id?'discard':own(card),to:'meld',step:0});
 const usedTop=moves.some(m=>m.from==='discard');
 if(pile(b)>pile(a)&&newTop&&newTop.id!==oldTop?.id)moves.push({card:newTop,from:own(newTop),to:'discard',step:0});
 // Cards received leave after the ones that justified them.
 const step=moves.length?1:0,team=a.players.find(p=>p.id===actor)?.team;
 const tookDead=!a.teams[team]?.deadTaken&&b.teams[team]?.deadTaken,tookPile=pile(a)-pile(b)-(usedTop?1:0);
 const from=tookDead?'dead':pile(b)<pile(a)?'discard':'stock';
 if(mine)for(const card of b.hand.filter(c=>!held.has(c.id)))moves.push({card,from,to:'hand',step});
 else{
  const hidden=(from,count)=>{for(let i=0;i<count;i++)moves.push({card:null,from,to:'player',step});};
  if(tookPile>0)hidden('discard',tookPile);
  if(b.stockCount<a.stockCount)hidden('stock',1);
  if(tookDead)hidden('dead',b.players.find(p=>p.id===actor)?.count||0);
 }
 return moves.map(m=>({...m,actor}));
}
