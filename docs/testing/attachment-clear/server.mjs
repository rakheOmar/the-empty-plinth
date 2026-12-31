import {startLocalGameServer} from '../the-empty-plinth/tools/deploy/serve.mjs';
const s=startLocalGameServer({dist:process.argv[2],port:5884,minicoPort:5885});await new Promise(resolve=>{process.once('SIGTERM',resolve);process.once('SIGINT',resolve)});s.stop(true);
