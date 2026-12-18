// Optional zero-dependency HTTPS mailbox behind a reverse proxy (e.g. Tailscale Funnel).
// No persistent game state, no invitation codes, no plaintext cards, no request logging.
import http from 'node:http';
import {timingSafeEqual} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const ROOM_TTL=15*60*1000,ENDPOINT_TTL=90*1000,MAX_BODY=320*1024;
const HEX=(s,n)=>typeof s==='string'&&new RegExp('^[A-F0-9]{'+n+'}$').test(s);
const equals=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const invalid=()=>Object.assign(Error('invalid'),{status:400});
const denied=(status=403)=>Object.assign(Error('denied'),{status});
export function createMailbox({clock=Date.now,maxRooms=16}={}){
  const rooms=new Map();
  function cleanup(){
    const now=clock();
    for(const [key,r] of rooms){
      if(now-r.last>ROOM_TTL){rooms.delete(key);continue;}
      for(const [id,p] of r.peers)if(id!=='host'&&now-p.last>ENDPOINT_TTL)r.peers.delete(id);
    }
  }
  function exchange(key,b){
    cleanup();
    if(!/^[a-f0-9]{64}$/.test(key)||!b||!(b.id==='host'||HEX(b.id,24))||!HEX(b.secret,48)||!HEX(b.epoch,24)||
      !Number.isSafeInteger(b.ack)||b.ack<0||!Array.isArray(b.outgoing)||b.outgoing.length>12)throw invalid();
    for(const m of b.outgoing)if(!m||!(m.to==='host'||HEX(m.to,24))||!Number.isSafeInteger(m.n)||m.n<1||
      typeof m.iv!=='string'||m.iv.length!==16||typeof m.data!=='string'||m.data.length>24000||!(/^[A-Za-z0-9+/=]+$/.test(m.data)))throw invalid();
    const now=clock();let room=rooms.get(key);
    const fresh=()=>({secret:b.secret,epoch:b.epoch,last:now,accepted:0,seq:0,inbox:[]});
    if(!room){
      if(b.id!=='host')throw denied(404);
      if(rooms.size>=maxRooms)throw denied(503);
      room={last:now,peers:new Map()};rooms.set(key,room);
    }
    let peer=room.peers.get(b.id);
    if(peer&&!equals(peer.secret,b.secret))throw denied();
    if(b.id==='host'&&(!peer||peer.epoch!==b.epoch)){
      room.peers.clear();peer=fresh();room.peers.set('host',peer);
    }else if(b.id!=='host'){
      const host=room.peers.get('host');
      if(!host||now-host.last>ENDPOINT_TTL)throw denied(404);
      if(!peer){
        if(room.peers.size>=8)throw denied(429);
        peer=fresh();room.peers.set(b.id,peer);
      }else if(peer.epoch!==b.epoch)throw denied();
    }
    if(!peer)throw denied();
    // Authenticate and acknowledge each mailbox; guests can only message the host.
    if(b.ack>peer.seq)throw invalid();
    peer.inbox=peer.inbox.filter(m=>m.seq>b.ack);
    peer.last=now;room.last=now;
    for(const m of b.outgoing){
      if(m.n<=peer.accepted)continue;
      if(m.n!==peer.accepted+1||m.to===b.id||(b.id!=='host'&&m.to!=='host'))throw invalid();
      const dest=room.peers.get(m.to);
      if(dest){
        if(dest.inbox.length>=24)throw denied(429);
        dest.inbox.push({from:b.id,n:m.n,iv:m.iv,data:m.data,seq:++dest.seq});
      }
      peer.accepted=m.n;
    }
    return {accepted:peer.accepted,messages:peer.inbox.slice(0,16)};
  }
  return {exchange,cleanup};
}
export function createRelayServer({origins=['https://gabrielogaier.github.io'],mailbox=createMailbox()}={}){
  let count=0,window=Date.now();
  const server=http.createServer(async(req,res)=>{
    const origin=req.headers.origin;
    res.setHeader('cache-control','no-store');
    res.setHeader('x-content-type-options','nosniff');
    res.setHeader('vary','Origin');
    const finish=(status,data)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(data));};
    if(Date.now()-window>=60000){window=Date.now();count=0;}
    if(++count>2400)return finish(429,{error:'rate limit'});
    if(origin&&!origins.includes(origin))return finish(403,{error:'origin'});
    if(origin)res.setHeader('access-control-allow-origin',origin);
    const match=/^\/v1\/exchange\/([a-f0-9]{64})$/.exec(req.url||'');
    if(!match)return finish(404,{error:'not found'});
    if(req.method==='OPTIONS'){
      res.setHeader('access-control-allow-methods','POST, OPTIONS');
      res.setHeader('access-control-allow-headers','Content-Type');
      return finish(204,null);
    }
    if(req.method!=='POST'||!String(req.headers['content-type']).startsWith('application/json'))return finish(405,{error:'method'});
    try{
      const chunks=[];let total=0;
      for await(const chunk of req){total+=chunk.length;if(total>MAX_BODY){req.destroy();return;}chunks.push(chunk);}
      const result=mailbox.exchange(match[1],JSON.parse(Buffer.concat(chunks).toString('utf8')));
      finish(200,result);
    }catch(e){finish(e.status||400,{error:'exchange failed'});}
  });
  const timer=setInterval(()=>mailbox.cleanup(),60000);timer.unref();
  server.on('close',()=>clearInterval(timer));
  server.requestTimeout=15000;
  return server;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const port=Number(process.env.PORT||8787);
  const origins=(process.env.ALLOWED_ORIGINS||'https://gabrielogaier.github.io').split(',').map(s=>s.trim());
  createRelayServer({origins}).listen(port,'127.0.0.1',()=>console.log('Relay local pronto na porta '+port));
}
