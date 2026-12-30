const { chromium } = require('../toolchain/browser-qa/node_modules/playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const out=__dirname;
const key='empty-plinth:case-v1';
const question='I noticed the pipe drips right on the capsule shelf. Was it moved last night to keep it dry? Can you explain what you saw and what the accession record says?';
const results={status:'running',fixture:'real fresh Blood notebook, held local completion HTTP transport (no model inference)',source:{control:'12c6e6c',candidate:'5a12a43'},runs:[],errors:[]};
const save=()=>fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2)+'\n');
let browser;
async function run(name,port,spec){
 const run={name,viewport:spec,measurements:{},screenshots:[],completionRequests:0,pageErrors:[],requestFailures:[]};results.runs.push(run);
 const ctx=await browser.newContext({viewport:{width:spec.width,height:spec.height},deviceScaleFactor:1,isMobile:spec.mobile,hasTouch:spec.mobile,reducedMotion:'reduce',serviceWorkers:'block'});
 let finish,hold=new Promise(r=>finish=r);
 await ctx.route('**/minico/health',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({status:'ok'})}));
 await ctx.route('**/minico/completion',async route=>{
  run.completionRequests++;
  await hold;
  await route.abort('aborted').catch(()=>{});
 });
 const page=await ctx.newPage();page.setDefaultTimeout(9000);
 page.on('pageerror',e=>run.pageErrors.push(String(e)));
 page.on('requestfailed',r=>run.requestFailures.push({url:r.url(),reason:r.failure()?.errorText}));
 const shot=async(label)=>{
  const file=`${name}-${spec.width}x${spec.height}-${label}.png`;
  await page.screenshot({path:path.join(out,file),animations:'disabled'});
  run.screenshots.push(file);
 };
 const measure=async()=>page.evaluate(()=>{
  const el=s=>document.querySelector(s);
  const rect=e=>{if(!e)return null;let r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom};};
  const nav=el('.wb-nav'),active=nav.querySelector('[aria-current="page"]'),q=el('#question'),p=el('#panel');
  const css=q?getComputedStyle(q):null;
  const targets=[...document.querySelectorAll('.interview-composer .interview-tool-select, .interview-composer .interview-attach-button, .interview-composer .floating-chip, .interview-composer .pill-send-btn, .interview-cancel-button')].map(e=>({name:e.getAttribute('aria-label')||e.innerText,rect:rect(e),disabled:e.disabled}));
  const n=rect(nav),a=rect(active);
  const hint=e=>e&&getComputedStyle(e).display!=='none';
  return {body:rect(p),bodyClientHeight:p.clientHeight,panelOverflow:p.scrollWidth-p.clientWidth,pageOverflow:document.documentElement.scrollWidth-innerWidth,composer:rect(el('.wb-composer-wrap')),stage:rect(el('.stage')),question:q?{tag:q.tagName,rect:rect(q),clientHeight:q.clientHeight,scrollHeight:q.scrollHeight,scrollWidth:q.scrollWidth,clientWidth:q.clientWidth,scrollTop:q.scrollTop,lineHeight:css.lineHeight,paddingTop:css.paddingTop,paddingBottom:css.paddingBottom,value:q.value,rows:q.rows??null,enterKeyHint:q.enterKeyHint}:null,targets,
  nav:{rect:n,scrollLeft:nav.scrollLeft,scrollWidth:nav.scrollWidth,clientWidth:nav.clientWidth,active:active?.dataset.nav,activeRect:a,activeFullyVisible:a? a.x>=n.x-1&&a.right<=n.right+1:false,focused:document.activeElement?.dataset.nav??document.activeElement?.id,before:!!hint(el('.wb-nav-more-before')),after:!!hint(el('.wb-nav-more-after')),description:nav.getAttribute('aria-describedby'),anchors:nav.querySelectorAll('[data-nav]').length},
  expanded:el('#viewport').classList.contains('sheet-expanded'),inert:el('#workbench').hasAttribute('inert')};
 });
 const scroll=async(which)=>page.locator('.wb-nav').evaluate((n,which)=>{const max=n.scrollWidth-n.clientWidth;n.scrollLeft=which==='mid'?max/2:which==='end'?max:0;return new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));},which);
 const journal=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)??'null')?.payload?.commands??[],key);
 try{
  await page.goto(`http://127.0.0.1:${port}/?render=static`,{waitUntil:'domcontentloaded',timeout:22000});
  await page.getByRole('button',{name:'Skip intro',exact:true}).click({timeout:25000});
  await page.locator('#panel').focus();
  await page.waitForFunction(()=>document.querySelector('#viewport')?.dataset.route==='establishing');
  await scroll('start');run.measurements.railStart=await measure();if(spec.mobile)await shot('rail-start');
  await scroll('mid');run.measurements.railMid=await measure();if(spec.mobile)await shot('rail-mid');
  await scroll('end');run.measurements.railEnd=await measure();if(spec.mobile)await shot('rail-end');
  await page.locator('[data-nav="cast"]').focus();
  run.measurements.focusCast=await measure();
  await page.locator('[data-nav="establishing"]').focus();
  run.measurements.focusDesk=await measure();
  await page.getByRole('button',{name:'Collapse notebook',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('#workbench')?.hasAttribute('inert'));
  run.measurements.collapsed=await measure();
  await page.getByRole('button',{name:'Open notebook',exact:true}).click();
  await page.waitForFunction(()=>!document.querySelector('#workbench')?.hasAttribute('inert'));
  await page.locator('[data-nav="witness"]').click();
  await page.waitForFunction(()=>document.querySelector('#viewport')?.dataset.route==='witness');
  await page.getByRole('button',{name:/Attach exhibits \(0 attached\)/}).click();
  await page.locator('label[for="pin-accession"]').click();
  await page.locator('label[for="pin-shelf"]').click();
  await page.getByRole('button',{name:'Done',exact:true}).click();
  const q=page.locator('#question');
  if(name==='candidate'){
    await q.fill('First line');await q.press('End');await q.press('Shift+Enter');
    run.shiftEnterValue=await q.inputValue();
    assert.equal(run.shiftEnterValue,'First line\n');
    await q.evaluate(e=>e.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true,isComposing:true})));
    assert.equal(run.completionRequests,0);run.composingEnterNoSend=true;
  }
  await q.fill(question);
  await q.evaluate(e=>{e.setSelectionRange(0,0);e.scrollTop=0;e.scrollLeft=0;});
  await page.locator('#panel').focus();
  await page.waitForFunction(()=>document.querySelector('#model-text')?.textContent?.includes('ready'));
  run.measurements.draft=await measure();await shot('draft');
  await q.press('Enter');
  await page.getByRole('button',{name:'Cancel interview',exact:true}).waitFor();
  await page.waitForFunction(()=>document.querySelector('.pill-send-btn')?.disabled);
  await page.waitForTimeout(120);
  assert.equal(run.completionRequests,1);
  await q.evaluate(e=>{e.setSelectionRange(0,0);e.scrollTop=0;e.scrollLeft=0;});
  await page.locator('#panel').focus();
  run.measurements.pending=await measure();await shot('pending');
  await q.press('Enter');await page.waitForTimeout(80);
  assert.equal(run.completionRequests,1);
  assert.equal(await page.locator('.pill-send-btn').isDisabled(),true);
  run.pendingEnterBlocked=true;
  if(spec.mobile){
    await page.getByRole('button',{name:'Expand notebook',exact:true}).click();
    await page.waitForFunction(()=>document.querySelector('#viewport')?.classList.contains('sheet-expanded'));
    run.measurements.expandedPending=await measure();await shot('expanded-pending');
  }
  await page.getByRole('button',{name:'Cancel interview',exact:true}).click();
  await page.locator('.toast-banner-text').filter({hasText:'Interview cancelled. No testimony was recorded.'}).waitFor();
  assert.equal(await q.inputValue(),question);assert.deepEqual(await journal(),[]);
  assert.equal(await page.getByRole('button',{name:'Send question',exact:true}).isEnabled(),true);
  run.cancelledDraftPreserved=true;
  for(const [label,m] of Object.entries(run.measurements)){
    if(label==='collapsed')continue;
    assert.ok(m.pageOverflow<=1,`${label} page horizontal overflow ${m.pageOverflow}`);
    assert.ok(m.panelOverflow<=2,`${label} panel horizontal overflow ${m.panelOverflow}`);
    assert.equal(m.nav.anchors,9);
    if(spec.mobile && ['draft','pending','expandedPending'].includes(label)){
      assert.ok(m.question.rect.h>=43.9,`${label} question hit height`);
      for(const t of m.targets)assert.ok(t.rect.h>=43.9&&t.rect.w>=43.9,`small touch target ${t.name} ${JSON.stringify(t.rect)}`);
    }
  }
  if(name==='candidate'){
    for(const label of ['railStart','railMid','railEnd']) {
      const n=run.measurements[label].nav;
      assert.equal(n.before,n.scrollLeft>1,label+' left cue');
      assert.equal(n.after,n.scrollWidth-n.clientWidth-n.scrollLeft>1,label+' right cue');
      assert.equal(Boolean(n.description),n.scrollWidth>n.clientWidth+1,label+' description');
    }
    assert.equal(run.measurements.draft.question.tag,'TEXTAREA');
    assert.ok(run.measurements.draft.question.clientHeight-parseFloat(run.measurements.draft.question.paddingTop)-parseFloat(run.measurements.draft.question.paddingBottom)>=2*parseFloat(run.measurements.draft.question.lineHeight)-.1,'less than two text line boxes');
  }
  assert.deepEqual(run.pageErrors,[]);
  run.passed=true;
 }catch(e){run.error=e.stack;console.error(name,spec.width,'FAIL',e.message);await shot('failure').catch(()=>{});results.errors.push({name,spec,error:e.message});}
 finally{finish();await ctx.close();save();console.log(name,spec.width,run.passed?'PASS':'FAIL');}
}
(async()=>{browser=await chromium.launch({executablePath:'/tmp/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  for(const spec of [{width:390,height:844,mobile:true},{width:320,height:568,mobile:true},{width:1365,height:840,mobile:false}]){
   for(const [name,port] of [['control',5317],['candidate',5318]])await run(name,port,spec);
  }
  results.status=results.errors.length?'issues':'passed';save();
 }finally{await browser.close();}
})().catch(e=>{results.status='failed';results.errors.push({error:e.stack});save();console.error(e);process.exitCode=1;});
