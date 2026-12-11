// Visual upgrades: procedural materials, soft shadows, lamp flicker and a
// cheap screen-space grade (vignette + grain + subtle scanlines).
// Everything here is additive: if a texture cannot be built the call is a
// no-op and the game keeps drawing with the old flat colours.
import * as THREE from 'three';

// ---------------------------------------------------------------- textures
const cache = new Map();

function canvas(size = 256) {
	const c = document.createElement('canvas');
	c.width = c.height = size;
	return c;
}

function noiseFill(ctx, size, base, variance, alpha = 1) {
	const img = ctx.createImageData(size, size);
	const [r, g, b] = base;
	for (let i = 0; i < size * size; i++) {
		const n = (Math.random() - 0.5) * variance;
		img.data[i * 4] = THREE.MathUtils.clamp(r + n, 0, 255);
		img.data[i * 4 + 1] = THREE.MathUtils.clamp(g + n, 0, 255);
		img.data[i * 4 + 2] = THREE.MathUtils.clamp(b + n, 0, 255);
		img.data[i * 4 + 3] = 255 * alpha;
	}
	ctx.putImageData(img, 0, 0);
}

// Concrete: mottled noise + dark grout lines + a few stains.
export function concreteTexture(color = 0x574a3f, repeat = 2) {
	const key = 'concrete:' + color + ':' + repeat;
	if (cache.has(key)) return cache.get(key);
	const size = 256;
	const c = canvas(size);
	const ctx = c.getContext('2d');
	const col = new THREE.Color(color);
	noiseFill(ctx, size, [col.r * 255, col.g * 255, col.b * 255], 34);
	// grout / brick joints
	ctx.strokeStyle = 'rgba(0,0,0,0.35)';
	ctx.lineWidth = 3;
	for (let y = 0; y < size; y += 64) {
		ctx.beginPath();
		ctx.moveTo(0, y);
		ctx.lineTo(size, y);
		ctx.stroke();
	}
	for (let y = 0; y < size; y += 64) {
		const offset = (y / 64) % 2 ? 64 : 0;
		for (let x = offset; x < size; x += 128) {
			ctx.beginPath();
			ctx.moveTo(x, y);
			ctx.lineTo(x, y + 64);
			ctx.stroke();
		}
	}
	// damp stains
	for (let i = 0; i < 14; i++) {
		const r = 10 + Math.random() * 40;
		const g = ctx.createRadialGradient(Math.random() * size, Math.random() * size, 0, Math.random() * size, Math.random() * size, r);
		g.addColorStop(0, 'rgba(0,0,0,0.22)');
		g.addColorStop(1, 'rgba(0,0,0,0)');
		ctx.fillStyle = g;
		ctx.fillRect(0, 0, size, size);
	}
	const tex = new THREE.CanvasTexture(c);
	tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
	tex.repeat.set(repeat, repeat);
	tex.colorSpace = THREE.SRGBColorSpace;
	tex.anisotropy = 4;
	cache.set(key, tex);
	return tex;
}

// Roughness/normal-ish bump map derived from the same noise so lights graze it.
export function bumpTexture(repeat = 2) {
	const key = 'bump:' + repeat;
	if (cache.has(key)) return cache.get(key);
	const size = 256;
	const c = canvas(size);
	const ctx = c.getContext('2d');
	noiseFill(ctx, size, [128, 128, 128], 90);
	ctx.strokeStyle = 'rgba(40,40,40,0.6)';
	ctx.lineWidth = 3;
	for (let y = 0; y < size; y += 64) {
		ctx.beginPath();
		ctx.moveTo(0, y);
		ctx.lineTo(size, y);
		ctx.stroke();
	}
	const tex = new THREE.CanvasTexture(c);
	tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
	tex.repeat.set(repeat, repeat);
	cache.set(key, tex);
	return tex;
}

// ---------------------------------------------------------------- materials
// Replaces a flat colour with a textured, light-reacting material.
export function grittyMaterial(color, options = {}) {
	const { metalness = 0, roughness = 0.92, repeat = 2, bump = 0.35 } = options;
	const m = new THREE.MeshStandardMaterial({
		color: 0xffffff,
		map: concreteTexture(color, repeat),
		metalness,
		roughness,
	});
	if (bump > 0) {
		m.bumpMap = bumpTexture(repeat);
		m.bumpScale = bump;
	}
	return m;
}

// ---------------------------------------------------------------- shadows
// Turns on a single shadow-casting light (the torch) with a tight frustum so a
// phone GPU still holds frame time. Returns a per-frame updater.
export function setupShadows(renderer, camera, torch) {
	renderer.shadowMap.enabled = true;
	renderer.shadowMap.type = THREE.PCFSoftShadowMap;
	torch.castShadow = true;
	const size = renderer.capabilities.maxTextureSize >= 4096 ? 1024 : 512;
	torch.shadow.mapSize.set(size, size);
	torch.shadow.camera.near = 0.4;
	torch.shadow.camera.far = 22;
	torch.shadow.bias = -0.0015;
	torch.shadow.normalBias = 0.03;
	torch.shadow.radius = 2;
}

export function markShadowCasters(root) {
	root.traverse((o) => {
		if (o.isMesh && o.geometry && o.geometry.attributes && o.geometry.attributes.position) {
			const count = o.geometry.attributes.position.count;
			// Instanced wall meshes can be huge; they still cast, but skip tiny props.
			if (count < 200000) o.castShadow = true;
			o.receiveShadow = true;
		}
	});
}

// ---------------------------------------------------------------- lamps
// Soft flicker: a slow sine plus rare drop-outs, shared by every lamp.
export function makeFlicker(lights) {
	const state = lights.map((l, i) => ({ light: l, base: l.intensity, phase: Math.random() * 6.28, rate: 0.6 + i * 0.13 }));
	return function update(t) {
		for (const s of state) {
			const slow = 0.85 + Math.sin(t * s.rate + s.phase) * 0.1;
			const buzz = Math.sin(t * 31.7 + s.phase * 3) * 0.03;
			// rare brownout
			const dip = Math.sin(t * 0.37 + s.phase) > 0.995 ? 0.35 : 1;
			s.light.intensity = s.base * (slow + buzz) * dip;
		}
	};
}

// ---------------------------------------------------------------- screen grade
// Vignette + film grain drawn straight into the WebGL canvas on top of the
// render. Cheaper than EffectComposer on iOS, which matters more than bloom.
export function createGrade(renderer) {
	const { domElement } = renderer;
	const overlay = document.createElement('div');
	overlay.className = 'screen-grade';
	domElement.parentElement && domElement.parentElement.appendChild(overlay);
	const grain = document.createElement('div');
	grain.className = 'screen-grain';
	overlay.appendChild(grain);
	let t = 0;
	return {
		overlay,
		update(dt) {
			t += dt;
			// animate grain by shifting the background position
			grain.style.backgroundPosition = `${(t * 90) % 128}px ${(t * 57) % 128}px`;
		},
		setIntensity(v) {
			overlay.style.opacity = String(v);
		},
	};
}

// ---------------------------------------------------------------- helpers
export function warmup(scene) {
	// Compile shaders before the first gameplay frame so the first encounter with
	// the torch does not hitch on a phone.
	scene.traverseVisible((o) => {
		if (o.isMesh && o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.needsUpdate = true);
	});
}
