/* Run only when the root grants the serialized browser/GPU slot. No game, AI or model authoring. */
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { readFile, mkdir, writeFile, stat } from 'node:fs/promises';
import { resolve, join, relative } from 'node:path';
import { execFileSync } from 'node:child_process';

if (process.argv[2] !== '--execute') throw new Error('Requires explicit --execute, after the root grants browser/GPU slot');
const project = resolve(process.argv[3] ?? 'the-empty-plinth');
const output = resolve(process.argv[4] ?? 'still-tier-candidate/captures');
const qa = resolve(process.argv[5] ?? 'toolchain/browser-qa');
if (!relative(project, output).startsWith('..')) throw new Error('Capture into an isolated output folder, not the project');
const viteRequire = createRequire(join(project, 'package.json'));
const { createServer } = await import(pathToFileURL(viteRequire.resolve('vite')).href);
const qaRequire = createRequire(join(qa, 'package.json'));
const { default: chromium } = await import(pathToFileURL(qaRequire.resolve('@sparticuz/chromium')).href);
const { chromium: playwright } = qaRequire('playwright-core');

const witnesses = ['arthur', 'june', 'sato'];
const optionalMood = process.env.STILL_CAPTURE_MOOD === '1';
const variants = witnesses.flatMap(id => [{ id, mood: 'neutral' }, ...(optionalMood ? [{ id, mood: 'guarded' }, { id, mood: 'polite' }, { id, mood: 'concession' }] : [])]);
const captureHtml = `<!doctype html><html lang="en"><meta charset="utf-8"><title>Authored witness runtime still capture</title><style>
html,body,#stage{height:100%;width:100%;padding:0;margin:0;overflow:hidden;background:#6f6a61;}#stage{position:relative;}canvas,img{position:absolute;inset:0;height:100%;width:100%;object-fit:cover;}img{display:none}canvas{opacity:1;display:block}</style>
<div id="stage" aria-label="Runtime capture only"><img class="fallback-frame visible" src="/fallback/establishing.webp"><img class="fallback-frame"><canvas></canvas></div>
<script type="module">
import { makeStage } from '/src/lib/stage.ts';
window.captureStatus = { ready: false, mode: '', reason: '', progress: '' };
const response = await fetch('/cast/manifest.json');
if (!response.ok) throw Error('manifest HTTP ' + response.status);
const manifest = await response.json();
const stage = makeStage(document.querySelector('#stage'), manifest, {
 onMode(mode,reason) { window.captureStatus.mode=mode; window.captureStatus.reason=reason; if (mode==='3d') window.captureStatus.ready=true; },
 onProgress(progress) { window.captureStatus.progress=progress; }
});
stage.setLayout({collapsed:false,sheetHeight:0});
window.captureWitness = async (id,mood) => {
 await stage.updatePresentation({route:'witness', character:id, mood, board:{}});
 await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve))));
 return {...window.captureStatus};
};
window.disposeCapture = () => stage.dispose();
await window.captureWitness('arthur','neutral');
</script></html>`;

