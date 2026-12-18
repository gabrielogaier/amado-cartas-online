import {randomCode} from './cards.js';
import {games} from '../games/index.js';
import {AMADO_ID,normalizeAmadoConfig} from '../games/amado-rules.js';
const assert = (condition,message) => {if (!condition) throw new Error(message);};
export function cleanName(value) {
  assert(typeof value==='string','Informe um apelido.');
  const name=value.trim().replace(/[\u0000-\u001f\u007f]/g,'').slice(0,24);
  assert(name.length>0,'Informe um apelido.');
  return name;
}
export class Room {
  constructor({name,mode,target,gameId=AMADO_ID,code,config={}}) {
    this.game=games.get(gameId);
    assert(this.game && this.game.rules.players.includes(mode),'Modalidade inválida.');
    this.config=gameId===AMADO_ID?normalizeAmadoConfig(config,target):null;
    target=this.config?.target??target??3000;
    assert(this.config||[1000,2000,3000,5000].includes(target),'Meta inválida.');
    this.code=code; this.mode=mode; this.target=target; this.gameId=gameId; this.revision=0;
    this.players=[]; this.state=null;
    this.host=this.add(name);
  }
  add(name,token=randomCode(24)) {
    assert(!this.state && this.players.length<this.mode,'Sala cheia ou partida iniciada.');
    const p={id:randomCode(12),token,name:cleanName(name),online:true};
    this.players.push(p); this.revision++; return p;
  }
  resume(token) {
    const player=this.players.find(p=>p.token===token && !p.online);
    assert(player,'Sessão inválida ou já conectada.');
    player.online=true; this.revision++; return player;
  }
  disconnect(id) {
    const p=this.players.find(p=>p.id===id);
    if (!p || p===this.host) return;
    if(p.online){p.online=false;this.revision++;}
  }
  // The host persists the authoritative snapshot, never a guest projection.
  snapshot() {
    return structuredClone({code:this.code,mode:this.mode,target:this.target,gameId:this.gameId,config:this.config,
      revision:this.revision,players:this.players,state:this.state,hostId:this.host.id});
  }
  static restore(data) {
    // Keep existing saved rooms on the rules selected at their creation.
    const config=data.gameId===AMADO_ID?{lockDiscardTwo:false,...data.config}:data.config;
    const room=new Room({name:data.players[0].name,mode:data.mode,target:data.target,gameId:data.gameId,code:data.code,config});
    assert(Array.isArray(data.players)&&data.players.length<=data.mode&&data.players[0].id===data.hostId,'Sessão salva inválida.');
    room.players=structuredClone(data.players).map(p=>({...p,online:p.id===data.hostId}));
    room.host=room.players[0];room.state=structuredClone(data.state);
    if(room.state&&data.gameId===AMADO_ID)room.state.config={...room.config};
    room.revision=data.revision+1;
    return room;
  }
  remove(id,guestId) {
    assert(id===this.host.id&&!this.state,'Só é possível liberar assentos antes da partida.');
    const p=this.players.find(x=>x.id===guestId);
    assert(p&&p!==this.host&&!p.online,'O jogador precisa estar desconectado.');
    this.players=this.players.filter(x=>x.id!==guestId);this.revision++;
  }
  get ready(){return this.players.length===this.mode && this.players.every(p=>p.online);}
  swap(id,index) {
    assert(!this.state && this.players[0].id===id,'Só o anfitrião pode organizar a sala.');
    assert(Number.isInteger(index)&&index>=1&&index<this.players.length-1,'Posição inválida.');
    [this.players[index],this.players[index+1]]=[this.players[index+1],this.players[index]];
    this.revision++;
  }
  act(id,revision,action) {
    assert(this.players.some(p=>p.id===id&&p.online),'Jogador não conectado.');
    assert(revision===this.revision,'A mesa mudou. Tente novamente.');
    assert(action&&typeof action==='object','Ação inválida.');
    if (action.type==='start') {
      assert(id===this.host.id && !this.state && this.ready,'Aguardando todos os jogadores.');
      this.state=this.game.createGame(this.players,this.target,undefined,this.config);
    } else if (action.type==='next') {
      assert(id===this.host.id && this.state?.status==='roundEnd' && this.ready,'Não é possível iniciar a rodada.');
      this.state=this.game.beginRound(this.state);
    } else if (action.type==='rematch') {
      assert(id===this.host.id && this.state?.status==='finished' && this.ready,'Não é possível iniciar a revanche.');
      this.state=this.game.createGame(this.players,this.target,undefined,this.config);
    } else {
      assert(this.state && this.ready,'Partida pausada: aguardando jogadores.');
      this.state=this.game.applyAction(this.state,id,action);
    }
    this.revision++;
  }
  view(id) {
    assert(this.players.some(p=>p.id===id),'Jogador inválido.');
    return {
      code:this.code,mode:this.mode,target:this.target,gameId:this.gameId,config:this.config,revision:this.revision,
      me:id,hostId:this.host.id,ready:this.ready,
      players:this.players.map((p,i)=>({id:p.id,name:p.name,online:p.online,team:i%2})),
      game:this.state?this.game.projectGame(this.state,id):null
    };
  }
}
