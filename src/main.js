import './style.css';
import {emptyHighlights,updateHighlights,recentLabels} from './ui/highlights.js';
import {cardMoves} from './ui/moves.js';
import {beforeRender,afterRender} from './ui/flights.js';
import {turnTracker,enableTurnSound,playTurnSound,FLASH_MS} from './ui/turn-alert.js';
import {hostSession,guestSession,normalizeCode,formatCode,validCode,loadSavedSession,forgetSession,relayAvailable} from './net/session.js';
import {cleanName} from './core/room.js';
import {meldBonus,cardValue} from './games/canastra.js';
import {amadoMeldInfo,arrangeAmadoMeld} from './games/amado.js';
import {AMADO_ID,AMADO_DEFAULT,AMADO_OPTIONS,AMADO_NUMBERS,isDefaultAmado,normalizeAmadoConfig,ruleSummary} from './games/amado-rules.js';

const app=document.getElementById('app');
const toast=document.getElementById('toast');
const safe=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let session=null,view=null,status='Preparando conexão…',screen='home',mode=4,target=3000,name='',code='',selected=new Set(),sort='suit',noticeTimer,lastView,showRules=false,showTrash=false,sessionEpoch=0;
let connected=false,direct=false;
let highlights=emptyHighlights();
let turnSince=0;const turnBegan=turnTracker();
let config={...AMADO_DEFAULT},customize=false,draft=[],draftSource=null,selectedTopId=null;
const activeConfig=()=>view?.config||config;
const activeTitle=()=>isDefaultAmado(activeConfig())?'Canastra do Amado':'Canastra personalizada';
const configSummary=()=>`Meta de ${config.target.toLocaleString('pt-BR')} pontos · ${config.justifiedDiscard?'lixo justificado':'lixo livre'} · ${config.requireClean?'batida limpa':'batida com canastra'}`;
const draftIds=()=>new Set(draft.flatMap(g=>g.ids));
const clearDraft=()=>{draft=[];draftSource=null;selectedTopId=null;};
const fragment=new URLSearchParams(location.hash.slice(1));
if(fragment.has('room')) {code=normalizeCode(fragment.get('room'));screen='join';}
function notify(message){
  toast.textContent=message;toast.classList.add('visible');clearTimeout(noticeTimer);
  noticeTimer=setTimeout(()=>toast.classList.remove('visible'),5000);
}
function btn(label,action,classes='',disabled=false,extra=''){
  return `<button type="button" class="${classes}" data-action="${action}" ${disabled?'disabled':''} ${extra}>${label}</button>`;
}
function card(c,{button=false,small=false,active=false,recent=null}={}){
  const red=c.suit==='♥'||c.suit==='♦';
  const markup=`<span class="corner">${safe(c.rank)}<span>${safe(c.suit)}</span></span><span class="pip">${safe(c.suit)}</span><span class="corner bottom">${safe(c.rank)}<span>${safe(c.suit)}</span></span>`;
  const label=recentLabels[recent];
  const classes=`card ${red?'red':''} ${small?'small':''} ${active?'selected':''} ${label?'recent-card recent-'+recent:''}`;
  const description=safe(c.rank+' '+c.suit+(label?' · '+label:'')),identity=c.id?`data-card="${safe(c.id)}"`:'';
  return button?`<button type="button" class="${classes}" data-action="select" data-id="${safe(c.id)}" ${identity} aria-pressed="${active}" aria-label="${description}"${label?` title="${description}"`:''}>${markup}</button>`:`<span class="${classes}" ${identity} aria-label="${description}"${label?` title="${description}"`:''}>${markup}</span>`;
}
const recentLegend=(kind,label=recentLabels[kind])=>`<span class="recent-legend recent-${kind}"><i aria-hidden="true"></i>${label}</span>`;
const back=(count,label)=>`<span class="deck-stack"><span class="card-back"><span>♠</span></span><span class="pile-count">${count}</span></span><span class="pile-label">${label}</span>`;
function brand(){return '<div class="brand"><span class="brand-mark">♠</span><span>amado<span class="brand-accent">cartas</span><small>ONLINE</small></span></div>';}
function header(){return `<header>${brand()}<div class="header-actions">${btn('Regras','rules','quiet')}${screen!=='home'?btn('Pausar','leave','quiet'):''}</div></header>`;}
function rulesDialog(){
 if(!showRules)return '';
 const c=activeConfig();
 return `<div class="modal" role="dialog" aria-modal="true" aria-label="Regras da canastra"><section><div class="section-head"><h2>${activeTitle()}</h2>${btn('Fechar','rules','quiet')}</div><p>${isDefaultAmado(c)?'Regras oficiais da Canastra do Seu Amado, adaptadas para a mesa digital.':'Regras personalizadas escolhidas para esta mesa.'}</p>${ruleSummary(c).map(([heading,items])=>`<h3 class="rule-heading">${safe(heading)}</h3><ul>${items.map(item=>`<li>${safe(item)}</li>`).join('')}</ul>`).join('')}</section></div>`;
}
function configPanel(){
 return `<div class="rule-choice"><div class="section-head"><strong id="config-title">${activeTitle()}</strong>${btn(customize?'Ocultar ajustes':'Personalizar','customize','quiet')}</div><p class="micro" id="config-summary">${configSummary()}</p>${btn('Ler regras desta partida','rules','secondary full')}${customize?`<div class="config-fields"><h3>Configurações da mesa</h3><p class="micro">Valem para todos e não mudam após criar a sala.</p>${AMADO_OPTIONS.map(([key,label])=>`<label class="check-row"><input type="checkbox" data-config="${key}" ${config[key]?'checked':''}><span>${safe(label)}</span></label>`).join('')}<div class="number-grid">${AMADO_NUMBERS.map(([key,label,min,max,step])=>`<label>${safe(label)}<input type="number" inputmode="numeric" data-config="${key}" min="${min}" max="${max}" step="${step}" value="${safe(config[key])}"></label>`).join('')}</div>${btn('Restaurar regras oficiais','resetRules','quiet full')}</div>`:''}</div>`;
}
function savedPanel(){
 const s=loadSavedSession();if(!s)return '';
 return `<div class="resume-panel"><strong>Partida salva neste aparelho</strong><p class="micro">${safe(s.name)} · ${s.role==='host'?'Anfitrião':'Convidado'} · ${formatCode(s.code)}</p>${btn('Retomar sala','resume','primary full')}${btn('Esquecer partida salva','forget','quiet full')}</div>`;
}
function home(){
 return `<div class="landing"><section class="hero"><div class="illustration" aria-hidden="true">${card({rank:'A',suit:'♠'})}${card({rank:'K',suit:'♥'})}${card({rank:'Q',suit:'♣'})}</div><h1>Canastra<br>do Amado.</h1><p>Uma mesa. Seus amigos.</p></section><section class="panel start-panel"><h2>Jogar canastra</h2>${savedPanel()}<label>Seu apelido<input id="name" maxlength="24" autocomplete="nickname" placeholder="Como prefere ser chamado?" value="${safe(name)}"></label><div class="mode-grid">${btn('<strong>1 × 1</strong><span>Individual</span>','mode','mode '+(mode===2?'chosen':''),false,'data-mode="2"')}${btn('<strong>2 × 2</strong><span>Duplas · oficial</span>','mode','mode '+(mode===4?'chosen':''),false,'data-mode="4"')}</div>${configPanel()}${relayAvailable()?`<label class="check-row"><input type="checkbox" id="direct" ${direct?'checked':''}>Usar conexão direta em vez de HTTPS</label>`:''}${btn('Criar sala privada','create','primary full')}<div class="separator"><span>ou</span></div>${btn('Entrar com código','join','secondary full')}<p class="micro">Sem conta, sem bots. A mesa pausa quando alguém cai. Retome neste mesmo aparelho.</p></section></div>`;
}
function join(){
 return `<section class="panel narrow"><h1>Entrar na sala</h1><p>Peça o convite ao anfitrião.</p><label>Seu apelido<input id="name" maxlength="24" autocomplete="nickname" value="${safe(name)}" placeholder="Seu nome"></label><label>Código da sala<input id="code" autocapitalize="characters" autocomplete="off" spellcheck="false" maxlength="34" value="${safe(code)}" placeholder="P-ABCDEF-123456-ABCDEF-123456"></label>${btn('Entrar na partida','connect','primary full')}${savedPanel()}${btn('Voltar','home','quiet full')}</section>`;
}
function lobby(){
 const host=view.me===view.hostId;
 return `<section class="panel lobby"><div class="section-head"><div><p class="subtle">${activeTitle()}</p><h1>Sala ${view.mode===2?'individual':'de duplas'}</h1></div><span class="status-pill">${view.players.length}/${view.mode}</span></div><div class="invite"><span>Código privado</span><strong>${formatCode(view.code)}</strong><div>${btn('Copiar código','copy','secondary')}${btn('Compartilhar convite','share','primary')}</div></div><div class="section-head"><h2>Jogadores</h2><span class="subtle">${view.ready?'Mesa completa':'Aguardando amigos'}</span></div><div class="seats">${Array.from({length:view.mode},(_,i)=>{const p=view.players[i];return `<div class="seat"><span class="avatar team-${i%2}">${p?safe(p.name[0].toUpperCase()):'+'}</span><div><strong>${p?safe(p.name):'Lugar livre'}</strong><small>Equipe ${i%2===0?'A':'B'} ${p?.id===view.hostId?'· anfitrião':''} ${p?.id===view.me?'· você':''} ${p&&!p.online?'· aguardando retorno':''}</small></div>${host&&p&&!p.online?btn('Liberar','removeSeat','quiet',!connected,`data-id="${safe(p.id)}"`):''}${host&&i>=1&&i<view.players.length-1?btn('↕','swap','quiet',!connected,`data-index="${i}" aria-label="Trocar lugares"`):''}</div>`;}).join('')}</div><p class="micro">Meta: ${view.target.toLocaleString('pt-BR')} pontos. ${view.mode===4?'Os assentos 1 e 3 jogam juntos; 2 e 4 formam a outra dupla.':''}</p>${btn('Ler regras da sala','rules','secondary full')}${host?btn('Iniciar partida','start','primary full',!view.ready||!connected):'<p class="waiting">O anfitrião inicia quando todos entrarem.</p>'}</section>`;
}
function playerChip(p,g){
 const online=view.players.find(a=>a.id===p.id)?.online;
 return `<div class="player-chip ${g.turnId===p.id&&g.status==='playing'?'current':''}" data-player="${safe(p.id)}"><span class="avatar team-${p.team}">${safe(p.name[0].toUpperCase())}</span><div><strong>${safe(p.name)}${p.id===view.me?' (você)':''}</strong><small>${p.count} cartas${p.id===g.dealerId?' · distribuidor':''} · ${p.team===g.team?'Sua equipe':'Oponente'}${online?'':' · offline'}</small></div></div>`;
}
function meldArea(team,title,own,canPlay,canJustify=false){
 const g=view.game,c=g.config||AMADO_DEFAULT;
 const hasRecent=team.melds.some(m=>m.some(x=>highlights.meld.has(x.id)));
 return `<section class="meld-area ${own?'own':''}"><div class="section-head"><h3>${title}${hasRecent?recentLegend('meld','Novas'):''}</h3><span>${team.deadPendingPlayer?'Morto aguardando vez':team.deadTaken?'Morto retirado':'Morto pendente'}</span></div><div class="melds" data-zone="meld">${team.melds.length?team.melds.map((m,i)=>{
   const info=g.rulesId===AMADO_ID?amadoMeldInfo(m,c):{clean:meldBonus(m)===200,bonus:meldBonus(m),locked:false};
   return `<div class="meld"><div class="meld-cards">${m.map(x=>card(x,{small:true,recent:highlights.meld.has(x.id)?'meld':null})).join('')}</div><div class="meld-footer"><span>${m.length>=7?(info.clean?'Limpa':'Suja')+' +'+info.bonus:m.length+' cartas'}${info.locked?' · trancado':''}</span>${own&&!info.locked?btn(canJustify?'+ topo':'+','extend','tiny',!(canJustify||canPlay&&selected.size),`data-index="${i}" aria-label="${canJustify?'Justificar lixo no jogo':'Completar jogo'} ${i+1}"`):''}</div></div>`;
 }).join(''):'<div class="empty-table">Nenhum jogo baixado</div>'}</div></section>`;
}
function planPoints(g){
 const cards=new Map(g.hand.map(x=>[x.id,x]));
 return draft.reduce((total,group)=>total+group.ids.reduce((sum,id)=>sum+(cards.has(id)?cardValue(cards.get(id)):0),0)+(group.includeTop&&g.discard.length?cardValue(g.discard.at(-1)):0),0);
}
function planPanel(g,need){
 if(!draft.length)return '';
 const points=planPoints(g);
 return `<div class="opening-panel"><div class="section-head"><strong>${draftSource==='discard'?'Compra justificada e abertura':'Primeira baixada'}</strong><strong class="opening-points">${points}/${need} pts</strong></div><p class="micro">${draft.length} jogo(s) preparados. Só confirme quando atingir o mínimo; uma tentativa abaixo dele aumenta a exigência.</p><div class="draft-groups">${draft.map((group,i)=>`<div class="draft-group"><span>${group.includeTop?'Topo '+safe(g.discard.at(-1).rank+g.discard.at(-1).suit)+' + ':''}${group.ids.map(id=>{const x=g.hand.find(c=>c.id===id);return x?safe(x.rank+x.suit):'';}).join(' ')}</span>${btn('Remover','removeDraft','quiet',false,`data-index="${i}"`)}</div>`).join('')}</div><div class="actions">${btn('Confirmar baixada','confirmDraft','primary')}${btn('Cancelar','cancelDraft','secondary')}</div></div>`;
}
function game(){
 const g=view.game,host=view.me===view.hostId,myTurn=connected&&g.turnId===view.me&&view.ready&&g.status==='playing',canPlay=myTurn&&g.phase==='play';
 const c=g.config||AMADO_DEFAULT,need=g.teams[g.team].openingRequired||0;
 const trashBlocked=g.discardBlocked===true;
 const canJustify=myTurn&&g.phase==='draw'&&!trashBlocked&&c.justifiedDiscard&&g.discard.length>0&&!draft.length;
 const topChosen=canJustify&&selectedTopId===g.discard.at(-1)?.id;
 const selectedCount=selected.size+(topChosen?1:0);
 const hand=[...g.hand].filter(x=>!draftIds().has(x.id)).sort((a,b)=>sort==='suit'?a.suit.localeCompare(b.suit)||rankOrder(a)-rankOrder(b):rankOrder(a)-rankOrder(b)||a.suit.localeCompare(b.suit));
 const turn=g.players.find(p=>p.id===g.turnId),discardCount=g.discardCount??g.discard.length;
 const recentSources=[...new Set(hand.map(x=>highlights.hand.get(x.id)).filter(Boolean))];
 const planning=connected&&myTurn&&need>0&&(canPlay||topChosen||draftSource==='discard');
 const canNew=myTurn&&(canPlay||topChosen||draftSource==='discard');
 // Rendering rebuilds the banner, so the flash resumes from where it was.
 const flashed=Date.now()-turnSince,flash=myTurn&&flashed<FLASH_MS;
 return `<div class="game-layout"><div class="scorebar"><div><span>Sua equipe</span><strong>${g.scores[g.team]}</strong></div><div class="round-info"><span>RODADA ${g.round}</span><small>Meta ${g.target.toLocaleString('pt-BR')}</small></div><div><span>Oponentes</span><strong>${g.scores[1-g.team]}</strong></div></div><div class="players">${g.players.map(p=>playerChip(p,g)).join('')}</div><div class="turn-banner ${myTurn?'your-turn':''} ${flash?'flash':''}"${flash?` style="animation-delay:-${flashed}ms"`:''}><strong>${!connected?'Partida pausada · reconectando à sala':!view.ready?'Partida pausada · aguardando jogadores':g.status!=='playing'?'Rodada encerrada':myTurn?(g.phase==='draw'?(trashBlocked?'Sua vez · mesa trancada, compre do monte':c.justifiedDiscard?'Sua vez · compre do monte ou justifique o lixo':'Sua vez · compre do monte ou do lixo'):'Sua vez · baixe jogos ou descarte'):'Vez de '+safe(turn.name)}</strong><small>${safe(g.lastAction)}</small></div>
 ${myTurn&&need>0?`<div class="opening-alert"><strong>Buraco · abertura de ${need} pontos</strong><span>Prepare todos os jogos da primeira baixada e confirme juntos.</span></div>`:''}
 <div class="felt">${meldArea(g.teams[1-g.team],'Mesa adversária',false,false)}
 <div class="piles">${btn(back(g.stockCount,'Monte'),'drawStock','pile',!myTurn||g.phase!=='draw'||!!draft.length,'data-zone="stock"')}${btn(g.discard.length?`<span class="deck-stack">${card(g.discard.at(-1),{active:topChosen})}<span class="pile-count">${discardCount}</span></span><span class="pile-label">${topChosen?'Topo selecionado':'Lixo'}</span>`:'<span class="empty-pile">∅</span><span class="pile-label">Lixo</span>','drawTrash','pile',!myTurn||g.phase!=='draw'||!discardCount||trashBlocked||!!draft.length,'data-zone="discard" '+(c.justifiedDiscard?`aria-pressed="${topChosen}" aria-label="Selecionar a carta do topo do lixo"`:''))}<div class="pile static" data-zone="dead">${back(g.deadCount,'Mortos')}</div></div>
 ${trashBlocked?'<p class="micro trash-detail"><strong>Mesa trancada pelo 2 descartado.</strong> O próximo jogador deve comprar do monte.</p>':''}
 ${canJustify?`<p class="micro trash-detail">${topChosen?'Topo selecionado. Use + topo em um jogo existente ou selecione cartas da mão para baixar um novo jogo.':'Toque no topo para selecioná-lo, ou use + topo em um jogo existente.'}</p>`:''}
 ${c.hiddenDiscard?(!canJustify&&!trashBlocked?'<p class="micro trash-detail">Lixo fechado · apenas o topo é visível.</p>':''):`<div class="trash-detail">${btn('Ver lixo ('+discardCount+')','toggleTrash','quiet',!discardCount)}${showTrash?'<div class="trash-cards">'+g.discard.map(x=>card(x,{small:true})).join('')+'</div>':''}</div>`}
 ${meldArea(g.teams[g.team],'Nossa mesa',true,canPlay&&!draft.length,canJustify)}</div>
 <section class="hand-panel"><div class="section-head"><h2>Sua mão <span class="count">${g.hand.length}</span></h2><div>${btn(sort==='suit'?'Por naipe':'Por valor','sort','quiet')}${selectedCount?btn('Limpar','clear','quiet'):''}</div></div><div class="hand" id="hand" data-zone="hand">${hand.map(x=>card(x,{button:true,active:selected.has(x.id),recent:highlights.hand.get(x.id)})).join('')}</div>
  ${recentSources.length?`<div class="recent-hand-legend">${recentSources.map(kind=>recentLegend(kind)).join('')}</div>`:''}
 ${planPanel(g,need)}
 ${g.canExchange&&myTurn&&!draft.length?btn('Trocar primeira carta','exchange','secondary full'):''}
 <div class="actions">${btn(planning?'Adicionar à abertura':topChosen?'Baixar com topo':'Baixar jogo','meld','primary',!canNew||selectedCount<3)}${btn('Descartar','discard','secondary',!canPlay||selected.size!==1||!!draft.length)}</div><p class="micro">${topChosen?selectedCount+' carta(s) selecionada(s), incluindo o topo. Novo jogo: mínimo de 3.':selected.size?selected.size+' selecionada(s) · toque em + para completar um jogo.':'Toque nas cartas para selecionar.'}</p></section>
 ${g.result?result(g,host):''}</div>`;
}
function rankOrder(c){return ['2','3','4','5','6','7','8','9','10','J','Q','K','A'].indexOf(c.rank);}
function result(g,host){
 const d=g.result.details;
 return `<section class="panel result"><h2>${g.status==='finished'?(g.winner===g.team?'Sua equipe venceu!':'A equipe adversária venceu!'):'Resultado da rodada'}</h2><p>${safe(g.result.reason)}</p><table><thead><tr><th>Pontos</th><th>Nós</th><th>Oponentes</th></tr></thead><tbody>${[['Cartas','cards',1],['Canastras','bonus',1],['Batida','finish',1],['Mão','hand',-1],['Morto','dead',-1],['Total da rodada','total',1]].map(([label,key,sign])=>`<tr><th>${label}</th><td>${d[g.team][key]*sign}</td><td>${d[1-g.team][key]*sign}</td></tr>`).join('')}</tbody></table>${host?btn(g.status==='finished'?'Revanche':'Próxima rodada',g.status==='finished'?'rematch':'next','primary full',!view.ready||!connected):'<p>Aguardando o anfitrião.</p>'}</section>`;
}
function waitBanner(){
 if(screen!=='room'||connected&&view?.ready)return '';
 return `<section class="network-wait" role="status"><strong>${!connected?'Aguardando conexão':'Aguardando jogadores'}</strong><p>${!connected?safe(status):'Os lugares e as cartas estão reservados. A partida continua quando todos voltarem.'}</p>${btn('Voltar ao início e retomar depois','leave','quiet')}</section>`;
}
function render(revealIds=[],moves=[]){
 const before=beforeRender(app);
 const scroll=document.getElementById('hand')?.scrollTop||0;
 const began=turnBegan(view,connected);if(began)turnSince=Date.now();
 app.innerHTML=header()+`<div class="content">${screen==='home'?home():screen==='join'?join():screen==='connecting'?'<section class="panel narrow"><h1>Conectando…</h1><p>'+safe(status)+'</p><p class="micro">Tentaremos novamente automaticamente. Confira se o anfitrião está online e na mesma versão. Você pode pausar e voltar depois.</p>'+btn('Voltar ao início','leave','secondary full')+'</section>':view?(waitBanner()+(view.game?game():lobby())):''}</div>`+(screen==='room'?`<footer class="connection"><span class="dot ${connected?'':'offline'}"></span>${safe(status)}</footer>`:'')+rulesDialog();
 const hand=document.getElementById('hand');if(hand){
  hand.scrollTop=scroll;
  // Sorting can place a freshly received card below the two visible rows.
  // Reveal one if none of the new cards is already fully visible; only the hand scrolls, never the page.
  if(revealIds.length){
   const incoming=[...hand.querySelectorAll('[data-id]')].filter(el=>revealIds.includes(el.dataset.id));
   const bounds=hand.getBoundingClientRect();
   const visible=incoming.some(el=>{const r=el.getBoundingClientRect();return r.top>=bounds.top&&r.bottom<=bounds.bottom;});
   if(!visible&&incoming.length){const r=incoming[0].getBoundingClientRect();hand.scrollTop+=r.top-bounds.top-(bounds.height-r.height)/2;}
  }
 }
 afterRender(app,before,moves);
 if(began){
  playTurnSound();
  // The banner may be off screen while the player looks at the hand.
  const r=app.querySelector('.turn-banner')?.getBoundingClientRect();
  if(r&&(r.bottom<0||r.top>innerHeight))notify('Sua vez de jogar!');
 }
}
function receive(v){
 if(!v||!Array.isArray(v.players))return;
 if(v.game){
  const ids=new Set(v.game.hand.map(c=>c.id));
  selected=new Set([...selected].filter(id=>ids.has(id)));
  if(lastView?.revision!==v.revision&&draft.length)clearDraft();
  if(!v.ready||v.game.phase!=='draw'||v.game.discardBlocked||v.game.discard.at(-1)?.id!==selectedTopId)selectedTopId=null;
  if(lastView?.game?.turnId!==v.game.turnId||lastView?.game?.round!==v.game.round){selected.clear();clearDraft();}
 }
 highlights=updateHighlights(lastView,v,highlights);
 const moves=cardMoves(lastView,v);
 lastView=v;view=v;screen='room';render(highlights.received,moves);
}
function readInputs(){
 const n=document.getElementById('name'),c=document.getElementById('code'),t=document.getElementById('target');
 if(n)name=n.value;const d=document.getElementById('direct');if(d)direct=d.checked;if(c)code=c.value;if(t)target=Number(t.value);
 for(const el of document.querySelectorAll('[data-config]'))config[el.dataset.config]=el.type==='checkbox'?el.checked:(el.value===''?NaN:Number(el.value));
 target=config.target;
 const title=document.getElementById('config-title'),summary=document.getElementById('config-summary');
 if(title)title.textContent=activeTitle();if(summary)summary.textContent=configSummary();
}
async function openRoom(host,resume=null){
 readInputs();
 const previous=loadSavedSession();
 if(!resume&&!host&&previous?.role==='guest'&&previous.code===normalizeCode(code))resume=previous;
 if(!resume&&previous&&!confirm('Criar ou entrar em outra sala substituirá a partida salva neste aparelho. Continuar?'))return;
 try{
   if(resume){name=resume.name;code=resume.code;host=resume.role==='host';}
   else{name=cleanName(name);if(host){config=normalizeAmadoConfig(config);target=config.target;}if(!host&&!validCode(code))throw new Error('Convite antigo ou inválido. Peça um novo código.');}
 }catch(e){notify(e.message);return;}
 connected=false;screen='connecting';status='Preparando conexão…';render();
 const epoch=++sessionEpoch;
 const opts={name,mode,target,code,gameId:AMADO_ID,config,direct,saved:resume,
  view:v=>{if(epoch===sessionEpoch)receive(v);},
  connection:v=>{if(epoch===sessionEpoch){connected=v;if(!v){clearDraft();selected.clear();}render();}},
  status:s=>{if(epoch===sessionEpoch){status=s;render();}},error:e=>{if(epoch===sessionEpoch){notify(e);if(!connected)status=e;render();}}};
 try{
  const created=await (host?hostSession(opts):guestSession(opts));
  if(epoch!==sessionEpoch){created.close();return;}
  session=created;
 }catch(e){if(epoch===sessionEpoch){screen=host?'home':'join';notify(e.message||'Não foi possível iniciar. Use HTTPS ou localhost.');render();}}
}
function leave(){
 if(screen==='room'&&!confirm('Pausar a conexão? Você poderá retomar a sala neste mesmo aparelho.'))return;
 sessionEpoch++;session?.close();session=null;connected=false;view=null;lastView=null;highlights=emptyHighlights();selected.clear();clearDraft();showTrash=false;screen='home';history.replaceState(null,'',location.pathname+location.search);render();
}
async function copy(text){
 try{await navigator.clipboard.writeText(text);notify('Copiado!');}catch{prompt('Copie o convite:',text);}
}
const act=action=>{if(!connected||!view?.ready){notify('Partida pausada. Aguarde todos os jogadores.');return;}session?.act(action,view.revision);};
function stageGroup(group,source){
 const g=view.game,c=g.config||AMADO_DEFAULT;
 const chosen=group.ids.map(id=>g.hand.find(x=>x.id===id));
 if(group.includeTop)chosen.push(g.discard.at(-1));
 const existing=group.index===null?[]:g.teams[g.team].melds[group.index];
 if(!existing||chosen.some(x=>!x)||!arrangeAmadoMeld([...existing,...chosen],c)){notify('Selecione uma sequência válida ou um jogo de ases.');return;}
 draftSource=source;draft.push(group);selected.clear();selectedTopId=null;render();
}
function buyTop(index=null){
 const g=view.game,group={ids:[...selected],index,includeTop:true};
 if(index===null&&group.ids.length<2){notify('Um jogo novo precisa de 3 cartas no total, contando o topo.');return;}
 if((g.teams[g.team].openingRequired||0)>0){stageGroup(group,'discard');return;}
 act({type:'buyDiscard',groups:[group]});
}
app.addEventListener('input',readInputs);
app.addEventListener('change',readInputs);
app.addEventListener('click',async event=>{
 const el=event.target.closest('[data-action]');if(!el||el.disabled)return;
 readInputs();
 const action=el.dataset.action;
 switch(action){
 case 'mode':mode=Number(el.dataset.mode);render();break;
 case 'customize':customize=!customize;render();break;
 case 'resetRules':config={...AMADO_DEFAULT};target=config.target;render();break;
 case 'home':screen='home';render();break;
 case 'join':screen='join';render();break;
 case 'create':await openRoom(true);break;
 case 'connect':await openRoom(false);break;
 case 'resume':{const s=loadSavedSession();if(s)await openRoom(s.role==='host',s);break;}
 case 'forget':if(confirm('Esquecer esta partida neste aparelho? Não será possível recuperar o mesmo assento ou a mesa salva.')){forgetSession();render();}break;
 case 'removeSeat':if(confirm('Liberar o assento desse jogador?'))session?.remove(el.dataset.id);break;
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
 case 'clear':selected.clear();selectedTopId=null;render();break;
 case 'toggleTrash':showTrash=!showTrash;render();break;
 case 'drawStock':act({type:'draw',source:'stock'});break;
 case 'drawTrash':{
  if(view.game.config?.justifiedDiscard){
   const top=view.game.discard.at(-1);
   selectedTopId=selectedTopId===top.id?null:top.id;render();
  }else act({type:'draw',source:'discard'});
  break;
 }
 case 'meld':{
  if(selectedTopId&&view.game.phase==='draw'&&view.game.discard.at(-1)?.id===selectedTopId){buyTop();break;}
  const group={ids:[...selected],index:null};
  if(view.game.teams[view.game.team].openingRequired>0)stageGroup(group,draftSource||'play');
  else act({type:'meld',...group});break;
 }
 case 'removeDraft':{
  const group=draft[Number(el.dataset.index)];
  if(group?.includeTop){clearDraft();}else draft.splice(Number(el.dataset.index),1);
  if(!draft.length)clearDraft();render();break;
 }
 case 'cancelDraft':clearDraft();selected.clear();render();break;
 case 'confirmDraft':{
  const type=draftSource==='discard'?'buyDiscard':'meldBatch';act({type,groups:structuredClone(draft)});break;
 }
 case 'exchange':act({type:'exchange'});break;
 case 'extend':if(view.game.phase==='draw'&&view.game.config?.justifiedDiscard)buyTop(Number(el.dataset.index));else act({type:'meld',ids:[...selected],index:Number(el.dataset.index)});break;
 case 'discard':act({type:'discard',id:[...selected][0]});break;
 }
});
enableTurnSound();
render();
if(import.meta.env.PROD&&'serviceWorker'in navigator) window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
