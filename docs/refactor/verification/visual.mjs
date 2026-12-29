import chromium from '@sparticuz/chromium';
import { chromium as playwright } from 'playwright-core';
import fs from 'node:fs/promises';
const output=process.argv[2], port=process.argv[3] || '5199';
await fs.mkdir(output,{recursive:true});
const browser=await playwright.launch({executablePath:await chromium.executablePath(),args:chromium.args});
const observations=[];
try {
 for(const viewport of [{width:390,height:844},{width:1440,height:900}]){
  const context=await browser.newContext({viewport,deviceScaleFactor:1,reducedMotion:'reduce'});
  const page=await context.newPage();
  const errors=[]; page.on('pageerror',e=>errors.push(String(e)));
  await page.addInitScript(()=>localStorage.setItem('empty-plinth-muted','1'));
  await page.goto('http://127.0.0.1:'+port+'/?render=static',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelector('#model-pill') && document.querySelector('.stage'));
  await page.waitForTimeout(1100);
  await page.keyboard.press('Escape');
  for(const [key,label] of [[0,'desk'],[1,'leads'],[2,'evidence'],[3,'board'],[4,'interview'],[5,'compare'],[6,'timeline'],[7,'report'],[8,'cast']]){
   await page.keyboard.press(String(key)); await page.waitForTimeout(450);
   await page.screenshot({path:output+'/'+viewport.width+'-'+label+'.png',timeout:10000});
   observations.push({viewport:viewport.width,label,route:await page.locator('#viewport').getAttribute('data-route'),scrollWidth:await page.evaluate(()=>document.documentElement.scrollWidth),errors:[...errors]});
  }
  await context.close();
 }
}finally{await browser.close();}
await fs.writeFile(output+'/results.json',JSON.stringify(observations,null,2));
