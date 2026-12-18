import {canastra} from './canastra.js';
import {amado} from './amado.js';
// Each new game implements this contract; the room controller is game-agnostic.
export const games=new Map([[amado.rules.id,amado],[canastra.rules.id,canastra]]);
