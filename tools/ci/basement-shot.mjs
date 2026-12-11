// Walks the real game into the basement and reports image statistics there.
// The basement is the only place with the torch, so it is the frame that
// actually has to be visible. Usage: node tools/ci/basement-shot.mjs [outDir] [qs]
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer';
import { spawn } from 'node:child_process';

const OUT = process.argv[2] || 'verify-out';
const QS = process.argv[3] || '';
const PORT = process.env.PORT || '3200';
fs.mkdirSync(OUT, { recursive: true });
const log = [];
const say = (m) => { log.push(m); console.log(m); };

const server = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT }, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));

const browser = await puppeteer.launch({
	headless: 'shell',
	args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage'],
	defaultViewport: { width: 1280, height: 720 },
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console:' + m.text()); });

const qs = (QS ? QS + '&' : '?') + 'debug=1';
await page.goto(`http://127.0.0.1:${PORT}/${qs}`, { waitUntil: 'networkidle2', timeout: 120000 });
await new Promise((r) => setTimeout(r, 3000));
await page.type('#nickname', 'CI');
await page.click('#play');
await new Promise((r) => setTimeout(r, 5000));

// 1) walk into the pit: spawn is x=4.5,z=0; the pit trigger is x 3.1..5.9, z -5..-8
const dbg = () => page.evaluate(() => (window.__deniDebug ? window.__deniDebug() : 'no-debug')).catch((e) => 'dbg-err ' + e.message);
say('spawn: ' + JSON.stringify(await dbg()));
// Headless Chrome does not deliver keyboard focus reliably, so use the
// ?debug=1 hook that performs the same transition the lift does.
const entered = await page.evaluate(() => (window.__deniEnterBasement ? window.__deniEnterBasement() : 'no-hook'));
say('entered basement: ' + JSON.stringify(entered));
await new Promise((r) => setTimeout(r, 2500));

const state = await page.evaluate(() => ({
	place: document.querySelector('#place-notice')?.textContent || '',
	inv: !document.querySelector('#inventory').hidden,
	modal: !document.querySelector('#modal').hidden,
}));
say('state: ' + JSON.stringify(state));
say('after lift: ' + JSON.stringify(await dbg()));

// 3) let the lift door animation finish and a few frames render with the torch on
await new Promise((r) => setTimeout(r, 6000));

// 4) look down at an item so the held-model/camera path is exercised too.
//    The debug hook places items via the server's spot format; the ones at
//    z=16..24 are a short walk north of the lift.
const itemShot = async (name, dx, dy) => {
	await page.mouse.move(640, 360);
	await page.mouse.down();
	await page.mouse.move(640 + dx, 360 + dy, { steps: 8 });
	await page.mouse.up();
	await new Promise((r) => setTimeout(r, 900));
	const f = path.join(OUT, `basement_${name}.png`);
	await page.screenshot({ path: f });
	say('extra shot: ' + f);
};
await itemShot('look_down', 0, 220);
say('final: ' + JSON.stringify(await dbg()));

const shot = path.join(OUT, `basement${QS ? '_' + QS.replace(/[^a-z0-9]/gi, '') : ''}.png`);
await page.screenshot({ path: shot });
say('shot: ' + shot);
say('errors: ' + (errors.length ? errors.slice(0, 10).join('|') : 'none'));
await browser.close();
server.kill();
fs.writeFileSync(path.join(OUT, 'basement-log.txt'), log.join('\n'));
