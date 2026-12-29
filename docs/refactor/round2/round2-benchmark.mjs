import chromium from '@sparticuz/chromium';
import { chromium as playwright } from 'playwright-core';
import fs from 'node:fs/promises';
const ports=process.argv.slice(2);
const results=[];
const browser=await playwright.launch({executablePath:await chromium.executablePath(),args:chromium.args});
try {
 for(let trial=0;trial<3;trial++){
  for(const port of (trial%2?ports.toReversed():ports)){
   const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,reducedMotion:'reduce'});
   const page=await context.newPage();const errors=[];
   page.on('pageerror',e=>errors.push(String(e)));
   await page.addInitScript(()=>{localStorage.setItem('empty-plinth-muted','1');window.longTasks=[];if(PerformanceObserver.supportedEntryTypes.includes('longtask'))new PerformanceObserver(list=>window.longTasks.push(...list.getEntries().map(x=>x.duration))).observe({entryTypes:['longtask']});});
   await page.route('**/minico/health',r=>r.fulfill({status:503,json:{status:'loading'}}));
   const cdp=await context.newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});await cdp.send('Performance.enable');
   const start=Date.now();
   await page.goto('http://127.0.0.1:'+port+'/?render=static',{waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>document.querySelector('#viewport') && document.body.textContent.includes('Case notebook'));
   await page.keyboard.press('Escape');await page.keyboard.press('2');
   await page.waitForFunction(()=>document.querySelector('#viewport')?.dataset.route==='evidence' && document.body.textContent.includes('Accession card'));
   const startupMs=Date.now()-start;
   const t0=performance.now();
   for(const [key,route] of [[3,'board'],[4,'witness'],[5,'compare'],[6,'timeline'],[7,'report'],[8,'cast'],[0,'establishing'],[1,'leads'],[2,'evidence']]){
    await page.keyboard.press(String(key));
    await page.waitForFunction(r=>document.querySelector('#viewport')?.dataset.route===r,route);
   }
   const navMs=performance.now()-t0;
   const stats=await cdp.send('Performance.getMetrics');
   const measurements=await page.evaluate(()=>({
      transferBytes:performance.getEntriesByType('resource').reduce((a,e)=>a+e.transferSize,0),
      scriptBytes:performance.getEntriesByType('resource').filter(e=>e.name.endsWith('.js')).reduce((a,e)=>a+e.transferSize,0),
      longTaskCount:window.longTasks.length,longTaskMilliseconds:window.longTasks.reduce((a,b)=>a+b,0),
      width:document.documentElement.scrollWidth,dom:document.querySelectorAll('*').length
   }));
   const metrics=Object.fromEntries(stats.metrics.map(x=>[x.name,x.value]));
   const row={port,trial,startupMs,navMs,heapBytes:metrics.JSHeapUsedSize,scriptMs:metrics.ScriptDuration*1000,...measurements,errors};
   results.push(row);console.log(JSON.stringify(row));await context.close();
  }
 }
}finally{await browser.close()}
await fs.writeFile(process.env.RESULT_PATH,JSON.stringify(results,null,2));
