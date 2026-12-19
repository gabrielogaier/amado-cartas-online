import test from 'node:test';
import assert from 'node:assert/strict';
import {createDeck} from '../src/core/cards.js';
import {AMADO_DEFAULT,AMADO_ID,normalizeAmadoConfig} from '../src/games/amado-rules.js';
import {createGame,beginRound,applyAction,projectGame,arrangeAmadoMeld,amadoMeldInfo} from '../src/games/amado.js';
import {Room} from '../src/core/room.js';

const roster=n=>Array.from({length:n},(_,i)=>({id:'p'+i,name:'Pessoa '+i}));
const deck=createDeck();
const card=(r,s='♠',copy=0)=>deck.find(c=>c.rank===r&&c.suit===s&&c.id.startsWith(copy+':'));
const seq=(r,s='♠')=>r.map(x=>card(x,s));
const aces=deck.filter(x=>x.rank==='A');
const ids=cards=>cards.map(x=>x.id);
function fixture(options={},mode=4){
  const s=createGame(roster(mode),options.target||3000,undefined,options);
  s.turn=0;s.firstPlayer=0;s.firstDrawAvailable=false;s.firstDrawId=null;
  return s;
}
function allCards(s){return [...s.stock,...s.discard,...s.dead.flat(),...Object.values(s.hands).flat(),...s.teams.flatMap(t=>t.melds.flat())];}
function conserved(s){const all=allCards(s);assert.equal(all.length,104);assert.equal(new Set(ids(all)).size,104);}
test('Amado padrão: distribuição sem lixo inicial, sorteio, troca inicial e privacidade em 1x1/2x2',()=>{
 for(const n of [2,4]){
  const s=createGame(roster(n));
  assert.equal(s.players.length,n);assert.equal(s.stock.length,104-n*11-22);assert.equal(s.discard.length,0);
  assert.equal(s.turn,(s.dealer+1)%n);conserved(s);
  const p=s.players[s.turn].id,other=s.players[(s.turn+1)%n].id;
  assert.throws(()=>applyAction(s,other,{type:'draw',source:'stock'}),/turno/);
  let t=applyAction(s,p,{type:'draw',source:'stock'});
  const first=t.firstDrawId;
  assert.equal(projectGame(t,p).canExchange,true);assert.equal(projectGame(t,other).canExchange,false);
  t=applyAction(t,p,{type:'exchange'});assert.equal(t.hands[p].length,12);assert.equal(t.discard.at(-1).id,first);
  assert.throws(()=>applyAction(t,p,{type:'exchange'}));conserved(t);
  t=applyAction(t,p,{type:'discard',id:t.hands[p][0].id});conserved(t);
  const v=projectGame(t,other);assert.equal(v.discardCount,2);assert.equal(v.discard.length,1);
  assert.equal(v.hands,undefined);assert.equal(v.stock,undefined);assert.equal(v.dead,undefined);assert.equal(v.rulesId,AMADO_ID);
 }
});
test('sequências com 2 natural, curinga móvel e canastra de ases',()=>{
 const clean=arrangeAmadoMeld(seq(['2','3','4','5','6','7','8']));
 const low=arrangeAmadoMeld(seq(['A','2','3','4','5','6','7']));
 assert.equal(low.clean,true);assert.equal(amadoMeldInfo(low.cards).bonus,200);
 assert.equal(arrangeAmadoMeld(seq(['Q','K','A'])).clean,true);
 const full=arrangeAmadoMeld(seq(['A','2','3','4','5','6','7','8','9','10','J','Q','K']));
 assert.equal(full.cards.length,13);assert.equal(full.cards[0].rank,'A');assert.equal(full.cards.at(-1).rank,'K');assert.equal(amadoMeldInfo(full.cards).clean,true);
 assert.equal(arrangeAmadoMeld([...full.cards,card('A','♠',1)]),null);
 assert.equal(arrangeAmadoMeld([card('A'),card('A','♠',1),card('3')]),null);
 assert.equal(arrangeAmadoMeld(seq(['K','A','2'])).clean,false); // 2 substitutes Q, not wraparound
 assert.equal(clean.clean,true);assert.equal(amadoMeldInfo(clean.cards).bonus,200);
 const dirty=arrangeAmadoMeld([...seq(['3','4','6','7','8','9']),card('2')]);
 assert.equal(arrangeAmadoMeld([...seq(['3','4','6','7','8','9']),card('2','♥')]),null);
 assert.equal(dirty.clean,false);assert.equal(dirty.locked,false);assert.equal(amadoMeldInfo(dirty.cards).bonus,100);
 assert.equal(arrangeAmadoMeld([card('5','♠'),card('5','♥'),card('5','♦')]),null);
 assert.equal(arrangeAmadoMeld([aces[0],aces[1],card('2')]),null);
 assert.equal(amadoMeldInfo(arrangeAmadoMeld(aces.slice(0,7)).cards).bonus,200);
 let s=fixture();s.phase='play';s.teams[0].melds=[dirty.cards];s.hands.p0=[card('10'),card('J')];
 assert.equal(applyAction(s,'p0',{type:'meld',ids:[card('10').id],index:0}).teams[0].melds[0].length,8);
 s.config.lockWild=true; // Optional previous rule still works when explicitly selected.
 const before=JSON.stringify(s);assert.throws(()=>applyAction(s,'p0',{type:'meld',ids:[card('10').id],index:0}),/trancado/);assert.equal(JSON.stringify(s),before);
 s.config.lockWild=false;
 s.teams[0].melds=[clean.cards];s.hands.p0=[card('9'),card('J')];
 assert.equal(applyAction(s,'p0',{type:'meld',ids:[card('9').id],index:0}).teams[0].melds[0].length,8);
});
test('2 curinga em 5-2-6 pode subir, descer e virar canastra limpa',()=>{
 const s=fixture();s.phase='play';s.drawSource='stock';s.hands.p0=[...seq(['5','2','6','8','7','4','3']),card('J','♥')];
 let t=applyAction(s,'p0',{type:'meld',ids:ids(seq(['5','2','6'])),index:null});
 assert.equal(amadoMeldInfo(t.teams[0].melds[0]).locked,false);
 assert.deepEqual(t.teams[0].melds[0].map(x=>x.rank),['2','5','6']);
 t=applyAction(t,'p0',{type:'meld',ids:ids(seq(['8'])),index:0});
 assert.deepEqual(t.teams[0].melds[0].map(x=>x.rank),['5','6','2','8']);
 t=applyAction(t,'p0',{type:'meld',ids:ids(seq(['7','4'])),index:0});
 assert.deepEqual(t.teams[0].melds[0].map(x=>x.rank),['2','4','5','6','7','8']);
 t=applyAction(t,'p0',{type:'meld',ids:ids(seq(['3'])),index:0});
 assert.deepEqual(t.teams[0].melds[0].map(x=>x.rank),['2','3','4','5','6','7','8']);
 assert.equal(amadoMeldInfo(t.teams[0].melds[0]).clean,true);
 assert.equal(amadoMeldInfo(t.teams[0].melds[0]).bonus,200);
});
test('descarte de 2 tranca apenas o lixo para o próximo jogador, inclusive se a compra for livre',()=>{
 for(const justifiedDiscard of [true,false]){
  let s=fixture({justifiedDiscard});s.phase='play';s.drawSource='stock';
  s.hands.p0=[card('2'),card('J','♥')];s.hands.p1=[...seq(['5','6']),card('4')];
  s.hands.p2=[card('3'),card('5','♠',1),card('K','♥')];
  let t=applyAction(s,'p0',{type:'discard',id:card('2').id});
  assert.equal(t.turn,1);assert.equal(projectGame(t,'p1').discardBlocked,true);
  const buy={type:'buyDiscard',groups:[{ids:ids(seq(['5','6'])),index:null,includeTop:true}]};
  const before=JSON.stringify(t);
  assert.throws(()=>applyAction(t,'p1',{type:'draw',source:'discard'}),/trancada/);
  if(justifiedDiscard)assert.throws(()=>applyAction(t,'p1',buy),/trancada/);
  assert.equal(JSON.stringify(t),before);
  t=applyAction(t,'p1',{type:'draw',source:'stock'});
  t=applyAction(t,'p1',{type:'discard',id:card('4').id});
  assert.equal(t.turn,2);assert.equal(projectGame(t,'p2').discardBlocked,false);
  t=applyAction(t,'p2',justifiedDiscard?{type:'buyDiscard',groups:[{ids:ids([card('3'),card('5','♠',1)]),index:null,includeTop:true}]}:{type:'draw',source:'discard'});
  assert.equal(t.drawSource,'discard');assert.ok(t.hands.p2.some(x=>x.id===card('2').id));
 }
 const s=fixture({lockDiscardTwo:false,justifiedDiscard:false});
 s.discard=[card('2')];assert.equal(projectGame(s,'p0').discardBlocked,false);
 assert.equal(applyAction(s,'p0',{type:'draw',source:'discard'}).drawSource,'discard');
});
test('retomar sala antiga mantém as regras escolhidas antes da nova regra padrão',()=>{
 const room=new Room({name:'Host',mode:2,config:{lockWild:true},code:'TEST'});
 room.add('Convidado');room.act(room.host.id,room.revision,{type:'start'});
 const snap=room.snapshot();delete snap.config.lockDiscardTwo;delete snap.state.config.lockDiscardTwo;
 const restored=Room.restore(snap);
 assert.equal(restored.config.lockWild,true);assert.equal(restored.config.lockDiscardTwo,false);
 assert.deepEqual(restored.state.config,restored.config);
});
test('lixo fechado: compra justificada apenas com topo, nova sequência e encaixe',()=>{
 let s=fixture();s.discard=[card('K','♥'),card('4')];s.hands.p0=[card('3'),card('5'),card('J')];
 assert.equal(projectGame(s,'p0').discard.length,1);assert.equal(projectGame(s,'p0').discard[0].id,card('4').id);
 assert.throws(()=>applyAction(s,'p0',{type:'draw',source:'discard'}),/justificar/);
 const before=JSON.stringify(s);
 assert.throws(()=>applyAction(s,'p0',{type:'buyDiscard',groups:[{ids:[card('K','♥').id,card('5').id],index:null,includeTop:true}]}),/mão/);
 assert.equal(JSON.stringify(s),before);
 let t=applyAction(s,'p0',{type:'buyDiscard',groups:[{ids:ids(seq(['3','5'])),index:null,includeTop:true}]});
 assert.deepEqual(t.teams[0].melds[0].map(x=>x.rank),['3','4','5']);
 assert.deepEqual(ids(t.hands.p0),ids([card('J'),card('K','♥')]));assert.equal(t.discard.length,0);assert.equal(t.drawSource,'discard');
 s.teams[0].melds=[seq(['5','6','7'])];
 t=applyAction(s,'p0',{type:'buyDiscard',groups:[{ids:[],index:0,includeTop:true}]});
 assert.deepEqual(t.teams[0].melds[0].map(x=>x.rank),['4','5','6','7']);
});
test('compra do lixo encaixa topo com cartas da mão ou abre jogo de três cartas contando o topo',()=>{
 let s=fixture();s.discard=[card('K','♥'),card('8')];
 s.hands.p0=[card('7'),card('J','♥')];s.teams[0].melds=[seq(['4','5','6'])];
 const before=JSON.stringify(s);
 // The top cannot fill the gap on its own, but 7 from the hand bridges it.
 assert.throws(()=>applyAction(s,'p0',{type:'buyDiscard',groups:[{ids:[],index:0,includeTop:true}]}),/sequência/);
 assert.throws(()=>applyAction(s,'p0',{type:'buyDiscard',groups:[{ids:[card('7').id],index:null,includeTop:true}]}),/3 cartas/);
 assert.equal(JSON.stringify(s),before);
 let t=applyAction(s,'p0',{type:'buyDiscard',groups:[{ids:[card('7').id],index:0,includeTop:true}]});
 assert.deepEqual(t.teams[0].melds[0].map(x=>x.rank),['4','5','6','7','8']);
 assert.deepEqual(ids(t.hands.p0),ids([card('J','♥'),card('K','♥')]));
 assert.equal(t.drawSource,'discard');assert.equal(t.phase,'play');
});
test('Buraco: topo do lixo é uma carta normal e completa exatamente os 75 pontos',()=>{
 const s=fixture();s.teams[0].openingRequired=75;
 const a=aces.slice(0,3);
 s.discard=[card('2','♥'),card('10','♦')];
 s.hands.p0=[...a,...seq(['8','9'],'♦'),card('K','♥')];
 const groups=[{ids:ids(seq(['8','9'],'♦')),index:null,includeTop:true},{ids:ids(a),index:null}];
 const t=applyAction(s,'p0',{type:'buyDiscard',groups});
 assert.equal(t.teams[0].openingRequired,0);
 assert.equal(t.teams[0].melds.length,2);
 assert.deepEqual(t.teams[0].melds[0].map(x=>x.rank),['8','9','10']);
 assert.deepEqual(ids(t.hands.p0),ids([card('K','♥'),card('2','♥')]));
 assert.equal(t.phase,'play');assert.equal(t.drawSource,'discard');assert.equal(t.discard.length,0);
 const raised=structuredClone(s);raised.teams[0].openingRequired=90;
 const failed=applyAction(raised,'p0',{type:'buyDiscard',groups});
 assert.equal(failed.phase,'draw');assert.equal(failed.teams[0].openingRequired,90);
 assert.deepEqual(failed.discard,raised.discard);assert.deepEqual(failed.hands,raised.hands);
});
test('Buraco: primeira baixada conjunta de um jogador, erro eleva 75 para 90 sem mover cartas',()=>{
 let s=fixture();s.scores=[1500,1499];s=beginRound(s);s.turn=0;s.phase='play';
 assert.equal(s.teams[0].openingRequired,75);assert.equal(s.teams[1].openingRequired,0);
 const a=aces.slice(0,3),b=seq(['8','9','10','J','Q'],'♥');
 s.hands.p0=[...a,...b,card('K','♦')];
 const before=JSON.stringify(s.hands);
 let t=applyAction(s,'p0',{type:'meld',ids:ids(b),index:null});
 assert.equal(t.teams[0].openingRequired,90);assert.equal(t.teams[0].melds.length,0);assert.equal(JSON.stringify(t.hands),before);
 t=applyAction(t,'p0',{type:'meldBatch',groups:[{ids:ids(a),index:null},{ids:ids(b),index:null}]});
 assert.equal(t.teams[0].openingRequired,0);assert.equal(t.teams[0].melds.length,2);assert.equal(t.hands.p0.length,1);
 s=fixture();s.phase='play';s.teams[0].openingRequired=75;
 const exact=seq(['8','9','10'],'♦');
 s.hands.p0=[...a,...exact,card('K','♣')];
 t=applyAction(s,'p0',{type:'meldBatch',groups:[{ids:ids(a),index:null},{ids:ids(exact),index:null}]});
 assert.equal(t.teams[0].openingRequired,0);assert.equal(t.teams[0].melds.length,2);
 s=fixture();s.teams[0].openingRequired=75;s.discard=[card('K','♣'),card('4')];
 s.hands.p0=[card('3'),card('5'),...a,card('Q','♦')];
 const blocked=applyAction(s,'p0',{type:'buyDiscard',groups:[{ids:ids(seq(['3','5'])),index:null,includeTop:true},{ids:ids(a),index:null}]});
 assert.equal(blocked.teams[0].openingRequired,90);assert.equal(blocked.phase,'draw');assert.equal(blocked.discard.length,2);assert.deepEqual(blocked.hands,s.hands);
});
test('morto direto permite continuar; batida exige limpa e não pode decorrer da compra do lixo',()=>{
 let s=fixture();s.phase='play';s.drawSource='discard';s.hands.p0=seq(['3','4','5']);
 let t=applyAction(s,'p0',{type:'meld',ids:ids(s.hands.p0),index:null});
 assert.equal(t.teams[0].deadTaken,true);assert.equal(t.drawSource,'dead');assert.equal(t.phase,'play');assert.equal(t.hands.p0.length,11);
 s=fixture();s.phase='play';s.drawSource='stock';s.teams[0].deadTaken=true;s.hands.p0=[card('J','♣')];
 s.teams[0].melds=[arrangeAmadoMeld([...seq(['3','4','6','7','8','9']),card('2')]).cards];
 assert.throws(()=>applyAction(s,'p0',{type:'discard',id:s.hands.p0[0].id}),/limpa/);
 s.teams[0].melds=[seq(['2','3','4','5','6','7','8'])];s.drawSource='discard';
 assert.throws(()=>applyAction(s,'p0',{type:'discard',id:s.hands.p0[0].id}),/mesa/);
 s.drawSource='stock';s.teams[1].deadTaken=true;s.teams[1].deadPendingPlayer='p1';
 t=applyAction(s,'p0',{type:'discard',id:s.hands.p0[0].id});
 assert.equal(t.result.closingTeam,0);assert.equal(t.result.details[0].bonus,200);assert.equal(t.result.details[1].dead,100);
});
test('morto indireto aguardando turno, reaproveitamento do morto e fim sem descontar mãos',()=>{
 let s=fixture();s.phase='play';s.hands.p0=[card('3')];s.drawSource='stock';
 let t=applyAction(s,'p0',{type:'discard',id:card('3').id});
 assert.equal(t.teams[0].deadPendingPlayer,'p0');assert.equal(t.turn,1);
 for(let i=1;i<=3;i++){
   t=applyAction(t,'p'+i,{type:'draw',source:'stock'});
   t=applyAction(t,'p'+i,{type:'discard',id:t.hands['p'+i][0].id});
 }
 assert.equal(t.turn,0);assert.equal(t.teams[0].deadPendingPlayer,null);
 s=fixture();s.stock=[];s.discard=[];s.phase='draw';s.turn=0;
 t=applyAction(s,'p0',{type:'draw',source:'stock'});
 assert.equal(t.dead.length,1);assert.equal(t.stock.length,10);
 s.dead=[];s.stock=[card('K')];
 t=applyAction(s,'p0',{type:'draw',source:'stock'});
 t=applyAction(t,'p0',{type:'discard',id:t.hands.p0[0].id});
 assert.equal(t.result.closingTeam,null);assert.equal(t.result.details[0].hand,0);assert.equal(t.result.details[1].hand,0);
});
test('configuração de sala Amado é normalizada, pública e aplicada ao motor',()=>{
 const config={...AMADO_DEFAULT,target:5000,aceSets:false,justifiedDiscard:false,hiddenDiscard:false,buraco:false};
 const room=new Room({name:'Host',mode:2,target:5000,config,code:'TEST'});
 const guest=room.add('Convidado');room.act(room.host.id,room.revision,{type:'start'});
 assert.equal(room.view(guest.id).game.config.justifiedDiscard,false);assert.equal(room.view(guest.id).config.target,5000);
 assert.equal(arrangeAmadoMeld(aces.slice(0,3),config),null);
 assert.throws(()=>normalizeAmadoConfig({openingMin:100,penaltyMin:90}));
 assert.throws(()=>normalizeAmadoConfig({buraco:'false'}));
 let s=fixture(config);s.discard=[card('3'),card('5')];
 const t=applyAction(s,'p0',{type:'draw',source:'discard'});assert.equal(t.hands.p0.length,13);
 assert.equal(projectGame(s,'p1').discard.length,2);
});

