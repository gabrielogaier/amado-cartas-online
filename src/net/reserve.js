// Reserve channel for networks where WebRTC cannot connect: public MQTT brokers over
// WebSocket, used only as blind couriers. The handshake is sealed with a key derived
// from the invitation; each guest then agrees an exclusive ECDH key with the host, so
// neither the broker nor the other guests listening to the topic can read their cards.
import {randomCode} from '../core/cards.js';
import {Events,relayCrypto,sealer,bytesTo64,from64} from './relay.js';
import {MqttSocket} from './mqtt.js';
const BROKERS=['wss://broker.emqx.io:8084/mqtt','wss://broker.hivemq.com:8884/mqtt','wss://test.mosquitto.org:8081/mqtt'];
const MAX_PENDING=16,GREETING=1500,MAX_DELAY=30000;
const CURVE={name:'ECDH',namedCurve:'P-256'};
const brokers=()=>{const own=globalThis.AMADO_NETWORK_CONFIG?.brokers;return Array.isArray(own)?own:BROKERS;};
export const reserveAvailable=()=>typeof WebSocket==='function'&&brokers().length>0;
async function keyPair(){
  const pair=await crypto.subtle.generateKey(CURVE,false,['deriveBits']);
  return {secret:pair.privateKey,public:bytesTo64(new Uint8Array(await crypto.subtle.exportKey('raw',pair.publicKey)))};
}
async function linkCrypto(own,remote,context){
  const peer=await crypto.subtle.importKey('raw',from64(remote),CURVE,false,[]);
  const shared=new Uint8Array(await crypto.subtle.deriveBits({name:'ECDH',public:peer},own.secret,256));
  const label=new TextEncoder().encode('amado-reserve-link-v1:'+context),seed=new Uint8Array(shared.length+label.length);
  seed.set(shared);seed.set(label,shared.length);
  const key=await crypto.subtle.importKey('raw',await crypto.subtle.digest('SHA-256',seed),'AES-GCM',false,['encrypt','decrypt']);
  return sealer(key,context);
}
class Link extends Events{
  open=false;live=false;crypto=null;broker=null;sent=0;received=0;
  constructor(peer,remote){super();this.peer=peer;this.remote=remote;}
  send(value){if(this.open)this.peer.transmit(this,{value});}
  close(){if(this.crypto&&this.open)this.peer.transmit(this,{end:true});this.finish();}
  finish(){if(this.ended)return;this.ended=true;this.open=false;this.peer.forget(this);this.emit('close');}
}
export class ReservePeer extends Events{
  constructor({code,host}){
    super();this.host=host;this.id=host?'host':randomCode(12);this.open=false;this.closed=false;
    this.links=new Map();this.inbound=Promise.resolve();this.outbound=Promise.resolve();
    this.room=relayCrypto(code);this.own=host?null:keyPair();
    this.brokers=brokers().map(url=>({url,socket:null,delay:1000,timer:null}));
    this.room.then(()=>{for(const b of this.brokers)this.dial(b);}).catch(()=>this.emit('error',{type:'reserve'}));
  }
  topic(room,id){return 'amado-cartas/v1/'+room.room+'/'+id;}
  async dial(broker){
    const room=await this.room;if(this.closed||broker.socket)return;
    clearTimeout(broker.timer);
    const socket=new MqttSocket(broker.url,this.topic(room,this.id),{
      open:()=>{
        broker.delay=1000;
        if(!this.open){this.open=true;this.emit('open');}
        this.greet();
      },
      message:data=>{this.inbound=this.inbound.then(()=>this.receive(broker,data)).catch(()=>{/* Forged, replayed or foreign data. */});},
      close:()=>{broker.socket=null;if(!this.closed)this.lost(broker);}
    });
    broker.socket=socket;
  }
  lost(broker){
    if(this.host){
      // Links survive: both sides compare revisions after the broker returns.
      broker.timer=setTimeout(()=>this.dial(broker),broker.delay);broker.delay=Math.min(broker.delay*2,MAX_DELAY);
    }else for(const link of [...this.links.values()])if(link.broker===broker)link.finish();
    if(this.brokers.some(b=>b.socket&&(!this.open||b.socket.ready)))return;
    const was=this.open;this.open=false;
    if(!this.host)this.emit('error',{type:'reserve'});else if(was)this.emit('disconnected');
  }
  // Called when the page returns to the foreground.
  check(){for(const b of this.brokers)if(b.socket)b.socket.check(4000);else if(this.host)this.dial(b);}
  publish(broker,room,to,message){broker.socket?.publish(this.topic(room,to),JSON.stringify({from:this.id,...message}));}
  connect(){
    const link=new Link(this,'host');this.links.set('host',link);
    this.greeter=setInterval(()=>this.greet(),GREETING);this.greet();return link;
  }
  // The host may still be reaching a broker, so the greeting repeats until an answer arrives.
  async greet(){
    const link=this.links.get('host');if(this.host||!link||link.crypto)return;
    const [room,own]=await Promise.all([this.room,this.own]);
    const sealed=await room.seal(this.id,'host',0,{hello:own.public});
    if(!link.crypto)for(const b of this.brokers)this.publish(b,room,'host',{n:0,...sealed});
  }
  async receive(broker,data){
    if(this.closed)return;
    const m=JSON.parse(data),room=await this.room;
    if(!(this.host?/^[A-F0-9]{24}$/.test(m.from):m.from==='host')||!Number.isSafeInteger(m.n)||m.n<0)return;
    const slot=this.host?this.brokers.indexOf(broker)+':'+m.from:'host';
    let link=this.links.get(slot);
    if(m.n===0){
      const {hello}=await room.open(m.from,this.id,0,m),context=room.room+':'+(this.host?m.from:this.id);
      if(!this.host){
        if(!link||link.crypto)return;
        link.crypto=await linkCrypto(await this.own,hello,context);
        clearInterval(this.greeter);link.broker=broker;link.open=true;
        for(const b of this.brokers)if(b!==broker)b.socket?.close();
        link.emit('open');return;
      }
      if(!link){
        const pending=[...this.links].filter(([,l])=>!l.live);
        if(pending.length>=MAX_PENDING)this.links.delete(pending[0][0]);
        const own=await keyPair();
        link=Object.assign(new Link(this,m.from),{broker,open:true,hello,answer:own.public,crypto:await linkCrypto(own,hello,context)});
        this.links.set(slot,link);
      }
      if(link.hello===hello&&!link.live)this.publish(broker,room,m.from,{n:0,...await room.seal(this.id,m.from,0,{hello:link.answer})});
      return;
    }
    // Strictly increasing numbers under an exclusive key: replays are never delivered.
    if(!link?.crypto||m.n<=link.received)return;
    const body=await link.crypto.open(m.from,this.id,m.n,m);link.received=m.n;
    if(body.end){link.finish();return;}
    if(this.host&&!link.live){link.live=true;this.emit('connection',link);}
    if(link.open)link.emit('data',body.value);
  }
  transmit(link,body){
    this.outbound=this.outbound.then(async()=>{
      const n=++link.sent,sealed=await link.crypto.seal(this.id,link.remote,n,body);
      this.publish(link.broker,await this.room,link.remote,{n,...sealed});
    }).catch(()=>link.finish());
  }
  forget(link){for(const [slot,l] of this.links)if(l===link)this.links.delete(slot);}
  destroy(){
    if(this.closed)return;
    for(const link of [...this.links.values()])link.close();
    this.closed=true;this.open=false;clearInterval(this.greeter);
    for(const b of this.brokers)clearTimeout(b.timer);
    this.outbound.finally(()=>{for(const b of this.brokers)b.socket?.close();});
    this.emit('close');
  }
}
