import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import chromium from '@sparticuz/chromium';
import {chromium as playwright} from 'playwright-core';
const out=path.resolve(process.argv[2]), origin='http://127.0.0.1:'+(process.argv[3]??'5302'), key='empty-plinth:case-v1';
const r={width:390,height:844,status:'failed',checks:[],screenshots:[],console:[],pageErrors:[],healthRequests:0,completionRequests:0,externalAttempts:[],measurements:[],gates:{},discoveries:{},findings:{}};
const ids=['recovery','door','public-june','custody','motive'];
const expected=[];
const browser=await playwright.launch({executablePath:await chromium.executablePath(),args:chromium.args});
const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:'no-preference',serviceWorkers:'block'});
await context.route('**/*',route=>{
 const url=new URL(route.request().url());
 if(url.origin!==origin){r.externalAttempts.push(url.href);return route.abort('internetdisconnected');}
 if(url.pathname.startsWith('/minico/')){if(route.request().method()==='POST'||url.pathname.endsWith('/completion'))r.completionRequests++;else r.healthRequests++;return route.abort('internetdisconnected');}
 return route.continue();
});
const page=await context.newPage();page.setDefaultTimeout(15000);
page.on('pageerror',err=>r.pageErrors.push(err.message));
page.on('console',msg=>{if(['warning','error'].includes(msg.type()))r.console.push({type:msg.type(),text:msg.text(),location:msg.location()});});
const tap=loc=>loc.tap();
const ok=message=>{r.checks.push(message);console.log('PASS',message);};
const commands=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)??'null')?.payload?.commands??[],key);
const raw=()=>page.evaluate(k=>localStorage.getItem(k),key);
const waitCommands=()=>page.waitForFunction(({key,expected})=>JSON.stringify(JSON.parse(localStorage.getItem(key)??'null')?.payload?.commands??[])===JSON.stringify(expected),{key,expected});
const nav=async route=>{await tap(page.locator('[data-nav="'+route+'"]'));await page.waitForFunction(route=>document.querySelector('#viewport')?.dataset.route===route,route);};
const measure=async label=>{const m=await page.evaluate(()=>{const p=document.querySelector('#panel');return {route:document.querySelector('#viewport')?.dataset.route,viewport:[innerWidth,innerHeight],doc:document.documentElement.scrollWidth,body:document.body.scrollWidth,panel:{width:p?.clientWidth,scrollWidth:p?.scrollWidth,scrollTop:p?.scrollTop},active:document.activeElement?.textContent?.trim().slice(0,100)};});r.measurements.push({label,...m});assert.ok(m.doc<=391&&m.body<=391,JSON.stringify(m));if(m.panel.width)assert.ok(m.panel.scrollWidth<=m.panel.width+1,JSON.stringify(m));};
const shot=async label=>{await measure(label);const f=label+'.png';await page.screenshot({path:path.join(out,f),animations:'disabled'});r.screenshots.push(f);};
const heading=page.getByRole('heading',{name:'Last draft preview',exact:true});
const official=page.getByRole('heading',{name:'Official record',exact:true});
const actions=page.getByRole('group',{name:'Report actions'});
const search=async(id,answer,records)=>{
 const row=page.locator('#lead-'+id);await row.waitFor();
 const title=await row.innerText();
 if(answer){
  await tap(row.getByRole('button',{name:/^Verify:/}));
  const gate=row.locator('.lead-verification');await gate.waitFor();
  const review=gate.getByRole('button',{name:/Review collected records/});await tap(review);
  const sources=await gate.locator('.lead-source-record').allInnerTexts();assert.equal(sources.length,records,id);assert.ok(sources.every(t=>t.length>15));
  const options=await gate.locator('.lead-verification-option').allInnerTexts();assert.equal(options.length,3);
  r.gates[id]={title,prompt:await gate.locator('.lead-verification-prompt').innerText(),sources,options,chosen:answer};
  const correct=gate.getByRole('button',{name:answer,exact:true});await correct.scrollIntoViewIfNeeded();await shot('gate-'+id);
  await tap(correct);
 }else{assert.equal(await row.getByRole('button',{name:/^Verify:/}).count(),0,id);await tap(row.getByRole('button',{name:/^Search:/}));}
 expected.push({op:'search',id});await waitCommands();
 const discovery=page.locator('.discovery-slip');await discovery.waitFor();
 r.discoveries[id]={title:await discovery.locator('.discovery-title').innerText(),records:await discovery.locator('.discovery-record').allInnerTexts()};
 assert.equal(await row.count(),0,id);assert.deepEqual(await commands(),expected);await measure('search-'+id);console.log('SEARCH',id,r.discoveries[id].title);
};
const available=async label=>{await nav('report');const actual=await page.locator('.case-finding-choice [role="checkbox"]').evaluateAll(xs=>xs.map(x=>x.id.replace(/^finding-/,'')));r.findings[label]=actual;await shot('report-'+label);await nav('leads');return actual;};
const entryText=()=>page.locator('.case-report-entry').allInnerTexts();
const proofNames=()=>page.locator('.case-report-entry').evaluateAll(rows=>rows.map(row=>[...row.querySelectorAll('.case-proof-link')].map(button=>button.textContent.trim())));
const expectedProof=[['Maintenance carbon #47','Crate #11 inspection'],['Signed duty sheet','West door and annunciator log','Annunciator inspection','Synchronized exterior footage','Coat-rack carton and receipt'],['Locker key register','Annunciator inspection','Synchronized exterior footage',"Setup runner's account"],['Single-item custody acknowledgment',"Reporter's bulletin copy"],['Single-item custody acknowledgment',"Reporter's bulletin copy",'Donor objection and archive transcript','Conditional sponsorship letter']];
try{
 await page.goto(origin+'/?render=static',{waitUntil:'domcontentloaded'});
 await shot('00-opening');
 assert.deepEqual(await commands(),[],'fresh browser must have no prior accepted commands');
 await tap(page.getByRole('button',{name:'Skip intro',exact:true}));await nav('leads');
 assert.equal(await page.locator('#lead-panel').count(),0);assert.equal(await page.locator('#lead-annex').count(),0);
 await shot('01-fresh-leads');assert.deepEqual(await available('initial'),[]);ok('Fresh case has no supported findings or premature dependent leads');
 await search('maintenance');await search('annex');await search('crate-11','Annex A-1 #11 (red tag, 8.4 kg)',3);
 assert.deepEqual(await available('recovery'),['recovery']);ok('Direct Annex inspection plus three-record crate verification proves recovery only');
 await search('security');await search('panel');await search('alley');await search('coat-rack','Trace the double yellow tape and FRAGILE-TOP sticker. The footage records movement, not whether the carton contains TC-1976.',2);
 assert.deepEqual(await available('door'),['recovery','door']);ok('Exterior carton trace closes the side-door discrepancy, not operator identification');
 await search('roster','An apprentice cuff, no face',1);
 assert.deepEqual(await available('before-runner'),['recovery','door']);
 await search('runner','Both men were outside during the override. June’s key window covers the override and the cuff fits apprentice trim, but the operator is not yet identified.',4);
 assert.deepEqual(await available('runner'),['recovery','door','public-june']);ok('Independent runner is required before public June finding; all four source records reviewed');
 await search('press');await search('clerk','Reporter’s bulletin copy',2);
 assert.deepEqual(await available('custody'),['recovery','door','public-june','custody']);ok('Custody copy and press bulletin establish separate public custody finding');
 await search('archive','Check R-1976-04. The bulletin reports a loss but records no authorized change to the program.',2);await search('donor');
 await nav('report');
 const all=await page.locator('.case-finding-choice [role="checkbox"]').evaluateAll(xs=>xs.map(x=>x.id.replace(/^finding-/,'')));assert.deepEqual(all,ids);r.findings.final=all;
 assert.equal(await page.locator('.case-unavailable-findings').count(),0);assert.equal(await page.locator('.case-private-addendum').count(),0);await shot('02-all-five-findings');ok('All five public findings available after 13 searches, all six remaining Verify gates exercised, no private branch');
 for(const id of ids){const c=page.locator('#finding-'+id);await tap(c);await page.waitForFunction(id=>document.querySelector('#finding-'+id)?.getAttribute('aria-checked')==='true',id);}
 await page.getByText('5 of 5 selected',{exact:true}).waitFor();await shot('03-five-selected');await waitCommands();
 await tap(actions.getByRole('button',{name:'Preview',exact:true}));await heading.waitFor();
 await page.waitForFunction(()=>document.activeElement?.textContent==='Last draft preview'&&document.querySelector('#panel')?.scrollTop<=2);
 r.preview=await heading.evaluate(h=>{const a=h.getBoundingClientRect(),b=h.closest('#panel').getBoundingClientRect();return {top:a.top,bottom:a.bottom,panelTop:b.top,panelBottom:b.bottom,focused:document.activeElement===h,visible:a.top>=b.top-1&&a.bottom<=b.bottom+1&&a.top>=0&&a.bottom<=innerHeight};});assert.ok(r.preview.focused&&r.preview.visible,JSON.stringify(r.preview));
 r.draftEntries=await entryText();assert.equal(r.draftEntries.length,5);
 r.previewCitations=await proofNames();assert.deepEqual(r.previewCitations,expectedProof);await shot('04a-inline-proof');
 const more=page.locator('.case-report-entry').nth(1).locator('.case-proof-more summary');await tap(more);assert.ok(await more.evaluate(e=>e.getBoundingClientRect().height>=44));await shot('04b-expanded-chain');
 const last=page.locator('.case-report-entry').nth(1).getByRole('button',{name:'Open supporting exhibit: Coat-rack carton and receipt',exact:true});assert.ok(await last.evaluate(e=>e.getBoundingClientRect().height>=44));await tap(last);await page.waitForFunction(()=>document.querySelector('#viewport')?.dataset.route==='evidence');await page.getByRole('heading',{name:'Coat-rack carton and receipt',exact:true}).waitFor();await waitCommands();await shot('04c-evidence-from-citation');await nav('report');await heading.waitFor();assert.deepEqual(await proofNames(),expectedProof);await waitCommands();ok('All five exact public proof chains, expandable extras, citation navigates to correct evidence and draft retained without journal mutation');
 r.draftEntries=await entryText();assert.match(r.draftEntries.join('\n'),/financial motive for delaying it/);await shot('04-five-finding-draft');await waitCommands();ok('Read-only selected five-finding preview is onscreen and focused, journal unchanged');
 await tap(actions.getByRole('button',{name:'File & close',exact:true}));const dialog=page.getByRole('dialog');await dialog.waitFor();r.confirmation=await dialog.innerText();await shot('05-file-confirmation');await waitCommands();
 await tap(dialog.getByRole('button',{name:'File and close',exact:true}));await official.waitFor();expected.push({op:'file',findings:ids});await waitCommands();
 r.filedEntries=await entryText();assert.deepEqual(r.filedEntries,r.draftEntries);assert.deepEqual(await proofNames(),expectedProof);r.officialText=await page.locator('.case-report-document').innerText();r.closeout=await page.locator('.case-closeout').innerText();assert.match(r.closeout,/5 findings filed/);assert.match(r.closeout,/The signature came first/);assert.match(r.closeout,/possible financial motive, not a proved funding ultimatum/);assert.equal(await actions.count(),0);assert.equal(await heading.count(),0);await shot('06-case-closed');await official.scrollIntoViewIfNeeded();await shot('07-official-record');ok('Intentional confirmation files all five exactly once; closeout preserves scope of motive and no mutable report actions remain');
 await fs.writeFile(path.join(out,'filed-save.raw.json'),await raw());
 await page.reload({waitUntil:'domcontentloaded'});await official.waitFor({timeout:25000});await waitCommands();
 assert.deepEqual(await entryText(),r.filedEntries);assert.deepEqual(await proofNames(),expectedProof);assert.equal(await page.locator('.case-report-document').innerText(),r.officialText);assert.equal(await page.locator('.case-closeout').innerText(),r.closeout);assert.equal(await actions.count(),0);assert.equal(await heading.count(),0);assert.equal(await official.evaluate(e=>document.activeElement===e),false);await official.scrollIntoViewIfNeeded();await shot('08-reloaded-official-record');await fs.writeFile(path.join(out,'reloaded-save.raw.json'),await raw());
 await tap(page.locator('.case-report-entry').first().getByRole('button',{name:'Open supporting exhibit: Maintenance carbon #47',exact:true}));await page.waitForFunction(()=>document.querySelector('#viewport')?.dataset.route==='evidence');await page.getByRole('heading',{name:'Maintenance carbon #47',exact:true}).waitFor();await shot('09-closed-evidence-review');await nav('report');await official.waitFor();assert.deepEqual(await entryText(),r.filedEntries);await waitCommands();ok('Reload reproduces identical filed document and closeout; read-only navigation causes no extra engine commands');
 assert.deepEqual(await commands(),expected);assert.equal(r.completionRequests,0);assert.deepEqual(r.externalAttempts,[]);assert.deepEqual(r.pageErrors,[]);ok('No model completion, external request or JS page error; all milestones fit 390px viewport');r.status='passed';
}catch(err){r.error=err.stack??String(err);console.error(r.error);await page.screenshot({path:path.join(out,'failure.png')}).catch(()=>{});await fs.writeFile(path.join(out,'failure-body.txt'),await page.locator('body').innerText().catch(()=>''));}
finally{r.journal=await commands().catch(()=>[]);const stored=await raw().catch(()=>null);if(stored)await fs.writeFile(path.join(out,'final-save.raw.json'),stored);await fs.writeFile(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');await context.close();await browser.close();if(r.status!=='passed')process.exitCode=1;}
