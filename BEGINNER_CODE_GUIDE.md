# Beginner's Code Guide to GestureCraft 3D

Welcome! This guide is written in **simple, plain English** so a 1st-year engineering student can read it and understand how the entire game works—no scary jargon required.

---

## 1. How the Whole Game Connects (Big Picture)

Think of **GestureCraft 3D** like a robot with a brain, eyes, ears, muscles, and a dashboard:

```text
  [Webcam Video] ---> GesturePipeline.ts (Eyes)
                            |  (21 hand points + EMA smoothing)
                            v
                      classifier.ts (7 gestures, NO thumbs-up)
                            |
  [Microphone] -----> VoiceCommandEngine.ts (Ears) ----+
                                                       |
  [Mouse / Keys] ---> inputArbiter.ts (Backup) --------+
                                                       v
                  +----------------------------------------+
                  |        ThreeSceneEngine.ts (Brain)     |
                  |  - Runs 60 times per second (loop)     |
                  |  - Moves enemies, bullets, cars        |
                  |  - Checks hits, score, HP, levels      |
                  +----+--------------+---------------+----+
                       |              |               |
         +-------------+              |               +----------------+
         v                            v                                v
  JoltPhysicsEngine.ts       Three.js + PostFX               AudioSynthManager.ts
  (Real WASM physics:        (3D cliffs, shaders,            (Live sound effects:
   debris, bounce, tilt)      bloom, rigs, A* AI)             lasers, booms, slow-mo)
         \                            |                                /
          +---------------------------+-------------------------------+
                                      v
                         React UI (App.tsx & components/)
                (TopBar, Armory, HandPreview PiP, HP/Score HUD)
```

**Why is this split so important?**
React is great at drawing clean UI buttons and HUD bars, while **Three.js + Jolt** run fast math **60 times every second** inside `requestAnimationFrame`. By keeping heavy 3D/physics loops *outside* React components and only sending small HUD snapshots (`HudSnapshot`) to React ~16 times per second, the game stays silky smooth!

---

## 2. What Every Folder & File Does

### Root Files
- `index.html`: The starting webpage. Also sets a strict **Content Security Policy (CSP)** so the browser only runs safe local code, WASM physics, and MediaPipe Hands.
- `package.json`: Lists installed libraries (`react`, `three`, `jolt-physics`, `@mediapipe/hands`, `tailwindcss`) and terminal commands (`dev`, `build`, `preview`).
- `vite.config.ts`: Tells **Vite** how to bundle TypeScript, React, Tailwind CSS, and Three.js into a fast `dist/` folder for deployment.

### `src/` Core
- `src/main.tsx`: Starts React and mounts `<App />` inside `#root`.
- `src/App.tsx`: The **switchboard** connecting the 3D engine, webcam tracker, voice engine, audio synth, and all UI screens (`Hub`, `Armory`, `Calibration`, `Playing`, `Paused`, `Game Over`).
- `src/index.css`: Dark-mode glassmorphism (`backdrop-filter: blur`), soft neumorphic buttons (`.neu-btn`), glowing CTAs (`.neu-cta`), and HUD borders.
- `src/types/game.ts`: TypeScript "rulebook" describing the exact shape of data objects (weapons, gestures, HUD stats, themes, rewards).
- `src/themes/presets.ts`: Color themes for **Cyberpunk Neon**, **Retro Synthwave**, and **Cosmic Space**.

### `src/gesture/` (The Camera Hand-Tracking System)
- `ema.ts`: **Smoothing filter.** Human hands shake slightly in mid-air; Exponential Moving Average (EMA) calms tiny jitters while staying snappy for fast moves.
- `classifier.ts`: **The Gesture Judge.** Looks at 21 landmark dots on your hand and decides which of the **7 gestures** you are showing (`Fist`, `Index`, `Pinch`, `Open Palm`, `Victory`, `Three Fingers`, `Four Fingers`). Uses **hysteresis** (requires 2–4 matching frames in a row) so gestures don't flicker on/off!
- `GesturePipeline.ts`: Turns on your webcam, loads MediaPipe Hands locally in the browser, draws the glowing hand skeleton on the PiP preview canvas, and switches to a simple motion-tracker fallback if you are offline.

