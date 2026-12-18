import './style.css';
import {hostSession,guestSession,normalizeCode,formatCode} from './net/session.js';
import {cleanName} from './core/room.js';
import {meldBonus} from './games/canastra.js';

const app=document.getElementById('app');
const toast=document.getElementById('toast');
const safe=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let session=null,view=null,status='Preparando conexão…',screen='home',mode=2,target=3000,name='',code='',selected=new Set(),sort='suit',noticeTimer,lastView,showRules=false,showTrash=false,sessionEpoch=0;
const fragment=new URLSearchParams(location.hash.slice(1));
if(fragment.has('room')) {code=normalizeCode(fragment.get('room'));screen='join';}
function notify(message){
  toast.textContent=message;toast.classList.add('visible');clearTimeout(noticeTimer);
  noticeTimer=setTimeout(()=>toast.classList.remove('visible'),5000);
}
function btn(label,action,classes='',disabled=false,extra=''){
  return `<button type="button" class="${classes}" data-action="${action}" ${disabled?'disabled':''} ${extra}>${label}</button>`;
}
function card(c,{button=false,small=false,active=false}={}){
  const red=c.suit==='♥'||c.suit==='♦';
  const markup=`<span class="corner">${safe(c.rank)}<span>${safe(c.suit)}</span></span><span class="pip">${safe(c.suit)}</span><span class="corner bottom">${safe(c.rank)}<span>${safe(c.suit)}</span></span>`;
  const classes=`card ${red?'red':''} ${small?'small':''} ${active?'selected':''}`;
  return button?`<button type="button" class="${classes}" data-action="select" data-id="${safe(c.id)}" aria-pressed="${active}" aria-label="${safe(c.rank)} ${safe(c.suit)}">${markup}</button>`:`<span class="${classes}" aria-label="${safe(c.rank)} ${safe(c.suit)}">${markup}</span>`;
}
const back=(count,label)=>`<span class="deck-stack"><span class="card-back"><span>♠</span></span><span class="pile-count">${count}</span></span><span class="pile-label">${label}</span>`;
function brand(){return '<div class="brand"><span class="brand-mark">♠</span><span>amado<span class="brand-accent">cartas</span><small>ONLINE</small></span></div>';}
function header(){return `<header>${brand()}<div class="header-actions">${btn('Regras','rules','quiet')}${screen!=='home'?btn('Sair','leave','quiet'):''}</div></header>`;}
function rulesDialog(){
 return showRules?`<div class="modal" role="dialog" aria-modal="true" aria-label="Regras da canastra"><section><div class="section-head"><h2>Canastra aberta</h2>${btn('Fechar','rules','quiet')}</div><p>Versão inicial brasileira, com regras de referência ajustáveis em versões futuras.</p><ul><li>2 baralhos sem curingões; 11 cartas por pessoa e dois mortos de 11.</li><li>Na sua vez, compre uma carta do monte ou todo o lixo. Baixe ou complete jogos e descarte uma carta.</li><li>Sequências do mesmo naipe, de 3 até A (ás alto), com 3 ou mais cartas. Um único 2 pode substituir qualquer posição; não há trincas.</li><li>Canastra: pelo menos 7 cartas. Limpa vale 200, suja vale 100.</li><li>Ao esvaziar a mão pela primeira vez da equipe, pegue o morto. Se foi por descarte, passe a vez. Para bater depois do morto, a equipe precisa de uma canastra.</li><li>Valores: 3 a 7 = 5; 8 a K = 10; A = 15; 2 = 20. Batida +100; morto não utilizado -100; cartas na mão descontam.</li><li>Em 2x2, os assentos alternam equipes. Os parceiros compartilham jogos, não as mãos.</li></ul></section></div>`:'';
}
function home(){
 return `<div class="landing"><section class="hero"><div class="illustration" aria-hidden="true">${card({rank:'A',suit:'♠'})}${card({rank:'K',suit:'♥'})}${card({rank:'Q',suit:'♣'})}</div><h1>Uma mesa.<br>Seus amigos.</h1><p>Canastra online, só entre pessoas.</p></section><section class="panel start-panel"><h2>Jogar canastra</h2><label>Seu apelido<input id="name" maxlength="24" autocomplete="nickname" placeholder="Como prefere ser chamado?" value="${safe(name)}"></label><div class="mode-grid">${btn('<strong>1 × 1</strong><span>Individual</span>','mode','mode '+(mode===2?'chosen':''),false,'data-mode="2"')}${btn('<strong>2 × 2</strong><span>Duplas</span>','mode','mode '+(mode===4?'chosen':''),false,'data-mode="4"')}</div><label>Meta de pontos<select id="target">${[1000,2000,3000,5000].map(n=>`<option value="${n}" ${n===target?'selected':''}>${n.toLocaleString('pt-BR')} pontos</option>`).join('')}</select></label>${btn('Criar sala privada','create','primary full')}<div class="separator"><span>ou</span></div>${btn('Entrar com código','join','secondary full')}<p class="micro">Sem conta, sem bots. Mantenha o aplicativo aberto durante a partida.</p></section></div>`;
}
function join(){
 return `<section class="panel narrow"><h1>Entrar na sala</h1><p>Peça o convite ao anfitrião.</p><label>Seu apelido<input id="name" maxlength="24" autocomplete="nickname" value="${safe(name)}" placeholder="Seu nome"></label><label>Código da sala<input id="code" autocapitalize="characters" autocomplete="off" spellcheck="false" maxlength="32" value="${safe(code)}" placeholder="ABCDEF-123456-ABCDEF-123456"></label>${btn('Entrar na partida','connect','primary full')}${btn('Voltar','home','quiet full')}</section>`;
}
function lobby(){
 const host=view.me===view.hostId;
 return `<section class="panel lobby"><div class="section-head"><div><p class="subtle">Canastra aberta</p><h1>Sala ${view.mode===2?'individual':'de duplas'}</h1></div><span class="status-pill">${view.players.length}/${view.mode}</span></div><div class="invite"><span>Código privado</span><strong>${formatCode(view.code)}</strong><div>${btn('Copiar código','copy','secondary')}${btn('Compartilhar convite','share','primary')}</div></div><div class="section-head"><h2>Jogadores</h2><span class="subtle">${view.ready?'Mesa completa':'Aguardando amigos'}</span></div><div class="seats">${Array.from({length:view.mode},(_,i)=>{const p=view.players[i];return `<div class="seat"><span class="avatar team-${i%2}">${p?safe(p.name[0].toUpperCase()):'+'}</span><div><strong>${p?safe(p.name):'Lugar livre'}</strong><small>Equipe ${i%2===0?'A':'B'} ${p?.id===view.hostId?'· anfitrião':''} ${p?.id===view.me?'· você':''}</small></div>${host&&i>=1&&i<view.players.length-1?btn('↕','swap','quiet',false,`data-index="${i}" aria-label="Trocar lugares"`):''}</div>`;}).join('')}</div><p class="micro">Meta: ${view.target.toLocaleString('pt-BR')} pontos. ${view.mode===4?'Os assentos 1 e 3 jogam juntos; 2 e 4 formam a outra dupla.':''}</p>${host?btn('Iniciar partida','start','primary full',!view.ready):'<p class="waiting">O anfitrião inicia quando todos entrarem.</p>'}</section>`;
}
function playerChip(p,g){
 const online=view.players.find(a=>a.id===p.id)?.online;
 return `<div class="player-chip ${g.turnId===p.id&&g.status==='playing'?'current':''}"><span class="avatar team-${p.team}">${safe(p.name[0].toUpperCase())}</span><div><strong>${safe(p.name)}${p.id===view.me?' (você)':''}</strong><small>${p.count} cartas · ${p.team===g.team?'Sua equipe':'Oponente'}${online?'':' · offline'}</small></div></div>`;
}
function meldArea(team,title,own,canPlay){
 return `<section class="meld-area ${own?'own':''}"><div class="section-head"><h3>${title}</h3><span>${team.deadTaken?'Morto retirado':'Morto pendente'}</span></div><div class="melds">${team.melds.length?team.melds.map((m,i)=>`<div class="meld"><div class="meld-cards">${m.map(c=>card(c,{small:true})).join('')}</div><div class="meld-footer"><span>${m.length>=7?(meldBonus(m)===200?'Limpa +200':'Suja +100'):m.length+' cartas'}</span>${own?btn('+','extend','tiny',!canPlay||!selected.size,`data-index="${i}" aria-label="Completar jogo ${i+1}"`):''}</div></div>`).join(''):'<div class="empty-table">Nenhum jogo baixado</div>'}</div></section>`;
}
function game(){
 const g=view.game,host=view.me===view.hostId,myTurn=g.turnId===view.me&&view.ready&&g.status==='playing',canPlay=myTurn&&g.phase==='play';
 const hand=[...g.hand].sort((a,b)=>sort==='suit'?a.suit.localeCompare(b.suit)||rankOrder(a)-rankOrder(b):rankOrder(a)-rankOrder(b)||a.suit.localeCompare(b.suit));
 const turn=g.players.find(p=>p.id===g.turnId);
 return `<div class="game-layout"><div class="scorebar"><div><span>Sua equipe</span><strong>${g.scores[g.team]}</strong></div><div class="round-info"><span>RODADA ${g.round}</span><small>Meta ${g.target.toLocaleString('pt-BR')}</small></div><div><span>Oponentes</span><strong>${g.scores[1-g.team]}</strong></div></div><div class="players">${g.players.map(p=>playerChip(p,g)).join('')}</div><div class="turn-banner ${myTurn?'your-turn':''}"><strong>${!view.ready?'Partida pausada · jogador desconectado':g.status!=='playing'?'Rodada encerrada':myTurn?(g.phase==='draw'?'Sua vez · compre uma carta ou o lixo':'Sua vez · baixe jogos ou descarte'):'Vez de '+safe(turn.name)}</strong><small>${safe(g.lastAction)}</small></div>
 <div class="felt">${meldArea(g.teams[1-g.team],'Mesa adversária',false,false)}
 <div class="piles">${btn(back(g.stockCount,'Monte'),'drawStock','pile',!myTurn||g.phase!=='draw')}${btn(g.discard.length?`<span class="deck-stack">${card(g.discard.at(-1))}<span class="pile-count">${g.discard.length}</span></span><span class="pile-label">Lixo</span>`:'<span class="empty-pile">∅</span><span class="pile-label">Lixo</span>','drawTrash','pile',!myTurn||g.phase!=='draw'||!g.discard.length)}<div class="pile static">${back(g.deadCount,'Mortos')}</div></div><div class="trash-detail">${btn('Ver lixo ('+g.discard.length+')','toggleTrash','quiet',!g.discard.length)}${showTrash?'<div class="trash-cards">'+g.discard.map(c=>card(c,{small:true})).join('')+'</div>':''}</div>
 ${meldArea(g.teams[g.team],'Nossa mesa',true,canPlay)}</div>
 <section class="hand-panel"><div class="section-head"><h2>Sua mão <span class="count">${g.hand.length}</span></h2><div>${btn(sort==='suit'?'Por naipe':'Por valor','sort','quiet')}${selected.size?btn('Limpar','clear','quiet'):''}</div></div><div class="hand" id="hand">${hand.map(c=>card(c,{button:true,active:selected.has(c.id)})).join('')}</div><div class="actions">${btn('Baixar jogo','meld','primary',!canPlay||selected.size<3)}${btn('Descartar','discard','secondary',!canPlay||selected.size!==1)}</div><p class="micro">${selected.size?selected.size+' selecionada(s) · toque em + para completar um jogo.':'Toque nas cartas para selecionar.'}</p></section>
 ${g.result?result(g,host):''}</div>`;
}
function rankOrder(c){return ['2','3','4','5','6','7','8','9','10','J','Q','K','A'].indexOf(c.rank);}
function result(g,host){
 const d=g.result.details;
 return `<section class="panel result"><h2>${g.status==='finished'?(g.winner===g.team?'Sua equipe venceu!':'A equipe adversária venceu!'):'Resultado da rodada'}</h2><p>${safe(g.result.reason)}</p><table><thead><tr><th>Pontos</th><th>Nós</th><th>Oponentes</th></tr></thead><tbody>${[['Cartas','cards',1],['Canastras','bonus',1],['Batida','finish',1],['Mão','hand',-1],['Morto','dead',-1],['Total da rodada','total',1]].map(([label,key,sign])=>`<tr><th>${label}</th><td>${d[g.team][key]*sign}</td><td>${d[1-g.team][key]*sign}</td></tr>`).join('')}</tbody></table>${host?btn(g.status==='finished'?'Revanche':'Próxima rodada',g.status==='finished'?'rematch':'next','primary full',!view.ready):'<p>Aguardando o anfitrião.</p>'}</section>`;
}
function render(){
 const scroll=document.getElementById('hand')?.scrollLeft||0;
 app.innerHTML=header()+`<div class="content">${screen==='home'?home():screen==='join'?join():screen==='connecting'?'<section class="panel narrow"><h1>Conectando…</h1><p>'+safe(status)+'</p>'+btn('Cancelar','leave','secondary full')+'</section>':view?(view.game?game():lobby()):''}</div>`+(screen==='room'?'<footer class="connection"><span class="dot"></span>'+safe(status)+'</footer>':'')+rulesDialog();
 const hand=document.getElementById('hand');if(hand)hand.scrollLeft=scroll;
}
function receive(v){
 if(!v||!Array.isArray(v.players))return;
 if(v.game){
  const ids=new Set(v.game.hand.map(c=>c.id));
  selected=new Set([...selected].filter(id=>ids.has(id)));
  if(lastView?.game?.turnId!==v.game.turnId||lastView?.game?.round!==v.game.round)selected.clear();
 }
 lastView=v;view=v;screen='room';render();
}
function readInputs(){
 const n=document.getElementById('name'),c=document.getElementById('code'),t=document.getElementById('target');
 if(n)name=n.value;if(c)code=c.value;if(t)target=Number(t.value);
}
async function openRoom(host){
 readInputs();
 try{name=cleanName(name);if(!host&&!/^[A-F0-9]{24}$/.test(normalizeCode(code)))throw new Error('Confira o código da sala.');}
 catch(e){notify(e.message);return;}
 screen='connecting';status='Preparando conexão…';render();
 const epoch=++sessionEpoch;
 const opts={name,mode,target,code,
  view:v=>{if(epoch===sessionEpoch)receive(v);},status:s=>{if(epoch===sessionEpoch){status=s;render();}},error:e=>{if(epoch===sessionEpoch){status=e;notify(e);render();}}};
 try{
  const created=await (host?hostSession(opts):guestSession(opts));
  if(epoch!==sessionEpoch){created.close();return;}
  session=created;
 }catch(e){if(epoch===sessionEpoch){screen=host?'home':'join';notify(e.message||'Não foi possível iniciar. Use HTTPS ou localhost.');render();}}
}
function leave(){
 if(screen==='room'&&!confirm(view?.me===view?.hostId?'Encerrar a sala para todos?':'Sair da partida?'))return;
 sessionEpoch++;session?.close();session=null;view=null;lastView=null;selected.clear();showTrash=false;screen='home';history.replaceState(null,'',location.pathname+location.search);render();
}
async function copy(text){
 try{await navigator.clipboard.writeText(text);notify('Copiado!');}catch{prompt('Copie o convite:',text);}
}
const act=action=>session?.act(action,view.revision);
app.addEventListener('input',readInputs);
app.addEventListener('change',readInputs);
app.addEventListener('click',async event=>{
 const el=event.target.closest('[data-action]');if(!el||el.disabled)return;
 readInputs();
 const action=el.dataset.action;
 switch(action){
 case 'mode':mode=Number(el.dataset.mode);render();break;
 case 'home':screen='home';render();break;
 case 'join':screen='join';render();break;
 case 'create':await openRoom(true);break;
 case 'connect':await openRoom(false);break;
 case 'rules':showRules=!showRules;render();break;
 case 'leave':leave();break;
 case 'copy':await copy(formatCode(view.code));break;
 case 'share':{
  const url=new URL(location.href);url.hash='room='+view.code;
  if(navigator.share){try{await navigator.share({title:'Amado Cartas Online',text:'Vamos jogar canastra!',url:url.href});}catch(e){if(e.name!=='AbortError')await copy(url.href);}}
  else await copy(url.href);break;
 }
 case 'swap':session.swap(Number(el.dataset.index));break;
 case 'start':case 'next':case 'rematch':act({type:action});break;
 case 'select':{const id=el.dataset.id;selected.has(id)?selected.delete(id):selected.add(id);render();break;}
 case 'sort':sort=sort==='suit'?'rank':'suit';render();break;
 case 'clear':selected.clear();render();break;
 case 'toggleTrash':showTrash=!showTrash;render();break;
 case 'drawStock':act({type:'draw',source:'stock'});break;
 case 'drawTrash':act({type:'draw',source:'discard'});break;
 case 'meld':act({type:'meld',ids:[...selected],index:null});break;
 case 'extend':act({type:'meld',ids:[...selected],index:Number(el.dataset.index)});break;
 case 'discard':act({type:'discard',id:[...selected][0]});break;
 }
});
render();
if(import.meta.env.PROD&&'serviceWorker'in navigator) window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
