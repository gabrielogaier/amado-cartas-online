import {canastra} from './canastra.js';
// Each new game implements this contract; the room controller is game-agnostic.
export const games = new Map([[canastra.rules.id,canastra]]);
