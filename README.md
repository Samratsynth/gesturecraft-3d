# GestureCraft 3D

A browser-native, zero-install **3-game webcam hand-gesture 3D arcade** built with **Three.js (WebGL2)**, **real Jolt Physics (WASM)**, **MediaPipe Hands**, **React 19**, **Tailwind CSS v4**, and **procedural Web Audio API synthesis**.

> **100% Local Privacy:** Webcam frames are processed entirely inside your browser via MediaPipe Hands with **zero server uploads**. Full mouse, keyboard, touch, and **Web Speech API voice command** fallbacks are built in.

---

## Features

- **3 Playable 3D Arcade Modes**
  1. **Canyon Strike AAA** — Fight articulated Cyber-Zombies, rogue drones, and destructible neon crates using 6 weapons with real Jolt knockback impulses and headshot multipliers.
  2. **Cyber Drift Outrun** — High-speed neon highway racer with real spring-damper suspension physics. Starts on a **Cyber-Bike** and upgrades to the **Neon Hyper-Car** at Level 5+.
  3. **Shadow Strike (Stealth)** — Tactical radar, A* cover-aware patrolling guards casting red vision cones, Shadow Cloak, Distraction Shuriken, Thermal Vision, and silent dash-assassinations.
- **Max-Power Web Engine Stack (Locked 60 FPS)**
  - Real **`jolt-physics` WASM** rigid-body debris, explosions, bounce drops & suspension tilt
  - Multi-pass **WebGL2 `EffectComposer`**: Unreal Bloom, chromatic aberration, hit-flash, Bullet Time tint, Thermal Vision infrared shader & ACES Filmic tone mapping
  - **Procedural Voxel/Heightmap Canyon** built live with Simplex/FBM noise & vertex colors
  - **Real-time Procedural PBR Textures** (brushed gun metal, wet asphalt bump, crates, holographic signs)
  - **Hierarchical Skeletal Rigging** (`walk`, `sprint`, recoil `stagger`, `collapse`) + **A* NavGrid Pathfinding**
  - See full mapping in [docs/ENGINE_STACK_MAPPING.md](./docs/ENGINE_STACK_MAPPING.md).
- **3 Instant Themes**: `Cyberpunk Neon`, `Retro Synthwave`, and `Cosmic Space`.
- **6-Weapon 3D Armory**: `Desert Eagle`, `Rail-X Sniper`, `Neon Shotgun`, `Cyber SMG`, `Plasma AR`, and `EMP Rail Launcher` (unlocks at Level 10+ or via mission rewards) on a rotating cyan holographic 3D showcase stage.
- **Zero-Asset Procedural Audio**: Every gun, explosion, EMP shield hum, heal chime, Bullet Time drop, and shuriken throw is synthesized live with the Web Audio API.

---

## The 7-Gesture Engine (EMA-Filtered, No Thumbs-Up Anywhere)

| # | Hand Gesture | Canyon Strike AAA | Cyber Drift Outrun | Shadow Strike (Stealth) | Menu / Calibration | Key Fallback |
| :-: | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | **Fist ✊** (0.8s hold) | Quick Reload (`100%` energy) | Quick Recharge | Quick Reset | Launch / Confirm / Replay | `R` / `Enter` |
| 2 | **Index Pointing ☝️** | Aim reticle | Steer left/right | Move between cover | Move cursor | `Mouse` / `WASD` |
| 3 | **Pinch 🤏** | Fire active weapon | Nitro Boost | Dash-Assassinate | Test Fire | `Click` / `Space` |
| 4 | **Open Palm ✋** | EMP Shield + Pulse | Brake + Shield | Shadow Cloak (invisible) | Swipe Left/Right to switch modes | `Shift` / `E` / `Right-Click` |
| 5 | **Two Fingers (Victory) ✌️** | Switch Weapon (`1–6`) | Drift Cut burst | Distraction Shuriken lure | — | `V` / `Q` / `1–6` |
| 6 | **Three Fingers 🤟** | Use Medkit (`+35 HP`) | Repair Kit (`+35 HP`) | Use Medkit (`+35 HP`) | — | `H` |
| 7 | **Four Fingers 🖖** | Tactical Slow-Mo (`0.38×`) | Tactical Slow-Mo (`0.38×`) | Thermal Vision (IR) | — | `T` / `F` |

### Voice Command Fallback (Local Web Speech API)
Click **Mic** in the top bar and say: `"Start"`, `"Launch"`, `"Armory"`, `"Left"`, `"Right"`, `"Fire"`, `"Shield"`, `"Medkit"` / `"Repair"`, `"Slow Mo"`, `"Thermal"`, `"Shuriken"`, `"Drift"`, `"Reload"`, `"Switch"`, `"Sniper"`, `"Deagle"`, `"Shotgun"`, `"SMG"`, `"Rifle"`, `"EMP Launcher"`, or `"Replay"`.

---

## Run Locally

