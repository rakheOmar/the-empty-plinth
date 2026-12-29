import chromium from '@sparticuz/chromium';
import { chromium as playwright } from 'playwright-core';
import fs from 'node:fs/promises';
const output=process.argv[2],port=process.argv[3]||'5199';
await fs.mkdir(output,{recursive:true});
const browser=await playwright.launch({executablePath:await chromium.executablePath(),args:chromium.args});
const observations=[];
try {
 for(const viewport of [{width:320,height:568},{width:390,height:844},{width:1600,height:900},{width:800,height:450}]){
  const context=await browser.newContext({viewport,deviceScaleFactor:1,reducedMotion:'reduce'});
  const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/minico/health',route=>route.fulfill({status:503,json:{status:'loading'}}));
  await page.addInitScript(()=>localStorage.setItem('empty-plinth-muted','1'));
  await page.goto('http://127.0.0.1:'+port+'/?render=static',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelector('#viewport') && document.querySelector('#workbench'));
  await page.waitForTimeout(800);await page.keyboard.press('Escape');
  for(const [key,label,route] of [[0,'desk','establishing'],[1,'leads','leads'],[2,'evidence','evidence'],[3,'board','board'],[4,'interview','witness'],[5,'compare','compare'],[6,'timeline','timeline'],[7,'report','report'],[8,'cast','cast']]){
    await page.keyboard.press(String(key)); await page.waitForFunction(r=>document.querySelector('#viewport')?.dataset.route===r,route);await page.waitForTimeout(250);
    const state=await page.evaluate(()=>({
       route:document.querySelector('#viewport').dataset.route, scrollWidth:document.documentElement.scrollWidth,
       panelWidth:document.querySelector('#panel')?.clientWidth,panelScrollWidth:document.querySelector('#panel')?.scrollWidth,
       activeTab:document.querySelector('[aria-current="page"]')?.getAttribute('aria-label'),
       focus:document.activeElement?.id,
       body:document.body.textContent?.slice(0,100)
    }));
    if(viewport.width!==800||[0,3,4,7].includes(key)) await page.screenshot({path:output+'/'+viewport.width+'-'+label+'.png',timeout:15000});
    observations.push({viewport:viewport.width,height:viewport.height,label,...state,errors:[...errors]});
  }
  await context.close();
 }
}finally{await browser.close();}
await fs.writeFile(output+'/results.json',JSON.stringify(observations,null,2));
