import {createDeck, shuffle} from '../core/cards.js';

export const rules = Object.freeze({
  id: 'canastra-br-v1', title: 'Canastra aberta', players: [2,4],
  handSize: 11, deadSize: 11, target: 3000, cleanBonus: 200,
  dirtyBonus: 100, finishBonus: 100, unusedDeadPenalty: 100
});
const sequence = ['3','4','5','6','7','8','9','10','J','Q','K','A'];
const fail = message => { throw new Error(message); };
export function cardValue(card) {
  return card.rank === '2' ? 20 : card.rank === 'A' ? 15 : Number(card.rank) <= 7 ? 5 : 10;
}
// One wildcard at most, no duplicate natural rank, same suit, Ace high.
export function arrangeMeld(cards) {
  if (cards.length < 3 || cards.length > sequence.length) return null;
  const wild = cards.filter(c => c.rank === '2');
  const natural = cards.filter(c => c.rank !== '2');
  if (wild.length > 1 || natural.length < 2 || natural.some(c => c.suit !== natural[0].suit)) return null;
  const map = new Map(natural.map(c => [c.rank,c]));
  if (map.size !== natural.length) return null;
  for (let start = 0; start <= sequence.length - cards.length; start++) {
    const slots = sequence.slice(start, start + cards.length);
    if (natural.some(c => !slots.includes(c.rank))) continue;
    const missing = slots.filter(rank => !map.has(rank));
    if (missing.length === wild.length) return slots.map(rank => map.get(rank) || wild[0]);
  }
  return null;
}
export function meldBonus(cards) {
  return cards.length < 7 ? 0 : cards.some(c => c.rank === '2') ? rules.dirtyBonus : rules.cleanBonus;
}
export function createGame(players, target = rules.target, random) {
  if (!rules.players.includes(players.length)) fail('São necessários 2 ou 4 jogadores.');
  if (new Set(players.map(p => p.id)).size !== players.length) fail('Jogadores duplicados.');
  if (![1000,2000,3000,5000].includes(target)) fail('Meta inválida.');
  const roster = players.map((p,i) => ({id:p.id, name:p.name, team:i%2}));
  return beginRound({players:roster, target, scores:[0,0], round:0}, random);
}
export function beginRound(previous, random) {
  const stock = shuffle(createDeck(), random);
  const hands = Object.fromEntries(previous.players.map(p => [p.id,[]]));
  for (let i=0;i<rules.handSize;i++) for (const p of previous.players) hands[p.id].push(stock.pop());
  const dead = [stock.splice(0,rules.deadSize),stock.splice(0,rules.deadSize)];
  return { ...previous, round:previous.round+1, hands, stock, dead,
    discard:[stock.pop()], teams:[{melds:[],deadTaken:false},{melds:[],deadTaken:false}],
    turn:(previous.round % previous.players.length), phase:'draw', status:'playing',
    result:null, winner:null, lastAction:'Cartas distribuídas.' };
}
function scoreRound(s, closingTeam, reason) {
  const details = s.teams.map((team,i) => {
    const cards = team.melds.flat().reduce((sum,c)=>sum+cardValue(c),0);
    const bonus = team.melds.reduce((sum,m)=>sum+meldBonus(m),0);
    const hand = s.players.filter(p=>p.team===i).flatMap(p=>s.hands[p.id]).reduce((sum,c)=>sum+cardValue(c),0);
    const dead = team.deadTaken ? 0 : rules.unusedDeadPenalty;
    const finish = closingTeam===i ? rules.finishBonus : 0;
    return {cards,bonus,hand,dead,finish,total:cards+bonus-hand-dead+finish};
  });
  s.scores = s.scores.map((score,i)=>score+details[i].total);
  s.status = Math.max(...s.scores)>=s.target && s.scores[0]!==s.scores[1] ? 'finished' : 'roundEnd';
  s.winner = s.status==='finished' ? (s.scores[0]>s.scores[1]?0:1) : null;
  s.result = {reason, closingTeam, details};
  s.lastAction = reason;
}
function emptyHand(s,p,discarded) {
  if (s.hands[p.id].length) return false;
  const team = s.teams[p.team];
  if (!team.deadTaken) {
    if (!s.dead.length) fail('Não há morto disponível.');
    s.hands[p.id] = s.dead.shift();
    team.deadTaken=true;
    s.lastAction += discarded ? ' Pegou o morto para o próximo turno.' : ' Pegou o morto e continua jogando.';
    return false;
  }
  if (!team.melds.some(m=>m.length>=7)) fail('Para bater, sua equipe precisa ter uma canastra.');
  scoreRound(s,p.team,`${p.name} bateu!`);
  return true;
}
export function applyAction(state, playerId, action) {
  if (!action || typeof action!=='object') fail('Ação inválida.');
  if (state.status!=='playing') fail('A rodada terminou.');
  const p = state.players[state.turn];
  if (p.id!==playerId) fail('Aguarde seu turno.');
  // Copy before changes: invalid actions never mutate the authoritative game.
  const s=structuredClone(state);
  let hand=s.hands[p.id];
  const team=s.teams[p.team];
  if (action.type==='draw') {
    if (s.phase!=='draw') fail('Você já comprou neste turno.');
    if (action.source==='stock') {
      if (!s.stock.length) { scoreRound(s,null,'O monte de compras acabou.'); return s; }
      hand.push(s.stock.pop());
      s.lastAction=`${p.name} comprou do monte.`;
    } else if (action.source==='discard') {
      if (!s.discard.length) fail('O lixo está vazio.');
      hand.push(...s.discard.splice(0));
      s.lastAction=`${p.name} comprou o lixo.`;
    } else fail('Monte inválido.');
    s.phase='play';
    return s;
  }
  if (s.phase!=='play') fail('Compre antes de jogar.');
  if (action.type==='meld') {
    const ids=action.ids;
    if (!Array.isArray(ids) || !ids.length || ids.length>sequence.length ||
      new Set(ids).size!==ids.length || ids.some(id=>typeof id!=='string')) fail('Seleção inválida.');
    const chosen=ids.map(id=>hand.find(c=>c.id===id));
    if (chosen.some(c=>!c)) fail('Você só pode jogar cartas da sua mão.');
    const index=action.index;
    if (index!==null && (!Number.isInteger(index)||index<0||index>=team.melds.length)) fail('Jogo inexistente.');
    const old=index===null?[]:team.melds[index];
    const arranged=arrangeMeld([...old,...chosen]);
    if (!arranged) fail('Forme uma sequência do mesmo naipe, com 3 ou mais cartas e no máximo um 2.');
    if (index===null) team.melds.push(arranged); else team.melds[index]=arranged;
    s.hands[p.id]=hand.filter(c=>!ids.includes(c.id));
    s.lastAction=`${p.name} ${index===null?'baixou':'completou'} um jogo.`;
    emptyHand(s,p,false);
    return s;
  }
  if (action.type==='discard') {
    const index=hand.findIndex(c=>c.id===action.id);
    if (index<0) fail('Selecione uma carta da sua mão.');
    s.discard.push(hand.splice(index,1)[0]);
    s.lastAction=`${p.name} descartou.`;
    if (emptyHand(s,p,true)) return s;
    s.turn=(s.turn+1)%s.players.length;
    s.phase='draw';
    return s;
  }
  fail('Ação desconhecida.');
}
// Never serialize full state for guests. Only own hand and public table.
export function projectGame(s, playerId) {
  const me=s.players.find(p=>p.id===playerId);
  if (!me) fail('Jogador não autorizado.');
  return {
    rulesId:rules.id, players:s.players.map(p=>({...p,count:s.hands[p.id].length})),
    hand:s.hands[playerId], team:me.team, turnId:s.players[s.turn].id, phase:s.phase,
    status:s.status, stockCount:s.stock.length, deadCount:s.dead.length,
    discard:s.discard, teams:s.teams, scores:s.scores, target:s.target, round:s.round,
    result:s.result, winner:s.winner, lastAction:s.lastAction
  };
}
export const canastra = {rules,createGame,beginRound,applyAction,projectGame};
