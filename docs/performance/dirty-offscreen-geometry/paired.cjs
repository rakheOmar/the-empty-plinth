const { chromium }=require('/workspace/scratch/26ebbbd6b481/toolchain/browser-qa/node_modules/playwright-core');
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const out=process.argv[2]||__dirname;
const arms=[['control',process.argv[3]||'5321'],['candidate',process.argv[4]||'5322']];
const results={status:'in-progress',scope:'actual makeStage, actual GLB, actual Chromium WebGL2 software rendering, fixed responsive projection; no full app/model',runs:[],errors:[]};
const save=()=>fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2)+'\n');
const init=()=>{
 window.__gl={calls:0,triangles:0,byMethod:{},events:[],reset(){this.calls=0;this.triangles=0;this.byMethod={};this.events=[];}};
 const proto=WebGL2RenderingContext.prototype;
 const triangleCount=(mode,count)=>mode===4?Math.floor(count/3):mode===5||mode===6?Math.max(0,count-2):0;
 for(const [name,ci,mi,ii] of [['drawElements',1,0,-1],['drawArrays',2,0,-1],['drawElementsInstanced',1,0,4],['drawArraysInstanced',2,0,3],['drawRangeElements',3,0,-1]]){
  const original=proto[name];if(!original)continue;
  proto[name]=function(...args){
   const gl=window.__gl;const count=triangleCount(args[mi],args[ci])*(ii>=0?args[ii]:1);
   gl.calls++;gl.triangles+=count;gl.byMethod[name]=(gl.byMethod[name]||0)+1;
   gl.events.push({method:name,count,args:args.slice(0,5)});
   return original.apply(this,args);
  };
 }
};
async function run(browser,arm,port,spec){
 const result={arm,spec,frames:{},pageErrors:[],consoleWarnings:[],requests:[]};results.runs.push(result);
 const context=await browser.newContext({viewport:{width:spec.width,height:spec.height},deviceScaleFactor:1,isMobile:spec.mobile,hasTouch:spec.mobile,reducedMotion:'reduce'});
 await context.addInitScript(init);
 const page=await context.newPage();page.setDefaultTimeout(30000);
 page.on('pageerror',e=>result.pageErrors.push(String(e)));
 page.on('console',msg=>{if(msg.type()==='warning'||msg.type()==='error')result.consoleWarnings.push(msg.text())});
 page.on('request',req=>{if(req.url().endsWith('.glb'))result.requests.push(req.url())});
 const shot=async(name)=>{const filename=`${arm}-${spec.width}x${spec.height}-${name}.png`;await page.screenshot({path:path.join(out,filename),animations:'disabled',timeout:25000});return filename;};
 const measure=()=>page.evaluate(()=>({calls:window.__gl.calls,triangles:window.__gl.triangles,byMethod:window.__gl.byMethod,events:window.__gl.events,modes:window.__qa.modes}));
 const waitDraw=async()=>{await page.waitForFunction(()=>window.__gl.calls>0,undefined,{timeout:25000});await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));};
 const update=async(route,mood)=>{
  await page.evaluate(async ({route,mood})=>{
   window.__gl.reset();
   await window.__qa.stage.updatePresentation({route,character:'arthur',mood,board:{}});
  },{route,mood});
  await waitDraw();
 };
 try{
  await page.goto(`http://127.0.0.1:${port}/stage-qa.html?render=3d`,{waitUntil:'domcontentloaded',timeout:25000});
  await page.waitForFunction(()=>window.__qa?.ready||window.__qa?.error,undefined,{timeout:30000});
  const startup=await page.evaluate(()=>({ready:window.__qa.ready,error:window.__qa.error,modes:window.__qa.modes,gl:document.querySelector('canvas').getContext('webgl2')?.getParameter(7937)}));
  result.startup=startup;assert.equal(startup.ready,true);
  // Enter Evidence while actual character loaded. Measure a fresh dirty mood update after the stable route.
  await update('evidence','neutral');
  result.frames.evidenceNeutral=await measure();
  result.frames.evidenceNeutral.screenshot=await shot('evidence-neutral');
  await page.evaluate(()=>window.__gl.reset());
  await page.waitForTimeout(300);
  result.idle=await measure();assert.equal(result.idle.calls,0);
  await update('evidence','guarded');
  result.frames.evidenceDirty=await measure();
  result.frames.evidenceDirty.screenshot=await shot('evidence-dirty');
  await update('witness','guarded');
  result.frames.visibleWitness=await measure();
  result.frames.visibleWitness.screenshot=await shot('visible-witness');
  assert.equal(result.frames.visibleWitness.modes.at(-1)?.mode,'3d');
  if(spec.mobile){
   await page.setViewportSize({width:844,height:390});
   await page.evaluate(()=>window.__qa.stage.setLayout({collapsed:false,sheetHeight:0}));
   await page.waitForTimeout(300);
   await update('evidence','neutral');
   result.frames.landscapeNeutral=await measure();
   result.frames.landscapeNeutral.screenshot=await shot('landscape-evidence');
   await update('evidence','guarded');
   result.frames.landscapeDirty=await measure();
   result.frames.landscapeDirty.screenshot=await shot('landscape-dirty');
  }
  assert.deepEqual(result.pageErrors,[]);
  result.passed=true;
 } catch(e){result.error=e.stack;results.errors.push({arm,spec,error:e.message});console.log('FAIL',arm,spec.width,e.message);await shot('failure').catch(()=>{});}
 finally{await context.close();save();}
 console.log('RESULT',arm,spec.width,result.passed||false,JSON.stringify(Object.fromEntries(Object.entries(result.frames).map(([k,v])=>[k,{calls:v.calls,triangles:v.triangles}]))));
}
(async()=>{
 const browser=await chromium.launch({executablePath:'/tmp/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  const specs=[{width:390,height:844,mobile:true}];
  if(process.env.DIRTY_DESKTOP==='1')specs.push({width:980,height:600,mobile:false});
  for(const spec of specs)for(const [arm,port] of arms)await run(browser,arm,port,spec);
  results.status=results.errors.length?'failed':'passed';save();
 }finally{await browser.close();}
})().catch(e=>{results.status='failed';results.errors.push(String(e));save();process.exitCode=1;});
