import test from 'node:test';
import assert from 'node:assert/strict';
import {Room} from '../src/core/room.js';
import {turnTracker} from '../src/ui/turn-alert.js';

test('aviso de vez: uma vez por jogada, para cada jogador, sem repetir em pausas',()=>{
 const room=new Room({name:'Host',mode:2,code:'P'+'A'.repeat(24)}),guest=room.add('Amigo');
 const people=[room.host,guest].map(p=>({id:p.id,began:turnTracker()}));
 const look=(connected=true)=>people.filter(p=>p.began(room.view(p.id),connected)).map(p=>p.id);
 const current=()=>room.state.players[room.state.turn].id;
 const act=action=>room.act(current(),room.revision,action);
 assert.deepEqual(look(),[]);
 room.act(room.host.id,room.revision,{type:'start'});
 const first=current();
 assert.deepEqual(look(false),[],'desconectado não recebe aviso');
 assert.deepEqual(look(),[first]);assert.deepEqual(look(),[]);
 act({type:'draw',source:'stock'});assert.deepEqual(look(),[],'comprar não repete o aviso');
 room.disconnect(guest.id);assert.deepEqual(look(),[]);
 room.resume(guest.token);assert.deepEqual(look(),[],'retomar a mesma vez não repete');
 act({type:'discard',id:room.state.hands[first].at(-1).id});
 const second=current();assert.notEqual(second,first);
 room.disconnect(guest.id);assert.deepEqual(look(),[],'mesa pausada espera');
 room.resume(guest.token);assert.deepEqual(look(),[second]);
 act({type:'draw',source:'stock'});act({type:'discard',id:room.state.hands[second].at(-1).id});
 assert.deepEqual(look(),[first],'a vez seguinte avisa de novo');
});
