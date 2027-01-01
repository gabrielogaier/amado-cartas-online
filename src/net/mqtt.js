// Minimal MQTT 3.1.1 client over WebSocket: one subscription, QoS 0, clean session.
// Enough for the reserve channel without adding a large dependency to the PWA.
import {randomCode} from '../core/cards.js';
const enc=new TextEncoder(),dec=new TextDecoder();
const MAX_PACKET=128*1024,CONNECT_LIMIT=8000,KEEPALIVE=20000;
const text=value=>{const b=enc.encode(value);return [b.length>>8,b.length&255,...b];};
function packet(type,head=[],payload=new Uint8Array()){
  let length=head.length+payload.length;const size=[];
  do{const byte=length%128;length=Math.floor(length/128);size.push(length?byte|128:byte);}while(length);
  const out=new Uint8Array(1+size.length+head.length+payload.length);
  out[0]=type;out.set(size,1);out.set(head,1+size.length);out.set(payload,1+size.length+head.length);
  return out;
}
export class MqttSocket{
  constructor(url,topic,{open,message,close}){
    this.topic=topic;this.handlers={open,message,close};this.buffer=new Uint8Array();
    this.ready=false;this.done=false;this.pong=null;this.pinger=null;
    this.limit=setTimeout(()=>this.close(),CONNECT_LIMIT);
    try{
      const ws=new WebSocket(url,'mqtt');this.ws=ws;ws.binaryType='arraybuffer';
      ws.onopen=()=>this.write(packet(0x10,[...text('MQTT'),4,2,0,60,...text('amado'+randomCode(8))]));
      ws.onmessage=event=>this.read(event.data);
      ws.onclose=ws.onerror=()=>this.close();
    }catch{setTimeout(()=>this.close(),0);}
  }
  write(bytes){if(this.ws?.readyState===1)try{this.ws.send(bytes);}catch{this.close();}}
  publish(topic,value){if(this.ready)this.write(packet(0x30,text(topic),enc.encode(value)));}
  // A suspended phone can keep a dead socket that never reports its closure.
  check(ms=10000){
    if(!this.ready||this.pong)return;
    this.pong=setTimeout(()=>this.close(),ms);this.write(packet(0xC0));
  }
  read(data){
    if(this.done||!(data instanceof ArrayBuffer))return;
    clearTimeout(this.pong);this.pong=null;
    const chunk=new Uint8Array(data),joined=new Uint8Array(this.buffer.length+chunk.length);
    joined.set(this.buffer);joined.set(chunk,this.buffer.length);this.buffer=joined;
    while(!this.done&&this.buffer.length>1){
      let length=0,shift=0,at=1,byte;
      do{
        if(at>=this.buffer.length)return;
        if(at>4){this.close();return;}
        byte=this.buffer[at++];length+=(byte&127)*2**shift;shift+=7;
      }while(byte&128);
      if(length>MAX_PACKET){this.close();return;}
      if(this.buffer.length<at+length)return;
      const type=this.buffer[0],body=this.buffer.slice(at,at+length);
      this.buffer=this.buffer.slice(at+length);this.handle(type,body);
    }
  }
  handle(type,body){
    switch(type>>4){
      case 2:if(body[1])this.close();else this.write(packet(0x82,[0,1,...text(this.topic),0]));break;
      case 9:
        if(body[2]===0x80){this.close();return;}
        clearTimeout(this.limit);this.ready=true;this.pinger=setInterval(()=>this.check(),KEEPALIVE);this.handlers.open();break;
      case 3:{
        const start=2+(body[0]<<8|body[1])+((type>>1&3)?2:0);
        if(start<=body.length)this.handlers.message(dec.decode(body.subarray(start)));
      }
    }
  }
  close(){
    if(this.done)return;
    if(this.ready)this.write(packet(0xE0));
    this.done=true;this.ready=false;clearTimeout(this.limit);clearTimeout(this.pong);clearInterval(this.pinger);
    try{this.ws?.close();}catch{}
    this.handlers.close();
  }
}
