// End-to-end check of the browser game in real Chrome.
// Starts nothing itself: expects the game server on BASE (default :3000).
// Usage: node tools/ci/browser-check.mjs [outDir]
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer';

const OUT = process.argv[2] || 'verify-out';
const BASE = process.env.BASE || 'http://127.0.0.1:3000';
fs.mkdirSync(OUT, { recursive: true });

const log = [];
const say = (m) => {
	log.push(m);
	console.log(m);
};

const browser = await puppeteer.launch({
	headless: 'shell',
	args: [
		'--no-sandbox',
		'--enable-unsafe-swiftshader',
		'--use-gl=angle',
		'--use-angle=swiftshader',
		'--disable-dev-shm-usage',
		'--window-size=1280,720',
	],
	defaultViewport: { width: 1280, height: 720 },
});
const page = await browser.newPage();
const errors = [];
page.on('console', (m) => {
	if (m.type() === 'error') errors.push('console: ' + m.text());
});
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('requestfailed', (r) => errors.push('request-failed: ' + r.url()));

say('goto ' + BASE);
await page.goto(BASE, { waitUntil: 'networkidle2', timeout: 120000 });
await new Promise((r) => setTimeout(r, 4000));

const gl = await page.evaluate(() => {
	const c = document.createElement('canvas');
	const ctx = c.getContext('webgl2') || c.getContext('webgl');
	if (!ctx) return 'no-webgl';
	const dbg = ctx.getExtension('WEBGL_debug_renderer_info');
	return dbg ? ctx.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : ctx.getParameter(ctx.VERSION);
});
say('webgl: ' + gl);
await page.screenshot({ path: path.join(OUT, 'shot_lobby.png') });

// Enter the basement: the lobby form is the only path to gameplay.
await page.type('#nickname', 'CI');
const playVisible = await page.$eval('#play', (b) => !b.disabled);
say('play-enabled: ' + playVisible);
await page.click('#play');
await new Promise((r) => setTimeout(r, 9000));
await page.screenshot({ path: path.join(OUT, 'shot_ingame.png') });

const state = await page.evaluate(() => ({
	hud: !document.querySelector('#hud').hidden,
	connection: !document.querySelector('#connection').hidden,
	canvas: !!document.querySelector('#game canvas'),
	grade: !!document.querySelector('.screen-grade'),
	place: (document.querySelector('#place-notice') || {}).textContent || '',
}));
say('state: ' + JSON.stringify(state));

// Try to move forward so the maze is actually lit and rendered.
await page.keyboard.down('KeyW');
await new Promise((r) => setTimeout(r, 2500));
await page.keyboard.up('KeyW');
await page.screenshot({ path: path.join(OUT, 'shot_maze.png') });

say('errors: ' + (errors.length ? errors.slice(0, 25).join(' | ') : 'none'));
fs.writeFileSync(path.join(OUT, 'browser-check.txt'), log.join('\n'));
await browser.close();
process.exit(errors.length ? 1 : 0);
