const {chromium}=require('../toolchain/browser-qa/node_modules/playwright-core');
const fs=require('node:fs');
const {performance}=require('node:perf_hooks');
const results=[];
(async()=>{
 const browser=await chromium.launch({executablePath:'/tmp/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--no-zygote','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-gpu-sandbox']});
 try {
  for(const [i,arm] of ['A','B','B','A','A','B'].entries()) {
   const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,reducedMotion:'reduce',serviceWorkers:'block'});
   const page=await context.newPage(), cdp=await context.newCDPSession(page), errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.addInitScript(()=>{try{localStorage.setItem('empty-plinth-muted','1')}catch{}});
   await cdp.send('Network.enable');await cdp.send('Network.setCacheDisabled',{cacheDisabled:true});await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:150,downloadThroughput:187500,uploadThroughput:150*1024,connectionType:'cellular4g'});
   const requests=new Map();cdp.on('Network.responseReceived',e=>{requests.set(e.requestId,{url:e.response.url,status:e.response.status,encoding:Object.entries(e.response.headers).find(([k])=>k.toLowerCase()==='content-encoding')?.[1]||'identity',type:e.type})});cdp.on('Network.loadingFinished',e=>{const r=requests.get(e.requestId);if(r)r.wire=e.encodedDataLength});
   const t=performance.now(),result={arm,i,errors};
   try {
    await page.goto(`http://127.0.0.1:${arm==='A'?5817:5818}/?render=static`,{waitUntil:'commit',timeout:30000});
    await page.getByRole('button',{name:'Skip intro',exact:true}).waitFor({state:'visible',timeout:30000}); result.readyMs=performance.now()-t;
    await page.waitForLoadState('networkidle',{timeout:30000});
    result.initial=[...requests.values()].filter(r=>r.wire!==undefined); result.resource=await page.evaluate(()=>performance.getEntriesByType('resource').map(r=>({name:r.name,encoded:r.encodedBodySize,decoded:r.decodedBodySize,transfer:r.transferSize})));
    await page.getByRole('button',{name:'Skip intro',exact:true}).click();
    await page.keyboard.press('2');await page.waitForFunction(()=>document.querySelector('#viewport')?.dataset.route==='evidence',null,{timeout:12000});
    await page.getByRole('heading',{name:'Accession card',exact:true}).waitFor({timeout:12000});result.evidenceMs=performance.now()-t;
    result.overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);await page.screenshot({path:`compression-qa/${i}-${arm}.png`,timeout:10000});
    result.ok=!errors.length&&!result.overflow;
   } catch(e){result.ok=false;result.error=e.stack;}
   results.push(result); fs.writeFileSync('compression-qa/browser-results.json',JSON.stringify(results,null,2));console.log(JSON.stringify({arm,i,ok:result.ok,readyMs:result.readyMs,evidenceMs:result.evidenceMs,error:result.error,initialWire:result.initial?.reduce((n,r)=>n+r.wire,0),assetBodies:result.resource?.filter(r=>/\.(js|css|wasm)$/.test(r.name)).reduce((n,r)=>n+r.encoded,0)}));await context.close();
  }
 } finally {await browser.close();}
 if(!results.every(r=>r.ok))process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1});
