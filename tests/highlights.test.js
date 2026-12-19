import test from 'node:test';
import assert from 'node:assert/strict';
import {createDeck} from '../src/core/cards.js';
import {createGame,applyAction,projectGame} from '../src/games/amado.js';
import {emptyHighlights,updateHighlights} from '../src/ui/highlights.js';

const deck=createDeck(),card=(rank,suit='♥')=>deck.find(c=>c.rank===rank&&c.suit===suit);
const seq=(r,s)=>r.map(x=>card(x,s));
const ids=cards=>cards.map(c=>c.id);
const roster=[{id:'p0',name:'A'},{id:'p1',name:'B'}];
function fixture(){
 const s=createGame(roster);s.turn=0;s.firstDrawAvailable=false;s.firstDrawId=null;
 s.hands.p0=seq(['3','4','5','9','J']);s.hands.p1=seq(['3','4','5','K'],'♠');
 s.stock=[card('Q','♦'),card('6')];s.discard=[];return s;
}
function tracker(state,me){
 let revision=0,previous={code:'TEST',me,revision,game:projectGame(state,me)},marks=emptyHighlights();
 return {get marks(){return marks;},previous,
  next(nextState,step=1){const current={...previous,revision:revision+=step,game:projectGame(nextState,me)};
   marks=updateHighlights(previous,current,marks);previous=current;this.previous=current;return marks;
  }};
}
test('compra do monte sinaliza unicamente a carta nova, nunca a distribuição inicial nem a mão adversária',()=>{
 let s=fixture();const a=tracker(s,'p0'),b=tracker(s,'p1');
 assert.equal(updateHighlights(null,a.previous).hand.size,0);
 s=applyAction(s,'p0',{type:'draw',source:'stock'});
 assert.deepEqual([...a.next(s).hand],[[card('6').id,'stock']]);assert.equal(b.next(s).hand.size,0);
 assert.equal(a.next(s,0).received.length,0);assert.equal(a.marks.hand.get(card('6').id),'stock');
 s=applyAction(s,'p0',{type:'meld',ids:ids(seq(['3','4','5'])),index:null});
 assert.deepEqual([...a.next(s).meld],ids(seq(['3','4','5'])));
 assert.deepEqual([...b.next(s).meld],ids(seq(['3','4','5'])));
 s=applyAction(s,'p0',{type:'meld',ids:[card('6').id],index:0});
 assert.equal(a.next(s).hand.size,0);assert.deepEqual([...a.marks.meld],ids(seq(['3','4','5','6'])));
 assert.deepEqual([...b.next(s).meld],ids(seq(['3','4','5','6'])));
 s=applyAction(s,'p0',{type:'discard',id:card('J').id});
 assert.equal(a.next(s).meld.size,4);assert.equal(b.next(s).meld.size,4);
 s=applyAction(s,'p1',{type:'draw',source:'stock'});
 assert.equal(a.next(s).meld.size,0);assert.equal(b.next(s).meld.size,0);
 assert.equal(b.marks.hand.get(card('Q','♦').id),'stock');
 s=applyAction(s,'p1',{type:'meld',ids:ids(seq(['3','4','5'],'♠')),index:null});
 assert.deepEqual([...a.next(s).meld],ids(seq(['3','4','5'],'♠')));
 assert.deepEqual([...b.next(s).meld],ids(seq(['3','4','5'],'♠')));
});
test('lixo justificado marca o topo na mesa e todas as demais cartas recebidas na mão, sem marcar cartas antigas ou o 2 reposicionado',()=>{
 let s=fixture();s.teams[0].melds=[seq(['2','3','4','5'])];s.hands.p0=seq(['6','J']);
 s.discard=[card('9','♠'),card('K','♦'),card('7')];
 const a=tracker(s,'p0'),b=tracker(s,'p1');
 s=applyAction(s,'p0',{type:'buyDiscard',groups:[{ids:[],index:0,includeTop:true}]});
 const next=a.next(s);assert.deepEqual([...next.meld],[card('7').id]);
 assert.deepEqual([...next.hand],[[card('9','♠').id,'discard'],[card('K','♦').id,'discard']]);
 assert.deepEqual([...b.next(s).meld],[card('7').id]);assert.equal(b.marks.hand.size,0);
 s=applyAction(s,'p0',{type:'meld',ids:[card('6').id],index:0});
 assert.deepEqual([...a.next(s).meld],[card('7').id,card('6').id]);assert.equal(a.marks.meld.has(card('2').id),false);
 assert.deepEqual([...b.next(s).meld],[card('7').id,card('6').id]);
});
test('morto recebido por descarte permanece marcado; retomada com lacuna de revisão não marca cartas antigas',()=>{
 let s=fixture();s.phase='play';s.hands.p0=[card('J')];s.dead=[seq(['8','9','10'],'♣'),seq(['8','9','10'],'♦')];
 const a=tracker(s,'p0');
 s=applyAction(s,'p0',{type:'discard',id:card('J').id});
 assert.deepEqual([...a.next(s).hand],ids(seq(['8','9','10'],'♣')).map(id=>[id,'dead']));
 s=applyAction(s,'p1',{type:'draw',source:'stock'});
 assert.equal(a.next(s).hand.size,3);
 s=applyAction(s,'p1',{type:'discard',id:card('K','♠').id});
 assert.equal(a.next(s,2).hand.size,0);
});
