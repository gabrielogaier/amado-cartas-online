import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {Aedes} from 'aedes';
import {WebSocketServer,createWebSocketStream} from 'ws';
import {hostSession,guestSession,loadSavedSession,forgetSession} from '../src/net/session.js';
import {relayCrypto} from '../src/net/relay.js';

// A real MQTT broker on loopback. Node has no WebRTC, so the direct path always fails here.
async function startBroker(){
  const aedes=await Aedes.createBroker(),server=http.createServer(),wss=new WebSocketServer({server}),seen=[];
  wss.on('connection',(ws,req)=>aedes.handle(createWebSocketStream(ws),req));
  aedes.on('publish',p=>{if(p.topic.startsWith('amado-cartas/'))seen.push({topic:p.topic,payload:p.payload.toString()});});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  return {seen,url:'ws://127.0.0.1:'+server.address().port,
    publish:m=>new Promise(resolve=>aedes.publish({topic:m.topic,payload:m.payload,qos:0,retain:false},resolve)),
    async stop(){for(const c of wss.clients)c.terminate();await new Promise(r=>aedes.close(r));await new Promise(r=>server.close(r));}};
}
const wait=async(condition,description)=>{
  const deadline=Date.now()+20000;
  while(Date.now()<deadline){if(condition())return;await new Promise(r=>setTimeout(r,25));}
  throw Error('Tempo limite: '+description);
};

test('canal reserva: visitantes entram sem WebRTC, cartas ficam sigilosas e a troca de broker mantém o assento',{timeout:60000},async()=>{
  const brokers=[await startBroker(),await startBroker()],running=new Set(brokers),sessions=[];
  globalThis.AMADO_NETWORK_CONFIG={brokers:brokers.map(b=>b.url)};
  let hv,online=false,hostStatus='';
  const person=name=>({name,errors:[]});
  const callbacks=p=>({view(v){p.view=v;},status(s){p.status=s;},connection(v){p.online=v;},error(e){p.errors.push(e);}});
  try{
    const h=await hostSession({name:'Host',mode:4,view(v){hv=v;},status(s){hostStatus=s;},connection(v){online=v;},error(){}});sessions.push(h);
    await wait(()=>online,'anfitrião pelo canal reserva');
    assert.match(hv.code,/^P/);assert.match(hostStatus,/canal reserva/);
    const guests=['Ana-1','Bia-2','Caio-3'].map(person);
    for(const p of guests){
      p.session=await guestSession({name:p.name,code:hv.code,...callbacks(p)});sessions.push(p.session);
      await wait(()=>p.view,'entrada de '+p.name);
    }
    assert.equal(loadSavedSession().via,'reserve');
    assert.match(guests[0].status,/canal reserva/);
    await wait(()=>hv.ready,'mesa completa');
    h.act({type:'start'},hv.revision);
    await wait(()=>guests.every(p=>p.view.game),'distribuição');

    // Neither the broker nor someone holding the invitation can open a dealt hand.
    const traffic=brokers.flatMap(b=>b.seen.map(m=>({...m,broker:b}))),room=await relayCrypto(hv.code);
    assert.ok(traffic.length>0);
    const wire=traffic.map(m=>m.topic+m.payload).join('\n');
    // The hyphen never occurs in base64, so a match is always plaintext.
    for(const text of ['"rank"','Ana-1',hv.code,hv.code.slice(1)])assert.ok(!wire.includes(text),'texto exposto: '+text);
    for(const m of traffic.map(t=>({...JSON.parse(t.payload),to:t.topic.split('/').at(-1)})).filter(m=>m.n>0))
      await assert.rejects(()=>room.open(m.from,m.to,m.n,m));

    // Replaying everything ever captured changes nothing.
    const revision=hv.revision;
    for(const m of traffic)await m.broker.publish(m);
    await new Promise(r=>setTimeout(r,500));
    assert.equal(hv.revision,revision);assert.ok(hv.ready);

    const turn=()=>hv.game.turnId===hv.me?h:guests.find(p=>p.view.me===hv.game.turnId).session;
    turn().act({type:'draw',source:'stock'},hv.revision);
    await wait(()=>guests.every(p=>p.view.game.phase==='play'),'compra');

    // Losing one broker moves its guests to the other one, in the same seats.
    const seats=guests.map(p=>[p.view.me,structuredClone(p.view.game.hand)]);
    running.delete(brokers[0]);await brokers[0].stop();
    await new Promise(r=>setTimeout(r,300));
    await wait(()=>hv.ready&&guests.every(p=>p.online&&p.view.ready&&p.view.revision===hv.revision),'retorno pelo outro broker');
    guests.forEach((p,i)=>assert.deepEqual([p.view.me,p.view.game.hand],seats[i]));
    assert.ok(guests.every(p=>!p.errors.includes('Sala cheia ou partida iniciada.')));

    // An explicit exit reaches the host at once.
    guests[0].session.close();await wait(()=>!hv.ready,'saída de visitante');
  }finally{
    for(const s of sessions)s.close();
    await new Promise(r=>setTimeout(r,400));
    for(const b of running)await b.stop();
    delete globalThis.AMADO_NETWORK_CONFIG;forgetSession();
  }
});

test('sem canal algum, o anfitrião é avisado e a sala permanece salva',{timeout:20000},async()=>{
  globalThis.AMADO_NETWORK_CONFIG={brokers:['ws://127.0.0.1:9']};
  const states=[],notes=[];
  const h=await hostSession({name:'Host',mode:2,view(){},status(s){notes.push(s);},connection(v){states.push(v);},error(){}});
  try{
    await wait(()=>notes.some(s=>/nova tentativa/.test(s)),'aviso');
    assert.ok(!states.includes(true));assert.equal(loadSavedSession().role,'host');
  }finally{h.close();delete globalThis.AMADO_NETWORK_CONFIG;forgetSession();}
});
