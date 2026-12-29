import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {gzipSync} from 'node:zlib';
import {performance} from 'node:perf_hooks';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const baseDir=process.argv[2], lazyDir=process.argv[3];
const output=process.argv[4]||path.resolve('lazy-startup-browser.json');
if(!baseDir||!lazyDir)throw Error('Usage: node browser-qa.mjs BASE_DIST LAZY_DIST OUTPUT');
const media={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.wasm':'application/wasm','.json':'application/json','.svg':'image/svg+xml','.woff2':'font/woff2','.webp':'image/webp','.glb':'model/gltf-binary','.mp3':'audio/mpeg'};
const compress=new Set(['.html','.js','.css','.wasm','.json','.svg']);
function startServer(dir,port) {
  const root=path.resolve(dir), cached=new Map();
  const preload=(relative)=>{
    const file=path.join(root,relative);
    if(!fs.statSync(file).isFile())return;
    const body=fs.readFileSync(file);
    const ext=path.extname(file);
    cached.set(file,{body,gz:compress.has(ext)?gzipSync(body):null,type:media[ext]||'application/octet-stream'});
  };
  preload('index.html');
  for(const name of fs.readdirSync(path.join(root,'assets'))) if(compress.has(path.extname(name)))preload('assets/'+name);
  preload('cast/manifest.json');
  const server=http.createServer((req,res)=>{
    const url=new URL(req.url,'http://127.0.0.1');
    if(url.pathname.startsWith('/minico/')){res.writeHead(503,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end('{"status":"offline"}');return;}
    const rel=url.pathname==='/'?'index.html':decodeURIComponent(url.pathname).replace(/^\/+/, '');
    const file=path.resolve(root,rel);
    if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){
      res.writeHead(404,{'Cache-Control':'no-store'});res.end('not found');return;
    }
    let item=cached.get(file);
    if(!item){const body=fs.readFileSync(file);const ext=path.extname(file);item={body,gz:compress.has(ext)?gzipSync(body):null,type:media[ext]||'application/octet-stream'};cached.set(file,item);}
    const gz=item.gz&&String(req.headers['accept-encoding']).includes('gzip');
    const bytes=gz?item.gz:item.body;
    res.writeHead(200,{'Content-Type':item.type,'Content-Length':bytes.length,'Cache-Control':'no-store','Vary':'Accept-Encoding',...(gz?{'Content-Encoding':'gzip'}:{})});
    res.end(bytes);
  });
  return new Promise(resolve=>server.listen(port,'127.0.0.1',()=>resolve(server)));
}
const launchArgs=['--no-sandbox','--disable-dev-shm-usage','--no-zygote','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-gpu-sandbox'];
let browser;
const servers=[];
const records=[];
const basePort=5828,lazyPort=5829;
async function configure(port,{slow=false,failChunk=false}={}){
  const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,reducedMotion:'reduce',serviceWorkers:'block'});
  const page=await context.newPage(), cdp=await context.newCDPSession(page);
  const errors=[], consoleErrors=[], requests=[], pending=new Map();
  page.on('pageerror',e=>errors.push(e.message)); page.on('console',msg=>{if(msg.type()==='error'||msg.type()==='warning')consoleErrors.push(msg.text());});
  await page.addInitScript(()=>{
    try{localStorage.setItem('empty-plinth-muted','1');}catch{}
    window.startupMarks={};window.longTasks=[];
    if(PerformanceObserver.supportedEntryTypes.includes('longtask'))new PerformanceObserver(list=>window.longTasks.push(...list.getEntries().map(x=>x.duration))).observe({entryTypes:['longtask']});
    const observe=()=>{
      if(!window.startupMarks.shell&&document.querySelector('#viewport'))window.startupMarks.shell=performance.now();
      if(!window.startupMarks.interactReady&&[...document.querySelectorAll('button')].some(b=>b.textContent?.trim()==='Skip intro'&&!b.disabled))window.startupMarks.interactReady=performance.now();
    };
    const observer=new MutationObserver(observe);observer.observe(document,{childList:true,subtree:true});observe();
  });
  await cdp.send('Network.enable');await cdp.send('Network.setCacheDisabled',{cacheDisabled:true});
  if(slow){
    await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
    await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:150,downloadThroughput:187500,uploadThroughput:150*1024,connectionType:'cellular4g'});
  }
  await cdp.send('Performance.enable');
  cdp.on('Network.requestWillBeSent',e=>{pending.set(e.requestId,{url:e.request.url,type:e.type,time:e.timestamp,finished:false});});
  cdp.on('Network.responseReceived',e=>{const r=pending.get(e.requestId);if(r)Object.assign(r,{status:e.response.status,encoding:e.response.headers['Content-Encoding']??e.response.headers['content-encoding']});});
  cdp.on('Network.loadingFinished',e=>{const r=pending.get(e.requestId);if(r){Object.assign(r,{encodedBytes:e.encodedDataLength,finished:true});requests.push({...r});pending.delete(e.requestId);}});
  cdp.on('Network.loadingFailed',e=>{const r=pending.get(e.requestId);if(r){Object.assign(r,{failed:e.errorText,finished:true});requests.push({...r});pending.delete(e.requestId);}});
  if(failChunk){
    let blocked=false;
    await page.route('**/assets/stage-*.js',route=>{if(!blocked){blocked=true;return route.abort('internetdisconnected')}return route.continue()});
  }
  return {context,page,cdp,errors,consoleErrors,requests,pending,port};
}
function snapshot(s) {
  return s.requests.concat([...s.pending.values()].map(r=>({...r}))).filter(r=>r.url.startsWith('http://127.0.0.1:'+s.port)).map(r=>({...r,path:new URL(r.url).pathname}));
}
function summarize(reqs) {
  const scripts=reqs.filter(r=>/\.js$/.test(r.path));
  return {requests:reqs.length,scriptBytes:scripts.reduce((sum,r)=>sum+(r.encodedBytes||0),0),scripts:scripts.map(r=>r.path),manifest:reqs.filter(r=>r.path==='/cast/manifest.json').length,glbs:reqs.filter(r=>r.path.endsWith('.glb')).map(r=>r.path),failed:reqs.filter(r=>r.failed).map(({path,failed})=>({path,failed}))};
}
async function timedStill(label,port,trial) {
  const s=await configure(port,{slow:true});
  try {
    const start=performance.now();
    await s.page.goto('http://127.0.0.1:'+port+'/?render=static',{waitUntil:'commit',timeout:30000});
    await s.page.getByRole('button',{name:'Skip intro',exact:true}).waitFor({state:'visible',timeout:30000});
    const readyWall=performance.now()-start;
    const ready=await s.page.evaluate(()=>({marks:window.startupMarks,longTasks:window.longTasks,resources:performance.getEntriesByType('resource').map(r=>({name:r.name,transferSize:r.transferSize,encodedBodySize:r.encodedBodySize,decodedBodySize:r.decodedBodySize}))}));
    await s.page.waitForLoadState('networkidle',{timeout:30000});
    const initial=snapshot(s);
    await s.page.getByRole('button',{name:'Skip intro',exact:true}).click();
    await s.page.keyboard.press('2');
    await s.page.waitForFunction(()=>document.querySelector('#viewport')?.dataset.route==='evidence'&&document.body.textContent.includes('Accession card'),null,{timeout:12000});
    const actualInteractionMs=performance.now()-start;
    await s.page.keyboard.press('4');
    await s.page.waitForFunction(()=>{
      const img=document.querySelector('.fallback-frame.visible');
      return document.querySelector('#viewport')?.dataset.route==='witness'&&img?.getAttribute('src')==='/fallback/witness-arthur-neutral.webp'&&img.complete&&img.naturalWidth>0&&img.alt.includes('Arthur Bell');
    },null,{timeout:12000});
    const witness=await s.page.locator('.fallback-frame.visible').getAttribute('alt');
    const afterWitness=snapshot(s);
    const metrics=await s.cdp.send('Performance.getMetrics');
    const result={label,trial,readyWall,actualInteractionMs,ready,initial:summarize(initial),initialRequests:initial,witness,afterWitness:summarize(afterWitness),witnessRequests:afterWitness,metrics:Object.fromEntries(metrics.metrics.map(m=>[m.name,m.value])),errors:s.errors};
    records.push(result);fs.writeFileSync(output,JSON.stringify(records,null,2));console.log(JSON.stringify({label,trial,readyWall,actualInteractionMs,marks:ready.marks,...result.initial,witness,afterWitness:result.afterWitness,errors:s.errors}));
    if(result.afterWitness.glbs.length||s.errors.length)throw Error(label+' invalid explicit Still run');
    if(label==='lazy'&&(result.afterWitness.manifest||result.afterWitness.scripts.some(file=>/stage-/.test(file))))throw Error('Lazy Still requested the renderer or manifest');
  }finally{await s.context.close();}
}
async function failThenRetry(){
  const s=await configure(lazyPort,{failChunk:true});
  try {
    await s.page.goto('http://127.0.0.1:'+lazyPort+'/?render=static',{waitUntil:'domcontentloaded',timeout:30000});
    await s.page.getByRole('button',{name:'Skip intro',exact:true}).waitFor({state:'visible'});
    await s.page.getByRole('button',{name:'Skip intro',exact:true}).click();
    await s.page.keyboard.press('2');
    await s.page.waitForFunction(()=>document.querySelector('#viewport')?.dataset.route==='evidence'&&document.body.textContent.includes('Accession card'));
    const before=snapshot(s);
    await s.page.locator('#mode-3d').click();
    await s.page.waitForFunction(()=>document.body.textContent.includes('3D room unavailable. Choose 3D to retry.'),null,{timeout:15000});
    const fail=snapshot(s);
    await s.page.screenshot({path:path.resolve(path.dirname(output),'chunk-failure.png')});
    await s.page.locator('#mode-3d').click();
    let retryResult='timeout';
    try{
      await s.page.waitForFunction(()=>document.querySelector('.stage.webgl-active')||document.body.textContent.includes('3D room unavailable. Choose 3D to retry.'),null,{timeout:30000});
      retryResult=await s.page.evaluate(()=>document.querySelector('.stage.webgl-active')?'live':'still-fallback');
    }catch{}
    const after=snapshot(s);
    const route=await s.page.locator('#viewport').getAttribute('data-route');
    const retained=await s.page.getByText('Accession card',{exact:true}).first().isVisible();
    records.push({label:'chunk-failure-retry',result:retryResult,initial:summarize(before),failure:summarize(fail),retry:summarize(after),records:after,route,retained,errors:s.errors,console:s.consoleErrors});
    fs.writeFileSync(output,JSON.stringify(records,null,2));console.log(JSON.stringify(records.at(-1)));
    await s.page.screenshot({path:path.resolve(path.dirname(output),'chunk-retry.png')});
  }finally{await s.context.close();}
}
async function toggle3D(){
  const s=await configure(lazyPort);
  try {
    await s.page.goto('http://127.0.0.1:'+lazyPort+'/?render=static',{waitUntil:'domcontentloaded'});
    await s.page.getByRole('button',{name:'Skip intro',exact:true}).waitFor({state:'visible'});
    const before=snapshot(s);
    await s.page.locator('#mode-3d').click();
    let result='timeout';
    try{await s.page.locator('.stage.webgl-active').waitFor({timeout:40000});result='live';}catch{}
    const after=snapshot(s);
    if(result==='live'){
      await s.page.screenshot({path:path.resolve(path.dirname(output),'toggle-live.png')});
      await s.page.locator('#mode-static').click();
      await s.page.locator('.stage.static-active').waitFor();
    }
    records.push({label:'normal-toggle',result,initial:summarize(before),after:summarize(after),records:after,errors:s.errors,console:s.consoleErrors});
    fs.writeFileSync(output,JSON.stringify(records,null,2));console.log(JSON.stringify(records.at(-1)));
  }finally{await s.context.close();}
}
try {
  servers.push(await startServer(baseDir,basePort),await startServer(lazyDir,lazyPort));
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || '/tmp/chromium',headless:true,args:launchArgs});
  for(let trial=0;trial<2;trial++){
    const order=trial%2?[['lazy',lazyPort],['control',basePort]]:[['control',basePort],['lazy',lazyPort]];
    for(const [label,port]of order)await timedStill(label,port,trial);
  }
  await failThenRetry();
  if(!records.some(r=>r.label==='chunk-failure-retry'&&r.result==='live'))await toggle3D();
}finally{
  if(browser)await browser.close();
  for(const server of servers)server.close();
  fs.writeFileSync(output,JSON.stringify(records,null,2));
}
