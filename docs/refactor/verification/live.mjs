import chromium from '@sparticuz/chromium';
import { chromium as playwright } from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const output=process.argv[2],port=process.argv[3]||'5199';
await fs.mkdir(output,{recursive:true});
const browser=await playwright.launch({executablePath:await chromium.executablePath(),args:chromium.args});
const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,reducedMotion:'reduce'});
const errors=[],glbs=[],results={};
page.on('pageerror',e=>errors.push(String(e)));
page.on('response',r=>{if(r.url().includes('.glb'))glbs.push(r.url().split('/').pop());});
let roomAttempts=0;
await page.route('**/assets/desk-mobile.glb',async route=>{roomAttempts++; if(roomAttempts===1)return route.abort('internetdisconnected');return route.continue()});
await page.addInitScript(()=>{
 localStorage.setItem('empty-plinth-muted','1');
 window.draws=0;
 for(const p of [WebGLRenderingContext.prototype,WebGL2RenderingContext.prototype])for(const name of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']){const orig=p[name];if(orig)p[name]=function(...args){window.draws++;return orig.apply(this,args)}}
});
async function waitLive(){await page.waitForSelector('.stage.webgl-active',{timeout:90000});}
async function idleDraws(ms){await page.evaluate(()=>window.draws=0);await page.waitForTimeout(ms);return page.evaluate(()=>window.draws)}
try {
 await page.goto('http://127.0.0.1:'+port+'/',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>document.querySelector('#render-progress')?.textContent==='' && document.querySelector('.stage.static-active'));
 await page.waitForTimeout(1000);
 await page.locator('#mode-3d').click({force:true});
 await waitLive();
 assert.equal(roomAttempts,2);
 results.roomAttempts=roomAttempts;
 await page.keyboard.press('Escape');
 await page.keyboard.press('4');
 await page.waitForTimeout(2500);
 await page.waitForFunction(()=>document.querySelector('#render-progress')?.textContent==='',{},{timeout:45000});
 await page.screenshot({path:output+'/live-interview.png',timeout:20000});
 await page.keyboard.press('2');
 await page.waitForTimeout(4000);
 await page.emulateMedia({reducedMotion:'no-preference'});
 await page.waitForTimeout(1500);
 results.offscreenIdleDraws=await idleDraws(3000);
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.keyboard.press('8');
 await page.waitForTimeout(2000);
 await page.getByRole('radio',{name:'Tom, Delivery driver'}).count().then(async n=>{ if(n)await page.getByRole('radio',{name:'Tom, Delivery driver'}).click(); else await page.getByRole('button',{name:'Tom, Delivery driver'}).click();});
 await page.waitForTimeout(4500);
 await page.waitForFunction(()=>document.querySelector('#render-progress')?.textContent==='',{},{timeout:45000});
 await page.emulateMedia({reducedMotion:'no-preference'});
 await page.waitForTimeout(1100);
 results.staticCastIdleDraws=await idleDraws(3000);
 await page.screenshot({path:output+'/live-cast.png',timeout:20000});
 results.glbs=glbs;results.errors=errors;results.live=await page.locator('.stage.webgl-active').count();
 assert.deepEqual(errors,[]);
 await fs.writeFile(output+'/live.json',JSON.stringify(results,null,2));
 console.log(results);
} finally{await browser.close();}
