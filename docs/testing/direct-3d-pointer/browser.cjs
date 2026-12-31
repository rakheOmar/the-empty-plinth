const {chromium}=require('/workspace/scratch/26ebbbd6b481/toolchain/browser-qa/node_modules/playwright-core');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const origin='http://127.0.0.1:5882', mobile=process.argv[2]==='mobile', tag=mobile?'mobile':'desktop', target=mobile?[117,529]:[404,418], dim=mobile?[390,844]:[980,600], key='empty-plinth:case-v1';
const result={status:'failed',tag,dim,target,checks:[],probes:[],events:[],external:[],errors:[],responses:[],model:0,console:[]};
const save=()=>fs.writeFileSync(path.join(__dirname,tag+'.json'),JSON.stringify(result,null,2)+'\n');
const pass=x=>{result.checks.push(x);console.log('PASS',x);save();};
(async()=>{
 const browser=await chromium.launch({executablePath:'/tmp/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const context=await browser.newContext({viewport:{width:dim[0],height:dim[1]},deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce',serviceWorkers:'block'});
 await context.addInitScript(()=>{
  window.__draws=0;window.__events=[];
  for(const name of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced','drawRangeElements']){
    const orig=WebGL2RenderingContext.prototype[name];if(orig)WebGL2RenderingContext.prototype[name]=function(...args){window.__draws++;return orig.apply(this,args)};
  }
  for(const name of ['click','pointerdown','pointerup']) window.addEventListener(name,e=>{if(e.target instanceof HTMLCanvasElement)window.__events.push({type:e.type,x:e.clientX,y:e.clientY,trusted:e.isTrusted,pointerType:e.pointerType??null,target:e.target.tagName});},{capture:true});
 });
 const page=await context.newPage();page.setDefaultTimeout(15000);
 await context.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin!==origin){result.external.push(u.href);return route.abort('internetdisconnected')}if(u.pathname.startsWith('/minico/')){if(u.pathname.endsWith('/completion')||route.request().method()==='POST')result.model++;return route.abort('internetdisconnected')}return route.continue()});
 page.on('response',r=>{const u=new URL(r.url());if(u.pathname.endsWith('.glb')||u.pathname.endsWith('manifest.json'))result.responses.push({path:u.pathname,status:r.status()})});
 page.on('pageerror',e=>result.errors.push(String(e)));page.on('console',m=>{if(['warning','error'].includes(m.type()))result.console.push(m.text())});
 const tap=l=>mobile?l.tap():l.click();
 const state=()=>page.evaluate(k=>{const c=document.querySelector('.stage canvas'),w=document.querySelector('#workbench');return {route:document.querySelector('#viewport')?.dataset.route,stage:document.querySelector('.stage')?.className,opacity:c?getComputedStyle(c).opacity:null,canvasSize:c?[c.width,c.height]:null,draws:window.__draws,collapsed:w?.inert,ariaHidden:w?.getAttribute('aria-hidden'),focus:document.activeElement?.id,activeNav:document.querySelector('[data-nav][aria-current="page"]')?.dataset.nav,journal:JSON.parse(localStorage.getItem(k)||'null')?.payload?.commands??[]}},key);
 try {
 await page.goto(origin+'/?render=static',{waitUntil:'domcontentloaded',timeout:25000});
 await tap(page.getByRole('button',{name:'Skip intro',exact:true}));
 await tap(page.locator('[data-nav="establishing"]'));
 await tap(page.getByRole('button',{name:'Collapse notebook',exact:true}));
 await tap(page.locator('#mode-3d'));
 await page.waitForFunction(()=>document.querySelector('.stage.webgl-active')&&getComputedStyle(document.querySelector('.stage canvas')).opacity==='1'&&window.__draws>0,null,{timeout:40000});
 result.before=await state();assert.equal(result.before.route,'establishing');assert.equal(result.before.collapsed,true);assert.ok(result.responses.some(r=>r.status===200&&r.path.includes('/assets/desk-')&&r.path.endsWith('.glb')));pass('Actual WebGL draws, full desk view, notebook collapsed');
 let hit=null;
 for(const [dx,dy] of [[0,0],[-8,0],[8,0],[0,-8],[0,8],[-16,0],[16,0],[0,-16],[0,16],[-8,-8],[8,8],[-8,8],[8,-8]]){
  const x=target[0]+dx,y=target[1]+dy;
  await page.mouse.move(dim[0]-3,4);await page.mouse.move(x,y);
  await page.waitForTimeout(120);
  const p=await page.evaluate(({x,y})=>{const c=document.querySelector('.stage canvas'),t=document.querySelector('#desk-tooltip');return {x,y,element:document.elementFromPoint(x,y)?.tagName,cursor:c?.style.cursor,tooltip:t?.textContent,visible:t?.classList.contains('visible'),left:t?.style.left,top:t?.style.top}}, {x,y});
  result.probes.push(p);save();
  if(p.element==='CANVAS'&&p.cursor==='pointer'&&p.visible&&p.tooltip==='Reconstruction board'&&p.left===x+'px'&&p.top.includes(y+'px')){hit=p;break;}
 }
 if(!hit){result.status='inconclusive';throw Error('No genuine Reconstruction board hover at bounded projected candidates')}
 pass('Genuine raycast tooltip and pointer cursor at actual viewport point');
 if(mobile)await page.touchscreen.tap(hit.x,hit.y);else await page.mouse.click(hit.x,hit.y);
 await page.waitForFunction(()=>document.querySelector('#viewport')?.dataset.route==='board'&&document.querySelector('[data-nav="board"]')?.getAttribute('aria-current')==='page'&&!document.querySelector('#workbench')?.inert&&document.activeElement?.id==='panel',null,{timeout:16000});
 result.after=await state();result.events=await page.evaluate(()=>window.__events);assert.ok(result.events.some(e=>e.type==='click'&&e.trusted&&e.target==='CANVAS'&&Math.abs(e.x-hit.x)<2&&Math.abs(e.y-hit.y)<2));assert.equal(result.after.ariaHidden,null);assert.deepEqual(result.after.journal,result.before.journal);pass('Trusted canvas click/tap routed to Board, opened notebook and focused panel without journal mutation');
 await page.waitForFunction(prev=>window.__draws>prev,result.before.draws,{timeout:16000});
 result.afterDraw=await state();assert.equal(result.afterDraw.route,'board');assert.deepEqual(result.errors,[]);assert.deepEqual(result.external,[]);assert.equal(result.model,0);pass('Actual WebGL draw after route change; no model/external/page errors');
 // Never capture live compositor: previous run hung. Real Still screenshot after accepted interaction.
 await tap(page.locator('#mode-static'));await page.waitForFunction(()=>document.querySelector('.stage.static-active')&&getComputedStyle(document.querySelector('.stage canvas')).opacity==='0',null,{timeout:15000});result.still=await state();assert.equal(result.still.route,'board');assert.deepEqual(result.still.journal,result.before.journal);
 result.status='passed';save();await page.screenshot({path:path.join(__dirname,tag+'-board-after-raycast-still.png'),animations:'disabled',timeout:12000}).catch(e=>{result.screenshotError=String(e)});
 }catch(e){result.error=String(e.stack??e);result.events=await page.evaluate(()=>window.__events).catch(()=>[]);result.last=await state().catch(()=>null);console.error(result.error);process.exitCode=1;}finally{save();await browser.close();}
})().catch(e=>{result.error=String(e.stack??e);save();process.exit(1)});
