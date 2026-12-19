# Product Requirements Document (PRD): GestureCraft 3D

| Field | Value |
| :--- | :--- |
| Product | GestureCraft 3D |
| Version | 1.0 (MVP Demo Build) |
| Release Target | `#DeployWithEmbarko` Interactive Web Demo |
| Runtime | 100% Client-Side Browser Application (Zero External APIs) |
| Document Owner | Lead Software Architect & Technical Game Designer |

## 1. Product Vision

GestureCraft 3D is a full-screen, browser-native 3D rail shooter controlled by real-time hand gestures via a standard webcam, with seamless mouse and keyboard fallback so every visitor can play immediately even without a camera. It turns a single static deployment into a high-impact arcade cockpit experience: glowing grid tunnels, towering city megastructures, reactive plasma cannons, procedural synth audio, and instant visual theme switching.

The core design promise is zero friction and zero backend dependency. Nothing is uploaded, no API keys are required, no external audio or inference services are called, and the player enters an animated 3D world on frame one.

## 2. Target Audience

1. **Hackathon & Demo Evaluators (`#DeployWithEmbarko`)**: Want an immediate, visually striking interactive showcase that loads fast, runs smoothly on standard laptops, and demonstrates technical depth without setup steps.
2. **Casual Arcade & Sci-Fi Web Players**: Expect responsive controls, punchy audio-visual feedback, escalating score multipliers, and clear cockpit affordances.
3. **Creative Technologists & WebGL Engineers**: Inspecting frame pacing, client-side computer vision integration, procedural rendering, and zero-API architecture.

## 3. Core User Flow

The application follows a deterministic three-phase flow:

1. **Gesture Calibration (`CALIBRATION`)**
   - The full-screen 3D canyon tunnel renders live behind a focused cockpit launch overlay so the environment is active immediately.
   - Player chooses between **Webcam Hand Tracking** (requests camera permission locally in-browser) or **Mouse / Keyboard Mode** (instant fallback, zero permission required).
   - In Webcam Mode, the player completes a brief guided pose lock-in: Index Pointing aims the reticle, Pinch verifies firing, Open Palm verifies EMP Shield, and Closed Fist (0.8 s hold with circular progress ring) locks calibration and launches the sortie.
   - In Mouse / Keyboard Mode, players can launch immediately with a single click or `Enter` / `Space`.

2. **3D Rail Shooter (`PLAYING`)**
   - The camera glides forward down an infinite repeating neon canyon / space tunnel populated with flanking futuristic pillars, ambient particle dust, and oncoming drone targets, energy gates, and asteroid/mine hazards.
   - Players aim the twin plasma cannons using the glowing cyan/magenta targeting reticle, fire twin bolts at hostile targets to build score and combo multiplier, and deploy the EMP Shield to absorb incoming hazard bursts or pulses.
   - Player can pause/resume (`P` or `Escape` or top-bar button), mute/unmute procedural audio, toggle input mode, or switch visual themes live at any time without losing run state.
   - A standard mission sortie completes when the Mission Distance progress reaches 100% (victory) or Shield/Hull integrity drops to 0 (defeat).

3. **Mission Complete / Game Over (`GAME_OVER`)**
   - Displays outcome (**MISSION COMPLETE** or **HULL BREACHED**), final score, peak combo multiplier, targets destroyed, accuracy percentage, and time survived.
   - Personal best score persists locally in `localStorage`.
   - One-action **Next Level** / **Replay** restarts immediately (or Closed Fist 0.8 s hold in gesture mode), plus **Switch Game** returns to the Arcade Hub.

## 4. Theme Presets

Switchable live via the top bar buttons at any time in every game state:

