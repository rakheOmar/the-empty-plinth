const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events');
const ws=process.env.QA_WORKSPACE||path.resolve(__dirname,'..'),out=process.env.QA_OUTPUT||__dirname;
const {chromium}=require(path.join(ws,'toolchain/browser-qa/node_modules/playwright-core'));
const arm=process.argv[2],dist=path.join(ws,'the-empty-plinth/dist'),key='empty-plinth:case-v1';
const r={arm,mode:'Still',mockTransport:'Health only reports ready; actual completion held and then HTTP503 or explicit cancellation; never a successful testimony',checks:[],errors:[],external:[],network:[],console:[],status:'failed'};
const save=()=>fs.writeFileSync(path.join(out,arm+'.json'),JSON.stringify(r,null,2)+'\n');
const focus=page=>page.evaluate(()=>({tag:document.activeElement?.tagName,id:document.activeElement?.id,aria:document.activeElement?.getAttribute('aria-label'),text:document.activeElement?.tagName==='BODY'?null:document.activeElement?.textContent?.trim().slice(0,100),visible:!!document.activeElement?.getClientRects().length}));
let browser,server,origin;
async function startServer(){
 server=spawn(path.join(ws,'toolchain/bun/node_modules/.bin/bun'),[path.join(ws,'cancel-focus-qa/server.mjs'),dist],{cwd:ws,stdio:['ignore','pipe','pipe']});
 const log=fs.createWriteStream(path.join(out,arm+'-server.log'));server.stdout.on('data',d=>log.write(d));server.stderr.on('data',d=>log.write(d));
 return new Promise((resolve,reject)=>{let buf='';const timer=setTimeout(()=>reject(Error('server start timeout '+buf)),15000);server.stdout.on('data',d=>{buf+=d;const m=buf.match(/local production server: (http:\/\/127\.0\.0\.1:\d+)/);if(m){clearTimeout(timer);resolve(m[1])}});server.once('error',reject);server.once('exit',code=>reject(Error('server exited '+code)));});
}
async function check(name,scenario,view){
 const viewport=view==='mobile'?{width:390,height:844}:{width:980,height:640};
 const ctx=await browser.newContext({viewport,reducedMotion:'reduce',serviceWorkers:'block',deviceScaleFactor:1,isMobile:view==='mobile',hasTouch:view==='mobile'});
 let release,received;const hold=new Promise(resolve=>release=resolve),started=new Promise(resolve=>received=resolve);const page=await ctx.newPage();page.setDefaultTimeout(7000);
 const row={name,scenario,view,viewport,status:'failed'};r.checks.push(row);save();
 page.on('pageerror',e=>r.errors.push({name,error:String(e)}));page.on('console',m=>{if(['error','warning'].includes(m.type()))r.console.push({name,type:m.type(),text:m.text()})});
 page.on('response',resp=>{if(resp.url().endsWith('/minico/completion'))r.network.push({name,status:resp.status()})});
 page.on('requestfailed',req=>{if(req.url().endsWith('/minico/completion'))r.network.push({name,failure:req.failure()?.errorText})});
 await ctx.route('**/*',async q=>{let u=new URL(q.request().url());if(u.origin!==origin){r.external.push(u.href);return q.abort('internetdisconnected')};if(u.pathname==='/minico/health')return q.fulfill({status:200,contentType:'application/json',body:'{"status":"ok"}'});if(u.pathname==='/minico/completion'){const request=q.request();row.sent={method:request.method(),path:u.pathname,validBody:!!JSON.parse(request.postData()).prompt};received();await hold;try {await q.fulfill({status:503,contentType:'application/json',body:'{"error":"Controlled offline response"}'})}catch{}return}return q.continue()});
 try{
  const journal=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'null')?.payload?.commands??[],key);
  await page.goto(origin+'/?render=static',{waitUntil:'domcontentloaded'});await page.getByRole('button',{name:'Skip intro',exact:true}).click();await page.waitForFunction(()=>document.body.innerText.includes('Minico ready'));
  await page.keyboard.press('4');await page.locator('#question').fill('Can you explain what happened at the desk?');await page.getByRole('button',{name:'Send question',exact:true}).click();
  await Promise.race([started,new Promise((_,rej)=>setTimeout(()=>rej(Error('no completion request')),7000))]);const cancel=page.getByRole('button',{name:'Cancel interview',exact:true});await cancel.waitFor();
  if(scenario==='collapsed'){await page.getByRole('button',{name:'Collapse notebook',exact:true}).click();await page.locator('.hud-operation .interview-cancel-button').waitFor();}
  if(scenario==='other'){await page.locator('#question').focus();assert.equal((await focus(page)).id,'question');}
  else {for(let i=0;i<50;i++){if((await focus(page)).text==='Cancel interview')break;await page.keyboard.press('Tab');}assert.equal((await focus(page)).text,'Cancel interview','keyboard reached focused Cancel');}
  row.before=await focus(page);row.pending=await journal();assert.deepEqual(row.pending,[]);
  if(scenario==='manual'){await page.keyboard.press('Enter');await cancel.waitFor({state:'detached'});await page.waitForFunction(()=>document.body.innerText.includes('Interview cancelled'));release();}
  else {release();await cancel.waitFor({state:'detached'});await page.waitForFunction(()=>document.body.innerText.includes('Minico is offline')||document.body.innerText.includes('Minico is offline.'));}
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));row.after=await focus(page);row.journal=await journal();assert.deepEqual(row.journal,[]);row.draft=await page.locator('#question').inputValue();assert.equal(row.draft,'Can you explain what happened at the desk?');row.expected=scenario==='collapsed'?'reopen-panel':scenario==='other'?'question':scenario==='manual'||arm==='candidate'?'panel':'';
  if(arm==='baseline'&&['open','collapsed'].includes(scenario)){assert.equal(row.after.tag,'BODY');row.result='reproduced-focus-lost';}else {assert.equal(row.after.id,row.expected);row.result='preserved-or-repaired';}
  row.status='passed';console.log(name,row.before,row.after,row.result);save();
 }catch(e){row.error=String(e.stack||e);console.error(name,row.error);throw e;}finally{release();await ctx.close();save();}
}
(async()=>{try{origin=await startServer();r.origin=origin;browser=await chromium.launch({executablePath:'/tmp/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});await check('desktop-open','open','desktop');await check('mobile-collapsed','collapsed','mobile');await check('mobile-other-input','other','mobile');await check('desktop-explicit-cancel','manual','desktop');assert.deepEqual(r.errors,[]);assert.deepEqual(r.external,[]);r.status='passed';}catch(e){r.error=String(e.stack||e);console.error(r.error);process.exitCode=1;}finally{if(browser)await browser.close();if(server&&server.exitCode===null){const done=once(server,'exit');server.kill('SIGTERM');await done;}save();}})();
