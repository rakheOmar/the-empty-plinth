import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {gzipSync} from 'node:zlib';
import {performance} from 'node:perf_hooks';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const baseDir=process.argv[2];
const output=process.argv[3];
if(!baseDir||!output)throw Error('Usage: node current-adverse.mjs DIST OUTPUT');
let healthCode=503; const serverHealth=[];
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
    if(url.pathname.startsWith('/minico/')){serverHealth.push({path:url.pathname,status:healthCode});res.writeHead(url.pathname.endsWith('/health')?healthCode:503,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(healthCode===200?'{"status":"ok"}':'{"status":"offline"}');return;}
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
const result={scope:'current 0246774 built runtime, cold actual Chromium 390x844, reduced motion, muted, 4x CPU, 1.5Mbps 150ms network, controlled local health only',status:'running',checks:[]};
let s;
const save=()=>{fs.writeFileSync(output,JSON.stringify(result,null,2)+'\n');};
const check=(label,value)=>{if(!value)throw new Error(label);result.checks.push(label);save();};
const shot=async(name)=>s.page.screenshot({path:path.join(path.dirname(output),name+'.png'),timeout:15000});
const journal=()=>s.page.evaluate(()=>JSON.parse(localStorage.getItem('empty-plinth:case-v1')||'null')?.payload?.commands??[]);
async function gotoRoute(key,route){await s.page.keyboard.press(key);await s.page.waitForFunction(r=>document.querySelector('#viewport')?.dataset.route===r,route,{timeout:12000});}
async function search(id){await s.page.locator(`#lead-${id} [data-action="search"]`).click({timeout:12000});await s.page.waitForFunction(id=>JSON.parse(localStorage.getItem('empty-plinth:case-v1')||'null')?.payload?.commands?.some(c=>c.op==='search'&&c.id===id),id,{timeout:12000});}
try{
 servers.push(await startServer(baseDir,basePort));
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/tmp/chromium',headless:true,args:launchArgs});
 s=await configure(basePort,{slow:true}); const t=performance.now();
 await s.page.goto('http://127.0.0.1:'+basePort+'/?render=static',{waitUntil:'commit',timeout:30000});
 await s.page.getByRole('button',{name:'Skip intro',exact:true}).waitFor({state:'visible',timeout:30000});result.readyWallMs=performance.now()-t;
 await s.page.waitForLoadState('networkidle',{timeout:30000});result.initial=summarize(snapshot(s));result.initialRequests=snapshot(s);
 check('Cold Still loaded without renderer/manifest/GLB',!result.initial.manifest&&!result.initial.glbs.length&&!result.initial.scripts.some(f=>/stage-/.test(f)));
 await s.page.getByRole('button',{name:'Skip intro',exact:true}).click();await gotoRoute('2','evidence');await s.page.getByRole('heading',{name:'Accession card',exact:true}).waitFor({timeout:12000});result.firstEvidenceWallMs=performance.now()-t;await shot('01-cold-evidence');
 await gotoRoute('1','leads');await search('maintenance');result.journalBeforeOffline=await journal();check('First actual search accepted before drop',result.journalBeforeOffline.length===1&&result.journalBeforeOffline[0].id==='maintenance');
 await s.cdp.send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});await s.page.waitForFunction(()=>navigator.onLine===false,null,{timeout:10000});
 await search('annex');result.journalOffline=await journal();check('Actual offline documentary search still accepted',JSON.stringify(result.journalOffline)===JSON.stringify([{op:'search',id:'maintenance'},{op:'search',id:'annex'}]));
 await gotoRoute('2','evidence');await s.page.waitForFunction(()=>document.body.innerText.includes('Candidate crates')||document.body.innerText.toLowerCase().includes('crate'),null,{timeout:12000});await shot('02-offline-records');
 healthCode=200;await s.cdp.send('Network.emulateNetworkConditions',{offline:false,latency:150,downloadThroughput:187500,uploadThroughput:150*1024,connectionType:'cellular4g'});await s.page.waitForFunction(()=>navigator.onLine===true,null,{timeout:10000});
 await s.page.waitForFunction(()=>document.body.innerText.includes('Minico ready'),null,{timeout:12000});
 await gotoRoute('4','witness');await s.page.waitForFunction(()=>{const i=document.querySelector('img.fallback-frame.visible');return i?.getAttribute('src')==='/fallback/witness-arthur-neutral.webp'&&i.complete&&i.naturalWidth>0},null,{timeout:12000});check('Reconnect restored health and correctly decoded Arthur still',true);
 result.journalAfterReconnect=await journal();check('Reconnect preserved exact accepted journal',JSON.stringify(result.journalAfterReconnect)===JSON.stringify(result.journalOffline));await shot('03-recovered-witness');
 result.all=summarize(snapshot(s));check('No renderer/GLB or actual model completion during entire Still run',!result.all.glbs.length&&!result.all.manifest&&!result.all.scripts.some(f=>/stage-/.test(f))&&!serverHealth.some(r=>r.path.includes('completion')));check('No page exceptions',s.errors.length===0);result.status='passed';
}catch(e){result.status='failed';result.error=e.stack??String(e);if(s)await shot('failure').catch(()=>{});}finally{if(s){result.requests=snapshot(s);result.console=s.consoleErrors;result.pageErrors=s.errors;result.health=serverHealth;result.marks=await s.page.evaluate(()=>({marks:window.startupMarks,longTasks:window.longTasks})).catch(()=>null);await s.context.close();}if(browser)await browser.close();for(const server of servers)server.close();save();console.log(JSON.stringify({status:result.status,error:result.error,checks:result.checks,readyWallMs:result.readyWallMs,firstEvidenceWallMs:result.firstEvidenceWallMs,initial:result.initial,all:result.all,health:result.health},null,2));if(result.status!=='passed')process.exitCode=1;}
