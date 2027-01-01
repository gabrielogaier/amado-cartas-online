import test from 'node:test';
import assert from 'node:assert/strict';
import {createDeck} from '../src/core/cards.js';
import {createGame,applyAction,projectGame} from '../src/games/amado.js';
import {cardMoves} from '../src/ui/moves.js';

const deck=createDeck(),card=(rank,suit='♥')=>deck.find(c=>c.rank===rank&&c.suit===suit);
const seq=(r,s)=>r.map(x=>card(x,s)),ids=cards=>cards.map(c=>c.id);
function fixture(){
 const s=createGame([{id:'p0',name:'A'},{id:'p1',name:'B'}]);s.turn=0;s.firstDrawAvailable=false;s.firstDrawId=null;
 s.hands.p0=seq(['3','4','5','9','J']);s.hands.p1=seq(['3','4','K'],'♠');
 s.stock=[card('Q','♦'),card('8','♦'),card('6')];s.discard=[];s.dead=[seq(['7','8'],'♣'),seq(['9','10'],'♣')];return s;
}
const shape=moves=>moves.map(m=>[m.card?.id??null,m.from,m.to,m.step]);
// Each player's movements, derived only from what that player can see.
function play(s,id,action){
 const next=applyAction(s,id,action),see=(me,g,revision)=>({code:'T',me,revision,game:projectGame(g,me)});
 return {state:next,mine:cardMoves(see('p0',s,1),see('p0',next,2)),theirs:cardMoves(see('p1',s,1),see('p1',next,2)),missed:cardMoves(see('p0',s,1),see('p0',next,3))};
}
test('movimentos: compra, baixada e descarte saem e chegam no lugar certo, sem revelar cartas ao outro jogador',()=>{
 let r=play(fixture(),'p0',{type:'draw',source:'stock'});
 assert.deepEqual(shape(r.mine),[[card('6').id,'stock','hand',0]]);
 assert.deepEqual(shape(r.theirs),[[null,'stock','player',0]]);assert.equal(r.theirs[0].actor,'p0');
 assert.deepEqual(r.missed,[],'sem movimento quando faltam jogadas intermediárias');
 r=play(r.state,'p0',{type:'meld',ids:ids(seq(['3','4','5'])),index:null});
 assert.deepEqual(shape(r.mine),ids(seq(['3','4','5'])).map(id=>[id,'hand','meld',0]));
 assert.deepEqual(shape(r.theirs),ids(seq(['3','4','5'])).map(id=>[id,'player','meld',0]));
 r=play(r.state,'p0',{type:'discard',id:card('9').id});
 assert.deepEqual(shape(r.mine),[[card('9').id,'hand','discard',0]]);
 assert.deepEqual(shape(r.theirs),[[card('9').id,'player','discard',0]]);
});
test('movimentos: lixo justificado leva o topo à mesa e o resto à mão; morto chega depois da última carta',()=>{
 let s=fixture();s.discard=[card('K','♦'),card('Q','♣'),card('6')];s.hands.p0=seq(['4','5','J']);
 let r=play(s,'p0',{type:'buyDiscard',groups:[{ids:ids(seq(['4','5'])),index:null,includeTop:true}]});
 assert.deepEqual(shape(r.mine),[[card('4').id,'hand','meld',0],[card('5').id,'hand','meld',0],[card('6').id,'discard','meld',0],
  [card('K','♦').id,'discard','hand',1],[card('Q','♣').id,'discard','hand',1]]);
 assert.deepEqual(shape(r.theirs).slice(3),[[null,'discard','player',1],[null,'discard','player',1]]);
 s=fixture();s.phase='play';s.drawSource='stock';s.hands.p0=[card('9')];
 const first=ids(s.dead[0]);r=play(s,'p0',{type:'discard',id:card('9').id});
 assert.deepEqual(shape(r.mine),[[card('9').id,'hand','discard',0],...first.map(id=>[id,'dead','hand',1])]);
 assert.deepEqual(shape(r.theirs),[[card('9').id,'player','discard',0],...first.map(()=>[null,'dead','player',1])]);
});
