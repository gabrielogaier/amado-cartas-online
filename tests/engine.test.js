import test from 'node:test';
import assert from 'node:assert/strict';
import {createDeck} from '../src/core/cards.js';
import {createGame,applyAction,projectGame,arrangeMeld,meldBonus} from '../src/games/canastra.js';
import {Room} from '../src/core/room.js';
const roster=n=>Array.from({length:n},(_,i)=>({id:'p'+i,name:'Pessoa '+i}));
function allCards(s){return [...s.stock,...s.discard,...s.dead.flat(),...Object.values(s.hands).flat(),...s.teams.flatMap(t=>t.melds.flat())];}
const count=s=>assert.equal(new Set(allCards(s).map(c=>c.id)).size,104);
test('distribuição, privacidade e turnos no 1x1 e no 2x2',()=>{
 for(const mode of [2,4]){
  let s=createGame(roster(mode));
  assert.equal(s.stock.length,104-mode*11-22-1); assert.equal(s.dead.length,2);
  count(s);assert.deepEqual(s.players.map(p=>p.team),mode===2?[0,1]:[0,1,0,1]);
  let v=projectGame(s,'p0');
  assert.equal(v.hand.length,11);assert.equal(v.hands,undefined);assert.equal(v.stock,undefined);assert.equal(v.dead,undefined);
  assert.throws(()=>applyAction(s,'p1',{type:'draw',source:'stock'}));
  const before=JSON.stringify(s);
  assert.throws(()=>applyAction(s,'p0',{type:'discard',id:s.hands.p0[0].id}));
  assert.equal(JSON.stringify(s),before);
  s=applyAction(s,'p0',{type:'draw',source:'stock'});
  assert.equal(s.hands.p0.length,12);
  assert.throws(()=>applyAction(s,'p0',{type:'draw',source:'stock'}));
  s=applyAction(s,'p0',{type:'discard',id:s.hands.p0[0].id});count(s);
  assert.equal(s.turn,1);assert.equal(s.phase,'draw');
  const trash=s.discard.length;
  s=applyAction(s,'p1',{type:'draw',source:'discard'});
  assert.equal(s.hands.p1.length,11+trash);count(s);
 }
});
test('valida sequências, curingas, canastras e valores',()=>{
 const deck=createDeck(1),c=(rank,suit='♠')=>deck.find(c=>c.rank===rank&&c.suit===suit);
 assert.deepEqual(arrangeMeld([c('5'),c('3'),c('4')]).map(c=>c.rank),['3','4','5']);
 assert.ok(arrangeMeld([c('3'),c('5'),c('2','♦')]));
 assert.equal(arrangeMeld([c('3'),c('4','♥'),c('5')]),null);
 assert.equal(arrangeMeld([c('3'),c('3'),c('4')]),null);
 assert.equal(meldBonus(['3','4','5','6','7','8','9'].map(r=>c(r))),200);
 assert.equal(meldBonus(['3','4','5','6','7','8','2'].map(r=>c(r))),100);
});
test('morto direto, morto por descarte, batida e pontuação',()=>{
 const deck=createDeck(),c=r=>deck.find(c=>c.rank===r&&c.suit==='♠');
 let s=createGame(roster(2));s.phase='play';
 s.hands.p0=['3','4','5','6','7','8','9'].map(c);
 s=applyAction(s,'p0',{type:'meld',ids:s.hands.p0.map(c=>c.id),index:null});
 assert.equal(s.hands.p0.length,11);assert.equal(s.teams[0].deadTaken,true);assert.equal(s.phase,'play');
 s.hands.p0=[c('10')];
 s=applyAction(s,'p0',{type:'meld',ids:[c('10').id],index:0});
 assert.equal(s.status,'roundEnd');assert.equal(s.result.closingTeam,0);assert.equal(s.result.details[0].bonus,200);
 let t=createGame(roster(2));t.phase='play';t.hands.p0=[c('J')];
 t=applyAction(t,'p0',{type:'discard',id:c('J').id});
 assert.equal(t.turn,1);assert.equal(t.hands.p0.length,11);assert.equal(t.teams[0].deadTaken,true);
 t.turn=0;t.phase='play';t.hands.p0=[c('Q')];
 assert.throws(()=>applyAction(t,'p0',{type:'discard',id:c('Q').id}),/canastra/);
});
test('sala, assentos, revisões, reconexão, sem token na projeção',()=>{
 let r=new Room({name:'Host',mode:4,target:1000,code:'TEST'});
 const p=[r.host,r.add('B'),r.add('C'),r.add('D')];
 assert.throws(()=>r.add('E'));assert.throws(()=>r.act(p[1].id,r.revision,{type:'start'}));
 r.swap(r.host.id,1);assert.equal(r.players[1].id,p[2].id);
 r.act(r.host.id,r.revision,{type:'start'});
 assert.throws(()=>r.act(r.host.id,r.revision-1,{type:'draw',source:'stock'}));
 r.disconnect(p[1].id);assert.equal(r.ready,false);
 assert.throws(()=>r.act(r.host.id,r.revision,{type:'draw',source:'stock'}));
 assert.throws(()=>r.resume('invalid'));
 r.resume(p[1].token);assert.ok(r.ready);assert.throws(()=>r.resume(p[1].token));
 const projection=JSON.stringify(r.view(p[1].id));
 for(const player of p)assert.ok(!projection.includes(player.token));
});