await mkdir(output, { recursive: true });
process.chdir(project);
const server = await createServer({
  root: project,
  configFile: join(project, 'vite.config.ts'),
  server: { host: '127.0.0.1', port: 5219, strictPort: true, hmr: false, watch: null },
  plugins: [{ name: 'runtime-still-capture', configureServer(vite) {
    vite.middlewares.use((req,res,next) => {
      if (req.url === '/__runtime-still-capture__.html') {
        res.statusCode = 200; res.setHeader('Content-Type','text/html; charset=utf-8');
        res.end(captureHtml); return;
      }
      next();
    });
  } }],
});
let browser;
const log = { variants: [], origin: 'http://127.0.0.1:5219', viewport: {width:1920,height:1080,deviceScaleFactor:1}, source: {}, pageErrors: [], rendererWarnings: [], requests: [], failures: [] };
const hashFile = async path => createHash('sha256').update(await readFile(path)).digest('hex');
try {
  await server.listen();
  for (const path of ['src/lib/stage.ts','src/lib/stage-animations.ts','public/assets/anchors.json','public/assets/desk-desktop.glb','public/cast/manifest.json', 'public/cast/witness-arthur.glb','public/cast/witness-june.glb','public/cast/witness-sato.glb','public/cast/arthur-mug-anchor.glb']) log.source[path] = await hashFile(join(project,path));
  browser = await playwright.launch({ executablePath: await chromium.executablePath(), args: chromium.args });
  const context = await browser.newContext({ viewport: { width:1920,height:1080 }, deviceScaleFactor:1, reducedMotion:'reduce' });
  const page = await context.newPage();
  await page.addInitScript(() => Object.defineProperty(navigator,'deviceMemory',{value:8, configurable:true}));
  page.on('pageerror', error => log.pageErrors.push(String(error)));
  page.on('console', message => { if (/Desk renderer fallback|Character model failed to load|Arthur mug prop failed to load/i.test(message.text())) log.rendererWarnings.push(message.text()); });
  page.on('request', req => { const url = new URL(req.url()); if (url.pathname.endsWith('.glb') || url.pathname.startsWith('/minico')) log.requests.push(url.pathname); });
  page.on('requestfailed', req => { if (new URL(req.url()).pathname.endsWith('.glb')) log.failures.push({ url:req.url(), error:req.failure() }); });
  page.on('response', res => { if (new URL(res.url()).pathname.endsWith('.glb') && !res.ok()) log.failures.push({url:res.url(), status:res.status()}); });
  await page.goto(log.origin + '/__runtime-still-capture__.html', { waitUntil:'domcontentloaded' });
  await page.waitForFunction(() => window.captureStatus?.ready && typeof window.captureWitness==='function', undefined, { timeout:45000 });
  for (const { id, mood } of variants) {
    const result = await page.evaluate(async ({id,mood}) => await window.captureWitness(id,mood), {id,mood});
    if (result.mode !== '3d' || log.pageErrors.length || log.rendererWarnings.length || log.failures.length) throw new Error('Real 3D render failed: '+JSON.stringify({result,...log}));
    if (!log.requests.includes(`/cast/witness-${id}.glb`) && !log.requests.includes(`/cast/witness-${id}-desktop.glb`)) throw new Error('Missing actual character desktop GLB request for '+id);
    const basename=`witness-${id}-${mood}`;
    const png=join(output,basename+'.png');
    const webp=join(output,basename+'.webp');
    await page.locator('canvas').screenshot({ path:png, timeout:30000, animations:'disabled' });
    let quality=83;
    while (true) {
      execFileSync('ffmpeg',['-y','-hide_banner','-loglevel','error','-i',png,'-c:v','libwebp','-quality',String(quality),'-compression_level','6','-frames:v','1',webp]);
      if ((await stat(webp)).size <= 220*1024 || quality <= 71) break;
      quality-=4;
    }
    log.variants.push({id,mood, quality, pngBytes:(await stat(png)).size, pngSha256:await hashFile(png), webpBytes:(await stat(webp)).size, webpSha256:await hashFile(webp), stage:result});
  }
  if (!log.requests.includes('/cast/arthur-mug-anchor.glb')) throw new Error('Original Arthur mug asset not captured');
  if (!log.requests.includes('/assets/desk-desktop.glb')) throw new Error('Desktop room asset not captured');
  if (log.requests.some(path => path.startsWith('/minico'))) throw new Error('Unexpected inference request');
  await page.evaluate(() => window.disposeCapture());
  await context.close();
} catch (error) {
  log.error=String(error); process.exitCode=1;
} finally {
  await browser?.close();
  await server.close();
  await writeFile(join(output,'capture-manifest.json'),JSON.stringify(log,null,2));
}
console.log(JSON.stringify(log.variants,null,2));