test('2 natural na ponta pode virar curinga ao completar jogo da mão ou pelo topo do lixo',()=>{
 for(const fromDiscard of [false,true]){
  const s=fixture();
  s.teams[0].melds=[seq(['2','3','4','5'],'♥')];
  s.hands.p0=[card('6','♥'),card('J','♦')];
  const seven=card('7','♥');
  let action;
  if(fromDiscard){
   s.discard=[card('K','♣'),seven];
   action={type:'buyDiscard',groups:[{ids:[],index:0,includeTop:true}]};
  }else{
   s.phase='play';s.drawSource='stock';s.hands.p0.push(seven);
   action={type:'meld',ids:[seven.id],index:0};
  }
  let t=applyAction(s,'p0',action);
  assert.deepEqual(t.teams[0].melds[0].map(x=>x.rank),['3','4','5','2','7']);
  assert.equal(amadoMeldInfo(t.teams[0].melds[0]).clean,false);
  if(fromDiscard){
   assert.equal(t.discard.length,0);assert.equal(t.drawSource,'discard');
   assert.ok(t.hands.p0.some(x=>x.id===card('K','♣').id));
  }
  t=applyAction(t,'p0',{type:'meld',ids:[card('6','♥').id],index:0});
  assert.deepEqual(t.teams[0].melds[0].map(x=>x.rank),['2','3','4','5','6','7']);
  assert.equal(amadoMeldInfo(t.teams[0].melds[0]).clean,true);
 }
});
test('2 natural entre A e 3 não vira curinga, mas o jogo continua extensível',()=>{
 const s=fixture();s.phase='play';s.drawSource='stock';
 s.teams[0].melds=[seq(['A','2','3'])];s.hands.p0=seq(['4','5','J']);
 const before=JSON.stringify(s);
 assert.throws(()=>applyAction(s,'p0',{type:'meld',ids:[card('5').id],index:0}));
 assert.equal(JSON.stringify(s),before);
 const t=applyAction(s,'p0',{type:'meld',ids:[card('4').id],index:0});
 assert.deepEqual(t.teams[0].melds[0].map(x=>x.rank),['A','2','3','4']);
 assert.equal(amadoMeldInfo(t.teams[0].melds[0]).clean,true);
});
test('2 natural na ponta pode transformar canastra limpa em suja',()=>{
 const s=fixture();s.phase='play';s.drawSource='stock';
 s.teams[0].melds=[seq(['2','3','4','5','6','7','8'])];s.hands.p0=seq(['10','J']);
 const t=applyAction(s,'p0',{type:'meld',ids:[card('10').id],index:0});
 assert.deepEqual(t.teams[0].melds[0].map(x=>x.rank),['3','4','5','6','7','8','2','10']);
 assert.equal(amadoMeldInfo(t.teams[0].melds[0]).bonus,100);
});
