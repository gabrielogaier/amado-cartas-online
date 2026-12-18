import * as PeerJS from 'peerjs';
const Peer=PeerJS.Peer||PeerJS.default?.Peer||PeerJS.default;
const util=PeerJS.util||PeerJS.default?.util;
import {Room} from '../core/room.js';
import {randomCode} from '../core/cards.js';
import {saveSession,forgetSession} from './storage.js';
import {RelayPeer,relayAvailable} from './relay.js';

export {loadSavedSession,forgetSession} from './storage.js';
export {relayAvailable} from './relay.js';
export const normalizeCode=value=>String(value).replace(/[\s-]/g,'').toUpperCase();
export const validCode=value=>/^[RP][A-F0-9]{24}$/.test(normalizeCode(value));
export const formatCode=code=>code[0]+'-'+code.slice(1).match(/.{1,6}/g).join('-');
const HEARTBEAT=5000,TIMEOUT=35000;
async function address(code){
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('amado-cartas-v3:'+code));
  return 'amado-cartas-'+Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('').slice(0,40);
}
function peerOptions(relayOnly=false){
  const local=globalThis.AMADO_NETWORK_CONFIG;
  const defaults=util.defaultConfig;
  // Also offer TCP on the public TURN endpoints supplied by PeerJS itself.
  const iceServers=defaults.iceServers.map(server=>({...server,urls:[server.urls].flat().flatMap(url=>
    url.startsWith('turn:')&&!url.includes('?')?[url,url+'?transport=tcp']:[url])}));
  return {...(local?.signaling||{}),config:{...defaults,iceServers,...(local?.ice||{}),
    ...(relayOnly?{iceTransportPolicy:'relay'}:{})},debug:0};
}
const label=code=>code[0]==='R'?'HTTPS':'WebRTC';
const makePeer=(code,id,host,secret,relayOnly)=>code[0]==='R'?new RelayPeer({code,host,secret}):host?new Peer(id,peerOptions()):new Peer(peerOptions(relayOnly));
const describeError=e=>({
  'peer-unavailable':'Anfitrião não encontrado',
  'unavailable-id':'Sala ainda ocupada por outra aba',
  'network':'Falha de acesso à sinalização',
  'server-error':'Serviço de sinalização indisponível',
  'socket-error':'Conexão de sinalização bloqueada',
  'webrtc':'Falha na conexão WebRTC',
  'relay':'Intermediador HTTPS indisponível'
}[e?.type]||'Conexão interrompida');
const send=(conn,value)=>{if(conn?.open)try{conn.send(value);}catch{conn.close();}};
function wake(callback){
  const visible=()=>{if(globalThis.document?.visibilityState==='visible')callback();};
  globalThis.addEventListener?.('online',callback);globalThis.document?.addEventListener('visibilitychange',visible);
  return ()=>{globalThis.removeEventListener?.('online',callback);globalThis.document?.removeEventListener('visibilitychange',visible);};
}
function networkLoop(code,id,host,secret,cb){
  let peer,timer,openTimer,closed=false,delay=1000,attempt=0;
  function retry(reason){
    if(closed||timer)return;
    clearTimeout(openTimer);const p=peer;peer=null;if(p){cb.down();p.destroy();}
    cb.status((typeof reason==='string'?reason:'Conexão interrompida')+' · nova tentativa automática');
    timer=setTimeout(()=>{timer=null;start();},delay);delay=Math.min(delay*2,10000);
  }
  function start(){
    if(closed)return;
    try{
      const relayOnly=!host&&attempt++%2===1;
      const p=makePeer(code,id,host,secret,relayOnly);peer=p;
      cb.status(code[0]==='R'?'Acessando intermediador HTTPS…':relayOnly?'Tentando conexão por TURN (relay)…':'Conectando à sinalização WebRTC…');
      p.on('open',()=>{if(peer===p&&!closed){clearTimeout(openTimer);if(host)delay=1000;cb.open(p);}});
      p.on('connection',conn=>{if(peer===p&&!closed)cb.connection?.(conn);else conn.close();});
      p.on('error',e=>{if(peer===p&&!(host&&e?.type==='peer-unavailable'))retry(describeError(e));});
      p.on('disconnected',()=>{if(peer===p)retry();});
      p.on('close',()=>{if(peer===p)retry();});
      // Signaling can fail silently before emitting open.
      openTimer=setTimeout(()=>{if(peer===p&&!p.open)retry('Tempo limite da sinalização');},TIMEOUT);
    }catch{retry();}
  }
  const stopWake=wake(()=>{if(timer){clearTimeout(timer);timer=null;start();}});
  start();
  return {retry,good(){delay=1000;},close(){closed=true;clearTimeout(timer);clearTimeout(openTimer);stopWake();const p=peer;peer=null;p?.destroy();}};
}
export async function hostSession(opts){
  const code=opts.saved?.code||((opts.direct||!relayAvailable()?'P':'R')+randomCode(12));
  if(code[0]==='R'&&!relayAvailable())throw Error('Serviço HTTPS não configurado nesta versão.');
  const secret=opts.saved?.secret||randomCode(24);
  const room=opts.saved?Room.restore(opts.saved.room):new Room({...opts,code});
  const id=await address(code), links=new Map();
  let closed=false,online=false,storageWarned=false;
  function persist(){
    if(!saveSession({role:'host',code,secret,name:room.host.name,room:room.snapshot()})&&!storageWarned){
      storageWarned=true;opts.error('Armazenamento indisponível: não feche esta página.');
    }
  }
  function publish(){
    persist();opts.view(room.view(room.host.id));
    for(const [conn,link] of links)if(link.id)send(conn,{type:'view',view:room.view(link.id)});
  }
  function removeLink(conn){
    const link=links.get(conn);if(!link)return;
    links.delete(conn);
    if(link.id&&![...links.values()].some(l=>l.id===link.id)){room.disconnect(link.id);if(!closed)publish();}
  }
  function drop(conn){removeLink(conn);conn.close();}
  function reject(conn,message){send(conn,{type:'error',message,fatal:true});setTimeout(()=>drop(conn),2200);}
  function attach(conn){
    if(closed||links.size>=room.mode+5){conn.close();return;}
    const link={id:null,last:Date.now(),calls:0,window:Date.now()};links.set(conn,link);
    conn.on('close',()=>removeLink(conn));conn.on('error',()=>drop(conn));
    conn.on('data',msg=>{
      if(!links.has(conn)||!msg||typeof msg!=='object'||Array.isArray(msg))return;
      if(Date.now()-link.window>1000){link.window=Date.now();link.calls=0;}
      if(++link.calls>24){drop(conn);return;}
      link.last=Date.now();
      if(!link.id){
        if(msg.type!=='hello'||msg.version!==3||msg.code!==code||!/^[A-F0-9]{48}$/.test(msg.token)){reject(conn,'Convite inválido. Atualize o aplicativo.');return;}
        try{
          let p=room.players.find(p=>p.token===msg.token&&p!==room.host);
          if(p){
            for(const [old,l] of links)if(old!==conn&&l.id===p.id){links.delete(old);old.close();}
            if(p.online)room.disconnect(p.id);
            p=room.resume(msg.token);
          }else p=room.add(msg.name,msg.token);
          link.id=p.id;persist();send(conn,{type:'welcome',token:p.token});publish();
        }catch(e){reject(conn,e.message);}
        return;
      }
      if(msg.type==='ping'){send(conn,{type:'pong',revision:room.revision});if(msg.revision!==room.revision)send(conn,{type:'view',view:room.view(link.id)});return;}
      if(msg.type==='leave'){drop(conn);return;}
      try{
        if(!online||msg.type!=='action')throw Error('Aguardando conexão.');
        room.act(link.id,msg.revision,msg.action);publish();
      }catch(e){send(conn,{type:'error',message:e.message});send(conn,{type:'view',view:room.view(link.id)});}
    });
  }
  persist();opts.connection(false);opts.view(room.view(room.host.id));
  const net=networkLoop(code,id,true,secret,{
    status:opts.status,connection:attach,
    open(){online=true;opts.connection(true);opts.status('Sala online · '+label(code));publish();},
    down(){online=false;opts.connection(false);for(const conn of [...links.keys()])drop(conn);if(!closed)publish();}
  });
  const prune=()=>{for(const [conn,l] of links)if(Date.now()-l.last>TIMEOUT)drop(conn);};
  const heartbeat=setInterval(prune,HEARTBEAT),stopWake=wake(prune);
  return {
    act(action,revision){try{if(!online)throw Error('Aguardando conexão.');room.act(room.host.id,revision,action);publish();}catch(e){opts.error(e.message);}},
    swap(index){try{room.swap(room.host.id,index);publish();}catch(e){opts.error(e.message);}},
    remove(guestId){try{room.remove(room.host.id,guestId);publish();}catch(e){opts.error(e.message);}},
    close({forget=false}={}){closed=true;clearInterval(heartbeat);stopWake();net.close();if(forget)forgetSession();else persist();}
  };
}
export async function guestSession(opts){
  const code=normalizeCode(opts.saved?.code||opts.code);
  if(!validCode(code))throw Error('Convite antigo ou inválido. Peça um novo código.');
  if(code[0]==='R'&&!relayAvailable())throw Error('Atualize o aplicativo: conexão HTTPS indisponível.');
  const token=opts.saved?.token||randomCode(24),destination=await address(code);
  let conn,closed=false,connected=false,last=0,revision=null,terminal=false,storageWarned=false,net;
  const persist=()=>{if(!saveSession({role:'guest',code,name:opts.name,token})&&!storageWarned){storageWarned=true;opts.error('Armazenamento indisponível: não feche esta página.');}};
  persist();opts.connection(false);
  function down(){
    connected=false;revision=null;opts.connection(false);const c=conn;conn=null;c?.close();
  }
  function connect(peer){
    if(closed||terminal)return;
    let current;try{current=peer.connect(destination,{reliable:true,serialization:'json'});}catch{net?.retry('Falha ao abrir canal');return;}
    conn=current;last=Date.now();opts.status('Aguardando anfitrião · '+label(code));
    const lost=()=>{if(current===conn&&!closed&&!terminal){down();net?.retry();}};
    current.on('open',()=>send(current,{type:'hello',version:3,code,name:opts.name,token}));
    current.on('close',lost);current.on('error',lost);
    current.on('data',msg=>{
      if(current!==conn||closed||!msg||typeof msg!=='object')return;
      last=Date.now();
      if(msg.type==='welcome'&&msg.token===token){connected=true;net?.good();persist();opts.status('Conectado · '+label(code));}
      if(msg.type==='view'&&connected){revision=msg.view.revision;opts.connection(true);opts.view(msg.view);}
      if(msg.type==='error'){
        opts.error(String(msg.message).slice(0,200));
        if(msg.fatal&&!connected){terminal=true;down();net?.close();}
      }
    });
  }
  net=networkLoop(code,destination,false,null,{status:opts.status,open:connect,down});
  const heartbeat=setInterval(()=>{
    if(closed||terminal)return;
    if(conn&&Date.now()-last>TIMEOUT){down();net.retry('Canal sem resposta (firewall, rede ou anfitrião offline)');}
    else if(connected){send(conn,{type:'ping',revision});persist();}
  },HEARTBEAT);
  const stopWake=wake(()=>{if(conn&&Date.now()-last>TIMEOUT){down();net.retry();}});
  return {
    act(action,rev){if(!connected||revision===null||!conn?.open){opts.error('Aguardando reconexão ao anfitrião.');return;}send(conn,{type:'action',action,revision:rev});},
    close({forget=false}={}){closed=true;clearInterval(heartbeat);stopWake();send(conn,{type:'leave'});if(conn?.open)setTimeout(()=>net.close(),code[0]==='R'?2100:200);else net.close();if(forget)forgetSession();else persist();}
  };
}
