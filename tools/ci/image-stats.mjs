// Measures how much the rendered frames actually show: mean luminance,
// contrast and the share of almost-black pixels. Used by CI to compare the
// game before/after a visual change (a regression to a black screen is then
// a number, not an opinion).
// Usage: node tools/ci/image-stats.mjs <out.json> <png...>
import fs from 'node:fs';
import zlib from 'node:zlib';

function decodePng(buf) {
	let pos = 8;
	let width = 0;
	let height = 0;
	let bitDepth = 0;
	let colorType = 0;
	const idat = [];
	while (pos < buf.length) {
		const len = buf.readUInt32BE(pos);
		const type = buf.toString('ascii', pos + 4, pos + 8);
		const data = buf.subarray(pos + 8, pos + 8 + len);
		if (type === 'IHDR') {
			width = data.readUInt32BE(0);
			height = data.readUInt32BE(4);
			bitDepth = data[8];
			colorType = data[9];
		} else if (type === 'IDAT') idat.push(data);
		else if (type === 'IEND') break;
		pos += 12 + len;
	}
	if (bitDepth !== 8 || (colorType !== 6 && colorType !== 2)) throw new Error('unsupported png ' + bitDepth + '/' + colorType);
	const raw = zlib.inflateSync(Buffer.concat(idat));
	const channels = colorType === 6 ? 4 : 3;
	const stride = width * channels;
	const out = Buffer.alloc(height * stride);
	let prev = Buffer.alloc(stride);
	let off = 0;
	for (let y = 0; y < height; y++) {
		const filter = raw[off++];
		const line = raw.subarray(off, off + stride);
		off += stride;
		const cur = Buffer.alloc(stride);
		for (let x = 0; x < stride; x++) {
			const a = x >= channels ? cur[x - channels] : 0;
			const b = prev[x];
			const c = x >= channels ? prev[x - channels] : 0;
			let v = line[x];
			if (filter === 1) v += a;
			else if (filter === 2) v += b;
			else if (filter === 3) v += (a + b) >> 1;
			else if (filter === 4) {
				const p = a + b - c;
				const pa = Math.abs(p - a);
				const pb = Math.abs(p - b);
				const pc = Math.abs(p - c);
				v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
			}
			cur[x] = v & 0xff;
		}
		cur.copy(out, y * stride);
		prev = cur;
	}
	return { width, height, channels, data: out };
}

function stats(buf) {
	const { width, height, channels, data } = decodePng(buf);
	let sum = 0;
	let sumSq = 0;
	let black = 0;
	const n = width * height;
	for (let i = 0; i < n; i++) {
		const o = i * channels;
		// perceptual luma
		const y = 0.2126 * data[o] + 0.7152 * data[o + 1] + 0.0722 * data[o + 2];
		sum += y;
		sumSq += y * y;
		if (y < 8) black++;
	}
	const mean = sum / n;
	return {
		width,
		height,
		meanLuma: +mean.toFixed(2),
		stdDev: +Math.sqrt(Math.max(0, sumSq / n - mean * mean)).toFixed(2),
		blackShare: +(black / n).toFixed(3),
	};
}

const [, , outJson, ...files] = process.argv;
const result = {};
for (const f of files) result[f] = stats(fs.readFileSync(f));
fs.writeFileSync(outJson, JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
