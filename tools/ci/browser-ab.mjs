// A/B harness: renders the current game, then the same game with the visual
// upgrade disabled (VISUALS=0), and reports image statistics for both.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import puppeteer from 'puppeteer';

const OUT = process.argv[2] || 'verify-out';
fs.mkdirSync(OUT, { recursive: true });
const log = [];
const say = (m) => { log.push(m); console.log(m); };

const GL = ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage'];

async function waitPort(port, tries = 60) {
	for (let i = 0; i < tries; i++) {
		const ok = await new Promise((res) => {
			const req = http.get({ host: '127.0.0.1', port, path: '/' }, (r) => { r.resume(); res(true); });
			req.on('error', () => res(false));
			req.setTimeout(1000, () => { req.destroy(); res(false); });
		});
		if (ok) return true;
		await new Promise((r) => setTimeout(r, 500));
	}
	return false;
}

async function shoot(label, visuals) {
	const port = visuals ? 3100 : 3101;
	const env = { ...process.env, PORT: String(port) };
	const qs = visuals ? '' : '?visuals=0';
	const server = spawn(process.execPath, ['server.js'], { env, stdio: 'ignore' });
	await waitPort(port);
	const browser = await puppeteer.launch({ headless: 'shell', args: GL, defaultViewport: { width: 1280, height: 720 } });
	const page = await browser.newPage();
	const errors = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await page.goto(`http://127.0.0.1:${port}/${qs}`, { waitUntil: 'networkidle2', timeout: 120000 });
	await new Promise((r) => setTimeout(r, 3000));
	await page.type('#nickname', 'AB');
	await page.click('#play');
	await new Promise((r) => setTimeout(r, 7000));
	const a = path.join(OUT, `ab_${label}_spawn.png`);
	await page.screenshot({ path: a });
	// walk a bit so the torch sweeps a corridor
	await page.keyboard.down('KeyW');
	await new Promise((r) => setTimeout(r, 2500));
	await page.keyboard.up('KeyW');
	const b = path.join(OUT, `ab_${label}_walk.png`);
	await page.screenshot({ path: b });
	await browser.close();
	server.kill();
	say(`${label}: errors=${errors.length ? errors.join('|') : 'none'}`);
	return [a, b];
}

const files = [...(await shoot('visuals_on', true)), ...(await shoot('visuals_off', false))];
fs.writeFileSync(path.join(OUT, 'ab-files.txt'), files.join('\n'));
fs.writeFileSync(path.join(OUT, 'ab-log.txt'), log.join('\n'));
