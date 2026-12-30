const { chromium }=require('/workspace/scratch/26ebbbd6b481/toolchain/browser-qa/node_modules/playwright-core');
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const out=__dirname, origin='http://127.0.0.1:5338', mobile=process.argv[2]==='mobile', tag=mobile?'mobile':'desktop';
const result={status:'failed',scope:'exact integrated app 60158c6 actual Chromium WebGL2 software renderer and GLBs',dimensions:mobile?[390,844]:[980,600],checks:[],screenshots:[],responses:[],external:[],pageErrors:[],console:[],minicoCompletion:0,minicoHealth:0};
const save=()=>fs.writeFileSync(path.join(out,tag+'.json'),JSON.stringify(result,null,2)+'\n');
const ok=message=>{result.checks.push(message);console.log('PASS',message);save();};
(async()=>{
 const browser=await chromium.launch({executablePath:'/tmp/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const context=await browser.newContext({viewport:{width:result.dimensions[0],height:result.dimensions[1]},deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce',serviceWorkers:'block'});
 await context.addInitScript(()=>{
  window.__draws=0;
  for(const name of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced','drawRangeElements']){
    const orig=WebGL2RenderingContext.prototype[name];if(orig)WebGL2RenderingContext.prototype[name]=function(...args){window.__draws++;return orig.apply(this,args)};
  }
 });
 const page=await context.newPage();page.setDefaultTimeout(16000);
 await context.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin!==origin){result.external.push(u.href);return route.abort('internetdisconnected');}if(u.pathname.startsWith('/minico/')){if(u.pathname.endsWith('/completion')||route.request().method()==='POST')result.minicoCompletion++;else result.minicoHealth++;return route.abort('internetdisconnected');}return route.continue();});
 page.on('response',r=>{const u=new URL(r.url());if(u.pathname.endsWith('.glb')||u.pathname.startsWith('/fallback/')||u.pathname.endsWith('manifest.json'))result.responses.push({path:u.pathname,status:r.status()});});
 page.on('pageerror',e=>result.pageErrors.push(String(e)));page.on('console',m=>{if(['warning','error'].includes(m.type()))result.console.push(m.text());});
 const click=el=>mobile?el.tap():el.click();
 const nav=async route=>{await click(page.locator('[data-nav="'+route+'"]'));await page.waitForFunction(route=>document.querySelector('#viewport')?.dataset.route===route,route);};
 const state=()=>page.evaluate(()=>{const canvas=document.querySelector('canvas'),stage=document.querySelector('.stage'),gl=stage.classList.contains('webgl-active')?canvas.getContext('webgl2'):null;return {route:document.querySelector('#viewport').dataset.route,classes:stage.className,canvasOpacity:getComputedStyle(canvas).opacity,canvasSize:[canvas.width,canvas.height],draws:window.__draws,webgl:gl?gl.getParameter(gl.VERSION):null,renderer:gl?.getParameter(gl.RENDERER),visibleStill:[...document.querySelectorAll('.fallback-frame')].filter(e=>getComputedStyle(e).opacity==='1').map(e=>({src:e.currentSrc,alt:e.alt,naturalWidth:e.naturalWidth})),witness:document.querySelector('.witness-pill[aria-pressed="true"]')?.getAttribute('aria-label'),heading:document.querySelector('.interview-record-heading h2')?.textContent,progress:document.querySelector('#render-progress')?.textContent};});
 const shot=async name=>{const s=await state();result[name]=s;save();const file=tag+'-'+name+'.png';if(mobile&&name!=='interview-still')return;try{await page.screenshot({path:path.join(out,file),animations:'disabled',timeout:18000});result.screenshots.push(file);save();console.log('SHOT',file);}catch(e){result.screenshotFailure={name,message:String(e)};save();if(!mobile)throw e;}};
 const waitLive=async(prev=0)=>{await page.waitForFunction(prev=>{const c=document.querySelector('.stage canvas');return document.querySelector('.stage.webgl-active')&&getComputedStyle(c).opacity==='1'&&window.__draws>prev;},prev,{timeout:35000});};
 try{
  await page.goto(origin+'/?render=static',{waitUntil:'domcontentloaded',timeout:25000});
  await click(page.getByRole('button',{name:'Skip intro',exact:true}));
  await nav('evidence');await click(page.locator('#mode-3d'));await waitLive();
  const first=await state();assert.ok(first.webgl.includes('WebGL 2.0'));assert.equal(first.canvasOpacity,'1');assert.ok(result.responses.some(x=>x.status===200&&x.path.includes('/assets/desk-')&&x.path.endsWith('.glb')));
  assert.ok(result.responses.some(x=>x.status===200&&x.path.includes('witness-arthur')&&x.path.endsWith('.glb')));ok('Actual room + Arthur GLB HTTP 200; actual WebGL2 canvas, native draws, and Evidence route');await shot('evidence-3d');
  const before=await state();await nav('witness');await waitLive(before.draws);const interview=await state();assert.match(interview.heading,/Arthur/);ok('Interview UI selected Arthur; next actual WebGL draw after route change');await shot('interview-3d');
  await click(page.locator('#mode-static'));await page.waitForFunction(()=>document.querySelector('.stage.static-active')&&[...document.querySelectorAll('.fallback-frame')].some(e=>e.currentSrc?.includes('witness-arthur-neutral')&&e.naturalWidth>0&&getComputedStyle(e).opacity==='1'),null,{timeout:18000});
  const still=await state();assert.equal(still.canvasOpacity,'0');assert.match(still.visibleStill[0].src,/witness-arthur-neutral/);ok('Still mode hides canvas and displays Arthur-specific decoded archive frame');await shot('interview-still');
  await click(page.locator('#mode-3d'));await waitLive(still.draws);const back=await state();assert.match(back.heading,/Arthur/);assert.equal(back.visibleStill.length,0);ok('Returning to 3D draws live with selected Arthur retained and no still frame visible');await shot('interview-return-3d');
  assert.deepEqual(result.pageErrors,[]);assert.deepEqual(result.external,[]);assert.equal(result.minicoCompletion,0);result.status='passed';save();
 }catch(e){result.error=String(e.stack??e);console.log('FAIL',result.error);save();process.exitCode=1;}
 finally{await context.close();await browser.close();save();}
})().catch(e=>{result.error=String(e.stack??e);save();process.exitCode=1;});
