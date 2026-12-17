# Patrol – Last Flight: Remastered (2.0.0-alpha.1)

Experimental Three.js renderer replacing the custom WebGL terrain / projected aircraft renderer. The original HTML remains in `original.html`, byte-identical to the original repository's index.html (Git blob 4936f63731c3d1bcc54d5d7da9acdeb6ad0ddffc).

## Start locally
Requires Node.js 20.19+ or 22.12+ (Vite 8); current test host Node 26.3.
```sh
npm install
npm run dev
# open the URL printed by Vite
npm test
npm run build
npm run preview
```
Serve over HTTP(S); don't open dist/index.html directly as a file. The built site uses relative paths for subdirectory hosting. No production deployment is configured here.

## Controls
Mouse/touch steers; tap/click rolls; hold boosts; F/right click launches a missile; C flares; hold G fires cannon; Space cycles view. Touch buttons retain view, roll, boost, missile, cannon and flare controls.

## Architecture
- src/core/game.js: original flight / arcade combat simulation, input, HUD and procedural Web Audio soundtrack. Its simulation rules and tuning remain in place; only rendering and mobile pointer handling were changed.
- src/core/terrain.worker.js: original procedural repeating terrain generation off the main thread.
- src/rendering/world.js: Three.js terrain, PBR lighting, procedural water and sunset, instanced cloud billboards.
- src/rendering/aircraft.js: original procedural geometry converted to BufferGeometry, PBR, GLTFLoader + MeshoptDecoder, animated F-14 geometry, mounted missiles and afterburners.
- src/rendering/effects.js: bounded instanced particle and line pools for missiles, flares, tracers, smoke, explosions and contrails.
- src/rendering/renderer.js: WebGL2, camera, lighting, ACES tone mapping, effect composer / bloom.
- src/rendering/profiles.js: Low / High / Ultra; mobile defaults Low; adaptive rendering resolution independent from HUD.
- public/assets/models: original airframe GLBs; regenerate using `node scripts/make-models.mjs`.
- src/ui/styles.css: original HUD and menus plus safe areas and touch handling.

## Validation and limitations
Vite production compilation and Node tests pass. Tests exercise original simulation under a DOM and renderer test double, parse all three GLBs with the actual GLTFLoader, check F-14 sweep, terrain periodicity and profile settings. The actual Mac browser and iPhone GPU performance, shader compilation, audio output and visual appearance have not been verified: this execution environment blocked local HTTP binding and Chrome startup. The current GLBs are original procedural aircraft, not external high-poly Blender assets; F-14 uses the runtime geometry to preserve sweep. Meshopt decoder support is implemented but the small supplied GLBs are not compressed. Cloud billboards approximate volume; the cockpit is the original Canvas2D instrument overlay. Real-time physics remains the original arcade logic (no Rapier). Profiles are initial presets, not measured FPS guarantees.
