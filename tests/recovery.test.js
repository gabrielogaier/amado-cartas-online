import test from 'node:test';
import assert from 'node:assert/strict';
import {Room} from '../src/core/room.js';
import {randomCode} from '../src/core/cards.js';
import {createMailbox,createRelayServer} from '../relay/server.mjs';
import {relayCrypto} from '../src/net/relay.js';
import {hostSession,guestSession,loadSavedSession,forgetSession} from '../src/net/session.js';

test('retomada do anfitrião conserva mãos, monte, mortos, mesa, vez e equipes',()=>{
 for(const mode of [2,4]){
  const room=new Room({name:'Host',mode,code:'P'+randomCode()});
  while(room.players.length<mode)room.add('Pessoa '+room.players.length);
  const p=room.players[1];room.disconnect(p.id);
  assert.equal(room.players.length,mode);assert.equal(room.ready,false);
  room.resume(p.token);room.act(room.host.id,room.revision,{type:'start'});
  room.act(room.state.players[room.state.turn].id,room.revision,{type:'draw',source:'stock'});
  const before=room.snapshot(),restored=Room.restore(JSON.parse(JSON.stringify(before)));
  assert.deepEqual(restored.state,before.state);
  assert.ok(restored.revision>before.revision);
  assert.equal(restored.ready,false);
  assert.throws(()=>restored.act(restored.host.id,restored.revision,{type:'draw',source:'stock'}));
  for(const guest of before.players.slice(1))assert.equal(restored.resume(guest.token).id,guest.id);
  assert.equal(restored.ready,true);
  assert.deepEqual(restored.view(p.id).game.hand,before.state.hands[p.id]);
  assert.ok(!JSON.stringify(restored.view(p.id)).includes(p.token));
 }
});

test('relay autentica caixas, deduplica e entrega somente mensagem cifrada',async()=>{
 const code='R'+randomCode(),crypto=await relayCrypto(code),room=crypto.room,mailbox=createMailbox();
 const host={id:'host',secret:randomCode(24),epoch:randomCode(),ack:0,outgoing:[]};
 const guest={id:randomCode(),secret:randomCode(24),epoch:randomCode(),ack:0,outgoing:[]};
 mailbox.exchange(room,host);mailbox.exchange(room,guest);
 const message={type:'view',hand:[{rank:'A',suit:'♥'}]};
 const envelope={to:guest.id,n:1,...await crypto.seal(host.id,guest.id,1,message)};
 mailbox.exchange(room,{...host,outgoing:[envelope]});
 mailbox.exchange(room,{...host,outgoing:[envelope]});
 assert.throws(()=>mailbox.exchange(room,{...guest,secret:randomCode(24)}));
 const received=mailbox.exchange(room,guest).messages;
 assert.equal(received.length,1);assert.ok(!JSON.stringify(received).includes('hand'));
 assert.deepEqual(await crypto.open('host',guest.id,1,received[0]),message);
 await assert.rejects(()=>crypto.open('host',randomCode(),1,received[0]));
 assert.equal(mailbox.exchange(room,{...guest,ack:received[0].seq}).messages.length,0);
});

const wait=async(condition,description)=>{
 const deadline=Date.now()+15000;
 while(Date.now()<deadline){if(condition())return;await new Promise(r=>setTimeout(r,50));}
 throw Error('Tempo limite: '+description);
};

for(const mode of [2,4])test('sessão HTTPS '+mode/2+'x'+mode/2+': pausa, mesmo assento e retomada automática', {timeout:75000}, async()=>{
 const server=createRelayServer();
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 globalThis.AMADO_NETWORK_CONFIG={relayUrl:'http://127.0.0.1:'+server.address().port};
 const sessions=[];let hv,hs,honline=false;
 const guests=[];
 const hostCallbacks={
   view(v){hv=v;hs=loadSavedSession();},status(){},connection(v){honline=v;},error(e){throw Error(e);}
 };
 const guestCallbacks=person=>({view(v){person.view=v;},status(){},connection(v){person.online=v;},error(e){throw Error(e);}});
 try{
   let h=await hostSession({name:'Host',mode,...hostCallbacks,error(){}});sessions.push(h);
   await wait(()=>honline&&hv,'anfitrião');
   for(let i=1;i<mode;i++){
     const person={name:'Amigo '+i};guests.push(person);
     person.session=await guestSession({name:person.name,code:hv.code,...guestCallbacks(person),error(){}});
     person.saved=loadSavedSession();sessions.push(person.session);
     await wait(()=>person.view,'convidado '+i);
   }
   await wait(()=>hv.ready&&guests.every(p=>p.view?.ready),'lobby');
   const guest=guests[0],guestId=guest.view.me;
   h.act({type:'start'},hv.revision);await wait(()=>hv.game&&guests.every(p=>p.view?.game),'distribuição');
   const player=hv.game.turnId===hv.me?h:guests.find(p=>p.view.me===hv.game.turnId).session;
   player.act({type:'draw',source:'stock'},hv.revision);
   await wait(()=>hv.game.phase==='play'&&guests.every(p=>p.view.game.phase==='play'),'compra');
   const before=structuredClone(hs.room.state),hand=structuredClone(guest.view.game.hand);
   guest.session.close();await wait(()=>!hv.ready,'pausa convidado');
   guest.session=await guestSession({name:guest.name,saved:guest.saved,...guestCallbacks(guest),error(){}});sessions.push(guest.session);
   await wait(()=>hv.ready&&guests.every(p=>p.view?.ready&&p.online),'retorno jogador');
   assert.equal(guest.view.me,guestId);assert.deepEqual(guest.view.game.hand,hand);
   const snapshot=hs;h.close();
   h=await hostSession({saved:snapshot,...hostCallbacks,error(){}});sessions.push(h);
   // The host endpoint changes, invalidating each old mailbox. Clients retry
   // automatically, authenticate with their saved token and get the same seat.
   await wait(()=>honline&&hv.ready&&guests.every(p=>p.view?.ready&&p.online&&p.view.revision===hv.revision),'retomada do anfitrião');
   assert.deepEqual(hs.room.state,before);assert.equal(guest.view.me,guestId);assert.deepEqual(guest.view.game.hand,hand);
   for(const person of guests)assert.deepEqual(person.view.game.hand,before.hands[person.view.me]);
 }finally{
   for(const s of sessions)s.close();delete globalThis.AMADO_NETWORK_CONFIG;forgetSession();
   server.closeAllConnections();await new Promise(r=>server.close(r));
 }
});
