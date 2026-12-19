import {createDeck,shuffle,ranks} from '../core/cards.js';
import {AMADO_ID,AMADO_DEFAULT,normalizeAmadoConfig} from './amado-rules.js';
import {cardValue} from './canastra.js';
export const rules=Object.freeze({id:AMADO_ID,title:'Canastra do Amado',players:[2,4],target:3000,handSize:11,deadSize:11});
const fail=message=>{throw new Error(message);};
const sequence=['A',...ranks]; // Ace can be low or high, never wraps K-A-2.
export function arrangeAmadoMeld(cards,c=AMADO_DEFAULT){
  if(!Array.isArray(cards)||cards.length<3||cards.length>13||new Set(cards.map(x=>x.id)).size!==cards.length)return null;
  if(c.aceSets&&cards.every(x=>x.rank==='A')) return {cards:[...cards].sort((a,b)=>a.suit.localeCompare(b.suit)||a.id.localeCompare(b.id)),kind:'aces',clean:true,locked:false};
  const two=cards.filter(x=>x.rank==='2'),natural=cards.filter(x=>x.rank!=='2');
  if(two.length>1||natural.length<2||natural.some(x=>x.suit!==natural[0].suit))return null;
  const suit=natural[0].suit;
  if(two.length&&c.wildSameSuit&&two[0].suit!==suit)return null;
  const windows=Array.from({length:sequence.length-cards.length+1},(_,i)=>sequence.slice(i,i+cards.length));
  // Each rank can fill one slot. A window contains at most one ace.
  // Consume physical cards by ID, so a duplicate rank cannot fill two slots.
  function tryWindow(slots,values,wild){
    const pool=[...values],ordered=[];
    let usedWild=false;
    for(const rank of slots){
      const index=pool.findIndex(card=>card.rank===rank);
      if(index>=0)ordered.push(pool.splice(index,1)[0]);
      else if(wild&&!usedWild){ordered.push(wild);usedWild=true;}
      else return null;
    }
    return pool.length===0&&(!wild||usedWild)?ordered:null;
  }
  // Prefer a natural placement over a wildcard, including A-2-3.
  if(!two.length||(c.naturalTwo&&two[0].suit===suit)){
    for(const slots of windows){
      const ordered=tryWindow(slots,cards,null);
      if(ordered)return {cards:ordered,kind:'sequence',clean:true,locked:false};
    }
  }
  if(two.length)for(const slots of windows){
    const ordered=tryWindow(slots,natural,two[0]);
    if(ordered)return {cards:ordered,kind:'sequence',clean:false,locked:c.lockWild};
  }
  return null;
}
export function amadoMeldInfo(cards,c=AMADO_DEFAULT){
  // The current canonical placement determines whether the 2 is natural.
  // Extending the meld may rearrange a wildcard into its natural position.
  const wild=cards.find(x=>x.rank==='2');
  const natural=cards.find(x=>x.rank!=='2');
  const i=cards.indexOf(wild);
  const clean=!wild||(c.naturalTwo&&wild.suit===natural?.suit&&cards[i+1]?.rank==='3'&&(i===0||(i===1&&cards[0].rank==='A')));
  return {clean,locked:!clean&&c.lockWild,kind:cards.every(x=>x.rank==='A')?'aces':'sequence',bonus:cards.length>=7?(clean?c.cleanBonus:c.dirtyBonus):0};
}
export function discardBlocked(s){
  return !!s.config.lockDiscardTwo&&s.discard.at(-1)?.rank==='2';
}
function lottery(players,random){
  const pile=shuffle(createDeck(1),random);
  let candidates=players.map((_,i)=>i);
  while(candidates.length>1){
    const draw=candidates.map(i=>({i,card:pile.pop()}));
    if(draw.some(x=>!x.card)) return candidates[0]; // unreachable with a 52-card draw for <=4 players
    const maximum=Math.max(...draw.map(x=>ranks.indexOf(x.card.rank)));
    candidates=draw.filter(x=>ranks.indexOf(x.card.rank)===maximum).map(x=>x.i);
  }
  return candidates[0];
}
export function createGame(players,target,random,config={}){
  if(!rules.players.includes(players.length)||new Set(players.map(p=>p.id)).size!==players.length)fail('A mesa precisa de 2 ou 4 jogadores distintos.');
  const options=normalizeAmadoConfig(config,target);
  const roster=players.map((p,i)=>({id:p.id,name:p.name,team:i%2}));
  return beginRound({players:roster,config:options,target:options.target,scores:[0,0],round:0,dealer:lottery(roster,random)},random);
}
export function beginRound(previous,random){
  const config=normalizeAmadoConfig(previous.config,previous.target);
  const stock=shuffle(createDeck(),random);
  const hands=Object.fromEntries(previous.players.map(p=>[p.id,[]]));
  const dealer=previous.round?(previous.dealer+1)%previous.players.length:previous.dealer;
  const turn=(dealer+1)%previous.players.length;
  for(let i=0;i<rules.handSize;i++)for(let n=0;n<previous.players.length;n++)hands[previous.players[(turn+n)%previous.players.length].id].push(stock.pop());
  const dead=[stock.splice(0,rules.deadSize),stock.splice(0,rules.deadSize)];
  return {...previous,config,dealer,firstPlayer:turn,round:previous.round+1,hands,stock,dead,discard:[],
    teams:previous.scores.map(score=>({melds:[],deadTaken:false,deadPendingPlayer:null,openingRequired:config.buraco&&score>=config.buracoThreshold?config.openingMin:0})),
    turn,phase:'draw',status:'playing',result:null,winner:null,drawSource:null,firstDrawAvailable:config.firstExchange,firstDrawId:null,
    lastAction:`${previous.players[dealer].name} distribuiu. ${previous.players[turn].name} é o mão.`};
}
function scoreRound(s,closingTeam,reason){
  const c=s.config;
  const details=s.teams.map((team,i)=>{
    const cards=team.melds.flat().reduce((sum,x)=>sum+cardValue(x),0);
    const bonus=team.melds.reduce((sum,m)=>sum+amadoMeldInfo(m,c).bonus,0);
    const hand=closingTeam!==null||c.penalizeExhaustedHands?s.players.filter(p=>p.team===i).flatMap(p=>s.hands[p.id]).reduce((sum,x)=>sum+cardValue(x),0):0;
    const dead=team.deadTaken&&!(c.pendingDeadPenalty&&closingTeam!==null&&team.deadPendingPlayer)?0:c.unusedDeadPenalty;
    const finish=closingTeam===i?c.finishBonus:0;
    return {cards,bonus,hand,dead,finish,total:cards+bonus-hand-dead+finish};
  });
  s.scores=s.scores.map((n,i)=>n+details[i].total);
  s.status=Math.max(...s.scores)>=s.target&&s.scores[0]!==s.scores[1]?'finished':'roundEnd';
  s.winner=s.status==='finished'?(s.scores[0]>s.scores[1]?0:1):null;
  s.result={reason,closingTeam,details};s.lastAction=reason;
}
function refillStock(s){
  if(!s.stock.length&&s.config.recycleDead&&s.dead.length){s.stock=s.dead.shift();s.lastAction+=' Um morto restante virou monte.';}
}
function emptyHand(s,p,discarded){
  if(s.hands[p.id].length)return false;
  const team=s.teams[p.team];
  if(!team.deadTaken){
    if(!s.dead.length)fail('Não há morto disponível. Mantenha uma carta na mão.');
    s.hands[p.id]=s.dead.shift();team.deadTaken=true;team.deadPendingPlayer=discarded?p.id:null;
    if(!discarded)s.drawSource='dead';
    s.lastAction+=discarded?' Pegou o morto e aguarda sua vez.':' Pegou o morto e continua sem comprar.';
    return false;
  }
  if(!team.melds.some(m=>m.length>=7&&(!s.config.requireClean||amadoMeldInfo(m,s.config).clean)))fail(s.config.requireClean?'Para bater, sua equipe precisa de uma canastra limpa.':'Para bater, sua equipe precisa de uma canastra.');
  if(s.config.noFinishFromDiscard&&s.drawSource==='discard')fail('Não pode bater com a mesa. Mantenha uma carta na mão.');
  scoreRound(s,p.team,`${p.name} bateu!`);
  return true;
}
function advance(s){
  s.firstDrawAvailable=false;s.firstDrawId=null;
  refillStock(s);
  if(!s.stock.length){scoreRound(s,null,'O monte acabou sem batida.');return;}
  s.turn=(s.turn+1)%s.players.length;s.phase='draw';s.drawSource=null;
  const p=s.players[s.turn];
  if(s.teams[p.team].deadPendingPlayer===p.id)s.teams[p.team].deadPendingPlayer=null;
}
// Each opening is a single host-validated transaction; the hidden discard
// cards cannot be used to justify buying it or to make up opening points.
function prepareGroups(s,p,groups,top=null){
  if(!Array.isArray(groups)||!groups.length||groups.length>12)fail('Informe os jogos da baixada.');
  const team=s.teams[p.team],hand=s.hands[p.id],melds=team.melds.map(m=>[...m]);
  const used=new Set();let topUsed=false,points=0;
  for(const group of groups){
    if(!group||!Array.isArray(group.ids)||group.ids.length>13||new Set(group.ids).size!==group.ids.length||group.ids.some(id=>typeof id!=='string'||used.has(id)))fail('Seleção inválida.');
    const chosen=group.ids.map(id=>hand.find(x=>x.id===id));
    if(chosen.some(x=>!x))fail('Use apenas cartas da sua mão.');
    if(group.includeTop===true){
      if(!top||topUsed)fail('A carta de cima do lixo só pode ser usada uma vez.');
      if(group.index===null&&chosen.length<2)fail('Um jogo novo precisa ter pelo menos 3 cartas no total, incluindo o topo.');
      chosen.push(top);topUsed=true;
    }
    if(!chosen.length)fail('Selecione cartas para baixar.');
    const index=group.index;
    if(index!==null&&(!Number.isInteger(index)||index<0||index>=team.melds.length))fail('Jogo inexistente.');
    if(index!==null&&amadoMeldInfo(melds[index],s.config).locked)fail('Esse jogo está trancado pelo curinga.');
    const old=index===null?[]:melds[index];
    const next=arrangeAmadoMeld([...old,...chosen],s.config);
    if(!next)fail(s.config.aceSets?'Faça uma sequência válida do mesmo naipe ou um jogo de ases sem curinga.':'Faça uma sequência válida do mesmo naipe.');
    // A natural 2 on the lower end may become a joker; only A-2-3 pins it.
    if(index!==null&&old[0]?.rank==='A'&&old[1]?.rank==='2'&&old[2]?.rank==='3'&&amadoMeldInfo(old,s.config).clean&&!next.clean)fail('O 2 natural entre o ás e o 3 deve permanecer na sua posição.');
    if(index===null)melds.push(next.cards);else melds[index]=next.cards;
    for(const id of group.ids)used.add(id);
    points+=chosen.reduce((sum,x)=>sum+cardValue(x),0);
  }
  if(top&&!topUsed)fail('Justifique a compra usando a carta do topo.');
  return {melds,used,points};
}
function applyGroups(s,p,groups,top=null){
  const plan=prepareGroups(s,p,groups,top),team=s.teams[p.team];
  if(team.openingRequired>0&&plan.points<team.openingRequired){
    const required=team.openingRequired;
    team.openingRequired=Math.max(required,s.config.penaltyMin);
    s.lastAction=`${p.name} tentou abrir com ${plan.points} de ${required} pontos. A abertura agora exige ${team.openingRequired} pontos.`;
    return false;
  }
  team.melds=plan.melds;team.openingRequired=0;
  s.hands[p.id]=s.hands[p.id].filter(x=>!plan.used.has(x.id));
  return true;
}
export function applyAction(state,playerId,action){
  if(!action||typeof action!=='object')fail('Ação inválida.');
  if(state.status!=='playing')fail('A rodada terminou.');
  const p=state.players[state.turn];
  if(p.id!==playerId)fail('Aguarde seu turno.');
  const s=structuredClone(state),hand=s.hands[p.id],c=s.config;
  if(action.type==='draw'){
    if(s.phase!=='draw')fail('Você já comprou neste turno.');
    if(action.source==='stock'){
      refillStock(s);
      if(!s.stock.length){scoreRound(s,null,'O monte acabou sem batida.');return s;}
      const drawn=s.stock.pop();hand.push(drawn);
      s.drawSource='stock';s.firstDrawId=s.firstDrawAvailable?drawn.id:null;
      s.lastAction=`${p.name} comprou do monte.`;
    }else if(action.source==='discard'){
      if(discardBlocked(s))fail('A mesa está trancada pelo 2 descartado. Compre do monte.');
      if(c.justifiedDiscard)fail('Selecione cartas ou um jogo para justificar o topo do lixo.');
      if(!s.discard.length)fail('O lixo está vazio.');
      hand.push(...s.discard.splice(0));s.drawSource='discard';s.firstDrawAvailable=false;s.firstDrawId=null;
      s.lastAction=`${p.name} comprou o lixo.`;
    }else fail('Monte inválido.');
    s.phase='play';return s;
  }
  if(action.type==='buyDiscard'){
    if(s.phase!=='draw'||!c.justifiedDiscard||!s.discard.length)fail('Não é possível comprar o lixo agora.');
    if(discardBlocked(s))fail('A mesa está trancada pelo 2 descartado. Compre do monte.');
    const top=s.discard.at(-1);
    if(!applyGroups(s,p,action.groups,top))return s;
    s.discard.pop();s.hands[p.id].push(...s.discard.splice(0));
    s.phase='play';s.drawSource='discard';s.firstDrawAvailable=false;s.firstDrawId=null;
    s.lastAction=`${p.name} justificou e comprou o lixo.`;
    emptyHand(s,p,false);return s;
  }
  if(s.phase!=='play')fail('Compre antes de jogar.');
  if(action.type==='exchange'){
    if(!s.firstDrawAvailable||!s.firstDrawId||s.drawSource!=='stock')fail('A troca da primeira carta não está disponível.');
    refillStock(s);if(!s.stock.length)fail('Não há outra carta para comprar.');
    const index=hand.findIndex(x=>x.id===s.firstDrawId);if(index<0)fail('Carta inicial não encontrada.');
    s.discard.push(hand.splice(index,1)[0]);hand.push(s.stock.pop());
    s.firstDrawAvailable=false;s.firstDrawId=null;s.lastAction=`${p.name} trocou a primeira carta.`;return s;
  }
  if(action.type==='meld'||action.type==='meldBatch'){
    const groups=action.type==='meld'?[{ids:action.ids,index:action.index}]:action.groups;
    if(!applyGroups(s,p,groups))return s;
    s.firstDrawAvailable=false;s.firstDrawId=null;s.lastAction=`${p.name} baixou ou completou jogo(s).`;
    emptyHand(s,p,false);return s;
  }
  if(action.type==='discard'){
    const index=hand.findIndex(x=>x.id===action.id);if(index<0)fail('Selecione uma carta da sua mão.');
    s.discard.push(hand.splice(index,1)[0]);s.lastAction=`${p.name} descartou.`;
    if(discardBlocked(s))s.lastAction=`${p.name} descartou um 2 e trancou a mesa para o próximo jogador.`;
    if(emptyHand(s,p,true))return s;
    advance(s);return s;
  }
  fail('Ação desconhecida.');
}
export function projectGame(s,id){
  const me=s.players.find(x=>x.id===id);if(!me)fail('Jogador não autorizado.');
  return {rulesId:AMADO_ID,config:s.config,players:s.players.map(p=>({...p,count:s.hands[p.id].length})),
    hand:s.hands[id],team:me.team,turnId:s.players[s.turn].id,phase:s.phase,status:s.status,
    stockCount:s.stock.length,deadCount:s.dead.length,discardCount:s.discard.length,discardBlocked:discardBlocked(s),discard:s.config.hiddenDiscard?s.discard.slice(-1):s.discard,
    teams:s.teams,scores:s.scores,target:s.target,round:s.round,result:s.result,winner:s.winner,lastAction:s.lastAction,
    dealerId:s.players[s.dealer].id,firstPlayerId:s.players[s.firstPlayer].id,
    canExchange:s.players[s.turn].id===id&&s.firstDrawAvailable&&s.firstDrawId!==null};
}
export const amado={rules,createGame,beginRound,applyAction,projectGame};