### `src/voice/`
- `VoiceCommandEngine.ts`: Uses the browser's built-in **Web Speech API** so saying `"Fire"`, `"Shield"`, `"Medkit"`, `"Slow Mo"`, `"Sniper"`, or `"Launch"` triggers the matching game action with zero paid cloud APIs.

### `src/physics/`
- `JoltPhysicsEngine.ts`: Wraps **real Jolt Physics compiled to WebAssembly (WASM)**. It creates a static floor + side walls, launches shattering neon debris chunks when you blast crates/enemies, computes radial EMP explosions, makes dropped medkits bounce, and simulates spring-damper suspension tilt for the Cyber-Bike and Hyper-Car.

### `src/audio/`
- `AudioSynthManager.ts`: Synthesizes **all sound effects in code** (no `.mp3` downloads needed!) using oscillators and noise buffers inside the browser's Web Audio API.

### `src/game/` (The 3D World & Game Rules)
- `noise.ts`: Fast **Simplex + FBM + Ridged noise** generator. Creates random-looking yet repeatable cliff heights.
- `proceduralTerrain.ts`: Uses `noise.ts` to sculpt voxel-terraced **canyon cliff walls** live in `BufferGeometry` with vertex colors.
- `postProcessing.ts`: Adds movie-style post-processing: **Unreal Bloom** (neon glow), chromatic aberration on recoil, hit-flash, Bullet Time purple-cyan tint, Thermal Vision infrared mode, and ACES Filmic tone mapping.
- `shaders.ts`: Custom GLSL code running on your GPU for the sky dome, retro sun, and **wet reflective neon road** with animated rain ripples.
- `textures.ts`: Draws textures on invisible HTML5 `<canvas>` elements at startup (brushed gun metal for the Armory, glowing tower windows, hazard crates, holographic sector signs).
- `pathfinding.ts`: Lightweight **A* Grid Pathfinder** so Stealth guards route around cover barriers instead of clipping straight through walls.
- `skeletalRig.ts`: Builds articulated humanoid robots (`hips`, `spine`, `head`, `arms`, `legs`) and animates them smoothly (`walk`, `sprint`, `stagger`, `collapse`).
- `weapons.ts`: Data table for all 6 guns (damage, recoil, fire rate, range, pellet count, knockback impulse) + 3D model builder for the Armory.
- `levelScaling.ts`: Defines the 3 game modes, 9 map zones, level tiers (`Level 1` up to `Level 100000`), and difficulty math.
- `inputArbiter.ts`: Combines keyboard (`WASD`/Arrows, `Space`, `Shift`, `T`, `V`, `H`, `R`) + mouse + touch inputs into one clean state object.
- `progressStore.ts`: Saves your XP, coins, and unlocked rewards inside browser `localStorage`.
- `ThreeSceneEngine.ts`: The heart of the game—runs the 60 FPS loop, connects every module above, spawns waves, checks collisions, and updates the HUD.

### `src/components/` (What You See on Screen)
- `TopBar.tsx`: Brand logo, 3 theme pills, page tabs (`Command Hub`, `Armory`, `Calibration`, `Missions`), green `60 FPS // JOLT PHYSICS` badge, and Cam/Mic/SFX/Pause toggles.
- `HubOverlay.tsx`: Home screen with 3D-tilting game mode cards and level tier buttons.
- `ArmoryPage.tsx`: Rotating brushed-metal 3D gun showcase with glowing cyan holographic rings, 6-gun selector strip, stat bars, map previews, and level selector.
- `CalibrationOverlay.tsx`: 4-step guided hand check (`Aim → Fire → Shield → Fist Launch`).
- `HandPreview.tsx`: Bottom-right PiP webcam feed showing your live hand skeleton **inside a circular cyan progress ring** for Fist-to-Launch.
- `CockpitHUD.tsx`: Bottom health, EMP shield/cloak, energy, score/combo, medkit button, and twin plasma cannons.
- `ArenaWidgets.tsx`: Mode-specific widgets (6-weapon quick strip in Canyon, curved speedometer in Outrun, circular radar in Shadow Strike).
- `ObjectiveTracker.tsx`, `CanyonEffectsOverlay.tsx`, `SniperScopeOverlay.tsx`, `FistProgressRing.tsx`, `GameOverOverlay.tsx`, `ConsentBanner.tsx`, `LegalModal.tsx`, `ErrorBoundary.tsx`, `NotFoundPage.tsx`: Supporting overlays, popups, legal dialogs, and safety screens.

