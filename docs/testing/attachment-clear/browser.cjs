const {chromium}=require('../toolchain/browser-qa/node_modules/playwright-core'),fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const arm=process.argv[2],width=Number(process.argv[3]),height=width===320?568:844,origin='http://127.0.0.1:5884',key='empty-plinth:case-v1',tag=arm+'-'+width;
const r={arm,width,height,status:'failed',checks:[],errors:[],external:[],console:[],requests:0,measurements:[]};const save=()=>fs.writeFileSync(path.join(__dirname,tag+'.json'),JSON.stringify(r,null,2)+'\n');const pass=(x,v)=>{assert.ok(v,x);r.checks.push(x);console.log('PASS',x);save()};
(async()=>{const browser=await chromium.launch({executablePath:'/tmp/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'});const page=await ctx.newPage();page.setDefaultTimeout(15000);
await ctx.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin!==origin){r.external.push(u.href);return route.abort('internetdisconnected');}if(u.pathname==='/minico/health')return route.fulfill({status:200,contentType:'application/json',body:'{"status":"ok"}'});if(u.pathname==='/minico/completion'){r.requests++;return;}return route.continue();});
page.on('pageerror',e=>r.errors.push(String(e)));page.on('console',m=>{if(['warning','error'].includes(m.type()))r.console.push(m.text())});
const nav=async route=>{await page.locator('[data-nav="'+route+'"]').tap();await page.waitForFunction(route=>document.querySelector('#viewport')?.dataset.route===route,route)};
const journal=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'null')?.payload?.commands??[],key);
const pins=()=>page.locator('.floating-pin-chips button').evaluateAll(xs=>xs.map(x=>x.getAttribute('aria-label')));
const draft=()=>page.locator('#question').inputValue();
const add=label=>page.getByRole('button',{name:label,exact:true}).tap();
const clear=page.getByRole('button',{name:/^Clear attachments \(/});
const shot=async name=>{const m=await page.evaluate(()=>{const b=document.querySelector('.interview-composer'),p=document.querySelector('#panel'),c=document.querySelector('.interview-clear-attachments');const rect=c?.getBoundingClientRect();return {doc:document.documentElement.scrollWidth,body:document.body.scrollWidth,composerWidth:b?.clientWidth,composerScroll:b?.scrollWidth,panelWidth:p?.clientWidth,panelScroll:p?.scrollWidth,clear:rect?{width:rect.width,height:rect.height,left:rect.left,right:rect.right}:null,focus:document.activeElement?.getAttribute('aria-label')};});r.measurements.push({name,...m});assert.ok(m.doc<=width+1&&m.body<=width+1&&m.panelScroll<=m.panelWidth+1);if(m.clear){assert.ok(m.clear.height>=44&&m.clear.width>=44&&m.clear.left>=0&&m.clear.right<=width)}await page.screenshot({path:path.join(__dirname,tag+'-'+name+'.png'),animations:'disabled'});save()};
const label=arm==='baseline'?'Attach & ask':'Add exhibits & ask';
try{
await page.goto(origin+'/?render=static',{waitUntil:'domcontentloaded'});await page.getByRole('button',{name:'Skip intro',exact:true}).tap();
await nav('leads');await page.locator('#lead-security').getByRole('button',{name:/^Search:/}).tap();await page.locator('.discovery-slip').waitFor();
if(arm!=='baseline')pass('Discovery explicitly says additive and no send',/Adds these exhibits to your existing attachments.*nothing is sent yet/.test(await page.locator('.discovery-attachment-note').innerText()));
await add(label);await page.waitForFunction(()=>document.querySelector('#viewport')?.dataset.route==='witness');const first=await pins();assert.equal(first.length,3);
await page.locator('#question').fill('Which record supports your account?');const question=await draft();
await nav('leads');await page.locator('#lead-press').getByRole('button',{name:/^Search:/}).tap();await page.locator('.discovery-slip').waitFor();await add(label);
const all=await pins();assert.ok(all.length>3&&first.every(id=>all.includes(id)));assert.equal(await draft(),question);pass('Discovery adds new pins and preserves typed question by intent',true);
await page.locator('.witness-pill[aria-label="Mina Sato"]').tap();await page.waitForFunction(()=>document.querySelector('.interview-composer')?.getAttribute('aria-label')?.includes('Mina'));
assert.deepEqual(await pins(),all);assert.equal(await draft(),question);const before=await journal();pass('Witness switching keeps all pins and question; explicit journal untouched',before.length===2);
if(arm!=='baseline'){
 const contrast=()=>clear.evaluate(el=>{const c=document.createElement('canvas');c.width=c.height=1;const ctx=c.getContext('2d',{willReadFrequently:true});const rgba=value=>{ctx.clearRect(0,0,1,1);ctx.fillStyle=value;ctx.fillRect(0,0,1,1);return [...ctx.getImageData(0,0,1,1).data]};const style=getComputedStyle(el),fg=rgba(style.color);let bg=rgba(style.backgroundColor);if(bg[3]===0)bg=rgba(getComputedStyle(el.closest('.interview-composer')).backgroundColor);const lum=rgb=>rgb.slice(0,3).map(v=>v/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[0.2126,0.7152,0.0722][i],0);const x=lum(fg),y=lum(bg);return {fg,bg,ratio:(Math.max(x,y)+0.05)/(Math.min(x,y)+0.05),fgCss:style.color,bgCss:style.backgroundColor}});
 await page.mouse.move(2,2);r.contrast={normal:await contrast()}; await clear.hover();r.contrast.hover=await contrast();await page.mouse.move(2,2);pass('Clear action normal and hover text contrast >=4.5:1',r.contrast.normal.ratio>=4.5&&r.contrast.hover.ratio>=4.5);
}
await shot('retained');
if(arm==='baseline'){
 assert.equal(await clear.count(),0);r.detachActions=all.length;for(let i=0;i<all.length;i++)await page.locator('.floating-pin-chips button').first().tap();pass('Baseline required independent removal of every attachment',!(await pins()).length&&await draft()===question&&JSON.stringify(await journal())===JSON.stringify(before));
}else{
 assert.equal(await clear.innerText(),'Clear attachments ('+all.length+')');assert.ok(await clear.isEnabled());await clear.focus();await page.keyboard.press('Enter');r.detachActions=1;
 await page.waitForFunction(()=>!document.querySelector('.interview-clear-attachments'));assert.equal(await pins().then(x=>x.length),0);assert.equal(await draft(),question);assert.deepEqual(await journal(),before);assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute('aria-label')),'Attach exhibits (0 attached)');pass('One atomic clear preserves question and journal, focuses Attach',true);await shot('cleared');
 // Reattach a real collected record via real picker, hold synthetic transport to test guard (not real generation).
 await page.getByRole('button',{name:'Attach exhibits (0 attached)'}).tap();const option=page.getByRole('checkbox').first();await option.tap();await page.keyboard.press('Escape');
 assert.ok(await pins().then(x=>x.length)>0);await page.getByRole('button',{name:/^Send/}).first().tap();await page.waitForFunction(()=>document.querySelector('.interview-clear-attachments')?.disabled===true);pass('Clear guarded during actual held transport',await clear.isDisabled());await page.getByRole('button',{name:'Cancel interview'}).tap();await page.waitForFunction(()=>document.querySelector('.interview-clear-attachments')?.disabled===false);assert.deepEqual(await journal(),before);pass('Cancel restores clear available with pins intact, zero accepted interview',await pins().then(x=>x.length)>0);await shot('cancel-ready');
}
pass('No external or page exceptions',!r.errors.length&&!r.external.length);
r.status='passed';
}catch(e){r.error=String(e.stack||e);console.error(r.error);await page.screenshot({path:path.join(__dirname,tag+'-failure.png'),timeout:4000}).catch(()=>{});process.exitCode=1;}finally{save();await browser.close();}
})();
