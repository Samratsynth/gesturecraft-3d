# System & Folder Architecture: GestureCraft 3D

## 1. High-Level System Architecture

GestureCraft 3D separates **real-time simulation** (Three.js + fixed-bound delta loop), **sensor input** (webcam/hand-tracking pipeline + mouse/keyboard fallback), **procedural audio** (Web Audio API synth), and **declarative UI** (React HUD overlay) behind strict TypeScript interfaces.

```text
+-------------------------------------------------------------------+
|                          React UI Layer                           |
|  TopBar (Theme / Input / Audio / Pause)                           |
|  CalibrationOverlay   |   CockpitHUD   |   MissionSummaryOverlay  |
|  TargetingReticle (direct ref transform)                          |
+----------------------+-----------------------+--------------------+
                       | throttled snapshots   ^ commands (start,
                       | (~15Hz + discrete)    | pause, theme, fire)
                       v                       |
+-------------------------------------------------------------------+
|                      GameController / Orchestrator                |
|  State Machine: CALIBRATION -> PLAYING -> GAME_OVER (+ PAUSED)    |
|  Input Arbiter: active mode ('gesture' | 'mouse'), EMA smoothing  |
+----------+---------------------+---------------------+------------+
           |                     |                     |
           v                     v                     v
+--------------------+  +------------------+  +---------------------+
|  ThreeSceneEngine  |  |  GesturePipeline |  |  AudioSynthManager  |
|  (src/game/)       |  |  (src/gesture/)  |  |  (src/audio/)       |
|  - Grid Shader     |  |  - MediaPipe     |  |  - Laser Pew        |
|  - Instanced City  |  |    Landmark API  |  |  - Explosion Boom   |
|  - Starfield Dust  |  |  - Local Fallback|  |  - EMP Shield Hum   |
|  - Tunnel Rings    |  |  - EMA Filter    |  |  - Lock-In Chime    |
|  - Enemies / Bolts |  |  - Hysteresis    |  |  - Damage / Victory |
|  - Particles Pool  |  |    Classifier    |  |  - Ambient Pulse    |
+--------------------+  +------------------+  +---------------------+
```

## 2. Directory & File Breakdown

```text
embarko/
├── docs/
│   ├── PRD.md                   # Product vision, flow, presets, metrics
│   ├── TRD.md                   # Stack, zero-API, 60 FPS budget, compatibility
│   ├── ARCHITECTURE.md          # Module boundaries, state machine, data flow
│   └── GESTURE_SPEC.md          # Landmark mapping, EMA, hysteresis, fallbacks
├── public/                      # Static assets (optional local mediapipe models)
├── src/
│   ├── main.tsx                 # Vite entry point
│   ├── index.css                # Tailwind v4 + theme CSS variables + focus/motion rules
│   ├── App.tsx                  # Root layout orchestrating engine, overlays & state
│   ├── types/
│   │   └── game.ts              # Shared types: GameState, ThemeId, GestureType, HUDState
│   ├── themes/
│   │   └── presets.ts           # Cyberpunk Neon, Retro Synthwave, Cosmic Space palettes
│   ├── audio/
│   │   └── AudioSynthManager.ts # Web Audio API procedural sound engine
│   ├── gesture/
│   │   ├── ema.ts               # Scalar & 2D Exponential Moving Average smoothers
│   │   ├── classifier.ts        # Rule-based landmark -> gesture classifier w/ hysteresis
│   │   └── GesturePipeline.ts   # Webcam lifecycle, optional MediaPipe hook, preview canvas
│   ├── game/
│   │   ├── shaders.ts           # Custom GLSL neon grid tunnel & horizon sun shaders
│   │   ├── ThreeSceneEngine.ts  # Full 3D rail shooter world, pools, combat, theme swap
│   │   └── inputArbiter.ts      # Normalizes mouse, keyboard, touch, & gesture frames
│   └── components/
│       ├── TopBar.tsx           # Brand mark, theme preset switcher, input/audio/pause controls
│       ├── Reticle.tsx          # Glowing cyan/magenta targeting reticle (ref-driven 60 FPS)
│       ├── CockpitHUD.tsx       # Bottom cockpit with twin plasma cannons, bars, telemetry
│       ├── CalibrationOverlay.tsx # Guided gesture calibration & instant launch controls
│       ├── GameOverOverlay.tsx  # Mission complete / hull breach debrief + best score
│       └── HandPreview.tsx      # Compact webcam skeleton pip when gesture mode is active
├── index.html
├── package.json
├── tsconfig.json
└── vite.config.ts
```

## 3. State Machine

```text
                 [Enter / Launch / Fist 0.8s Hold]
  +---------------+------------------------------>+-------------+
  |  CALIBRATION  |                               |   PLAYING   |
  +---------------+                               +------+------+
         ^                                         |  ^  |
         |                               [P / Esc] |  |  | [Hull <= 0 OR
         |                                         v  |  |  Distance >= 100%]
         |                                     +------+--+
         |                                     |  PAUSED |
         |                                     +---------+
         |                                               |
         | [Recalibrate]                                 v
         +----------------------------------------+--------------+
                                                  |  GAME_OVER   |
                                                  +------+-------+
                                                         |
                                       [Redeploy / Fist 0.8s / Enter]
                                                         +------------> PLAYING
```

