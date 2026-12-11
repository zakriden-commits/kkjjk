# Visual pass: what changed and how it was measured

Goal (from `PROMPT_DENI_ISLAM.md`, priority 1): better picture, still playable
on a phone, **nothing removed**.

## The real bug: light units

three.js r155+ interprets point/spot/hemisphere light intensities as physical
units (candela / lux). The game still used pre-r155 values (`torch 80`,
`fill 4`, `ambient 1.15`), so the basement rendered essentially black.

Measured in real Chrome (SwiftShader, `tools/ci/image-stats.mjs`):

| build | meanLuma | pixels below luma 8 |
|---|---|---|
| before (`?lb=1`) | 2.10 | **97.6 %** |
| after (`?lb=12`, default) | 34.51 | **1.6 %** |

The fix lives in `public/game.js`:

* `LIGHT_BOOST` default **12** (URL `?lb=` overrides it while tuning, 0.2…40)
* exposure default **1.15**
* every light creation site and `setRoom()` goes through `L()` / the boost

## Added on top (all optional, all reversible)

`public/visuals.js` — purely additive helpers:

* `grittyMaterial()` — procedural concrete/brick texture + bump map, so walls
  react to light instead of being flat colour. Fallback to flat material if the
  canvas is unavailable.
* `setupShadows()` — one shadow-casting torch (1024 or 512 map), `PCFSoft`,
  tuned frustum; walls and props receive shadows.
* `makeFlicker()` — the four basement lamps breathe and rarely brown out.
* `createGrade()` — CSS vignette + animated grain over the canvas (cheaper
  than a post-processing pass on iOS).

Kill switch: `?visuals=0` in the URL or `localStorage['deni-quality']='low'`
turns the grade and shadows off. Low-end devices keep the old look.

## How this is checked

`.github/workflows/game-verify.yml` runs on `windows-latest` with real Chrome:

1. `tools/ci/browser-check.mjs` — lobby → play, fails on any console error.
2. `tools/ci/basement-shot.mjs` — enters the basement through the `?debug=1`
   hook (headless Chrome does not deliver keyboard focus), screenshots it with
   and without the visual pass, logs `window.__deniDebug()` state.
3. `tools/ci/image-stats.mjs` — mean luminance / contrast / black share for
   every screenshot; a regression back to a black screen shows up as a number.
4. `tools/ci/exposure-sweep.mjs` — renders `public/rtest.html` at several
   exposure/boost combos and reports the framebuffer luminance.

The probe page `rtest.html` is a dev tool; exclude it from the shipped PWA.
