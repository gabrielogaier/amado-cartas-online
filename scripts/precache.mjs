import {readFile,writeFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const assets=(await readdir('dist/assets')).map(name=>'./assets/'+name);
const html=await readFile('dist/index.html','utf8');
const hash=createHash('sha256').update(html+assets.join(',')).digest('hex').slice(0,12);
const sw=await readFile('dist/sw.js','utf8');
await writeFile('dist/sw.js',sw.replace('amado-cartas-v1','amado-cartas-'+hash).replace("'./icon-512.png'","'./icon-512.png',"+assets.map(a=>JSON.stringify(a)).join(',')));