| Preset ID | Label | Primary Accent | Secondary Accent | Environment Identity |
| :--- | :--- | :--- | :--- | :--- |
| `cyberpunk` | Cyberpunk Neon | Cyan (`#00f0ff`) | Magenta (`#ff2a9d`) | Deep indigo-black haze, wet neon street grid, megacity monolith pillars with lit window strips |
| `synthwave` | Retro Synthwave | Sunset Amber/Gold (`#ff9e2c`) | Hot Pink (`#ff2e88`) | Violet twilight fog, outrun perspective horizon sun, stepped grid trench, chrome-dark obelisks |
| `cosmic` | Cosmic Space | Ice Blue (`#57c7ff`) | Electric Violet (`#a86bff`) | Deep starfield void, orbital ring ribs, asteroid pylon beacons, cool plasma nebula dust |

## 5. Functional Requirements

- **FR-01 Full-Screen 3D Environment**: Infinite procedural tunnel/canyon with glowing grid floor and side rails, instanced futuristic city pillars, floating particle dust, dynamic horizon marker/sun/nebula per theme, and smooth forward motion with subtle banking on aim strafe.
- **FR-02 Cockpit HUD Overlay**: Bottom-anchored sleek cockpit frame displaying twin articulated plasma cannon mounts (with recoil animation and muzzle flash), energy/weapon charge bar, shield integrity bar, score, combo multiplier, mission progress bar, active gesture/input badge, and a glowing cyan/magenta targeting reticle locked to aim coordinates.
- **FR-03 Combat & Rail Shooter Loop**: Spawning wave controller with varied target archetypes (Scout Drone, Heavy Interceptor, Energy Mine/Gate), hit detection via ray-sphere intersection from the aim reticle to world targets, twin laser bolt VFX, explosion particle bursts, screen-shake impulse (suppressed under `prefers-reduced-motion`), and EMP Shield shockwave pulse.
- **FR-04 Zero-API Constraint**: Zero calls to external AI inference APIs, REST backends, WebSockets, or external audio asset CDNs. Hand tracking runs 100% locally in-browser with fallback when webcam/local model is unavailable. All audio is synthesized procedurally via the Web Audio API.
- **FR-05 Input Resilience**: Seamless switching between Hand Gesture input (Webcam + optional MediaPipe Hands local pipeline) and Mouse/Keyboard fallback (`Mouse Move` aim, `Left Click`/`Space` fire, `Right Click`/`Shift`/`E` EMP shield, `Enter` launch/redeploy, `P`/`Escape` pause).
- **FR-06 Theme Switching**: Top bar buttons toggle **Cyberpunk Neon**, **Retro Synthwave**, and **Cosmic Space** instantaneously across Three.js materials, lighting, fog, particles, sky dome, cockpit CSS custom properties, and reticle colors.
- **FR-07 Procedural Audio Engine**: Web Audio API synthesizer generating laser pew, explosion boom, EMP shield hum/pulse, lock-in chime, hit marker tick, damage thud, and subtle toggleable ambient engine/bass pulse.

## 6. Out of Scope (v1.0)

- Backend leaderboards, user accounts, or multiplayer networking.
- External LLM / generative AI calls or cloud computer vision endpoints.
- Pre-recorded MP3/WAV/OGG audio files or external texture packs.
- Mobile gyroscopic steering (touch drag aiming is supported as a graceful fallback on narrow viewports).

## 7. `#DeployWithEmbarko` Demo Success Metrics (Targets)

| Metric | Target | Measurement Method |
| :--- | :--- | :--- |
| Frame Rate | >= 60 FPS steady on desktop GPU, >= 45 FPS on integrated laptop GPU | Live frame-time delta sampler / DevTools Performance panel |
| Time to Interactive | <= 1.5 s on warm cache; immediate animated canvas on first paint | Browser load & paint metrics |
| External API Calls | 0 AI/audio/backend network requests | DevTools Network tab inspection |
| Bundle Efficiency | Modular Vite production build with Three.js chunk split, clean zero-error console | `npm run build` output |
| Input Coverage | 100% playable end-to-end with Mouse/Keyboard without camera, plus live Webcam Gesture pipeline | Manual verification pass across all states and themes |
| Accessibility | WCAG AA contrast on HUD copy, full keyboard operability, `prefers-reduced-motion` compliance, visible pause & mute controls | Keyboard walkthrough & CSS inspection |
