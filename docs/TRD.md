# Technical Requirements Document (TRD): GestureCraft 3D

| Field | Value |
| :--- | :--- |
| Product | GestureCraft 3D |
| Stack | Vite + React 19 + TypeScript + Three.js (WebGL2) + Tailwind CSS + Web Audio API + MediaPipe Hands (local/optional) |
| Deployment Model | Static SPA (100% Frontend, Zero Server Runtime) |

## 1. Technology Stack & Justification

| Layer | Technology | Rationale |
| :--- | :--- | :--- |
| Build & Dev | Vite + TypeScript (strict) | Sub-second HMR, tree-shaking, ES module chunking, static output suitable for Embarko deployment |
| UI Shell & HUD | React + Tailwind CSS (v4) | Declarative state binding for cockpit bars, top theme switcher, calibration/game-over overlays, and CSS variable theming |
| 3D Rendering | Three.js (WebGL2) | Hardware-accelerated perspective tunnel, custom grid `ShaderMaterial`, `InstancedMesh` city pillars, `BufferGeometry` particles, deterministic frame loop outside React reconciliation |
| Hand Tracking | MediaPipe Hands (`@mediapipe/tasks-vision` compatible local adapter) + Local Canvas Skin/Motion Tracker Fallback | Runs 100% client-side on `navigator.mediaDevices.getUserMedia`; degrades cleanly to optical/centroid or Mouse/Keyboard when WASM/webcam/offline assets are absent without blocking launch |
| Audio | Web Audio API (Procedural Synth) | Zero external audio downloads, instant zero-latency triggers, dynamic pitch/filter modulation tied to combo multiplier and shield state |

## 2. Zero External API & Offline-First Constraints

1. **No AI/ML Cloud APIs**: No HTTP calls to Gemini, OpenAI, Hugging Face, or third-party inference servers.
2. **No External Audio Files**: Every sound effect (`laser`, `explosion`, `shieldOn`, `shieldHum`, `lockIn`, `hit`, `damage`, `victory`, `gameOver`, `themeSwitch`) is generated in TypeScript via `OscillatorNode`, `BiquadFilterNode`, `GainNode`, and procedurally filled noise `AudioBuffer`s.
3. **No External Font/Texture/Icon Dependencies Required at Runtime**: Procedural geometry and inline SVG tactical reticles/icons guarantee crisp rendering even on isolated/offline demos.
4. **MediaPipe Hands Policy**: Webcam capture is purely local (`MediaStream` stays inside an offscreen/preview `<video>` element and is never transmitted). If a local MediaPipe WASM/model bundle is not bundled in `public/mediapipe/` or camera permission is denied, the app **must never crash or hang**. It reports the exact sensor status (`READY`, `CAMERA DENIED`, `FALLBACK ACTIVE`) and lets the player aim and fire smoothly with Mouse/Keyboard (plus optional local finger-pointer preview fallback when a camera stream is granted).

## 3. 60 FPS Performance Budget (16.67 ms / frame)

| Subsystem | Budget (ms) | Optimization Strategy |
| :--- | :--- | :--- |
| Three.js Scene Update & Pooling | <= 3.0 ms | Pre-allocated object pools for projectiles, enemies, explosions, and city pillars; zero per-frame mesh allocation or GC churn |
| WebGL Draw & Fragment Pass | <= 8.5 ms | `InstancedMesh` for pillars and tunnel ribs; custom analytic grid fragment shader (anti-aliased `fwidth`); capped `devicePixelRatio` at `Math.min(window.devicePixelRatio, 2)`; fog culling beyond far plane |
| Gesture Pipeline (when active) | <= 3.5 ms (30 Hz async) | Decoupled from 60 Hz render loop; downsampled capture canvas (`160x120` to `320x240`); EMA-smoothed coordinates consumed by renderer |
| React HUD Updates | <= 1.0 ms | Imperative `requestAnimationFrame` updates on the canvas and high-frequency reticle/cannon transforms via refs/CSS transforms; throttled HUD snapshot pushes (~15 Hz or on discrete score/state change) to React |
| Audio Synth Scheduling | <= 0.5 ms | Pooled/short-lived oscillator nodes scheduled on `AudioContext.currentTime`, automatic disconnection on `onended` |
| **Headroom** | **>= 0.17 ms+** | Ensures smooth pacing on mid-tier laptop GPUs |

### Rendering Optimization Rules

- **Pixel Ratio Clamp**: `renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))`
- **Draw Call Ceiling**: <= 40 draw calls during active combat (grid floor + ceiling/rails shader planes, 2-3 `InstancedMesh` batches for city pillars/windows/tunnel rings, 1 `Points` starfield/dust cloud, 1 `InstancedMesh` per enemy archetype or pooled low-poly groups, 1 laser batch, 1 explosion particle pool).
- **Visibility & Reduced Motion**: Pause simulation/audio when `document.visibilityState === 'hidden'` or when user activates Pause (`P`/`Escape`/button). Respect `window.matchMedia('(prefers-reduced-motion: reduce)')` by damping camera roll/shake and keeping transitions subtle while preventing rapid strobing (strictly < 3 flashes/sec).
- **Context Loss Recovery**: Attach `webglcontextlost` and `webglcontextrestored` handlers to gracefully notify the user and avoid unhandled exceptions.

## 4. Browser Compatibility Matrix

| Browser | Minimum Version | WebGL2 | Web Audio | getUserMedia | Support Level |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Chrome / Edge (Desktop) | 112+ | Yes | Yes | Yes | Primary (Full 60 FPS + Webcam) |
| Firefox (Desktop) | 115+ | Yes | Yes | Yes | Supported (Full 60 FPS + Webcam) |
| Safari (Desktop / iPadOS) | 16.4+ | Yes | Yes (gesture-unlocked) | Yes (HTTPS/localhost) | Supported (unlock `AudioContext` on first click/key) |
| Mobile Chrome / Safari | Latest 2 | Yes | Yes | Limited | Graceful touch-drag fallback & responsive HUD |

## 5. Audio Technical Specification

- Lazy `AudioContext` initialization unlocked on the first user gesture (`pointerdown` or `keydown`) to satisfy autoplay policies.
- Master `GainNode` with mute toggle and soft dynamics limiter (`DynamicsCompressorNode`) to prevent clipping during rapid laser bursts + explosions.
- Zero external assets: white noise buffer generated once at init (`AudioBuffer` length `sampleRate * 1.5`).

## 6. Fallback Controls & Error Handling

| Failure Condition | Required App Behavior |
| :--- | :--- |
| Camera permission denied / no camera hardware | Transition gracefully to `mouse` input mode with non-blocking status badge; keep full game playable |
| MediaPipe WASM/model unavailable offline | Use built-in local `HandTrackingService` fallback state and display clear indicator; never throw unhandled Promise rejections |
| WebGL2 unavailable | Display accessible fallback message describing GPU/WebGL requirement and offer retry |
| `AudioContext` suspended by browser | Resume automatically on next click/key event; audio icon reflects real state (`ON` / `MUTED`) |
| Window resized or rotated | Resize observer updates `camera.aspect`, projection matrix, and renderer viewport cleanly without distortion |

## 7. Security & Privacy

- No network transmission of video frames or tracking landmarks.
- Camera `MediaStream` tracks are cleanly stopped on unmount or when switching back to Mouse/Keyboard mode.
- Strict Content Security Policy readiness: zero inline `eval`, zero external scripts needed at runtime.