- **State Transitions**: All transitions flow through a single method inside `App.tsx` / `ThreeSceneEngine.ts` so audio cues, camera modes, enemy spawns, and HUD overlays stay synchronized.
- **Background Tunnel Continuity**: Even in `CALIBRATION`, `PAUSED` (frozen forward scroll), and `GAME_OVER`, the 3D scene remains visible as the full-screen canvas backdrop so there are never jarring blank screens.

## 4. Module Responsibilities

### 4.1 `src/game/ThreeSceneEngine.ts`
- Owns `THREE.WebGLRenderer`, `THREE.Scene`, `THREE.PerspectiveCamera`, and the `requestAnimationFrame` loop.
- Constructs the glowing neon canyon/space tunnel:
  - Custom GLSL infinite scrolling perspective grid floor (`ShaderMaterial`) with anti-aliased grid lines, horizon fade, and center runway boost.
  - Flanking instanced city monolith pillars (`InstancedMesh`) with procedural lit window bands via emissive canvas texture generated once in memory (zero network fetch).
  - Repeating neon portal arches / orbital rings framing depth and reinforcing forward speed.
  - Theme-specific distant landmark (horizon skyline glow for Cyberpunk, banded retro sun for Synthwave, luminous planet/nebula halo for Cosmic Space).
  - `THREE.Points` floating dust/starfield rushing past the cockpit.
- Simulation & Combat:
  - Fixed-clamped `dt = Math.min(rawDt, 0.05)` to prevent tunneling after tab switches.
  - Wave spawner generating `scout`, `interceptor`, and `hazard` (energy mine) targets with telegraph rings.
  - Aim ray projection from normalized screen coordinates `(-1..1, -1..1)` into world space for accurate hit detection.
  - Twin alternating plasma bolts converging on the aimed 3D point.
  - EMP Shield activation renders a translucent energy dome flash (soft pulse, no >3Hz strobe) and destroys/deflects nearby incoming projectiles and mines within blast radius.
  - Explosion particle pool (`Points` or instanced shards) recycled in place.

### 4.2 `src/gesture/GesturePipeline.ts`
- Manages local `MediaStream` via `getUserMedia({ video: { width: 320, height: 240, facingMode: 'user' } })`.
- Attempts to connect a local MediaPipe `HandLandmarker` if installed/available; otherwise provides a clean optical/simulation status and never crashes.
- Passes raw 21-point landmarks through `classifyGesture()` in `src/gesture/classifier.ts` with hold-frame hysteresis.
- Smooths index-finger tip `(x, y)` through a 2D EMA filter (`src/gesture/ema.ts`) before forwarding normalized aim coordinates to `ThreeSceneEngine`.
- Draws a sleek wireframe preview onto a small `<canvas>` inside `HandPreview.tsx`.

### 4.3 `src/audio/AudioSynthManager.ts`
- Pure Web Audio API synthesis with lazy unlock, master volume/mute, and compressor.
- Methods: `playLaser(side)`, `playExplosion(scale)`, `playHit()`, `playShieldActivate()`, `setShieldHum(active)`, `playLockIn()`, `playDamage()`, `playVictory()`, `playGameOver()`, `playThemeSwitch()`, `updateAmbient(playing, speedFactor)`.

### 4.4 `src/components/*`
- **Direct 60 FPS Reticle**: `Reticle.tsx` receives a DOM ref updated directly via `transform: translate3d(...)` from the engine's animation callback, keeping React out of the hot 60 FPS loop.
- **CockpitHUD.tsx**: Renders sleek SVG twin plasma cannons with recoil offsets triggered by CSS transforms when firing, shield/energy gauges, score/multiplier, distance progress bar, and mission status.
- **Theme Propagation**: Selecting a theme calls both `engine.setTheme(id)` and sets `data-theme={id}` on the root container so CSS custom properties (`--accent-primary`, `--accent-secondary`, `--hud-surface`, `--hud-border`) stay in exact sync with Three.js colors.

## 5. Data Flow for a Single Frame

1. `requestAnimationFrame` triggers `ThreeSceneEngine.tick(now)`.
2. Engine reads latest aim `(nx, ny)`, `firing`, and `shieldPressed` from the input arbiter (smoothed gesture frame if active, otherwise pointer/keyboard).
3. Engine advances forward tunnel offset, recycles pillars/rings behind camera, updates dust points, moves projectiles, checks ray/sphere collisions, updates enemy waves and explosions, and eases cockpit camera roll/pitch + reduced-motion-safe shake.
4. Direct callback updates Reticle DOM transform and cannon recoil state.
5. Renderer draws the frame in <= 40 WebGL draw calls.
6. Throttled HUD callback (~15 Hz or on score/state/shield change) emits a lightweight immutable `HudSnapshot` to React.
