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
const basePort=5838,lazyPort=5839;
async function configure(port,{slow=false,failChunk=false}={}){
  const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'});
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
    await page.route('**/assets/action-routes-*.js',route=>{if(!blocked){blocked=true;return route.abort('internetdisconnected')}return route.continue()});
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
const savedKey='empty-plinth:case-v1';
function flush(record){records.push(record);fs.writeFileSync(output,JSON.stringify(records,null,2));}
const nav=(page,route)=>page.locator(`[data-nav="${route}"]`).click({timeout:15000});
async function timedRoute(label,port,trial,target) {
  const s=await configure(port,{slow:true});
  let record={label,trial,target,errors:s.errors,console:s.consoleErrors};
  try {
    const start=performance.now();
    await s.page.goto('http://127.0.0.1:'+port+'/?render=static',{waitUntil:'commit',timeout:30000});
    const skip=s.page.getByRole('button',{name:'Skip intro',exact:true});
    await skip.waitFor({state:'visible',timeout:25000});
    const readyWall=performance.now()-start;
    const before=snapshot(s);
    const network=await s.page.evaluate(()=>({effectiveType:navigator.connection?.effectiveType,downlink:navigator.connection?.downlink,rtt:navigator.connection?.rtt,saveData:navigator.connection?.saveData}));
    await skip.click();
    const routeStart=performance.now();
    await nav(s.page,target);
    if(target==='witness'){
      const composer=s.page.locator('#question');
      await composer.waitFor({state:'visible',timeout:15000});
      const routeReady=performance.now()-start;
      await composer.fill('What did the official record say?');
      if(await composer.inputValue()!=='What did the official record say?')throw Error('Editable question not retained');
      record.routeReady=routeReady;
    }else{
      const slot=s.page.getByRole('combobox',{name:'18:42 arthur',exact:true});
      await slot.waitFor({state:'visible',timeout:15000});
      const routeReady=performance.now()-start;
      await slot.click();
      await s.page.getByRole('option',{name:'desk',exact:true}).click({timeout:10000});
      if(!(await slot.innerText()).includes('desk'))throw Error('Board choice not retained');
      record.routeReady=routeReady;
    }
    const actionWall=performance.now()-start;
    const now=snapshot(s);
    record={...record,readyWall,routeClick:routeStart-start,routeNavigationMs:record.routeReady-(routeStart-start),actionWall,network,
      initial:summarize(before),after:summarize(now),requests:now,
      startup:await s.page.evaluate(()=>({marks:window.startupMarks,longTasks:window.longTasks})),
      metrics:Object.fromEntries((await s.cdp.send('Performance.getMetrics')).metrics.map(m=>[m.name,m.value]))};
    flush(record);
    console.log(JSON.stringify({label,trial,target,readyWall,routeNavigationMs:record.routeNavigationMs,actionWall,network,before:record.initial,after:record.after,errors:s.errors}));
    if(s.errors.length || record.after.glbs.length || record.after.scripts.some(file=>/stage-/.test(file)))throw Error('Unexpected page error or WebGL during Still');
    if(label==='candidate'&&(!record.after.scripts.some(file=>/action-routes-/.test(file))||record.initial.scripts.some(file=>/action-routes-/.test(file))))throw Error('Lazy group loading boundary unexpected');
  } catch(e) {
    record.failure=String(e.stack??e);record.requests=snapshot(s);flush(record);
    await s.page.screenshot({path:path.resolve(path.dirname(output),label+'-'+target+'-failure.png')}).catch(()=>{});
    throw e;
  } finally {await s.context.close();}
}
async function faultAndRestore(){
  const s=await configure(lazyPort,{slow:true,failChunk:true});
  const page=s.page;
  const record={label:'candidate-fault-restore',errors:s.errors,console:s.consoleErrors};
  const check=(condition,message)=>{if(!condition)throw Error(message);};
  try {
    await page.goto('http://127.0.0.1:'+lazyPort+'/?render=static',{waitUntil:'commit',timeout:30000});
    const skip=page.getByRole('button',{name:'Skip intro',exact:true});
    await skip.waitFor({state:'visible',timeout:25000});await skip.click();
    await nav(page,'evidence');
    await page.getByRole('button',{name:'Start question about this exhibit: Accession card',exact:true}).click({timeout:12000});
    await page.getByRole('button',{name:'Retry opening view',exact:true}).waitFor({state:'visible',timeout:15000});
    record.failed=summarize(snapshot(s));check(record.failed.failed.some(request=>/action-routes-/.test(request.path)),'No actual action chunk failure');
    await page.screenshot({path:path.resolve(path.dirname(output),'route-chunk-failure.png'),animations:'disabled'});
    await page.getByRole('button',{name:'Retry opening view',exact:true}).click();
    await page.locator('#question').waitFor({state:'visible',timeout:15000});
    check(await page.locator('#question').inputValue()==='What can you tell me about this exhibit?','Prepared question lost during retry');
    check(await page.locator('.floating-pin-chips button').count()===1,'Exact pin lost/duplicated during retry');
    check(await page.locator('.floating-pin-chips button').first().getAttribute('aria-label')==='Detach Accession card','Wrong pin after retry');
    record.retry=summarize(snapshot(s));
    record.focus=await page.evaluate(()=>document.activeElement?.id);
    await page.screenshot({path:path.resolve(path.dirname(output),'route-chunk-retry.png'),animations:'disabled'});
    await nav(page,'leads');
    const maintenance=page.locator('#lead-maintenance button[data-action="search"]');
    await maintenance.click({timeout:10000});
    await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key)??'null')?.payload?.commands?.some(c=>c.op==='search'&&c.id==='maintenance'),savedKey,{timeout:10000});
    await nav(page,'witness');
    await page.locator('#question').waitFor({state:'visible'});
    await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key)??'null')?.payload?.location?.route==='witness',savedKey,{timeout:10000});
    const saved=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),savedKey);
    const started=performance.now();
    await page.reload({waitUntil:'commit',timeout:30000});
    await page.locator('#question').waitFor({state:'visible',timeout:25000});
    record.savedRouteReady=performance.now()-started;
    const after=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),savedKey);
    check(JSON.stringify(saved.payload.commands)===JSON.stringify(after.payload.commands),'Saved commands changed across direct route restore');
    check(await page.locator('#viewport').getAttribute('data-route')==='witness','Saved route not directly restored');
    check(await page.locator('#question').isEditable(),'Restored composer not interactive');
    record.savedCommands=after.payload.commands;record.savedLocation=after.payload.location;
    record.requests=snapshot(s);
    await page.screenshot({path:path.resolve(path.dirname(output),'saved-witness-route.png'),animations:'disabled'});
    record.result='pass';flush(record);console.log(JSON.stringify({label:record.label,result:record.result,failed:record.failed,retry:record.retry,savedRouteReady:record.savedRouteReady,savedCommands:record.savedCommands,focus:record.focus,errors:s.errors}));
    check(!s.errors.length,'Unexpected page error');
  }catch(e){
    record.result='failed';record.failure=String(e.stack??e);record.requests=snapshot(s);flush(record);console.log(JSON.stringify(record));
    await page.screenshot({path:path.resolve(path.dirname(output),'route-fault-or-restore-failure.png')}).catch(()=>{});
    throw e;
  }finally{await s.context.close();}
}
try{
  servers.push(await startServer(baseDir,basePort),await startServer(lazyDir,lazyPort));
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/tmp/chromium',headless:true,args:launchArgs});
  for(let trial=0;trial<2;trial++){
    for(const target of ['witness','board']){
      const order=trial%2?[['candidate',lazyPort],['control',basePort]]:[['control',basePort],['candidate',lazyPort]];
      for(const [label,port]of order)await timedRoute(label,port,trial,target);
    }
  }
  await faultAndRestore();
}finally{
  if(browser)await browser.close();
  for(const server of servers)server.close();
  fs.writeFileSync(output,JSON.stringify(records,null,2));
}
