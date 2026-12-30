import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const variants=JSON.parse(fs.readFileSync('actual-svg-export.json','utf8'));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--no-zygote','--disable-gpu-sandbox']});
const layouts=[];
try{
  for(const dpr of [1,2]){
    const context=await browser.newContext({viewport:{width:500,height:550},deviceScaleFactor:dpr});
    const page=await context.newPage();
    const html=variants.map((v,i)=>{
      const x=(i%4)*120+5,y=Math.floor(i/4)*54+5;
      return ['baseline','candidate'].map((key,index)=>`<div data-index="${i}" data-version="${key}" style="position:absolute;left:${x+index*56}px;top:${y}px;width:${v.size}px;height:${v.size}px;background:#f1ead8;line-height:0">${v[key]}</div>`).join('');
    }).join('');
    await page.setContent('<!doctype html><html><body style="margin:0;background:#f1ead8">'+html+'</body></html>');
    const bounds=await page.locator('[data-version]').evaluateAll(nodes=>nodes.map(n=>({index:Number(n.dataset.index),version:n.dataset.version,x:n.getBoundingClientRect().x,y:n.getBoundingClientRect().y,w:n.getBoundingClientRect().width,h:n.getBoundingClientRect().height})));
    const filename=`parity-dpr${dpr}.png`;
    await page.screenshot({path:filename,animations:'disabled'});
    layouts.push({dpr,filename,bounds});
    await context.close();
  }
}finally{await browser.close();}
fs.writeFileSync('parity-layout.json',JSON.stringify(layouts,null,2));
