import chromium from '@sparticuz/chromium';
import { chromium as playwright } from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

const out=path.resolve(process.argv[2]);
await fs.mkdir(out,{recursive:true});
const browser=await playwright.launch({executablePath:await chromium.executablePath(),args:chromium.args});
const witnessArthur='/fallback/witness-arthur-neutral.webp';
const witnessSato='/fallback/witness-sato-neutral.webp';
const desk='/fallback/evidence.webp', establishing='/fallback/establishing.webp';
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function run(arm,port){
 const origin='http://127.0.0.1:'+port, r={arm,viewport:[390,844],status:'failed',checks:[],screenshots:[],samples:{},requests:[],failures:[],responses:[],externalAttempts:[],pageErrors:[],completionRequests:0,healthRequests:0};
 let phase='start', drop=false, holdArthur=false, releaseArthur, arthurPending=false;
 let ctx,page;
 async function freshContext(){
 const fresh=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:'no-preference',serviceWorkers:'block'});
 await fresh.route('**/*',async route=>{
  const target=new URL(route.request().url());
  if(target.origin!==origin){r.externalAttempts.push(target.href);return route.abort();}
  if(target.pathname.startsWith('/minico/')){if(target.pathname.endsWith('/completion'))r.completionRequests++;else r.healthRequests++;return route.abort('internetdisconnected');}
  if(target.pathname.startsWith('/fallback/')){
   r.requests.push({phase,path:target.pathname});
   if(drop)return route.abort('internetdisconnected');
   if(holdArthur&&target.pathname===witnessArthur){
    arthurPending=true;
    await new Promise(resolve=>{releaseArthur=resolve});
   }
  }
  await route.continue();
 });
 ctx=fresh;page=await ctx.newPage(); page.setDefaultTimeout(15000);
 page.on('pageerror',e=>r.pageErrors.push(String(e)));
 page.on('requestfailed',q=>{if(q.url().includes('/fallback/'))r.failures.push({phase,path:new URL(q.url()).pathname,error:q.failure()?.errorText});});
 page.on('response',q=>{if(q.url().includes('/fallback/'))r.responses.push({phase,path:new URL(q.url()).pathname,status:q.status()});});
 }
 await freshContext();
 const shot=async name=>{await page.screenshot({path:path.join(out,arm+'-'+name+'.png')});r.screenshots.push(arm+'-'+name+'.png');};
 const expectImage=async file=>page.waitForFunction(f=>{
  const imgs=[...document.querySelectorAll('img.fallback-frame.visible')];
  return imgs.length===1&&imgs[0].getAttribute('src')===f&&imgs[0].naturalWidth>0&&imgs[0].getAttribute('aria-hidden')!=='true';
 },file,{timeout:15000});
 const state=()=>page.evaluate(()=>[...document.querySelectorAll('img.fallback-frame')].map(img=>({src:img.getAttribute('src'),alt:img.alt,opacity:Number(getComputedStyle(img).opacity),transition:getComputedStyle(img).transitionDuration,visible:img.classList.contains('visible'),hidden:img.getAttribute('aria-hidden'),width:img.naturalWidth})));
 const monitor=async()=>page.evaluate(()=>{
  window.__stillSamples=[];
  const take=()=>{window.__stillSamples.push({t:performance.now(),frames:[...document.querySelectorAll('img.fallback-frame')].map(img=>({src:img.getAttribute('src'),opacity:Number(getComputedStyle(img).opacity),visible:img.classList.contains('visible'),hidden:img.getAttribute('aria-hidden'),transition:getComputedStyle(img).transitionDuration}))});window.__stillRAF=requestAnimationFrame(take);};
  window.__stillRAF&&cancelAnimationFrame(window.__stillRAF);take();
 });
 const stop=async(name)=>{r.samples[name]=await page.evaluate(()=>{cancelAnimationFrame(window.__stillRAF);return window.__stillSamples;});return r.samples[name];};
 const overlap=(samples,a,b)=>samples.filter(s=>s.frames.some(f=>f.src===a&&f.opacity>.01)&&s.frames.some(f=>f.src===b&&f.opacity>.01));
 const check=t=>{r.checks.push(t);console.log(arm,'PASS',t);};
 try {
  await page.goto(origin+'/?render=static',{waitUntil:'domcontentloaded'});
  await expectImage(establishing);
  await page.getByRole('button',{name:'Skip intro',exact:true}).click();
  await page.waitForTimeout(320);
  phase='desk-motion';await monitor();
  await page.locator('[data-nav="evidence"]').click();
  await expectImage(desk);await page.waitForTimeout(350);const generic=await stop('generic-desk');
  r.deskOverlap=overlap(generic,establishing,desk).length;
  assert.ok(r.deskOverlap>0,'ordinary desk-to-desk crossfade should remain visible');
  check('Desk-object crossfade is retained in normal motion');
  phase='delayed-arthur';holdArthur=true;await monitor();
  await page.locator('[data-nav="witness"]').click();
  for(let i=0;i<50&&!arthurPending;i++)await sleep(30);
  assert.ok(arthurPending,'preferred witness request deliberately held');
  await page.waitForTimeout(120);
  r.delayed=await state();
  assert.ok(r.delayed.some(f=>f.src===desk&&f.visible&&f.opacity===1),'safe old desk remains visible until portrait decoded');
  assert.ok(r.delayed.every(f=>f.src!==witnessArthur||f.opacity===0),'pending portrait invisible');
  await shot('arthur-pending-safe-desk');
  holdArthur=false;releaseArthur();
  await expectImage(witnessArthur);
  await shot('arthur-transition');
  await page.waitForTimeout(360);
  await shot('arthur-settled');
  const semantic=await stop('object-to-portrait');
  r.semanticOverlap=overlap(semantic,desk,witnessArthur).length;
  if(arm==='candidate'){
   assert.equal(r.semanticOverlap,0);
   const first=semantic.find(s=>s.frames.some(f=>f.src===witnessArthur&&f.visible));
   assert.ok(first);
   assert.ok(first.frames.some(f=>f.src===witnessArthur&&f.opacity===1));
   assert.ok(first.frames.some(f=>f.src===desk&&f.opacity===0));
  }else assert.ok(r.semanticOverlap>0,'baseline witness/desk ghost overlap observed');
  check('Actual controlled delayed desk→Arthur load; semantic overlap measured');
  phase='witness-switch';await monitor();
  await page.locator('.witness-pill[aria-label="Mina Sato"]').click();
  await expectImage(witnessSato);
  await page.waitForTimeout(330);await shot('sato-settled');
  const switchSamples=await stop('witness-switch');
  r.witnessOverlap=overlap(switchSamples,witnessArthur,witnessSato).length;
  assert.equal(r.witnessOverlap,0,'never blend different witness identities');
  if(arm==='candidate'){
   const activated=switchSamples.find(s=>s.frames.some(f=>f.src===witnessSato&&f.visible));
   assert.ok(activated?.frames.some(f=>f.src===witnessSato&&f.opacity===1));
  }
  check('Arthur→Sato never presents both people; candidate incoming is immediate after load');
  // Recreate verified initial-archive reconnect sequence without the earlier context's state.
  phase='new-context';
  await ctx.close();await freshContext();
  await page.goto(origin+'/?render=static',{waitUntil:'domcontentloaded'});
  await expectImage(establishing);
  await page.getByRole('button',{name:'Skip intro',exact:true}).click();
  await page.locator('[data-nav="witness"]').click();await expectImage(witnessArthur);
  await page.waitForTimeout(330);
  // A new offline-target choice uses generic fallback or a cached safe desk.
  phase='offline';drop=true;await ctx.setOffline(true);await page.waitForFunction(()=>navigator.onLine===false);
  await page.locator('.witness-pill[aria-label="Mina Sato"]').click();
  await expectImage(establishing);
  await page.waitForTimeout(330);
  const offline=await state();r.offline=offline;
  assert.ok(offline.every(f=>f.src!==witnessArthur||f.opacity===0),'old Arthur cannot survive offline Sato selection');
  phase='reconnected';drop=false;await monitor();await ctx.setOffline(false);
  await expectImage(witnessSato);await page.waitForTimeout(350);
  await shot('recovered-sato');r.reconnected=await state();const recovery=await stop('recovery');
  assert.ok(r.reconnected.some(f=>f.src===witnessSato&&f.opacity===1&&/Mina Sato/.test(f.alt)));
  assert.equal(r.requests.filter(x=>x.phase==='reconnected'&&x.path===witnessSato).length,1);
  assert.ok(r.responses.some(x=>x.phase==='reconnected'&&x.path===witnessSato&&x.status===200));
  if(arm==='candidate'){
   const start=recovery.find(s=>s.frames.some(f=>f.src===witnessSato&&f.visible));
   assert.ok(start?.frames.some(f=>f.src===witnessSato&&f.opacity===1));
   assert.ok(start?.frames.every(f=>f.src===witnessSato||f.opacity===0));
  }
  check('Offline/online reattempt recovers correct preferred portrait once without stale witness');
  assert.deepEqual(r.pageErrors,[]);assert.deepEqual(r.externalAttempts,[]);assert.equal(r.completionRequests,0);
  r.status='passed';
 }catch(e){r.error=e.stack??String(e);console.error(arm,r.error);if(releaseArthur)releaseArthur();await shot('failure').catch(()=>{});}
 finally {await fs.writeFile(path.join(out,arm+'.json'),JSON.stringify(r,null,2)+'\n');await ctx.close();}
 return r;
}
try {
 const result=[await run('control',process.argv[3]??'5357'),await run('candidate',process.argv[4]??'5358')];
 await fs.writeFile(path.join(out,'results.json'),JSON.stringify(result,null,2)+'\n');
 if(result.some(r=>r.status!=='passed'))process.exitCode=1;
}finally{await browser.close();}
