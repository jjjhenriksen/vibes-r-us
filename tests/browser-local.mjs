import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { MONTHLY_DISPLAY_THEMES } from '../shared/display-theme.js';
import { printerStatusLabel } from '../shared/rolando-status.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const workspace = await mkdtemp(join(tmpdir(), 'vibes-e2e-'));
const videoDir = process.env.VIBES_E2E_VIDEO_DIR && resolve(process.env.VIBES_E2E_VIDEO_DIR);
const env = { ...process.env, WRANGLER_SEND_METRICS: 'false', CLOUDFLARE_INCLUDE_PROCESS_ENV: 'false' };
for (const key of Object.keys(env)) if (/^(PRINTER_QUEUE_|BAMBU_QUEUE_)/.test(key)) delete env[key];
const wrangler = join(root, 'node_modules/wrangler/bin/wrangler.js');
const localUser = 'browser-e2e';
let worker, browser, workerLog = '';
let fixtureDate = '2027-03-14';
let fixture = true;
let maintenance = false;
const errors = [];
const seen = new Set();
const api = path => path.startsWith('/api/');

function wranglerProcess(args, detached = false) {
  return spawn(process.execPath, [wrangler, ...args], { cwd: workspace, env, detached, stdio: ['ignore','pipe','pipe'] });
}
async function waitOnExit(child) {
  const [code] = await once(child, 'close');
  return code;
}
async function port() {
  const server = createServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port: result } = server.address();
  await new Promise((res, rej) => server.close(error => error ? rej(error) : res()));
  return result;
}
function watch(child) {
  for (const stream of [child.stdout, child.stderr]) stream.on('data', chunk => { workerLog = (workerLog + chunk).slice(-8000); });
}
async function until(check, description, timeout = 5000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (await check()) return;
    await sleep(90);
  }
  assert.fail(description);
}
const groups = {
  rolando: [['Demo Alex', 'Botanical sticker sheet', 4], ['Demo River', 'Workshop labels', 6], ['Demo Sam', 'Orbit decals', 8]],
  bambu: [['Demo Jules', 'Desk planter', 30], ['Demo Quinn', 'Gear prototype', 25], ['Demo Avery', 'Miniature bridge', 15]]
};
function jobs(id) {
  return groups[id].map(([person, job, minutes], i) => ({
    id: id + '-' + i, person, personKey: person, job, serving: i === 0, waiting: i > 0,
    ready: false, pickup: false, upNext: i === 1, status: i ? 'Queued' : 'Serving',
    estimatedWait: minutes + ' min', printHours: String(minutes / 60), startedAt: fixtureDate + 'T17:40:00Z'
  }));
}
const themeCheck = async (page, theme) => {
  const screen = page.locator('.notification-mode.theme-' + theme);
  await screen.waitFor();
  assert.equal(await screen.locator('.monthly-theme-banner,.monthly-theme-label,.monthly-scene-trim').count(),0);
  const beforeQueue = await screen.locator('.queue-app-header').evaluate(el=>el.nextElementSibling?.classList.contains('both-printers-grid'));
  assert.equal(beforeQueue, true, 'Every theme keeps the queues directly below the app header');
  const layer = screen.locator('.both-printers-grid > .queue-artwork');
  assert.equal(await screen.locator('.queue-artwork').count(), theme === 'standard' ? 0 : 1);
  if (theme !== 'standard') {
    assert.equal(await layer.count(), 1, 'The queues must share one artwork layer');
    const geometry = await layer.evaluate(art => {
      const grid = art.parentElement;
      const rect = art.getBoundingClientRect();
      const canvas = grid.getBoundingClientRect();
      const panels = [...grid.querySelectorAll(':scope > .printer-display-panel')];
      const style = getComputedStyle(art);
      return {
        coversBoth: ['left', 'top', 'right', 'bottom'].every(key => Math.abs(rect[key] - canvas[key]) < 1),
        stacking: [style.position, style.zIndex, style.pointerEvents, ...panels.map(panel => getComputedStyle(panel).zIndex)],
        seam: getComputedStyle(panels[1]).borderLeftColor,
      };
    });
    assert.deepEqual(geometry, {coversBoth:true, stacking:['absolute','0','none','1','1'], seam:'rgba(0, 0, 0, 0)'});
    assert.equal(await layer.locator('img').count(), 1, 'No duplicate corner illustration');
  }
  if (theme === 'halloween' || theme === 'christmas') {
    assert.ok(await layer.evaluate((el,id) => el.classList.contains(id + '-decorations'),theme));
    const focalArt = layer.locator('img.holiday-vignette');
    assert.equal(await focalArt.count(), 1);
    for (const art of await focalArt.all()) {
      await art.evaluate(img => img.decode());
      assert.deepEqual(await art.evaluate(el => {
        const style = getComputedStyle(el);
        const layerStyle = getComputedStyle(el.parentElement);
        return [style.position, layerStyle.zIndex, layerStyle.pointerEvents, style.animationName];
      }), ['absolute', '0', 'none', 'none']);
      assert.ok((await art.boundingBox())?.width > 100);
    }
    assert.ok(await layer.locator(theme === 'halloween' ? '.halloween-garland' : '.christmas-lights').count());
  }
  else if (theme !== 'standard') {
    const art = page.locator('.monthly-theme-art');
    assert.equal(await art.count(), 1);
    await art.evaluate(img => img.decode());
    assert.equal(await layer.locator('.monthly-queue-garland svg').count(),13);
    assert.equal(await page.locator('.monthly-scene').evaluate(el=>getComputedStyle(el).backgroundColor) === 'rgb(255, 255, 255)', false);
    const card = page.locator('.rolando-current').first();
    assert.match(await card.evaluate(el=>getComputedStyle(el).backgroundColor), /^rgb\(/);
    assert.notEqual(await card.evaluate(el=>getComputedStyle(el).backgroundColor), 'rgba(0, 0, 0, 0)');
  }
};
const visible = async (loc) => loc.waitFor({state:'visible'});
const button = (page, name) => page.getByRole('button', { name, exact: true });
const choose = async (loc, value) => { await loc.selectOption(value); assert.equal(await loc.inputValue(), value); };
const delay = ms => videoDir ? sleep(ms) : Promise.resolve();

try {
  await cp(join(root, 'dist/server/index.js'), join(workspace, 'worker.mjs'));
  await cp(join(root, 'drizzle'), join(workspace, 'drizzle'), {recursive:true});
  await writeFile(join(workspace, 'wrangler.json'), JSON.stringify({
    name:'vibes-e2e', main:'worker.mjs', compatibility_date:'2026-10-07',
    d1_databases:[{binding:'DB', database_name:'vibes-e2e', database_id:'00000000-0000-0000-0000-000000000001', migrations_dir:'drizzle'}],
    r2_buckets:[{binding:'IMAGES',bucket_name:'vibes-e2e-images'}]
  }));
  const migrate = wranglerProcess(['d1','migrations','apply','DB','--local']);
  watch(migrate);
  assert.equal(await waitOnExit(migrate), 0, 'D1 migrations must succeed');
  const workerPort = await port();
  const origin = 'http://127.0.0.1:' + workerPort;
  worker = wranglerProcess(['dev','--local','--ip','127.0.0.1','--port',String(workerPort),'--inspector-port','0'], process.platform !== 'win32');
  watch(worker);
  await until(async () => {
    if (worker.exitCode !== null) assert.fail('Local Worker exited early');
    try { return (await fetch(origin + '/api/notifications', {headers:{'oai-authenticated-user-id':localUser},signal:AbortSignal.timeout(700)})).ok; }
    catch { return false; }
  }, 'Local Worker did not become ready', 20000);
  const apiCheck = spawn(process.execPath, [join(root,'tests/api-local.mjs')], { cwd:workspace, env:{...env, POP_STUDIO_TEST_API:origin}, stdio:'inherit' });
  assert.equal(await waitOnExit(apiCheck), 0, 'Existing API integration must pass');
  if (videoDir) await mkdir(videoDir, {recursive:true});
  browser = await chromium.launch(process.env.VIBES_E2E_CHROMIUM ? { executablePath:process.env.VIBES_E2E_CHROMIUM } : {});

  async function run(name, options, scenario) {
    const viewport = options.viewport ?? {width:1440,height:900};
    const context = await browser.newContext({
      viewport, ...options, timezoneId:'America/Los_Angeles', serviceWorkers:'block',
      extraHTTPHeaders:{'oai-authenticated-user-id': localUser},
      ...(videoDir && name ? { recordVideo:{dir:join(workspace,'videos'),size:viewport} } : {})
    });
    await context.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) { errors.push('Unexpected outbound request: ' + url.origin); return route.abort(); }
      const match = /^\/api\/queues\/(rolando|bambu)$/.exec(url.pathname);
      if (!fixture || !match || route.request().method() !== 'GET') return route.continue();
      // Let the Worker handle the API request; replace only the absent Google rows.
      const response = await route.fetch();
      assert.ok(response.ok());
      const id = match[1], paused = maintenance && id === 'rolando';
      return route.fulfill({response,json:{...await response.json(), configured:true, jobs:jobs(id), printerStatus:paused?'maintenance':'available', printerPaused:paused, source:'fictional-demo'}});
    });
    const page = await context.newPage();
    page.setDefaultTimeout(6500);
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => {
      const path = new URL(response.url()).pathname;
      if (api(path) && response.status() >= 400) errors.push(path + ': ' + response.status());
    });
    const video = page.video();
    try { await scenario(page); }
    finally {
      await context.unrouteAll({ behavior:'wait' });
      await context.close();
      if (name && video) await video.saveAs(join(videoDir,name + '.webm'));
    }
  }
  async function navigate(page, iso) {
    fixtureDate = iso.slice(0,10);
    await page.clock.setFixedTime(new Date(iso));
    assert.equal((await page.goto(origin + '/')).status(), 200);
  }
  async function queueLoaded(page) {
    await visible(page.getByRole('heading',{name:'Demo Alex'}));
    await visible(page.getByRole('heading',{name:'Demo Jules'}));
  }
  const manage = page => button(page,'Manage').click();
  const display = page => button(page,'Notification mode').click();
  const dismiss = async page => {
    const popup = page.locator('dialog[open]');
    await popup.getByRole('button',{name:'Dismiss'}).click();
    await popup.waitFor({state:'hidden'});
  };

  await run('01-monthly-theme-tour', {}, async page => {
    await page.addInitScript(() => { if (location.protocol === 'http:') localStorage.setItem('vibes-r-us:display-theme:v1', JSON.stringify({theme:'standard',snow:false})); });
    for (const [index, theme] of MONTHLY_DISPLAY_THEMES.entries()) {
      await navigate(page, '2027-' + String(index + 1).padStart(2,'0') + '-15T18:00:00Z');
      await queueLoaded(page);
      await themeCheck(page,theme);
      if (videoDir && (['rubber-duck', 'halloween', 'christmas'].includes(theme))) {
        await page.screenshot({path:join(videoDir, theme + '-display.png')});
      }
      seen.add(index);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),1440);
      if (theme === 'slice-of-luck') {
        const art = page.locator('.monthly-theme-art').first();
        const transform = () => art.evaluate(el => getComputedStyle(el).transform);
        const initial = await transform();
        await until(async () => await transform() !== initial, 'Artwork should visibly move');
        await button(page,'Pause background motion').click();
        assert.equal(await art.evaluate(el => getComputedStyle(el).animationPlayState),'paused');
        assert.equal(await page.locator('.monthly-queue-garland svg').first().evaluate(el=>getComputedStyle(el).animationPlayState),'paused');
        await delay(550);
        await button(page,'Resume background motion').click();
        assert.equal(await art.evaluate(el => getComputedStyle(el).animationPlayState),'running');
      }
      if (index === 11) {
        const snow = page.locator('.christmas-snow .christmas-snowflake').first();
        await visible(snow);
        assert.equal(await snow.evaluate(el => getComputedStyle(el).animationName),'christmas-snowfall');
        await delay(2000);
        await button(page,'Pause background motion').click();
        assert.equal(await snow.evaluate(el => getComputedStyle(el).animationPlayState),'paused');
        await delay(650);
        await button(page,'Resume background motion').click();
      }
      await delay(2200);
      if (theme === 'halloween') {
        await page.clock.setFixedTime(new Date('2027-11-01T06:59:59Z'));
        await themeCheck(page,'halloween');
        await page.clock.setFixedTime(new Date('2027-11-01T07:00:00Z'));
        await themeCheck(page,'christmas');
      }
    }
    // Advance the running display without reloading.
    await page.clock.setFixedTime(new Date('2027-12-26T08:00:00Z'));
    await themeCheck(page,'christmas');
    await page.clock.setFixedTime(new Date('2028-01-01T07:59:59Z'));
    await themeCheck(page,'christmas');
    await page.clock.setFixedTime(new Date('2028-01-01T08:00:00Z'));
    await themeCheck(page,'fresh-build');
    await delay(950);
    console.log('Calendar tour: all 12 months, local midnight transitions, animated art, pause/resume, and Christmas snow.');
  });

  await run('02-staff-and-display-workflows', {}, async page => {
    console.log('Checking staff and display workflows…');
    await navigate(page,'2027-03-14T23:59:00Z');
    await queueLoaded(page);
    await button(page,'Sticker printer').click();
    await visible(page.getByRole('heading',{name:'Demo Alex'}));
    assert.equal(await page.getByRole('heading',{name:'Demo Jules'}).count(),0);
    assert.equal(await page.locator('.printer-dashboard > .queue-artwork').count(),1);
    await button(page,'3D printer').click();
    await visible(page.getByRole('heading',{name:'Demo Jules'}));
    assert.equal(await page.locator('.printer-dashboard > .queue-artwork').count(),1);
    await button(page,'Both printers').click();
    await queueLoaded(page);
    maintenance = true;
    await navigate(page,'2027-03-14T23:59:00Z');
    await visible(page.getByRole('heading',{name:printerStatusLabel('maintenance','Sticker printer'),exact:true}));
    await delay(850);
    maintenance = false;
    await navigate(page,'2027-03-14T23:59:00Z');
    await queueLoaded(page);
    await manage(page);
    assert.equal(await page.getByRole('heading',{name:'Display appearance'}).count(),0);
    await page.locator('#idle-message').fill('Make something good today');
    await button(page,'Save message').click();
    await until(async () => !(await button(page,'Save message').isEnabled()), 'Idle message did not save');
    await button(page,'Queue Sheet').click();
    await visible(page.getByRole('heading',{name:'Sticker printer Sheet'}));
    await visible(page.getByText(/Save the Sticker printer Sheet link/));
    await button(page,'3D printer').click();
    await visible(page.getByRole('heading',{name:'3D printer Sheet'}));
    await visible(page.getByText(/Save the 3D printer Sheet link/));
    await delay(1000);
    await button(page,'Notifications').click();
    await page.getByText('Match the Sheet',{exact:true}).click();
    await page.locator('#range-bambu').fill('Demo jobs!A1:Z40');
    await button(page,'Save queue settings').click();
    await visible(page.getByText('Queue settings saved.'));
    await navigate(page,'2027-03-14T23:59:00Z');
    await themeCheck(page,'slice-of-luck');
    await queueLoaded(page);
    await delay(1400);
    await manage(page);
    assert.equal(await page.locator('#idle-message').inputValue(),'Make something good today');
    await button(page,'3D printer').click();
    await until(async () => await page.locator('#range-bambu').inputValue({timeout:1000}) === 'Demo jobs!A1:Z40','Queue mapping did not persist');
    await page.locator('#title').fill('Demo: clean up your workbench');
    await page.locator('#message').fill('Put tools back on the pegboard.');
    await page.locator('#time').fill('17:00');
    await button(page,'Save & schedule').click();
    await visible(page.getByRole('button',{name:'Edit Demo: clean up your workbench'}));
    await delay(850);
    await display(page);
    await themeCheck(page,'slice-of-luck');
    await page.clock.setFixedTime(new Date('2027-03-15T00:00:03Z'));
    const popup = page.locator('dialog[open]');
    await visible(popup.getByRole('heading',{name:'Demo: clean up your workbench'}));
    assert.equal(await page.locator('.monthly-theme-art').first().evaluate(el=>getComputedStyle(el).animationPlayState),'paused');
    await delay(1900);
    await dismiss(page);
    await manage(page);
    await page.getByRole('switch',{name:'Pause Demo: clean up your workbench'}).click();
    await visible(page.getByRole('switch',{name:'Enable Demo: clean up your workbench'}));
    await button(page,'New notification').click();
    await choose(page.locator('#notification-kind'),'countdown');
    await page.locator('#title').fill('Demo: closing countdown');
    await page.locator('#time').fill('17:05');
    await page.locator('#countdown-minutes').fill('5');
    await button(page,'Show now').click();
    await visible(popup.getByRole('heading',{name:'Demo: closing countdown'}));
    const timer = popup.getByRole('timer');
    assert.match(await timer.textContent(), /5 minutes/);
    await delay(900);
    await page.clock.setFixedTime(new Date('2027-03-15T00:01:06Z'));
    await until(async () => /4 minutes/.test(await timer.textContent()), 'Countdown should tick down');
    await delay(1000);
    await dismiss(page);
    await button(page,'New notification').click();
    await page.locator('#title').fill('Demo maker night poster');
    const poster = await page.evaluate(() => {
      const canvas = document.createElement('canvas'); canvas.width = 960; canvas.height = 540;
      const ctx = canvas.getContext('2d'); ctx.fillStyle='#22384e'; ctx.fillRect(0,0,960,540);
      ctx.fillStyle='#9870c0'; ctx.beginPath(); ctx.arc(800,160,210,0,Math.PI*2); ctx.fill();
      ctx.fillStyle='#fff'; ctx.font='bold 87px Arial'; ctx.fillText('Maker night',85,265);
      ctx.font='25px Arial'; ctx.fillText('Demo poster · fictional event',90,326);
      return canvas.toDataURL('image/png').split(',')[1];
    });
    const upload = page.waitForResponse(response=>response.url()===origin+'/api/images'&&response.request().method()==='POST');
    await page.locator('#popup-image').setInputFiles({name:'maker-night.png', mimeType:'image/png', buffer:Buffer.from(poster,'base64')});
    assert.equal((await upload).status(),201);
    await visible(page.getByAltText('Uploaded popup'));
    await button(page,'Show now').click();
    const image = popup.locator('img');
    await image.evaluate(img=>img.decode());
    await delay(1900);
    await dismiss(page);
    await display(page);
    await delay(850);
    console.log('Staff/display: queue modes and maintenance, disconnected Sheet views, persisted settings, scheduled claim, countdown and image upload/alert.');
  });

  await run(null,{viewport:{width:390,height:844},reducedMotion:'reduce'},async page => {
    await navigate(page,'2027-08-15T18:00:00Z');
    await themeCheck(page,'rubber-duck');
    await queueLoaded(page);
    assert.equal(await page.locator('.monthly-theme-art').first().evaluate(el=>getComputedStyle(el).animationName),'none');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);
    await manage(page);
    await visible(page.locator('#idle-message'));
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);
    await navigate(page,'2027-12-15T18:00:00Z');
    await themeCheck(page,'christmas');
    assert.equal(await page.locator('.christmas-snow').first().evaluate(el=>getComputedStyle(el).display),'none');
    fixture = false;
    await navigate(page,'2027-08-15T18:00:00Z');
    await visible(page.getByText('The printer queue isn’t connected yet.').first());
    console.log('Mobile/reduced motion: layout fits, live artwork and snow stop, unconfigured Worker queues stay disconnected.');
  });
  assert.equal(seen.size,12);
  assert.deepEqual(errors,[]);
  console.log('Full local browser E2E passed; no external browser requests or page exceptions.');
} catch (error) {
  console.error(workerLog);
  throw error;
} finally {
  try { await browser?.close(); }
  finally {
    if (worker && worker.exitCode === null && worker.signalCode === null) {
      const closed = once(worker,'close');
      if (process.platform === 'win32') worker.kill('SIGTERM');
      else {
        try { process.kill(-worker.pid, 'SIGTERM'); }
        catch (error) { if (error.code !== 'ESRCH') throw error; }
      }
      await closed;
    }
    await rm(workspace,{recursive:true,force:true});
  }
}
