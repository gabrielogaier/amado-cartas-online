import Peer from 'peerjs';
import {Room} from '../core/room.js';
import {randomCode} from '../core/cards.js';

export const normalizeCode = value => String(value).replace(/[\s-]/g,'').toUpperCase();
export const formatCode = code => code.match(/.{1,6}/g).join('-');
async function address(code) {
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('amado-cartas-v2:'+code));
  return 'amado-cartas-'+Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('').slice(0,40);
}
// Use PeerJS public ICE defaults for the prototype; no project credentials.
// Optional private signaling/ICE config is supplied at runtime.
function peerOptions() {
  const local=globalThis.AMADO_NETWORK_CONFIG;
  return {...(local?.signaling||{}),...(local?.ice?{config:local.ice}:{}),debug:0};
}
const readableError = error => ({
  'peer-unavailable':'Sala não encontrada. Confira o código e se o anfitrião está online.',
  'unavailable-id':'Código ocupado. Crie outra sala.',
  'network':'Falha na conexão com a sinalização.',
  'server-error':'Serviço de sinalização indisponível.',
  'socket-error':'Não foi possível conectar ao serviço de sinalização.',
  'webrtc':'Não foi possível conectar os aparelhos diretamente.'
}[error?.type] || 'Falha de conexão. Confira sua internet e tente novamente.');
const callbacks = opts => ({view:opts.view,status:opts.status,error:opts.error});

export async function hostSession(opts) {
  const code=randomCode(12);
  const room=new Room({...opts,code});
  const peer=new Peer(await address(code),peerOptions());
  const cb=callbacks(opts);
  const links=new Map(), pending=new Set();
  let closed=false;
  const send=(conn,value)=>{if(conn.open) try {conn.send(value);} catch {conn.close();}};
  function publish() {
    cb.view(room.view(room.host.id));
    for(const [conn,id] of links) send(conn,{type:'view',view:room.view(id)});
  }
  function reject(conn,message) {
    send(conn,{type:'error',message});
    setTimeout(()=>conn.close(),300);
  }
  peer.on('open',()=>{cb.status('Sala online');publish();});
  peer.on('error',e=>cb.error(readableError(e)));
  peer.on('disconnected',()=>{
    cb.status('Sinalização desconectada. Reconectando…');
    setTimeout(()=>{if(!closed&&!peer.destroyed&&peer.disconnected) try{peer.reconnect();}catch{}},1500);
  });
  peer.on('connection',conn=>{
    if(closed || links.size+pending.size>=room.mode+3) {conn.close();return;}
    pending.add(conn);
    let calls=0, windowStart=Date.now();
    const timer=setTimeout(()=>{if(pending.has(conn)) conn.close();},12000);
    const cleanup=()=>{
      clearTimeout(timer);pending.delete(conn);
      if(links.has(conn)){
        room.disconnect(links.get(conn));links.delete(conn);publish();
      }
    };
    conn.on('close',cleanup); conn.on('error',()=>{cleanup();conn.close();});
    conn.on('data',msg=>{
      if(Date.now()-windowStart>1000){windowStart=Date.now();calls=0;}
      if(++calls>12){conn.close();return;}
      if(!msg||typeof msg!=='object'||Array.isArray(msg)){conn.close();return;}
      if(!links.has(conn)){
        if(msg.type!=='hello'||msg.version!==2||msg.code!==code){reject(conn,'Convite inválido ou versão incompatível.');return;}
        try {
          const p=msg.token?room.resume(msg.token):room.add(msg.name);
          clearTimeout(timer);pending.delete(conn);links.set(conn,p.id);
          send(conn,{type:'welcome',token:p.token});publish();
        } catch(e){reject(conn,e.message);}
        return;
      }
      try {
        if(msg.type!=='action') throw new Error('Mensagem inválida.');
        room.act(links.get(conn),msg.revision,msg.action);
        publish();
      }catch(e){send(conn,{type:'error',message:e.message});send(conn,{type:'view',view:room.view(links.get(conn))});}
    });
  });
  return {
    act(action,revision){try{room.act(room.host.id,revision,action);publish();}catch(e){cb.error(e.message);}},
    swap(index){try{room.swap(room.host.id,index);publish();}catch(e){cb.error(e.message);}},
    close(){closed=true;peer.destroy();},
  };
}

export async function guestSession(opts) {
  const code=normalizeCode(opts.code);
  if(!/^[A-F0-9]{24}$/.test(code)) throw new Error('Confira o código de 24 caracteres.');
  const destination=await address(code);
  const peer=new Peer(peerOptions());
  const cb=callbacks(opts);
  let conn,token=null,closed=false,retry,timer,connected=false,terminal=false;
  function schedule(){
    if(closed||terminal||retry) return;
    retry=setTimeout(()=>{retry=null;if(!closed&&!terminal&&!peer.disconnected&&!connected) connect();},1800);
  }
  function connect(){
    if(closed||terminal||connected||conn?.open) return;
    clearTimeout(timer);
    const current=peer.connect(destination,{reliable:true,serialization:'json'});
    conn=current;
    cb.status(token?'Reconectando à sala…':'Conectando ao anfitrião…');
    timer=setTimeout(()=>{
      if(current!==conn||closed||connected) return;
      cb.error('A conexão direta excedeu o tempo limite. Tente outra rede ou confira o anfitrião.');
      if(!token) terminal=true;
      current.close();schedule();
    },18000);
    current.on('open',()=>current.send({type:'hello',version:2,code,name:opts.name,token}));
    current.on('data',msg=>{
      if(current!==conn||closed||!msg||typeof msg!=='object') return;
      if(msg.type==='welcome'&&typeof msg.token==='string'){
        token=msg.token;connected=true;clearTimeout(timer);cb.status('Conectado à sala');
      }
      if(msg.type==='view'&&connected) cb.view(msg.view);
      if(msg.type==='error'){
        cb.error(String(msg.message).slice(0,200));
        if(!connected){
          // A lobby connection can have been removed before a retry.
          terminal=true;clearTimeout(timer);current.close();
        }
      }
    });
    const disconnected=()=>{
      if(current!==conn||closed) return;
      clearTimeout(timer);connected=false;conn=null;
      cb.status('Conexão perdida. Aguardando anfitrião…');schedule();
    };
    current.on('close',disconnected);
    current.on('error',()=>{current.close();disconnected();});
  }
  peer.on('open',connect);
  peer.on('error',e=>{
    cb.error(readableError(e));
    if(!token && e.type==='peer-unavailable'){terminal=true;clearTimeout(timer);conn?.close();}
    else if(token && !connected){conn?.close();conn=null;schedule();}
  });
  peer.on('disconnected',()=>{
    cb.status('Sinalização desconectada.');
    setTimeout(()=>{if(!closed&&!peer.destroyed&&peer.disconnected)try{peer.reconnect();}catch{}},1500);
  });
  return {
    act(action,revision){
      if(!connected||!conn?.open){cb.error('Não conectado ao anfitrião.');return;}
      conn.send({type:'action',action,revision});
    },
    close(){closed=true;clearTimeout(retry);clearTimeout(timer);peer.destroy();}
  };
}
