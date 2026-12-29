import chromium from '@sparticuz/chromium';
import { chromium as playwright } from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const output=process.argv[2],port=process.argv[3]||'5199';
const browser=await playwright.launch({executablePath:await chromium.executablePath(),args:chromium.args});
const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,reducedMotion:'no-preference'});
const observations={};
let count=0;
try {
 await page.route('**/minico/health',route=>route.fulfill({json:{status:'ok'}}));
 await page.route('**/minico/completion',route=>{
  const schema=route.request().postDataJSON().json_schema;
  return route.fulfill({json:{content:JSON.stringify({option:schema.properties.option.enum[0],placements:{},answer:++count===1?'Good morning.':'I am here.'})}});
 });
 await page.addInitScript(()=>{localStorage.setItem('empty-plinth-muted','1');window.animationEvents=[];document.addEventListener('animationstart',e=>window.animationEvents.push({name:e.animationName,className:e.target.className}),true);});
 await page.goto('http://127.0.0.1:'+port+'/?render=static',{waitUntil:'domcontentloaded'});
 await page.keyboard.press('Escape');await page.keyboard.press('7');
 const dock=page.getByRole('group',{name:'Report actions'});
 await dock.waitFor();
 const box=await dock.boundingBox();
 observations.reportDock=box;
 assert.ok(box.y>=0 && box.y+box.height<=844);
 await page.keyboard.press('4');const q=page.locator('#question');await q.fill('Hello');
 await page.getByRole('button',{name:'Send question'}).click();
 await page.getByText('Good morning.',{exact:true}).waitFor();
 await page.waitForTimeout(300);
 observations.normal=await page.evaluate(()=>window.animationEvents);
 assert.ok(observations.normal.some(x=>String(x.className).includes('interview-record-entry')));
 await page.emulateMedia({reducedMotion:'reduce'});await page.evaluate(()=>window.animationEvents=[]);
 await q.fill('Hey');await page.getByRole('button',{name:'Send question'}).click();
 await page.getByText('I am here.',{exact:true}).waitFor();await page.waitForTimeout(300);
 observations.reduced=await page.evaluate(()=>window.animationEvents);
 assert.ok(!observations.reduced.some(x=>String(x.className).includes('interview-record-entry')));
 await fs.writeFile(output+'/motion.json',JSON.stringify(observations,null,2));
 console.log(observations);
}finally{await browser.close()}
