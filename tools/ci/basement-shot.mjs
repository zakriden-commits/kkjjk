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

await page.goto(`http://127.0.0.1:${PORT}/${QS}`, { waitUntil: 'networkidle2', timeout: 120000 });
await new Promise((r) => setTimeout(r, 3000));
await page.type('#nickname', 'CI');
await page.click('#play');
await new Promise((r) => setTimeout(r, 5000));

// 1) walk into the pit: spawn is x=4.5,z=0; the pit trigger is x 3.1..5.9, z -5..-8
const dbg = () => page.evaluate(() => (window.__deniDebug ? window.__deniDebug() : 'no-debug')).catch((e) => 'dbg-err ' + e.message);
say('spawn: ' + JSON.stringify(await dbg()));
// Focus the 3D view: after clicking the lobby button the focus sits on it.
await page.mouse.click(640, 360);
await new Promise((r) => setTimeout(r, 400));
say('walk into pit');
// The spawn faces +z (yaw = PI), so S walks toward the pit at z = -5..-8.
await page.keyboard.down('KeyS');
await new Promise((r) => setTimeout(r, 2500));
await page.keyboard.up('KeyS');
await new Promise((r) => setTimeout(r, 1500));
say('after walk: ' + JSON.stringify(await dbg()));

// 2) accept the lift alone
const clicked = await page.evaluate(() => {
	const buttons = [...document.querySelectorAll('#modal-buttons button')];
	const solo = buttons.find((b) => /Одному/i.test(b.textContent));
	if (solo) { solo.click(); return 'solo'; }
	return 'no-dialog:' + buttons.map((b) => b.textContent).join(',');
});
say('lift choice: ' + clicked);
// the lift animation is 5.5 s
await new Promise((r) => setTimeout(r, 7000));

const state = await page.evaluate(() => ({
	place: document.querySelector('#place-notice')?.textContent || '',
	inv: !document.querySelector('#inventory').hidden,
	modal: !document.querySelector('#modal').hidden,
}));
say('state: ' + JSON.stringify(state));
say('after lift: ' + JSON.stringify(await dbg()));

// 3) look around + walk so the corridor is not empty
await page.keyboard.down('ArrowRight');
await new Promise((r) => setTimeout(r, 700));
await page.keyboard.up('ArrowRight');
await page.keyboard.down('KeyW');
await new Promise((r) => setTimeout(r, 1800));
await page.keyboard.up('KeyW');
await new Promise((r) => setTimeout(r, 600));

const shot = path.join(OUT, `basement${QS ? '_' + QS.replace(/[^a-z0-9]/gi, '') : ''}.png`);
await page.screenshot({ path: shot });
say('shot: ' + shot);
say('errors: ' + (errors.length ? errors.slice(0, 10).join('|') : 'none'));
await browser.close();
server.kill();
fs.writeFileSync(path.join(OUT, 'basement-log.txt'), log.join('\n'));
