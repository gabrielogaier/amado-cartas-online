// Optional HTTPS mailbox transport. Cards are encrypted in the browser.
import {randomCode} from '../core/cards.js';
const enc=new TextEncoder(),dec=new TextDecoder();
const base=()=>String(globalThis.AMADO_NETWORK_CONFIG?.relayUrl||import.meta.env?.VITE_AMADO_RELAY_URL||'').replace(/\/+$/,'');
export const relayAvailable=()=>/^https:\/\//i.test(base())||/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(base());
export const bytesTo64=bytes=>btoa(Array.from(bytes,b=>String.fromCharCode(b)).join(''));
export const from64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
// Authenticated envelopes bound to the sender, the recipient and the message number.
export function sealer(key,context){
  const aad=(from,to,n)=>enc.encode(context+':'+from+':'+to+':'+n);
  return {
    async seal(from,to,n,value){
      const iv=crypto.getRandomValues(new Uint8Array(12));
      const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(from,to,n)},key,enc.encode(JSON.stringify(value)));
      return {iv:bytesTo64(iv),data:bytesTo64(new Uint8Array(data))};
    },
    async open(from,to,n,value){
      const data=await crypto.subtle.decrypt({name:'AES-GCM',iv:from64(value.iv),additionalData:aad(from,to,n)},key,from64(value.data));
      return JSON.parse(dec.decode(data));
    }
  };
}
export async function relayCrypto(code){
  const hash=async value=>new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(value)));
  const room=Array.from(await hash('amado-relay-room-v1:'+code),b=>b.toString(16).padStart(2,'0')).join('');
  const key=await crypto.subtle.importKey('raw',await hash('amado-relay-key-v1:'+code),'AES-GCM',false,['encrypt','decrypt']);
  return {room,...sealer(key,room)};
}
export class Events{
  handlers=new Map();
  on(name,fn){const f=this.handlers.get(name)||[];f.push(fn);this.handlers.set(name,f);return this;}
  emit(name,...args){for(const fn of this.handlers.get(name)||[])fn(...args);}
}
class Link extends Events{
  constructor(peer,remote){super();this.peer=peer;this.remote=remote;this.open=true;}
  send(value){if(this.open)this.peer.enqueue(this.remote,value);}
  close(){if(!this.open)return;this.open=false;this.peer.links.delete(this.remote);this.emit('close');}
}
export class RelayPeer extends Events{
  constructor({code,host,secret}){
    super();this.code=code;this.host=host;this.id=host?'host':randomCode(12);this.secret=secret||randomCode(24);
    this.epoch=randomCode(12);this.links=new Map();this.out=[];this.cursor=0;this.counter=0;this.open=false;
    this.closed=false;this.controller=null;this.timer=null;this.chain=Promise.resolve();
    this.crypto=relayCrypto(code);
    this.schedule(0);
  }
  connect(){
    const link=new Link(this,'host');this.links.set('host',link);setTimeout(()=>{if(link.open&&!this.closed)link.emit('open');},0);return link;
  }
  enqueue(to,value){
    if(this.closed)return;
    this.chain=this.chain.then(async()=>{
      if(this.closed)return;
      // Limit per-client queues; overflow triggers a clean reconnect and resync.
      if(this.out.length>=48)throw Error('queue full');
      const n=++this.counter,cipher=await (await this.crypto).seal(this.id,to,n,value);
      this.out.push({to,n,...cipher});
      if(!this.controller)this.schedule(0);
    }).catch(()=>this.fail());
  }
  schedule(ms){clearTimeout(this.timer);if(!this.closed)this.timer=setTimeout(()=>this.poll(),ms);}
  fail(){if(!this.closed)this.emit('error',{type:'relay'});}
  async poll(){
    if(this.closed||this.controller)return;
    const controller=new AbortController();this.controller=controller;
    const timeout=setTimeout(()=>controller.abort(),12000);
    try{
      const c=await this.crypto;
      const outgoing=this.out.slice(0,12);
      const response=await fetch(base()+'/v1/exchange/'+c.room,{
        method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',credentials:'omit',signal:controller.signal,
        body:JSON.stringify({id:this.id,secret:this.secret,epoch:this.epoch,ack:this.cursor,outgoing})
      });
      if(!response.ok)throw Error('relay HTTP '+response.status);
      const result=await response.json();if(this.closed)return;
      this.out=this.out.filter(x=>x.n>result.accepted);
      if(!this.open){this.open=true;this.emit('open');}
      for(const envelope of result.messages){
        if(envelope.seq<=this.cursor)continue;
        this.cursor=envelope.seq;
        try{
          const value=await c.open(envelope.from,this.id,envelope.n,envelope);
          if(this.closed)return;
          let link=this.links.get(envelope.from);
          if(!link&&this.host){link=new Link(this,envelope.from);this.links.set(envelope.from,link);this.emit('connection',link);}
          if(link?.open)link.emit('data',value);
        }catch{/* Unauthenticated/corrupt ciphertext is not a game message. */}
      }
    }catch{this.fail();}
    finally{clearTimeout(timeout);this.controller=null;this.schedule(this.out.length?100:1500);}
  }
  destroy(){
    this.closed=true;this.open=false;clearTimeout(this.timer);this.controller?.abort();
    for(const link of this.links.values())link.close();this.links.clear();this.emit('close');
  }
}