---

## 3. Libraries Used & Why

| Library | Why We Used It | Desktop Engine Equivalent |
| :--- | :--- | :--- |
| **`three`** | Industry-standard WebGL2 3D engine with shaders, post-processing & instancing. | The-Forge / Godot / Terrain3D / Effekseer |
| **`jolt-physics` (WASM)** | Real AAA C++ physics engine compiled to run natively at high speed in browsers. | Jolt Physics (Native) |
| **`@mediapipe/hands`** | Fast, free, local 21-point hand landmark tracking directly in the browser. | OpenCV / Depth Camera SDK |
| **`react` + `react-dom`** | Clean component-based HUD overlays and state management. | Dear ImGui / UMG / Godot Control UI |
| **`tailwindcss`** | Fast utility-first styling for responsive glassmorphism & neumorphic panels. | CSS Design System |
| **Vite + TypeScript** | Instant hot-reload dev server, strict type safety & tiny optimized production build. | CMake / Build Pipeline |

For the full technical 1-to-1 engine table, read [docs/ENGINE_STACK_MAPPING.md](./docs/ENGINE_STACK_MAPPING.md).

---

## 4. Short "How to Customize" Recipes

### A. Change a Gun's Damage or Fire Rate
Open [`src/game/weapons.ts`](./src/game/weapons.ts), find the gun you want (e.g. `'deagle'`), and tweak its numbers:
```ts
cooldownSec: 0.12,    // Lower = shoots faster!
damagePoints: 3.0,    // Higher = kills zombies in fewer hits!
knockbackImpulse: 40, // Higher = sends Jolt debris flying farther!
stats: { damage: 85, recoil: 50, fireRate: 70, range: 72 }, // Updates Armory bars
```

### B. Add a New Starting Level Tier (e.g. Level 250)
1. In [`src/types/game.ts`](./src/types/game.ts), add `250` to `LevelTierId`:
   ```ts
   export type LevelTierId = 1 | 5 | 10 | 25 | 50 | 250 | 1000 | 100000;
   ```
2. In [`src/game/levelScaling.ts`](./src/game/levelScaling.ts), add an entry to `LEVEL_TIERS` and `getNextLevelTier()`:
   ```ts
   { id: 250, label: 'Level 250', rank: 'Elite', tagline: 'Turbo wave intensity', badgeColor: '#38bdf8' },
   ```

### C. Tweak Gesture Sensitivity (e.g. Easier Pinch or Smoother Aim)
- **Pinch distance** in [`src/gesture/classifier.ts`](./src/gesture/classifier.ts):
  ```ts
  const pinchEngage = !blockPinch && pinchRatio < 0.38; // Raise 0.34 → 0.38 for easier pinch firing
  ```
- **Aim smoothing** in [`src/gesture/GesturePipeline.ts`](./src/gesture/GesturePipeline.ts):
  ```ts
  const smooth = updateEma2D(this.ema, cls.aimX, cls.aimY, 0.24, 0.58, 0.0025);
  // Lower 0.24 = steadier aim; Higher 0.24 = faster reaction
  ```

### D. Customize Bullet Time Speed
Open [`src/game/ThreeSceneEngine.ts`](./src/game/ThreeSceneEngine.ts) inside `loop()` and change `0.38`:
```ts
const timeScale = this.slowMoActive ? 0.25 : 1.0; // Even slower Matrix-style time!
```

Happy building & deploying on Embarko!
