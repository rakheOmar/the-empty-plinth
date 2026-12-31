import {startLocalGameServer} from '../the-empty-plinth/tools/deploy/serve.mjs';
const s=startLocalGameServer({dist:process.argv[2],port:0,minicoPort:5895});console.log(`local production server: ${s.url}`);await new Promise(resolve=>{process.once('SIGTERM',resolve);process.once('SIGINT',resolve)});s.stop(true);
