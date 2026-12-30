import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { expect, it, vi } from 'vitest';
import { createBloodEngine } from '@/lib/blood-engine';
import { CASE_SAVE_KEY, type CaseStorage, type SaveLocation } from '@/lib/case-journal';
import { InterviewView } from '@/components/InterviewView';
import { CompareView } from '@/components/CompareView';
import { TooltipProvider } from '@/components/ui/tooltip';

const dir=process.env.STRESS_DIR!;
const tag=process.env.STRESS_TAG!;
const wasm=readFileSync(fileURLToPath(new URL('../../engine/build/engine.wasm', import.meta.url)));
const bytes=wasm.buffer.slice(wasm.byteOffset,wasm.byteOffset+wasm.byteLength);
const noop=()=>{};
function measure(fn:()=>string){
  fn();
  const rawMs:number[]=[];
  let html='';
  for(let i=0;i<5;i++){
    const start=performance.now();
    html=fn();
    rawMs.push(performance.now()-start);
  }
  const medianMs=[...rawMs].sort((a,b)=>a-b)[Math.floor(rawMs.length/2)];
  return {rawMs,medianMs,htmlBytes:Buffer.byteLength(html),elements:[...html.matchAll(/<[a-z][a-z0-9:-]*(?=[\s/>])/gi)].length,
    rects:[...html.matchAll(/<rect(?=[\s/>])/g)].length,records:[...html.matchAll(/class="thread-turn interview-record-entry"/g)].length};
}
it('replays identical lawful fixture and measures complete unvirtualized views',async()=>{
  vi.stubGlobal('fetch', vi.fn(async()=>new Response(bytes)));
  const results=[];
  try{
    for(const actions of [20,100,512]){
      const raw=readFileSync(resolve(dir,`deterministic-stress-${actions}-actions-save.json`),'utf8');
      const values=new Map([[CASE_SAVE_KEY,raw]]);
      const storage:CaseStorage={getItem:k=>values.get(k)??null,setItem:(k,v)=>{values.set(k,v)},removeItem:k=>{values.delete(k)}};
      const location=JSON.parse(raw).payload.location as SaveLocation;
      const engine=await createBloodEngine({persistence:{storage,readLocation:()=>location,onStatus:noop}});
      expect(engine.getResumeInfo().restored).toBe(true);
      const notebook=engine.getNotebook('arthur',null);
      expect(notebook.transcript.arthur).toHaveLength(actions-1);
      const interview=measure(()=>renderToStaticMarkup(createElement(TooltipProvider,null,createElement(InterviewView,{
        notebook,witness:'arthur',busy:false,interviewBusy:false,canRetry:false,modelHealth:'offline',onSelectWitness:noop,
        onPrepareQuestion:noop,onOpenLeads:noop,onFollowReferral:noop,onRequestAccept:noop,onRequestDecline:noop,onRetry:noop,
      }))));
      expect(interview.records).toBe(actions-1);
      const passes=measure(()=>renderToStaticMarkup(createElement(CompareView,{notebook,witness:'arthur',busy:false,onOpenBoard:noop,onRequestRewind:noop})));
      results.push({tag,actions,interview,passes});
      writeFileSync(resolve(dir,`avatar-${tag}.json`),JSON.stringify(results,null,2));
    }
  }finally{vi.unstubAllGlobals();}
},90000);
