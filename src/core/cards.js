export const suits = ['♠', '♥', '♣', '♦'];
export const ranks = ['2','3','4','5','6','7','8','9','10','J','Q','K','A'];
export function createDeck(copies = 2) {
  return Array.from({length: copies}, (_, copy) =>
    suits.flatMap(suit => ranks.map(rank => ({id: `${copy}:${suit}:${rank}`, suit, rank})))
  ).flat();
}
export function randomBelow(max) {
  const range = 2 ** 32;
  const limit = range - range % max;
  const buffer = new Uint32Array(1);
  do crypto.getRandomValues(buffer); while (buffer[0] >= limit);
  return buffer[0] % max;
}
export function shuffle(cards, random = randomBelow) {
  const result = [...cards];
  for (let i = result.length - 1; i > 0; i--) {
    const j = random(i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
export function randomCode(bytes = 12) {
  return Array.from(crypto.getRandomValues(new Uint8Array(bytes)), n => n.toString(16).padStart(2,'0')).join('').toUpperCase();
}
