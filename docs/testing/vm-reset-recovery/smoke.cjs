const {chromium}=require('/workspace/scratch/26ebbbd6b481/toolchain/browser-qa/node_modules/playwright-core');
const fs=require('node:fs'); const path=require('node:path');
const out=__dirname, origin='http://127.0.0.1:4178';
(async()=>{
 const result={status:'running',scope:'loopback-only production Bun proxy and exact current built app, one real Minico turn',requests:[],external:[],errors:[],console:[],model:[],checks:[]};
 let browser,page;const save=()=>fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(result,null,2)+'\n');
 try{
  browser=await chromium.launch({executablePath:'/tmp/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:'reduce'});page=await ctx.newPage();
  await page.addInitScript(()=>{try{localStorage.setItem('empty-plinth-muted','1')}catch{}});
  await page.route('**/*',async route=>{if(!route.request().url().startsWith(origin)){result.external.push(route.request().url());return route.abort()}return route.continue()});
  page.on('pageerror',e=>result.errors.push(e.message));page.on('console',m=>{if(['warning','error'].includes(m.type()))result.console.push(m.text())});
  page.on('response',async r=>{const p=new URL(r.url()).pathname;result.requests.push({path:p,status:r.status(),contentType:r.headers()['content-type']});if(p==='/minico/completion'){try{result.model.push({status:r.status(),raw:await r.json()})}catch(e){result.model.push({status:r.status(),error:String(e)})}}});
  await page.goto(origin+'/?render=static',{waitUntil:'domcontentloaded',timeout:30000});
  await page.getByRole('button',{name:'Skip intro',exact:true}).waitFor({timeout:30000}); await page.getByRole('button',{name:'Skip intro',exact:true}).click();
  await page.waitForFunction(()=>document.body.innerText.includes('Minico ready'),null,{timeout:15000});result.checks.push('Production static build and actual loopback Minico health ready');
  await page.keyboard.press('4');await page.locator('#question').waitFor({timeout:15000});
  const question='Where were you during your evening shift?';await page.locator('#question').fill(question);await page.screenshot({path:path.join(out,'01-real-draft.png')});
  let start=Date.now();await page.getByRole('button',{name:'Send',exact:false}).first().click();
  await page.waitForFunction(()=>{const raw=localStorage.getItem('empty-plinth:case-v1');const c=JSON.parse(raw||'null')?.payload?.commands;return c?.some(x=>x.op==='commit'&&x.question==='Where were you during your evening shift?')},null,{timeout:65000});
  result.browserTurnMs=Date.now()-start;result.journal=await page.evaluate(()=>JSON.parse(localStorage.getItem('empty-plinth:case-v1'))?.payload?.commands);
  await page.waitForFunction(()=>document.body.innerText.includes('Recorded statement')||document.body.innerText.includes('Dialogue'),null,{timeout:12000});
  await page.screenshot({path:path.join(out,'02-real-answer.png')});
  if(result.journal.length!==1||result.model.length!==1||result.model[0].status!==200||result.errors.length||result.external.length)throw new Error('Unexpected journal/request/error invariant');
  result.checks.push('One actual Minico HTTP200 completion through fixed proxy, one accepted Blood journal command, recorded witness response');
  result.checks.push('No external requests or browser errors');result.status='passed';
 }catch(e){result.status='failed';result.error=e.stack||String(e);if(page)await page.screenshot({path:path.join(out,'failure.png')}).catch(()=>{});}finally{if(browser)await browser.close();save();console.log(JSON.stringify({status:result.status,checks:result.checks,error:result.error,browserTurnMs:result.browserTurnMs,journal:result.journal,model:result.model,errors:result.errors},null,2));if(result.status!=='passed')process.exitCode=1;}
})().catch(e=>{console.error(e);process.exit(1)});
