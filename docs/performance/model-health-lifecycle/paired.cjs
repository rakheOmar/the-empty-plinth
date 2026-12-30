const { chromium } = require('../toolchain/browser-qa/node_modules/playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const out = __dirname;
const result = { status: 'running', scope: 'Production browser with only the 25-second interval callbacks manually advanced and synthetic visibility/connectivity transitions; actual intercepted fetch requests; no wall-time, OS tab/network or Minico inference claim.', base: '880fffd90f74260f5a751ecfee844f760c1ca6c5', runs: [], errors: [] };
const save = () => fs.writeFileSync(path.join(out, 'browser-results.json'), JSON.stringify(result, null, 2) + '\n');
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function until(predicate, desc) {
  const deadline = Date.now() + 10000;
  do { if (await predicate()) return; await sleep(30); } while (Date.now() < deadline);
  throw Error(`Timed out waiting for ${desc}`);
}
async function run(browser, arm, port) {
  const candidate = arm === 'candidate';
  const record = { arm, snapshots: [], requests: [], failures: [], pageErrors: [], completionRequests: 0 };
  result.runs.push(record);
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block' });
  let nextOk = true;
  let holdNext = false;
  let releaseHeld;
  try {
    await context.addInitScript(() => {
      let visible = true;
      let online = true;
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visible ? 'visible' : 'hidden' });
      Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => online });
      let id = 0x40000000;
      const healthIntervals = new Map();
      const set = window.setInterval.bind(window);
      const clear = window.clearInterval.bind(window);
      window.setInterval = (callback, delay, ...args) => {
        if (delay !== 25000 || typeof callback !== 'function') return set(callback, delay, ...args);
        const handle = id++;
        healthIntervals.set(handle, () => callback(...args));
        return handle;
      };
      window.clearInterval = handle => {
        if (healthIntervals.delete(handle)) return;
        clear(handle);
      };
      window.healthTest = {
        tick: () => [...healthIntervals.values()].forEach(cb => cb()),
        visibility: value => { visible = value; document.dispatchEvent(new Event('visibilitychange')); },
        online: value => { online = value; window.dispatchEvent(new Event(value ? 'online' : 'offline')); },
        timers: () => healthIntervals.size,
      };
    });
    await context.route('**/minico/health', async route => {
      const request = { number: record.requests.length + 1, ok: nextOk, held: holdNext, url: route.request().url() };
      record.requests.push(request);
      if (holdNext) {
        holdNext = false;
        await new Promise(r => releaseHeld = r);
      }
      try { await route.fulfill({ status: request.ok ? 200 : 503, contentType: 'application/json', body: JSON.stringify({ status: request.ok ? 'ok' : 'unavailable' }) }); }
      catch (e) { request.deliveryError = String(e); }
    });
    await context.route('**/minico/completion', async route => { record.completionRequests++; await route.abort(); });
    const page = await context.newPage();
    page.on('pageerror', error => record.pageErrors.push(String(error)));
    page.on('requestfailed', request => { if (request.url().includes('/minico/health')) record.failures.push({ url: request.url(), error: request.failure()?.errorText }); });
    await page.goto(`http://127.0.0.1:${port}/?render=static`, { waitUntil: 'domcontentloaded', timeout: 25000 });
    const health = () => page.locator('#model-pill').getAttribute('data-health');
    const timerCount = () => page.evaluate(() => window.healthTest.timers());
    const snapshot = async label => record.snapshots.push({ label, health: await health(), requests: record.requests.length, timers: await timerCount(), failures: record.failures.length });
    const assertStatus = async expected => until(async () => await health() === expected, `${arm} health ${expected}`);
    const count = async expected => { await until(() => record.requests.length >= expected, `${arm} request ${expected}`); assert.equal(record.requests.length, expected); };
    const visibility = visible => page.evaluate(visible => window.healthTest.visibility(visible), visible);
    const connectivity = online => page.evaluate(online => window.healthTest.online(online), online);
    const tick = () => page.evaluate(() => window.healthTest.tick());
    const noNew = async previous => { await sleep(120); assert.equal(record.requests.length, previous); };
    await count(1);
    await assertStatus('online');
    await snapshot('initial visible');

    await visibility(false);
    assert.equal(await timerCount(), candidate ? 0 : 1);
    for (let i = 0; i < 3; i++) {
      const prior = record.requests.length;
      nextOk = i % 2 === 1;
      await tick();
      if (candidate) await noNew(prior);
      else { await count(prior + 1); await assertStatus(nextOk ? 'online' : 'offline'); }
    }
    await snapshot('hidden three scheduled opportunities');

    const hiddenCount = record.requests.length;
    nextOk = false;
    await visibility(true);
    assert.equal(await timerCount(), 1);
    if (candidate) { await count(hiddenCount + 1); await assertStatus('offline'); }
    else await noNew(hiddenCount);
    await snapshot('visible again before next scheduled opportunity');
    await page.screenshot({ path: path.join(out, `${arm}-visible-recovery.png`), animations: 'disabled' });

    const beforeOffline = record.requests.length;
    await connectivity(false);
    await noNew(beforeOffline);
    nextOk = true;
    await tick();
    await count(beforeOffline + 1);
    await assertStatus('online');
    await snapshot('visible offline flag still probes actual loopback health');
    nextOk = false;
    const beforeOnline = record.requests.length;
    await connectivity(true);
    if (candidate) { await count(beforeOnline + 1); await assertStatus('offline'); }
    else await noNew(beforeOnline);
    const afterOnline = record.requests.length;
    await connectivity(true);
    await noNew(afterOnline);
    await snapshot('reconnection and duplicate online event');

    // Hold an actual advisory health fetch, leave the tab, then return before the 3s request deadline.
    nextOk = false;
    holdNext = true;
    const beforeHeld = record.requests.length;
    await tick();
    await count(beforeHeld + 1);
    await until(() => typeof releaseHeld === 'function', `${arm} held route handler`);
    await visibility(false);
    if (candidate) await until(() => record.failures.length >= 1, 'aborted hidden advisory fetch');
    nextOk = true;
    await visibility(true);
    if (candidate) { await count(beforeHeld + 2); await assertStatus('online'); }
    else await noNew(beforeHeld + 1);
    releaseHeld();
    releaseHeld = undefined;
    if (candidate) { await sleep(120); assert.equal(await health(), 'online'); }
    else await assertStatus('offline');
    await snapshot('held older request released after visibility recovery');
    await page.screenshot({ path: path.join(out, `${arm}-held-recovery.png`), animations: 'disabled' });
    assert.equal(record.completionRequests, 0);
    assert.deepEqual(record.pageErrors, []);
    record.passed = true;
  } finally {
    if (releaseHeld) releaseHeld();
    await context.close();
    save();
  }
}
(async () => {
  const browser = await chromium.launch({ executablePath: '/tmp/chromium', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  try {
    await run(browser, 'control', 5347);
    await run(browser, 'candidate', 5348);
    result.status = 'passed';
  } catch (error) {
    result.status = 'failed';
    result.errors.push(String(error.stack || error));
    process.exitCode = 1;
  } finally {
    await browser.close();
    save();
  }
})().catch(error => { result.status = 'failed'; result.errors.push(String(error.stack || error)); save(); process.exitCode = 1; });
