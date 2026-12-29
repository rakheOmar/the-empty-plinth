import { createBloodEngine } from '../../src/lib/blood-engine.ts';
import { runInterviewTurn, checkMinicoHealth } from '../../src/lib/minico-client.ts';
import type { InterviewCommand } from '../../src/types/game.ts';
const base = process.env.MINICO_URL ?? 'http://127.0.0.1:8080';
const wasmBytes = await Bun.file('engine/build/engine.wasm').arrayBuffer();
const originalFetch = globalThis.fetch;
globalThis.fetch = async () => new Response(wasmBytes);
const engine = await createBloodEngine();
globalThis.fetch = originalFetch;
if (!await checkMinicoHealth(base)) throw new Error('Unhealthy actual Minico');
const output: unknown[] = [];
const captures: unknown[] = [];
globalThis.fetch = async (input, init) => {
 const url = String(input);
 const t=performance.now();
 const res=await originalFetch(input,init);
 if(url.endsWith('/completion')){
  const raw=await res.clone().json();
  captures.push({wallMs:performance.now()-t,http:res.status,promptCharacters:JSON.parse(String(init?.body)).prompt.length,
   nPredict: JSON.parse(String(init?.body)).n_predict,
   content:raw.content, stopped_limit:raw.stopped_limit,stop_type:raw.stop_type,timings:raw.timings});
 }
 return res;
};
const make = (mode: InterviewCommand['mode'], question='', show: string[]=[], slot: InterviewCommand['slot']=''): InterviewCommand =>
 ({mode,id:'arthur',stance:'press',show,question,slot});
const turns = [
 {name:'greeting', command:make('ask','Hello')},
 {name:'starter',command:make('ask','Did you stay at the desk all evening?')},
 {name:'reconstruct',command:make('reconstruct','',['door'])},
];
for (const item of turns){
 if(item.name==='reconstruct'){
  engine.search('security');
 }
 const initial=structuredClone(engine.getState());
 const before=engine.getNotebook('arthur',null).transcript.arthur.length;
 const start=performance.now();
 captures.length=0;
 try{
  const result=await runInterviewTurn(engine,item.command,base);
  const notebook=engine.getNotebook('arthur',null);
  const after=notebook.transcript.arthur.length;
  if(after!==before+1) throw new Error(`Expected one recorded testimony, ${before}→${after}`);
  if(item.name==='reconstruct'&&Object.keys(notebook.board).length!==9)throw new Error('Expected 9 recorded board cells');
  output.push({name:item.name,status:'committed',wallMs:performance.now()-start,before,after,result,board: notebook.board,captures:[...captures]});
 }catch(error){
  output.push({name:item.name,status:'failed',error:String(error),wallMs:performance.now()-start,stateUnchanged:JSON.stringify(initial)===JSON.stringify(engine.getState()),captures:[...captures]});
 }
 console.log(JSON.stringify(output.at(-1)));
 await Bun.write(process.argv[2],JSON.stringify(output,null,2));
}
globalThis.fetch=originalFetch;
if(output.some(row=>(row as {status:string}).status!=='committed')) process.exitCode=1;
