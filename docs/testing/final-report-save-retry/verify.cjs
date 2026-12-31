const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { spawn, execFileSync } = require('node:child_process');
const { once } = require('node:events');
const {chromium} = require('../toolchain/browser-qa/node_modules/playwright-core');
const root = path.resolve(__dirname,'../the-empty-plinth');
const bun = path.resolve(__dirname,'../toolchain/bun/node_modules/.bin/bun');
const key = 'empty-plinth:case-v1';
const result={runtimeHead:execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),mode:'Still',viewport:[390,844],checks:[],errors:[],console:[],external:[],healthRequests:0,completionRequests:0,status:'failed'};
const saveResult=()=>fs.writeFileSync(path.join(__dirname,'results.json'),JSON.stringify(result,null,2)+'\n');
const ok=message=>{result.checks.push(message);console.log('PASS',message);saveResult();};
let server,browser,context,page,origin;
async function startServer(){
 server=spawn(bun,['tools/deploy/serve.mjs'],{cwd:root,env:{...process.env,PORT:'0',MINICO_PORT:'5893'},stdio:['ignore','pipe','pipe']});
 return new Promise((resolve,reject)=>{
  let stdout='',stderr=''; const timer=setTimeout(()=>reject(Error('Server start timeout '+stdout+stderr)),15000);
  server.stdout.on('data',d=>{stdout+=d.toString();const m=stdout.match(/local production server: (http:\/\/127\.0\.0\.1:\d+)/);if(m){clearTimeout(timer);result.server=m[1];resolve(m[1]);}});
  server.stderr.on('data',d=>{stderr+=d.toString();console.error('server',d.toString());});
  server.once('error',e=>{clearTimeout(timer);reject(e);});
  server.once('exit',(code,signal)=>{clearTimeout(timer);result.serverExit={code,signal};reject(Error('Server exited '+code+' '+signal));});
 });
}
const raw=()=>page.evaluate(k=>localStorage.getItem(k),key);
const commands=async()=>JSON.parse(await raw()??'null')?.payload?.commands??[];
const waitCommands=expected=>page.waitForFunction(({k,expected})=>JSON.stringify(JSON.parse(localStorage.getItem(k)??'null')?.payload?.commands??[])===JSON.stringify(expected),{k:key,expected});
const tap=loc=>loc.tap();
const nav=async route=>{await tap(page.locator('[data-nav="'+route+'"]'));await page.waitForFunction(r=>document.querySelector('#viewport')?.dataset.route===r,route);};
const available=()=>page.locator('.case-finding-choice [role="checkbox"]').evaluateAll(els=>els.map(e=>e.id.replace('finding-','')));
const expected=[];
const writeEvidence=async(id,answer)=>{
 const row=page.locator('#lead-'+id);
 if(answer){
  await tap(row.getByRole('button',{name:/^Verify:/}));
  await tap(row.getByRole('button',{name:answer,exact:true}));
 } else await tap(row.getByRole('button',{name:/^Search:/}));
 expected.push({op:'search',id});await waitCommands(expected);assert.deepEqual(await commands(),expected);assert.equal(await row.count(),0);
 console.log('SEARCH',id);
};
async function fresh(name,injectSaveFault){
 context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'});
 await context.route('**/*',route=>{
  const request=route.request(),u=new URL(request.url());
  if(u.origin!==origin){result.external.push({name,url:u.href});return route.abort('internetdisconnected')}
  if(u.pathname.startsWith('/minico/')){if(u.pathname.endsWith('/completion')||request.method()==='POST')result.completionRequests++;else result.healthRequests++;return route.abort('internetdisconnected')}
  return route.continue();
 });
 if(injectSaveFault)await context.addInitScript(({key})=>{
  const original=Storage.prototype.setItem;
  window.__caseSaveFault={armed:false,attempts:0,attemptedCommands:null};
  Storage.prototype.setItem=function(k,v){
   if(this===window.localStorage && k===key && window.__caseSaveFault.armed){
    const payload=JSON.parse(v)?.payload;
    if(payload?.commands?.at(-1)?.op==='file'){
     window.__caseSaveFault.armed=false;window.__caseSaveFault.attempts++;window.__caseSaveFault.attemptedCommands=payload.commands;
     throw new DOMException('Forced one-time quota error for isolated report QA','QuotaExceededError');
    }
   }
   return original.apply(this,arguments);
  };
 },{key});
 page=await context.newPage();page.setDefaultTimeout(12000);
 page.on('pageerror',e=>result.errors.push({context:name,message:String(e)}));
 page.on('console',msg=>{if(['warning','error'].includes(msg.type()))result.console.push({context:name,type:msg.type(),text:msg.text()});});
 await page.goto(origin+'/?render=static',{waitUntil:'domcontentloaded'});
 expected.length=0;assert.deepEqual(await commands(),[]);
 await tap(page.getByRole('button',{name:'Skip intro',exact:true}));
}
async function hintTest(){
 const hint='Location and security tie checked. Follow the leak to the work-order board in Leads for an independent record of the transfer.';
 const hintLoc=()=>page.getByText(hint,{exact:true});
 await fresh('hint',false);await nav('report');
 assert.equal(await hintLoc().count(),0);assert.deepEqual(await available(),[]);ok('Fresh report has no earned findings or contextual hint.');
 await nav('leads');await writeEvidence('press');await writeEvidence('clerk','Reporter’s bulletin copy');
 await nav('report');assert.equal(await hintLoc().count(),0);assert.deepEqual(await available(),['custody']);ok('Custody earned before inspecting the crate; recovery hint still absent.');
 await nav('leads');await writeEvidence('crate-11');await nav('report');
 await hintLoc().waitFor({state:'visible'});assert.deepEqual(await available(),['custody']);
 assert.ok(await hintLoc().evaluate(e=>!!e.closest('details[open]')));assert.match(await hintLoc().locator('..').innerText(),/Locate the capsule/);
 ok('After genuine custody shortcut and crate inspection, recovery remains unavailable with visible contextual next step.');
 const journalBefore=await commands();assert.deepEqual(journalBefore,expected);
 await nav('leads');await writeEvidence('maintenance');await nav('report');
 assert.equal(await hintLoc().count(),0);assert.deepEqual((await available()).sort(),['custody','recovery']);assert.deepEqual(await commands(),expected);
 result.hint={journalBefore,after:await commands(),visibleBeforeMaintenance:true,absentAfterMaintenance:true,availableAfter:await available()};ok('Following maintenance lead makes recovery selectable, removes contextual hint, adds exactly one search.');
 await context.close();context=null;page=null;
}
async function saveTest(){
 await fresh('retry-save',true);await nav('leads');await writeEvidence('maintenance');await writeEvidence('annex');await writeEvidence('crate-11','Annex A-1 #11 (red tag, 8.4 kg)');await nav('report');
 assert.deepEqual(await available(),['recovery']);await tap(page.locator('#finding-recovery'));
 const actions=page.getByRole('group',{name:'Report actions'});
 await tap(actions.getByRole('button',{name:'Preview',exact:true}));
 await page.getByRole('heading',{name:'Last draft preview',exact:true}).waitFor();
 const draft=await page.locator('.case-report-entry').allInnerTexts();assert.equal(draft.length,1);assert.deepEqual(await commands(),expected);
 await tap(actions.getByRole('button',{name:'File & close',exact:true}));
 const dialog=page.getByRole('dialog');await dialog.waitFor();
 // Let coalesced location-save update before capturing exact pre-file raw bytes.
 await page.waitForTimeout(350);
 const priorRaw=await raw();assert.deepEqual(await commands(),expected);await page.evaluate(()=>{window.__caseSaveFault.armed=true;});
 await tap(dialog.getByRole('button',{name:'File and close',exact:true}));
 const report=page.getByRole('heading',{name:'Official record',exact:true});await report.waitFor();
 const retry=page.getByRole('button',{name:'Retry save',exact:true});await retry.waitFor({state:'visible'});
 assert.equal(await retry.isEnabled(),true);assert.equal(await actions.count(),0);
 assert.match(await page.locator('.case-save-notice').innerText(),/Local autosave unavailable/);
 assert.equal(await raw(),priorRaw);const fault=await page.evaluate(()=>window.__caseSaveFault);
 assert.equal(fault.attempts,1);const filedCommands=[...expected,{op:'file',findings:['recovery']}];assert.deepEqual(fault.attemptedCommands,filedCommands);
 assert.deepEqual(await page.locator('.case-report-entry').allInnerTexts(),draft);
 result.retry={fault,unchangedBeforeRetry:true,before:await commands(),closedInMemory:true};ok('Exactly one final file write throws; Blood still renders in-memory closed official report while previous localStorage bytes remain intact and Retry save is enabled.');
 await retry.focus();await page.keyboard.press('Enter');
 await waitCommands(filedCommands);await retry.waitFor({state:'detached'});assert.equal(await page.locator('.case-save-notice').count(),0);
 const meta=await page.getByText('Case closed · Saved',{exact:true}).textContent();assert.equal(meta,'Case closed · Saved');await page.waitForFunction(()=>document.activeElement?.id==='panel');assert.equal(await page.locator('.sr-only[aria-live=polite]').textContent(),'Saved locally.');
 const filed=await page.locator('.case-report-document').innerText(),closeout=await page.locator('.case-closeout').innerText();
 assert.deepEqual(await page.locator('.case-report-entry').allInnerTexts(),draft);assert.equal(await actions.count(),0);assert.equal(await page.evaluate(()=>window.__caseSaveFault.attempts),1);
 result.retry.after=await commands();result.retry.focus=await page.evaluate(()=>document.activeElement?.id);result.retry.meta=meta;
 ok('Retry save persists exactly one accepted file command, clears error, marks closed case saved with no second file action.');
 const recoveredRaw=await raw();await page.reload({waitUntil:'domcontentloaded'});await report.waitFor();
 assert.equal(await page.locator('.case-report-document').innerText(),filed);assert.equal(await page.locator('.case-closeout').innerText(),closeout);
 assert.deepEqual(await commands(),filedCommands);assert.equal(await actions.count(),0);assert.equal(await retry.count(),0);
 result.retry.restored=await commands();result.retry.rawEqualAfterReload=(await raw())===recoveredRaw;result.retry.sameReport=true;
 ok('Reload restores identical official report and closed outcome, same exact journal and no mutable actions.');
 const width=await page.evaluate(()=>({document:document.documentElement.scrollWidth,body:document.body.scrollWidth,viewport:innerWidth}));assert.ok(width.document<=391&&width.body<=391);result.viewportWidths=width;
 await context.close();context=null;page=null;
}
(async()=>{
 try{
  origin=await startServer();
  browser=await chromium.launch({executablePath:'/tmp/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']});
  result.chromium=browser.version();
  await hintTest();await saveTest();
  assert.deepEqual(result.errors,[]);assert.deepEqual(result.external,[]);assert.equal(result.completionRequests,0);ok('No external requests, page errors, or model completion in either separate clean Still context.');
  result.status='passed';
 } catch(e){result.error=e.stack??String(e);console.error(result.error);if(page)result.failureBody=(await page.locator('body').innerText().catch(()=>'' )).slice(0,1000);process.exitCode=1;}
 finally{
  if(context)await context.close().catch(()=>{});if(browser)await browser.close().catch(()=>{});
  if(server&&server.exitCode===null){server.kill('SIGTERM');await Promise.race([once(server,'exit'),new Promise(r=>setTimeout(r,2000))]);if(server.exitCode===null&&server.signalCode===null){server.kill('SIGKILL');await once(server,'exit');}}
  result.cleanup={serverExit:server?.exitCode,serverSignal:server?.signalCode,browserClosed:Boolean(browser&&!browser.isConnected())};saveResult();
 }
})();
