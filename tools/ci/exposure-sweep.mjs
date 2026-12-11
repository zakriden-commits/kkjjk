// Sweeps exposure / light-boost / shadows as URL overrides and reports the
// mean luminance of the rendered frame so the look can be tuned with numbers
// on a machine that actually has a GPU-less Chrome.
// Usage: node tools/ci/exposure-sweep.mjs [outDir]
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer';

const OUT = process.argv[2] || 'verify-out';
const BASE = process.env.BASE || 'http://127.0.0.1:3000';
fs.mkdirSync(OUT, { recursive: true });
const combos = [
	[1.05, 1, true],
	[1.05, 8, true],
	[3, 8, true],
	[1.05, 40, true],
	[3, 40, true],
	[2, 120, true],
	[3, 40, false],
];
const browser = await puppeteer.launch({
	headless: 'shell',
	args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage'],
});
const lines = [];
for (const [exp, lb, shadows] of combos) {
	const page = await browser.newPage();
	await page.setViewport({ width: 400, height: 300 });
	const errors = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await page.goto(`${BASE}/rtest.html?exp=${exp}&lb=${lb}&shadows=${shadows ? 1 : 0}`, { waitUntil: 'networkidle2', timeout: 90000 });
	await new Promise((r) => setTimeout(r, 1200));
	const txt = await page.$eval('#out', (e) => e.textContent).catch(() => 'no output');
	lines.push(`exp=${exp} lb=${lb} shadows=${shadows} :: ${txt}${errors.length ? ' ERR ' + errors.join('|') : ''}`);
	await page.close();
}
await browser.close();
const body = lines.join('\n');
fs.writeFileSync(path.join(OUT, 'exposure-sweep.txt'), body);
console.log(body);