```bash
# 1. Install dependencies
npm install

# 2. Start the development server
npm run dev

# 3. Type-check and create the production build
npm run build

# 4. Preview the production build locally
npm run preview
```

---

## Deploy on Embarko

1. Run `npm run build` locally to confirm zero TypeScript or Vite errors.
2. Push your repository to GitHub (or upload the project folder to Embarko).
3. Configure the Embarko static/Vite project settings:
   - **Install command:** `npm install`
   - **Build command:** `npm run build`
   - **Output directory:** `dist`
4. Make sure your site is served over **HTTPS** so browsers allow webcam (`getUserMedia`) and microphone (Web Speech API) permissions.

---

## Project Folder Tree

```text
embarko/
├── index.html                        # Entry HTML + strict Content-Security-Policy (WASM + local cam)
├── package.json                      # Dependencies & scripts (dev, build, preview, typecheck)
├── vite.config.ts                    # Vite + React + Tailwind v4 bundler config
├── README.md                         # Project overview & setup guide (this file)
├── BEGINNER_CODE_GUIDE.md            # Easy plain-English walkthrough for students
├── docs/
│   └── ENGINE_STACK_MAPPING.md       # 1-to-1 native engine → web/WASM/GPU mapping
├── public/
│   └── assets/maps/                  # Lightweight SVG map preview thumbnails (9 zones)
└── src/
    ├── main.tsx                      # React entry point
    ├── App.tsx                       # App shell connecting React HUD, 3D Engine, Cam & Voice
    ├── index.css                     # Dark-mode glassmorphism, neumorphism & FX styles
    ├── types/game.ts                 # Shared TypeScript interfaces & types
    ├── themes/presets.ts             # Cyberpunk Neon, Retro Synthwave & Cosmic Space palettes
    ├── audio/AudioSynthManager.ts    # Procedural Web Audio API synthesizer
    ├── physics/JoltPhysicsEngine.ts  # Real Jolt Physics WASM + vehicle suspension solver
    ├── gesture/
    │   ├── ema.ts                    # Smooth 2D exponential moving average filter
    │   ├── classifier.ts             # 7-gesture detector (zero thumbs-up) + hysteresis
    │   └── GesturePipeline.ts        # MediaPipe Hands loader + skeleton overlay + offline fallback
    ├── voice/VoiceCommandEngine.ts   # Local Web Speech API voice commands
    ├── game/
    │   ├── noise.ts                  # FastNoise2D (Simplex / FBM / Ridged noise)
    │   ├── proceduralTerrain.ts      # Live voxel-terraced heightmap canyon walls
    │   ├── postProcessing.ts         # EffectComposer + Bloom + FX shaders + ACES Filmic
    │   ├── shaders.ts                # Custom GLSL sky, sun & reflective wet-road shaders
    │   ├── textures.ts               # Offscreen Canvas PBR texture generator
    │   ├── pathfinding.ts            # A* NavGrid obstacle avoidance
    │   ├── skeletalRig.ts            # Procedural humanoid joint animations
    │   ├── weapons.ts                # 6 weapons stats, skins & 3D Armory geometry builder
    │   ├── levelScaling.ts           # Modes, 9 maps, level tiers (1 → 100,000) & difficulty curve
    │   ├── inputArbiter.ts           # Keyboard / mouse / touch input combiner
    │   ├── progressStore.ts          # LocalStorage XP, coins & unlock persistence
    │   └── ThreeSceneEngine.ts       # Main 60 FPS game loop combining 3D, Physics, AI & Input
    └── components/
        ├── TopBar.tsx                # Logo, theme pills, page nav & green FPS//JOLT badge
        ├── HubOverlay.tsx            # Command Hub with 3D tilt mode cards & level tiers
        ├── ArmoryPage.tsx            # Holographic 3D weapon stage, 6-gun strip & stat bars
        ├── CalibrationOverlay.tsx    # 4-step interactive webcam gesture check
        ├── HandPreview.tsx           # Bottom-right circular PiP cam + cyan Fist progress ring
        ├── CockpitHUD.tsx            # Bottom HP / Shield / Energy / Medkit HUD + cannons
        ├── ArenaWidgets.tsx          # Weapon quick-strip, Outrun speedometer, Stealth radar
        ├── ObjectiveTracker.tsx      # Mission progress & map-transition banners
        ├── CanyonEffectsOverlay.tsx  # Lock-on boxes, floating damage/score popups, hit marker
        ├── SniperScopeOverlay.tsx    # Precision reticle overlay for Rail-X Sniper
        ├── FistProgressRing.tsx      # Reusable circular progress ring for Fist 0.8s hold
        ├── GameOverOverlay.tsx       # Victory/Defeat stats, stars, rewards & replay ring
        ├── ConsentBanner.tsx         # Local privacy cookie bar + policy links
        ├── LegalModal.tsx            # Privacy Policy, Terms of Use & Cookie Policy dialog
        ├── ErrorBoundary.tsx         # React crash safety boundary
        └── NotFoundPage.tsx          # Friendly 404 screen
```
