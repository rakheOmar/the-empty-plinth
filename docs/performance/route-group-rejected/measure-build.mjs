import fs from 'node:fs';
import path from 'node:path';
import {gzipSync} from 'node:zlib';
import {performance} from 'node:perf_hooks';
import {build} from 'vite';
const label=process.argv[2]||'baseline';
const outDir=path.resolve('../lazy-three-results',label+'-dist');
const output=path.resolve('../lazy-three-results',label+'-bundle.json');
const chunks=[];
const start=performance.now();
await build({
  build:{outDir,emptyOutDir:true,manifest:true},
  plugins:[{
    name:'measure-output',
    enforce:'post',
    generateBundle(_options,bundle){
      for(const [file,chunk] of Object.entries(bundle)){
        if(chunk.type!=='chunk')continue;
        const modules=Object.entries(chunk.modules).map(([id,info])=>{
          const normalized=id.replaceAll('\\','/').replace(process.cwd(),'[PROJECT]').replace(/.*\/node_modules\//,'node_modules/');
          const group=normalized.includes('node_modules/three/')?'three':normalized.includes('node_modules/@phosphor-icons/')?'icons':normalized.includes('node_modules/')?'other vendor':normalized.includes('/src/lib/stage')?'stage source':normalized.includes('/src/')?'app source':'other';
          const module=this.getModuleInfo(id);
          return {id:normalized,group,renderedLength:info.renderedLength??0,originalLength:info.originalLength??0,importedIds:module?.importedIds.map(x=>x.replaceAll('\\','/').replace(process.cwd(),'[PROJECT]').replace(/.*\/node_modules\//,'node_modules/'))??[],dynamicallyImportedIds:module?.dynamicallyImportedIds.map(x=>x.replaceAll('\\','/').replace(process.cwd(),'[PROJECT]').replace(/.*\/node_modules\//,'node_modules/'))??[]};
        }).sort((a,b)=>b.renderedLength-a.renderedLength);
        const groups={};
        for(const m of modules)groups[m.group]=(groups[m.group]||0)+m.renderedLength;
        chunks.push({file,name:chunk.name,entry:chunk.isEntry,dynamic:chunk.isDynamicEntry,imports:chunk.imports,dynamicImports:chunk.dynamicImports,bytes:Buffer.byteLength(chunk.code),gzip:gzipSync(chunk.code).length,groups,modules});
      }
    }
  }]
});
const files=fs.readdirSync(path.join(outDir,'assets')).map(name=>{const body=fs.readFileSync(path.join(outDir,'assets',name));return {name,size:body.length,gzip:gzipSync(body).length}});
const manifest=JSON.parse(fs.readFileSync(path.join(outDir,'.vite','manifest.json'),'utf8'));
const report={label,buildMs:Math.round(performance.now()-start),html:fs.readFileSync(path.join(outDir,'index.html'),'utf8'),manifest,chunks,files};
fs.writeFileSync(output,JSON.stringify(report,null,2));
console.log(JSON.stringify({label,buildMs:report.buildMs,chunks:chunks.map(({modules,...c})=>c),html:report.html},null,2));
