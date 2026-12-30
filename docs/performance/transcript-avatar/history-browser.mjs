import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {gzipSync} from 'node:zlib';
import {performance} from 'node:perf_hooks';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const [control,candidate]=process.argv.slice(2);
const fixture=fs.readFileSync(process.env.STRESS_FIXTURE || '../transcript-stress-results/deterministic-stress-512-actions-save.json','utf8');
const key='empty-plinth:case-v1';
const results=[];
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.wasm':'application/wasm','.json':'application/json','.svg':'image/svg+xml','.woff2':'font/woff2','.webp':'image/webp','.glb':'model/gltf-binary'};
const compress=new Set(['.html','.js','.css','.wasm','.json','.svg']);
async function server(dir,port){
 const root=path.resolve(dir),cache=new Map(),stats={health:0,completion:0,glb:0};
 const svc=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://127.0.0.1');
  if(url.pathname.startsWith('/minico/')){
   if(url.pathname.includes('completion'))stats.completion++;else stats.health++;
   res.writeHead(503,{'Content-Type':'application/json'});res.end('{"status":"offline"}');return;
  }
  if(url.pathname.endsWith('.glb'))stats.glb++;
  const rel=url.pathname==='/'?'index.html':decodeURIComponent(url.pathname).replace(/^\/+/, '');
  const file=path.resolve(root,rel);
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end('not found');return;}
  let item=cache.get(file);
  if(!item){const raw=fs.readFileSync(file),ext=path.extname(file);item={raw,gz:compress.has(ext)?gzipSync(raw):null,type:types[ext]||'application/octet-stream'};cache.set(file,item);}
  const gz=item.gz&&String(req.headers['accept-encoding']).includes('gzip');
  const data=gz?item.gz:item.raw;
  res.writeHead(200,{'Content-Type':item.type,'Content-Length':data.length,'Cache-Control':'no-store','Vary':'Accept-Encoding',...(gz?{'Content-Encoding':'gzip'}:{})});
  res.end(data);
 });
 await new Promise(resolve=>svc.listen(port,'127.0.0.1',resolve));return {svc,stats,port};
}
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--no-zygote','--disable-gpu-sandbox']});
const servers=[];
const check=(condition,message)=>{if(!condition)throw Error(message)};
async function run(label,s){
 const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'});
 const page=await context.newPage(),cdp=await context.newCDPSession(page);
 const errors=[],failed=[],calls=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('requestfailed',r=>failed.push({url:r.url(),error:r.failure()?.errorText}));
 page.on('request',r=>{if(r.url().includes('/minico/completion'))calls.push({url:r.url(),method:r.method()})});
 await cdp.send('Emulation.setCPUThrottlingRate',{rate:1});
 await cdp.send('Network.enable');await cdp.send('Network.setCacheDisabled',{cacheDisabled:true});await cdp.send('Performance.enable');
 await page.addInitScript(({fixture,key})=>{localStorage.setItem(key,fixture);localStorage.setItem('empty-plinth-muted','1')},{fixture,key});
 const result={label,cpuThrottle:1,activation:'Actual native DOM button.click; no Playwright pointer waiting',synthetic:'Actual legal deterministic 512 journal actions, no live model',errors,failed,calls};
 try{
  const started=performance.now();
  await page.goto(`http://127.0.0.1:${s.port}/?render=static`,{waitUntil:'commit',timeout:30000});
  await page.waitForFunction(()=>document.querySelector('#viewport')?.dataset.route==='compare'&&document.querySelectorAll('.verbal-pass-pair').length===255,undefined,{timeout:45000,polling:100});
  result.restoreWallMs=performance.now()-started;
  check((await page.locator('#viewport').getAttribute('data-route'))==='compare','Saved Passes route missing');
  // Wait for fonts once, then exercise actual offline notebook navigation.
  await page.evaluate(()=>document.fonts.ready);
  await context.setOffline(true);
  await page.evaluate(()=>{
   window.__avatarNav=null;
   document.querySelector('[data-nav="witness"]').addEventListener('click',()=>{
    const started=performance.now();
    const observer=new MutationObserver(()=>{
     const folio=document.querySelector('.interview-folio'),entries=folio?.querySelectorAll('.thread-turn');
     if(!folio||entries?.length!==511||!document.querySelector('#question'))return;
     observer.disconnect();
     const mounted=performance.now();
     const panel=document.querySelector('#panel');
     const scrollHeight=panel.scrollHeight;
     const layoutReady=performance.now();
     requestAnimationFrame(()=>requestAnimationFrame(()=>{
      window.__avatarNav={domMountedMs:mounted-started,layoutReadyMs:layoutReady-started,secondFrameMs:performance.now()-started,
       elements:folio.querySelectorAll('*').length+1,rects:folio.querySelectorAll('rect').length,avatars:folio.querySelectorAll('.dither-avatar').length,
       avatarPaths:folio.querySelectorAll('.dither-avatar path').length,records:entries.length,scrollHeight,
       totalDocumentElements:document.querySelectorAll('*').length};
     }));
    });
    observer.observe(document.body,{subtree:true,childList:true,attributes:true});
   },{once:true,capture:true});
  });
  const navWall=performance.now();
  await page.evaluate(()=>document.querySelector('[data-nav="witness"]').click());
  await page.waitForFunction(()=>window.__avatarNav!==null,undefined,{timeout:40000,polling:100});
  result.navWallMs=performance.now()-navWall;result.nav=await page.evaluate(()=>window.__avatarNav);
  check(result.nav.records===511,'Full transcript not present');
  check(await page.locator('#question').isEditable(),'Composer not interactive');
  check(await page.locator('article[aria-label="Record entry 1, pass 1"]').count()===1,'First accessible article absent');
  check(await page.locator('article[aria-label="Record entry 511, pass 2"]').count()===1,'Last accessible article absent');
  result.scroll=await page.evaluate(async()=>{
   const panel=document.querySelector('#panel'),records=Array.from(panel.querySelectorAll('.thread-turn'));
   const intersects=(element)=>{const a=element.getBoundingClientRect(),b=panel.getBoundingClientRect();return Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top)};
   records.at(-1).scrollIntoView({block:'nearest',inline:'nearest'});
   await new Promise(requestAnimationFrame);
   const last={visible:intersects(records.at(-1)),scrollTop:panel.scrollTop,label:records.at(-1).getAttribute('aria-label'),text:records.at(-1).textContent.slice(0,120)};
   records[0].scrollIntoView({block:'nearest',inline:'nearest'});
   await new Promise(requestAnimationFrame);
   return {first:{visible:intersects(records[0]),scrollTop:panel.scrollTop,label:records[0].getAttribute('aria-label'),text:records[0].textContent.slice(0,120)},last};
  });
  check(result.scroll.first.visible&&result.scroll.last.visible,'Full transcript cannot scroll to both endpoints');
  await page.locator('.interview-speaker-row .dither-avatar').first().screenshot({path:`${label}-actual-answer-avatar.png`,animations:'disabled',timeout:10000});
  await page.screenshot({path:`${label}-actual-history.png`,animations:'disabled',timeout:10000});
  result.performance=Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m=>[m.name,m.value]));
  result.savedCommands=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).payload.commands.length,key);
  result.server={...s.stats};check(result.savedCommands===512,'Saved journal count changed');check(calls.length===0&&s.stats.completion===0,'Unexpected model completion');check(!errors.length&&!s.stats.glb,'Unexpected page error or GLB');
  result.status='pass';results.push(result);fs.writeFileSync('actual-history-unthrottled.json',JSON.stringify(results,null,2));console.log(JSON.stringify({label,restoreWallMs:result.restoreWallMs,navWallMs:result.navWallMs,nav:result.nav,scroll:result.scroll,savedCommands:result.savedCommands,errors,modelCalls:calls.length}));
 }catch(e){result.status='failed';result.failure=String(e.stack??e);results.push(result);fs.writeFileSync('actual-history-unthrottled.json',JSON.stringify(results,null,2));await page.screenshot({path:`${label}-failure.png`}).catch(()=>{});throw e;}
 finally{await context.close();}
}
try{
 servers.push(await server(control,5848),await server(candidate,5849));
 await run('control',servers[0]);
 await run('candidate',servers[1]);
}finally{await browser.close();for(const s of servers)s.svc.close();fs.writeFileSync('actual-history-unthrottled.json',JSON.stringify(results,null,2));}
