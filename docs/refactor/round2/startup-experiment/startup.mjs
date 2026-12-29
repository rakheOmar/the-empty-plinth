import chromium from '../../toolchain/browser-qa/node_modules/@sparticuz/chromium/build/index.js';
import { chromium as playwright } from '../../toolchain/browser-qa/node_modules/playwright-core/index.mjs';
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import { gzipSync } from 'node:zlib';
import path from 'node:path';
import assert from 'node:assert/strict';

const roots = {
 baseline: new URL('../../baseline-r2/the-empty-plinth/dist/', import.meta.url),
 candidate: new URL('../dist/', import.meta.url)
};
const variants = Object.keys(roots);
const types = {'.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.wasm':'application/wasm','.woff2':'font/woff2','.svg':'image/svg+xml','.glb':'model/gltf-binary','.webp':'image/webp','.mp3':'audio/mpeg'};
const servers = {};
for (const name of variants) {
 const root = roots[name];
 const cache = new Map();
 const scan = async (rel='')=>{
  for (const file of await readdir(new URL(rel,root),{withFileTypes:true})) {
   const key=rel+file.name;
   if(file.isDirectory())await scan(key+'/');
   else {
    const raw=await readFile(new URL(key,root));
    const compress=/\.(js|css|json|html|svg|wasm)$/.test(key) && raw.length>500;
    cache.set('/'+key,{raw,gzip:compress?gzipSync(raw):null,type:types[path.extname(key)]||'application/octet-stream'});
   }
  }
 };
 await scan();
 const server=createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname==='/minico/health'){
   res.writeHead(503,{'Content-Type':'application/json'});res.end('{"status":"offline"}');return;
  }
  const file=cache.get(url.pathname==='/'?'/index.html':url.pathname);
  if(!file){res.writeHead(404);res.end('not found');return;}
  const compressed=!!file.gzip&&String(req.headers['accept-encoding']).includes('gzip');
  const buf=compressed?file.gzip:file.raw;
  const headers={'Cache-Control':'no-store','Content-Type':file.type,'Content-Length':buf.length,'Vary':'Accept-Encoding'};
  if(compressed)headers['Content-Encoding']='gzip';
  res.writeHead(200,headers);res.end(buf);
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 servers[name]=server;
}
const browser=await playwright.launch({executablePath:await chromium.executablePath(),args:chromium.args});
const rows=[];
const run = async (name,trial,mode)=>{
 const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,reducedMotion:'reduce'});
 const page=await context.newPage();
 const errors=[], failed=[];
 page.on('pageerror',e=>errors.push(String(e)));
 page.on('requestfailed',req=>failed.push({url:req.url(),error:req.failure()?.errorText}));
 await page.addInitScript(()=>{
  localStorage.setItem('empty-plinth-muted','1');
  window.startupMarks={};window.longTasks=[];
  const mark=(key,test)=>{if(window.startupMarks[key]===undefined&&test)window.startupMarks[key]=performance.now()};
  const observe=()=>{
   mark('shell',document.querySelector('.nav-tab[data-nav="evidence"]'));
   mark('notebook',document.querySelector('.exhibit-index-row'));
   const still=document.querySelector('.fallback-frame.visible[src="/fallback/evidence.webp"]');
   mark('evidenceStill',still?.complete&&still.naturalWidth>0);
   mark('liveStage',document.querySelector('.stage.webgl-active'));
  };
  new MutationObserver(observe).observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['class','src']});
  document.addEventListener('load',observe,true);
  if(PerformanceObserver.supportedEntryTypes.includes('longtask'))new PerformanceObserver(list=>window.longTasks.push(...list.getEntries().map(e=>({start:e.startTime,duration:e.duration})))).observe({entryTypes:['longtask']});
 });
 const cdp=await context.newCDPSession(page);
 await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
 await cdp.send('Network.enable');
 await cdp.send('Network.setCacheDisabled',{cacheDisabled:true});
 await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:150,downloadThroughput:250000,uploadThroughput:125000,connectionType:'cellular3g'});
 await cdp.send('Performance.enable');
 let stageTimeout=false;
 try{
  await page.goto('http://127.0.0.1:'+servers[name].address().port+(mode==='static'?'/?render=static':'/'),{waitUntil:'domcontentloaded',timeout:30000});
  // Real user click, rather than waiting on window load (which includes non-critical resources).
  await page.locator('.nav-tab[data-nav="evidence"]').click({timeout:20000});
  await page.waitForFunction(()=>window.startupMarks.notebook!==undefined,{},{timeout:30000});
  const stageKey=mode==='static'?'evidenceStill':'liveStage';
  try{await page.waitForFunction(key=>window.startupMarks[key]!==undefined,stageKey,{timeout:30000});}catch{stageTimeout=true;}
  const sample=await page.evaluate(()=>({
   marks:window.startupMarks,
   resource:performance.getEntriesByType('resource').map(e=>({path:new URL(e.name).pathname,start:e.startTime,end:e.responseEnd,transferBytes:e.transferSize,encoded:e.encodedBodySize})),
   longTasks:window.longTasks,
   paint:performance.getEntriesByType('paint').map(e=>({name:e.name,time:e.startTime})),
   cardCount:document.querySelectorAll('.exhibit-index-row').length,
   mode:document.querySelector('.stage')?.className,
   progress:document.querySelector('#render-progress')?.textContent,
   route:document.querySelector('#viewport')?.dataset.route
  }));
  const metrics=await cdp.send('Performance.getMetrics');
  const row={name,trial,testRenderMode:mode,stageTimeout,...sample,metrics:Object.fromEntries(metrics.metrics.map(e=>[e.name,e.value])),errors,failed};
  assert.equal(sample.cardCount,3);
  assert.equal(sample.route,'evidence');
  rows.push(row);
  await writeFile(new URL('./raw.json',import.meta.url),JSON.stringify(rows,null,2));
  console.log(JSON.stringify({name,trial,mode,marks:row.marks,paint:row.paint,stageTimeout,stage:row.mode,errors,failed,progress:row.progress,resources:row.resource.length}));
 }finally{await context.close();}
};
try{
 for(let trial=0;trial<3;trial++)for(const name of(trial%2?[...variants].reverse():variants))await run(name,trial,'static');
 if(process.env.TEST_LIVE==='1')for(const name of variants)await run(name,0,'live');
}finally{await browser.close();for(const server of Object.values(servers))server.close();}
