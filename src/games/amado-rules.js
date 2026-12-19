export const AMADO_ID='canastra-amado-v1';
export const AMADO_DEFAULT=Object.freeze({
  target:3000, aceSets:true, naturalTwo:true, lockWild:false, wildSameSuit:true, lockDiscardTwo:true,
  justifiedDiscard:true, hiddenDiscard:true, requireClean:true, noFinishFromDiscard:true,
  firstExchange:true, recycleDead:true, pendingDeadPenalty:true, penalizeExhaustedHands:false,
  buraco:true, buracoThreshold:1500, openingMin:75, penaltyMin:90,
  cleanBonus:200, dirtyBonus:100, finishBonus:100, unusedDeadPenalty:100
});
export const AMADO_OPTIONS=[
  ['aceSets','Permitir trincas exclusivamente de ases'],
  ['naturalTwo','2 do mesmo naipe na posição natural fica limpo'],
  ['lockWild','Trancar jogos com 2 curinga (regra alternativa)'],
  ['lockDiscardTwo','Trancar o lixo para o próximo jogador quando descartar um 2'],
  ['wildSameSuit','Exigir curinga do mesmo naipe'],
  ['justifiedDiscard','Exigir compra justificada do lixo'],
  ['hiddenDiscard','Mostrar apenas o topo do lixo'],
  ['requireClean','Exigir canastra limpa para a batida final'],
  ['noFinishFromDiscard','Impedir batida final após comprar o lixo'],
  ['firstExchange','Permitir trocar a primeira carta da rodada'],
  ['recycleDead','Usar os mortos restantes se o monte acabar'],
  ['pendingDeadPenalty','Penalizar morto indireto ainda não utilizado'],
  ['penalizeExhaustedHands','Descontar mãos mesmo se o monte acabar'],
  ['buraco','Exigir abertura mínima no Buraco']
];
export const AMADO_NUMBERS=[
  ['target','Meta da partida',1000,100000,100],
  ['buracoThreshold','Buraco a partir de',0,100000,50],
  ['openingMin','Abertura mínima',0,500,5],
  ['penaltyMin','Abertura após erro',0,500,5],
  ['cleanBonus','Canastra limpa',0,2000,5],
  ['dirtyBonus','Canastra suja',0,2000,5],
  ['finishBonus','Batida final',0,2000,5],
  ['unusedDeadPenalty','Morto não utilizado (desconto)',0,2000,5]
];
export function normalizeAmadoConfig(value={}, target) {
  if (!value || typeof value!=='object'||Array.isArray(value)) throw new Error('Configuração de regras inválida.');
  const result={...AMADO_DEFAULT};
  for(const [key] of AMADO_OPTIONS) if(Object.hasOwn(value,key)){
    if(typeof value[key]!=='boolean') throw new Error('Opção de regra inválida.');
    result[key]=value[key];
  }
  for(const [key,,min,max] of AMADO_NUMBERS){
    const n=key==='target'&&target!==undefined?target:value[key];
    if(n===undefined) continue;
    if(!Number.isInteger(n)||n<min||n>max) throw new Error('Valor de regra fora dos limites.');
    result[key]=n;
  }
  if(result.penaltyMin<result.openingMin) throw new Error('A abertura após erro não pode ser menor que a mínima.');
  return result;
}
export function isDefaultAmado(config) {
  return Object.keys(AMADO_DEFAULT).every(k=>config?.[k]===AMADO_DEFAULT[k]);
}
export function ruleSummary(c=AMADO_DEFAULT) {
  return [
    ['Distribuição e objetivo',[
      'Dois baralhos de 52 cartas, sem curingões; 11 cartas por jogador e dois mortos de 11. A modalidade oficial é 2x2, com parceiros em assentos alternados; o 1x1 é uma adaptação.',
      'Sorteia-se a carta mais alta para o primeiro distribuidor. O jogador à direita inicia; o giro segue à direita. O corte e a distribuição são automáticos.',
      'A partida termina quando uma equipe atinge '+c.target.toLocaleString('pt-BR')+' pontos e fica à frente. Em empate, joga-se outra rodada.'
    ]],
    ['Turno, jogos e lixo',[
      'Compre uma carta do monte ou o lixo, baixe/complete jogos e descarte uma carta para passar a vez. O descarte não pode ser desfeito.',
      c.firstExchange?'Apenas o mão da rodada pode descartar a primeira carta que comprou do monte e comprar outra uma única vez, antes de baixar jogos.':'Não há troca da primeira carta comprada.',
      c.hiddenDiscard?'Somente o topo do lixo é visível; as cartas inferiores permanecem ocultas.':'Todas as cartas do lixo ficam visíveis.',
      c.lockDiscardTwo?'Descartar um 2 tranca a mesa (lixo) para o próximo jogador, que precisa comprar do monte. A mesa volta a ficar disponível quando outro jogador descarta uma carta diferente de 2.':'Descartar um 2 não impede a compra do lixo.',
      c.justifiedDiscard?'A compra do lixo exige usar imediatamente o topo como uma carta normal: em um novo jogo de no mínimo três cartas (o topo mais duas ou mais da mão) ou em um jogo existente da equipe, sozinho ou com outras cartas da mão. Só depois o resto do lixo vai para a mão.':'A compra do lixo é livre e recolhe todas as cartas.',
      'Jogos têm três ou mais cartas em sequência do mesmo naipe, com ás como 1 antes do 2 ou como 14 depois do rei. A sequência tem no máximo 13 cartas, com apenas um ás, em uma das pontas. Não há sequência circular K-A-2. '+(c.aceSets?'Trincas e jogos de ases são permitidos, sem curinga.':'Trincas não são permitidas.'),
      'Cada sequência aceita até um 2. '+(c.naturalTwo?'O 2 do mesmo naipe na posição de 2 é natural. Quando está na ponta inferior, pode sair da posição para atuar como curinga ao completar uma sequência válida; se estiver entre A e 3, permanece como 2 natural. ':'Todo 2 funciona como curinga. ')+(c.wildSameSuit?'O curinga deve ser do mesmo naipe. ':'O 2 curinga pode ter outro naipe. ')+(c.lockWild?'O 2 fora da posição natural tranca o jogo imediatamente; não se pode completá-lo.':'O 2 curinga não tranca o jogo; pode ser deslocado para cima ou para baixo ao completar a sequência.'+(c.naturalTwo?' Se voltar à posição natural com o mesmo naipe, o jogo fica limpo.':'')),
      'Canastra tem sete ou mais cartas em sequência'+(c.aceSets?' ou sete ou mais ases':'')+'. É limpa sem curinga (incluindo um 2 na posição natural, se permitido). '+(c.naturalTwo&&c.wildSameSuit?'Só é suja se o 2 ocupar uma posição diferente da natural.':'É suja quando o 2 atuar como curinga.')
    ]],
    ['Morto e batida',[
      'Cada equipe recebe um morto ao esvaziar a mão pela primeira vez, sem exigir canastra. Batida direta (sem descarte): continue jogando com o morto sem comprar. Batida indireta (com descarte): pegue o morto e aguarde sua próxima vez.',
      'A batida final requer ter pegado o morto e ter '+(c.requireClean?'pelo menos uma canastra limpa.':'pelo menos uma canastra, limpa ou suja.'),
      c.noFinishFromDiscard?'Não se pode bater após comprar o lixo; uma compra do monte ou a continuação direta com o morto permite a batida.':'Pode bater após comprar o lixo se as demais condições forem atendidas.',
      c.recycleDead?'Quando o monte acaba, mortos restantes podem virar monte para continuar; sem cartas disponíveis, a rodada termina sem batida.':'Quando o monte acaba, a rodada termina sem batida.',
      c.pendingDeadPenalty?'Se a rodada termina por batida antes da vez de quem recebeu o morto indiretamente, a equipe paga o desconto de morto não utilizado.':'O morto indireto conta como utilizado imediatamente.'
    ]],
    ['Buraco e pontos',[
      c.buraco?'A partir de '+c.buracoThreshold+' pontos acumulados, a primeira baixada da rodada deve somar pelo menos '+c.openingMin+' pontos em cartas. Um único jogador deve baixar todos os jogos da abertura juntos. A carta do topo do lixo, quando baixada, também conta pelo seu valor normal na abertura. Uma tentativa válida com pontuação insuficiente eleva a exigência para '+c.penaltyMin+' pontos (não agrega pontos entre turnos).':'Não há exigência de abertura mínima.',
      'Ás: 15; 2: 20; cartas de 3 a 7: 5; de 8 a K: 10. Canastra limpa: +'+c.cleanBonus+'; suja: +'+c.dirtyBonus+'; batida final: +'+c.finishBonus+'; morto não utilizado: −'+c.unusedDeadPenalty+'.',
      'Somam-se as cartas baixadas e bônus. Na batida, as cartas restantes nas mãos são descontadas. '+(c.penalizeExhaustedHands?'O desconto também ocorre se o monte acaba.':'Se o monte acabar sem batida, as cartas das mãos não são descontadas.')
    ]]
  ];
}
