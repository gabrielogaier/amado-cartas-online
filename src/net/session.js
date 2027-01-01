import * as PeerJS from 'peerjs';
const Peer=PeerJS.Peer||PeerJS.default?.Peer||PeerJS.default;
const util=PeerJS.util||PeerJS.default?.util;
import {Room} from '../core/room.js';
import {randomCode} from '../core/cards.js';
import {saveSession,forgetSession} from './storage.js';
import {RelayPeer,relayAvailable} from './relay.js';
import {ReservePeer,reserveAvailable} from './reserve.js';

export {loadSavedSession,forgetSession} from './storage.js';
export {relayAvailable} from './relay.js';
export const normalizeCode=value=>String(value).replace(/[\s-]/g,'').toUpperCase();
export const validCode=value=>/^[RP][A-F0-9]{24}$/.test(normalizeCode(value));
export const formatCode=code=>code[0]+'-'+code.slice(1).match(/.{1,6}/g).join('-');
const HEARTBEAT=5000,TIMEOUT=35000;
// How long a guest insists on each path before trying the next one.
const STEP={direct:7000,reserve:12000,https:TIMEOUT};
async function address(code){
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('amado-cartas-v3:'+code));
  return 'amado-cartas-'+Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('').slice(0,40);
}
function peerOptions(){
  const local=globalThis.AMADO_NETWORK_CONFIG;
  const defaults=util.defaultConfig;
  // Also offer TCP on the public TURN endpoints supplied by PeerJS itself. They have no
  // guarantee of service, which is why the reserve channel exists.
  const iceServers=[...defaults.iceServers.map(server=>({...server,urls:[server.urls].flat().flatMap(url=>
    url.startsWith('turn:')&&!url.includes('?')?[url,url+'?transport=tcp']:[url])})),{urls:'stun:stun.cloudflare.com:3478'}];
  return {...(local?.signaling||{}),config:{...defaults,iceServers,...(local?.ice||{})},debug:0};
}
const LABEL={https:'HTTPS',direct:'conexão direta',reserve:'canal reserva'};
const pathsFor=code=>code[0]==='R'?['https']:['direct',...(reserveAvailable()?['reserve']:[])];
const makePeer=(via,code,id,host,secret)=>via==='https'?new RelayPeer({code,host,secret}):
  via==='reserve'?new ReservePeer({code,host}):host?new Peer(id,peerOptions()):new Peer(peerOptions());
