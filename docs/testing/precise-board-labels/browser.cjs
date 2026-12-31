const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events');
const ws=process.env.QA_WORKSPACE||path.resolve(__dirname,'..'),out=process.env.QA_OUTPUT||__dirname,root=path.join(ws,'the-empty-plinth'),key='empty-plinth:case-v1';
const {chromium}=require(path.join(ws,'toolchain/browser-qa/node_modules/playwright-core'));
const replay=fs.readFileSync(path.join(out,'replay.raw.json'),'utf8'),expected=JSON.parse(replay).payload.commands;
const result={mode:'Still',historicalReplay:'Genuine prior accepted record 5953460; current journal writer+Blood validation, no live model',checks:[],errors:[],external:[],console:[],healthRequests:0,completionRequests:0,status:'failed'};
const save=()=>fs.writeFileSync(path.join(out,'browser-results.json'),JSON.stringify(result,null,2)+'\n');
let browser,server,origin;
async function startServer(){
 server=spawn(path.join(ws,'toolchain/bun/node_modules/.bin/bun'),['tools/deploy/serve.mjs'],{cwd:root,env:{...process.env,PORT:'0',MINICO_PORT:'5893'},stdio:['ignore','pipe','pipe']});
 const log=fs.createWriteStream(path.join(out,'browser-server.log'));server.stdout.on('data',d=>log.write(d));server.stderr.on('data',d=>log.write(d));
 return new Promise((resolve,reject)=>{let buf='';const timer=setTimeout(()=>reject(Error('server timeout '+buf)),15000);server.stdout.on('data',d=>{buf+=d;const m=buf.match(/local production server: (http:\/\/127\.0\.0\.1:\d+)/);if(m){clearTimeout(timer);resolve(m[1]);}});server.once('error',reject);server.once('exit',c=>reject(Error('server exited '+c)));});
}
async function metrics(page,element){
 return element.evaluate(el=>{
 const rect=el.getBoundingClientRect(),panel=document.querySelector('#panel'),p=panel.getBoundingClientRect(),value=el.querySelector('[data-slot="select-value"]');
 let text=null;if(value){const v=value.getBoundingClientRect(),range=document.createRange();range.selectNodeContents(value);const spans=[...range.getClientRects()].map(r=>({left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}));text={value:value.textContent,box:{left:v.left,right:v.right,top:v.top,bottom:v.bottom,width:v.width,height:v.height},clientWidth:value.clientWidth,scrollWidth:value.scrollWidth,clientHeight:value.clientHeight,scrollHeight:value.scrollHeight,spans,fit:spans.every(r=>r.left>=v.left-1&&r.right<=v.right+1&&r.top>=v.top-1&&r.bottom<=v.bottom+1)};}
 return {aria:el.getAttribute('aria-label'),text:el.textContent.trim(),rect:{left:rect.left,right:rect.right,top:rect.top,bottom:rect.bottom,width:rect.width,height:rect.height},window:innerWidth,doc:document.documentElement.scrollWidth,body:document.body.scrollWidth,panel:{left:p.left,right:p.right,client:panel.clientWidth,scroll:panel.scrollWidth},value:text,focused:document.activeElement===el};
 });
}
const noOverflow=m=>m.doc<=m.window+1&&m.body<=m.window+1&&m.panel.scroll<=m.panel.client+1&&m.rect.left>=-1&&m.rect.right<=m.window+1;
async function run(width,locked){
 const height=width===320?568:844,name=(locked?'historical-locked-':'fresh-sketch-')+width,row={name,width,height,status:'failed',checks:[]};result.checks.push(row);save();
 const ok=(label,value)=>{row.checks.push({label,passed:!!value});save();assert.ok(value,label);};
 const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'});
 let page;
 try{
  await ctx.route('**/*',q=>{const u=new URL(q.request().url());if(u.origin!==origin){result.external.push({name,url:u.href});return q.abort('internetdisconnected')}if(u.pathname==='/minico/health'){result.healthRequests++;return q.abort('internetdisconnected')}if(u.pathname==='/minico/completion'){result.completionRequests++;return q.abort('internetdisconnected')}return q.continue()});
  if(locked)await ctx.addInitScript(({key,replay})=>localStorage.setItem(key,replay),{key,replay});
  page=await ctx.newPage();page.setDefaultTimeout(7000);
  page.on('pageerror',e=>result.errors.push({name,message:String(e)}));page.on('console',m=>{if(['error','warning'].includes(m.type()))result.console.push({name,type:m.type(),text:m.text()})});
  const journal=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'null')?.payload?.commands??[],key);
  await page.goto(origin+'/?render=static',{waitUntil:'domcontentloaded'});
  if(!locked){await page.getByRole('button',{name:'Skip intro',exact:true}).tap();await page.keyboard.press('3');}
  await page.locator('.reconstruction-sheet').waitFor();
  if(!locked){
   const controls=['Arthur','Carton','Operator'];for(const subject of controls)ok('Exact sketch combobox: '+subject,await page.getByRole('combobox',{name:'18:44:30 · '+subject,exact:true}).count()===1);
   const target=page.getByRole('combobox',{name:'18:44:30 · Arthur',exact:true});await target.focus();row.initial=await metrics(page,target);
   ok('Focused sketch target inside narrow page; >=44 CSS px each dimension',row.initial.focused&&noOverflow(row.initial)&&row.initial.rect.width>=44&&row.initial.rect.height>=44);
   await page.keyboard.press('Enter');await page.getByRole('option',{name:'desk',exact:true}).waitFor();await page.waitForFunction(()=>document.activeElement?.getAttribute('role')==='option');await page.keyboard.press('Home');await page.waitForFunction(()=>document.activeElement?.getAttribute('role')==='option'&&document.activeElement?.textContent?.trim()==='desk');await page.keyboard.press('Enter');await page.waitForFunction(()=>!document.querySelector('[role="listbox"]')&&document.querySelector('[aria-label="18:44:30 · Arthur"]')?.textContent?.trim()==='desk');
   row.after=await metrics(page,target);ok('Keyboard selects first actual option and focus stays on cell',row.after.text.includes('desk')&&row.after.focused&&noOverflow(row.after));ok('Sketch remains unsaved; zero accepted actions',(await journal()).length===0);
  }else{
   await page.getByRole('button',{name:'Challenge 18:44:30 · Operator: inactive',exact:true}).waitFor();ok('Genuine historical replay retains unverified witness board and saved marker',(await journal()).length===2&&!(await page.locator('.case-save-notice').count())&&await page.getByRole('button',{name:'Challenge 18:44:30 · Arthur: desk',exact:true}).count()===1&&await page.getByRole('button',{name:'Challenge 18:44:30 · Carton: van',exact:true}).count()===1);
   const cell=page.getByRole('button',{name:'Challenge 18:44:30 · Operator: inactive',exact:true});await cell.focus();row.cell=await metrics(page,cell);ok('Focused locked cell inside narrow page; >=44 CSS px each dimension',row.cell.focused&&noOverflow(row.cell)&&row.cell.rect.width>=44&&row.cell.rect.height>=44);
   const select=page.getByRole('combobox',{name:'Challenge slot',exact:true});await select.scrollIntoViewIfNeeded();row.selected=await metrics(page,select);
   ok('Selected exact challenge label visible without horizontal page overflow',row.selected.value.value==='18:44:30 · Operator'&&noOverflow(row.selected));
   row.selectedFullTextFits=row.selected.value.fit;row.checks.push({label:'Complete selected label fits inside its value element',passed:row.selectedFullTextFits});save();
   await select.focus();await page.keyboard.press('Enter');const options=page.getByRole('option');await options.first().waitFor();row.options=await options.allTextContents();
   ok('All nine actual option labels include canonical seconds',JSON.stringify(row.options)===JSON.stringify(['18:42:00 · Arthur','18:42:00 · Carton','18:42:00 · Operator','18:44:30 · Arthur','18:44:30 · Carton','18:44:30 · Operator','18:46:00 · Arthur','18:46:00 · Carton','18:46:00 · Operator']));
   const middle=page.getByRole('option',{name:'18:44:30 · Operator',exact:true});await middle.scrollIntoViewIfNeeded();row.option=await metrics(page,middle);if(row.option.rect.width<44||row.option.rect.right>width+1||row.option.rect.left<0)throw Error('Precise option clipped');
   await page.waitForFunction(()=>document.activeElement?.getAttribute('role')==='option');await page.keyboard.press('Home');await page.waitForFunction(()=>document.activeElement?.getAttribute('role')==='option'&&document.activeElement?.textContent?.trim()==='18:42:00 · Arthur');await page.keyboard.press('Enter');await page.waitForFunction(()=>!document.querySelector('[role="listbox"]')&&document.querySelector('#confront-slot')?.textContent?.trim()==='18:42:00 · Arthur');row.after=await metrics(page,select);
   ok('Keyboard chooses first exact challenge and retains control focus',row.after.value.value==='18:42:00 · Arthur'&&row.after.focused&&noOverflow(row.after));
   ok('No new journal action after challenge selection in historic replay',JSON.stringify(await journal())===JSON.stringify(expected));
  }
  row.status=row.checks.every(c=>c.passed)?'passed':'failed';console.log(name,row.checks,locked?{selected:row.selected,selectedFullTextFits:row.selectedFullTextFits}:row.initial);save();
 }catch(e){row.error=String(e.stack||e);console.error(name,row.error);save();throw e;}finally{await ctx.close();}
}
(async()=>{try{origin=await startServer();result.origin=origin;browser=await chromium.launch({executablePath:'/tmp/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});for(const width of [320,390])for(const locked of [false,true]){try{await run(width,locked)}catch{}}assert.ok(result.checks.every(row=>row.status==='passed'),'One or more viewport checks failed');assert.deepEqual(result.errors,[]);assert.deepEqual(result.external,[]);assert.equal(result.completionRequests,0);result.status='passed';}catch(e){result.error=String(e.stack||e);console.error(result.error);process.exitCode=1;}finally{if(browser)await browser.close();if(server&&server.exitCode===null){const done=once(server,'exit');server.kill('SIGTERM');await done;}save();}})();