const describeError=e=>({
  'peer-unavailable':'Anfitrião não encontrado',
  'unavailable-id':'Sala ainda ocupada por outra aba',
  'network':'Falha de acesso à sinalização',
  'server-error':'Serviço de sinalização indisponível',
  'socket-error':'Conexão de sinalização bloqueada',
  'webrtc':'Falha na conexão WebRTC',
  'browser-incompatible':'Conexão direta indisponível neste navegador',
  'relay':'Intermediador HTTPS indisponível',
  'reserve':'Canal reserva indisponível'
}[e?.type]||'Conexão interrompida');
const send=(conn,value)=>{if(conn?.open)try{conn.send(value);}catch{conn.close();}};
function wake(callback){
  const visible=()=>{if(globalThis.document?.visibilityState==='visible')callback();};
  globalThis.addEventListener?.('online',callback);globalThis.document?.addEventListener('visibilitychange',visible);
  return ()=>{globalThis.removeEventListener?.('online',callback);globalThis.document?.removeEventListener('visibilitychange',visible);};
}
// The host keeps one loop per path, all open at once. A guest has a single loop that
// alternates between the paths and remembers the last one that worked.
function networkLoop({code,id,host,secret,plan,prefer,cb}){
  let peer,timer,openTimer,rejoin,closed=false,delay=1000,tries=0,stable=false,step=Math.max(0,plan.indexOf(prefer));
  const via=()=>plan[step%plan.length];
  const backoff=()=>{const now=delay;delay=Math.min(delay*2,10000);return now;};
  function retry(reason){
    if(closed||timer)return;
    clearTimeout(openTimer);clearTimeout(rejoin);
    const p=peer;peer=null;if(p){cb.down(via());p.destroy();}
    cb.status((typeof reason==='string'?reason:'Conexão interrompida')+' · nova tentativa automática');
    let pause=250;
    if(stable){stable=false;tries=0;}
    else{step++;if(++tries%plan.length===0)pause=backoff();}
    timer=setTimeout(()=>{timer=null;start();},pause);
  }
  function start(){
    if(closed)return;
    const path=via();let opened=false;
    // Live data channels do not depend on signaling, so its failures must not end them.
    const shielded=()=>path==='direct'&&(host?opened:cb.linked());
    try{
      const p=makePeer(path,code,id,host,secret);peer=p;
      cb.status({https:'Acessando intermediador HTTPS…',direct:'Tentando conexão direta…',reserve:'Tentando canal reserva…'}[path]);
      p.on('open',()=>{if(peer===p&&!closed){opened=true;clearTimeout(openTimer);if(host)delay=1000;cb.open(p,path);}});
      p.on('connection',conn=>{if(peer===p&&!closed)cb.connection?.(conn,path);else conn.close();});
      p.on('error',e=>{if(peer===p&&!shielded()&&!(host&&e?.type==='peer-unavailable'))retry(describeError(e));});
      p.on('disconnected',()=>{
        if(peer!==p)return;
        if(!host){if(!shielded())retry();return;}
        cb.offline(path);
        if(path==='direct'){clearTimeout(rejoin);rejoin=setTimeout(()=>{if(peer===p)try{p.reconnect();}catch{retry();}},backoff());}
      });
      p.on('close',()=>{if(peer===p)retry();});
      // Signaling can fail silently before emitting open.
      openTimer=setTimeout(()=>{if(peer===p&&!p.open)retry('Tempo limite da sinalização');},host?TIMEOUT:STEP[path]);
    }catch{retry();}
  }
  const stopWake=wake(()=>{
    if(timer){clearTimeout(timer);timer=null;start();}
    else if(peer?.check)peer.check();
    else if(host&&peer?.disconnected&&!peer.destroyed){clearTimeout(rejoin);try{peer.reconnect();}catch{retry();}}
  });
  start();
  return {retry,good(){delay=1000;stable=true;},close(){
    closed=true;clearTimeout(timer);clearTimeout(openTimer);clearTimeout(rejoin);stopWake();const p=peer;peer=null;p?.destroy();
  }};
}
// Two tabs hosting the same saved room would answer the same guests with diverging tables.
async function holdRoom(code){
  const locks=globalThis.navigator?.locks;if(!locks)return ()=>{};
  const waiting=new AbortController(),timer=setTimeout(()=>waiting.abort(),4000);
  return new Promise((resolve,reject)=>{
    locks.request('amado-cartas-host:'+code,{signal:waiting.signal},()=>new Promise(release=>{clearTimeout(timer);resolve(release);}))
      .catch(e=>{clearTimeout(timer);if(e?.name==='AbortError')reject(Error('Esta sala já está aberta em outra aba deste aparelho.'));else resolve(()=>{});});
  });
}
export async function hostSession(opts){
  const code=opts.saved?.code||((opts.direct||!relayAvailable()?'P':'R')+randomCode(12));
  if(code[0]==='R'&&!relayAvailable())throw Error('Serviço HTTPS não configurado nesta versão.');
  const secret=opts.saved?.secret||randomCode(24);
  const room=opts.saved?Room.restore(opts.saved.room):new Room({...opts,code});
  const release=await holdRoom(code);
  const id=await address(code), links=new Map(), up=new Set();
  let closed=false,online=false,storageWarned=false,note='Preparando conexão…',shown='';
  function refresh(){
    if(closed)return;
    const now=up.size>0||[...links.values()].some(l=>l.id);
    if(now!==online){online=now;opts.connection(online);}
    const paths=['direct','reserve','https'].filter(p=>up.has(p)).map(p=>LABEL[p]).join(' e ');
    const text=!online?note:paths?'Sala online · '+paths:'Jogadores conectados · convites temporariamente indisponíveis';
    if(text!==shown){shown=text;opts.status(text);}
  }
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
    if(link.id&&![...links.values()].some(l=>l.id===link.id)){room.disconnect(link.id);if(!closed){refresh();publish();}}
  }
  function drop(conn){removeLink(conn);conn.close();}
  function reject(conn,message){send(conn,{type:'error',message,fatal:true});setTimeout(()=>drop(conn),2200);}
  function attach(conn,via){
    if(closed){conn.close();return;}
    if(links.size>=room.mode+5){
      // Abandoned attempts must not keep a friend out.
      const stale=[...links].find(([,l])=>!l.id);
      if(!stale){conn.close();return;}
      drop(stale[0]);
    }
    const link={id:null,via,last:Date.now(),calls:0,window:Date.now()};links.set(conn,link);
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
  const nets=pathsFor(code).map(path=>networkLoop({code,id,host:true,secret,plan:[path],cb:{
    status(text){note=text;refresh();},connection:attach,
    open(_,via){up.add(via);refresh();publish();},
    offline(via){up.delete(via);refresh();},
    down(via){up.delete(via);for(const [conn,l] of [...links])if(l.via===via)drop(conn);refresh();}
  }}));
  const prune=()=>{for(const [conn,l] of links)if(Date.now()-l.last>TIMEOUT)drop(conn);};
  const heartbeat=setInterval(prune,HEARTBEAT),stopWake=wake(prune);
  return {
    act(action,revision){try{if(!online)throw Error('Aguardando conexão.');room.act(room.host.id,revision,action);publish();}catch(e){opts.error(e.message);}},
    swap(index){try{room.swap(room.host.id,index);publish();}catch(e){opts.error(e.message);}},
    remove(guestId){try{room.remove(room.host.id,guestId);publish();}catch(e){opts.error(e.message);}},
    close({forget=false}={}){closed=true;clearInterval(heartbeat);stopWake();for(const net of nets)net.close();release();if(forget)forgetSession();else persist();}
  };
}
export async function guestSession(opts){
  const code=normalizeCode(opts.saved?.code||opts.code);
  if(!validCode(code))throw Error('Convite antigo ou inválido. Peça um novo código.');
  if(code[0]==='R'&&!relayAvailable())throw Error('Atualize o aplicativo: conexão HTTPS indisponível.');
  const token=opts.saved?.token||randomCode(24),destination=await address(code);
  let conn,closed=false,connected=false,last=0,revision=null,terminal=false,storageWarned=false,net,stepTimer,path=opts.saved?.via;
  const persist=()=>{if(!saveSession({role:'guest',code,name:opts.name,token,via:path})&&!storageWarned){storageWarned=true;opts.error('Armazenamento indisponível: não feche esta página.');}};
  persist();opts.connection(false);
  function down(){
    clearTimeout(stepTimer);connected=false;revision=null;opts.connection(false);const c=conn;conn=null;c?.close();
  }
  function connect(peer,via){
    if(closed||terminal||conn)return;
    let current;try{current=peer.connect(destination,{reliable:true,serialization:'json'});}catch{net?.retry('Falha ao abrir canal');return;}
    if(!current)return;
    conn=current;last=Date.now();opts.status('Procurando o anfitrião · '+LABEL[via]);
    stepTimer=setTimeout(()=>{if(current===conn&&!connected){down();net?.retry('Sem resposta por '+LABEL[via]);}},STEP[via]);
    const lost=()=>{if(current===conn&&!closed&&!terminal){down();net?.retry();}};
    current.on('open',()=>send(current,{type:'hello',version:3,code,name:opts.name,token}));
    current.on('close',lost);current.on('error',lost);
    current.on('data',msg=>{
      if(current!==conn||closed||!msg||typeof msg!=='object')return;
      last=Date.now();
      if(msg.type==='welcome'&&msg.token===token){connected=true;clearTimeout(stepTimer);path=via;net?.good();persist();opts.status('Conectado · '+LABEL[via]);}
      if(msg.type==='view'&&connected){revision=msg.view.revision;opts.connection(true);opts.view(msg.view);}
      if(msg.type==='error'){
        opts.error(String(msg.message).slice(0,200));
        if(msg.fatal&&!connected){terminal=true;down();net?.close();}
      }
    });
  }
  net=networkLoop({code,id:destination,host:false,plan:pathsFor(code),prefer:path,cb:{status:opts.status,open:connect,down,linked:()=>connected}});
  const heartbeat=setInterval(()=>{
    if(closed||terminal)return;
    if(conn&&Date.now()-last>TIMEOUT){down();net.retry('Canal sem resposta (firewall, rede ou anfitrião offline)');}
    else if(connected){send(conn,{type:'ping',revision});persist();}
  },HEARTBEAT);
  const stopWake=wake(()=>{if(conn&&Date.now()-last>TIMEOUT){down();net.retry();}});
  return {
    act(action,rev){if(!connected||revision===null||!conn?.open){opts.error('Aguardando reconexão ao anfitrião.');return;}send(conn,{type:'action',action,revision:rev});},
    close({forget=false}={}){closed=true;clearInterval(heartbeat);clearTimeout(stepTimer);stopWake();send(conn,{type:'leave'});if(conn?.open)setTimeout(()=>net.close(),code[0]==='R'?2100:200);else net.close();if(forget)forgetSession();else persist();}
  };
}
