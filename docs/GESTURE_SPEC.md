# Hand-Gesture Mapping & Calibration Specification: GestureCraft 3D

## 1. Design Goals

- **Zero Jitter**: Raw webcam landmarks oscillate frame-to-frame; aiming must feel magnetic and steady like an arcade flight stick.
- **Zero Accidental Firing**: Require deliberate geometric pose thresholds plus temporal hysteresis before triggering weapons, EMP shield, or launch lock-in.
- **Instant Fallback**: Every gesture maps 1:1 to a responsive mouse/keyboard control so play never depends on lighting or webcam hardware.

## 2. Coordinate Space & EMA Smoothing

MediaPipe Hands outputs 21 normalized 3D hand landmarks `(x, y, z)` in `[0, 1]` image space, where `x` increases left-to-right in the raw camera feed.

1. **Horizontal Mirroring**: Mirror `x` so moving the player's hand right moves the reticle right:
   `mx = 1.0 - landmark[8].x`
2. **Active Control Box Mapping**: Remap the comfortable central zone `[0.18, 0.82]` horizontally and `[0.15, 0.85]` vertically to full viewport `[-1, 1]` NDC so players never have to stretch to the camera edge:
   ```ts
   nx = clamp((mx - 0.18) / (0.82 - 0.18), 0, 1) * 2 - 1
   ny = clamp((landmark[8].y - 0.15) / (0.85 - 0.15), 0, 1) * 2 - 1
   ```
3. **Adaptive Exponential Moving Average (EMA)**:
   ```ts
   S_t = alpha * X_t + (1 - alpha) * S_{t-1}
   ```
   - Base smoothing factor: `alpha_base = 0.24` (steady aiming during micro-tremor).
   - Fast-slew boost: when cursor delta `|X_t - S_{t-1}| > 0.12`, blend `alpha` up to `0.58` so rapid target switches stay snappy without lag.
   - Deadzone clamp: ignore sub-`0.003` NDC jitter to stop reticle sparkle on stationary holds.

## 3. Exact Gesture Mapping Table

Landmark indices follow the standard 21-point hand topology:
`0` Wrist, `4` Thumb Tip, `5` Index MCP, `6` Index PIP, `8` Index Tip, `9` Middle MCP, `10` Middle PIP, `12` Middle Tip, `13` Ring MCP, `14` Ring PIP, `16` Ring Tip, `17` Pinky MCP, `18` Pinky PIP, `20` Pinky Tip.

Distances are normalized against palm scale `palmScale = dist(0, 9)` to remain invariant to hand distance from the camera.

| Gesture ID | Physical Pose | Geometric Rule | Gameplay Action | Feedback |
| :--- | :--- | :--- | :--- | :--- |
| `AIM` | Index finger pointing | Index extended (`tip[8].y < pip[6].y`), Middle/Ring/Pinky curled or neutral | Moves cyan/magenta targeting reticle & banks cockpit | Smooth reticle tracking + faint crosshair lock |
| `FIRE` | Thumb + Index pinch | `dist(4, 8) / palmScale < 0.34` (release hysteresis `> 0.44`) | Fires alternating twin plasma lasers while held | Muzzle flash, cannon recoil, laser pew synth, magenta reticle ring |
| `SHIELD` | Open palm facing camera | All 4 fingers extended (`tip < pip`) AND spread (`dist(8, 20) / palmScale > 1.05`) | Activates EMP Shield dome & shockwave pulse (drains shield energy) | Cyan/accent hex dome shimmer, EMP hum synth, clears nearby hazards |
| `LAUNCH` | Closed Fist | All 4 fingers curled tightly near palm (`tip > pip` or near wrist) & thumb tucked (`spreadDist < 0.78`) | Locks in calibration, launches, or replays / advances next level after 0.8 s hold | Circular progress ring fills (`0% -> 100%`) + ascending lock-in chime |
| `NONE` | Relaxed / out of frame | No rule matched or low tracking confidence (`< 0.60`) | Retains last smoothed aim briefly, then drifts softly to center | Status badge reads `TRACKING LOST` / `STANDBY` |

### Priority & Conflict Resolution

When multiple rules match simultaneously, evaluate in strict priority order:
1. `LAUNCH` (only active in `CALIBRATION` and `GAME_OVER` states)
2. `SHIELD` (open palm overrides fire during combat for immediate defense)
3. `FIRE` (pinch allows simultaneous aiming + shooting using the midpoint of thumb/index or index tip)
4. `AIM` (default active state when hand is present)

### Temporal Hysteresis (Anti-Flicker)

- `FIRE`: 2 consecutive frames (~66 ms at 30 Hz) to engage, 3 frames to release (dual-threshold `0.34` / `0.44`).
- `SHIELD`: 3 consecutive frames to engage, 4 frames to release.
- `LAUNCH`: Continuous 800 ms closed Fist hold with visible circular progress ring (`0% -> 100%`) so accidental hand closures never skip calibration or debrief prematurely.

## 4. Calibration Sequence

During `CALIBRATION`:
1. **Camera Permission Check**: Player clicks **Enable Hand Camera**. Permission prompt is handled gracefully; denial keeps Mouse/Keyboard ready with clear instructions.
2. **Center & Scale Baseline**: Player places dominant hand in the viewport box. The system verifies `palmScale` sits inside `[0.10, 0.55]` and records live EMA baseline.
3. **Interactive Gesture Checkpoints** (optional quick-verify badges, skippable anytime):
   - Aim check: Move reticle over target ring.
   - Pinch check: Trigger one laser pulse preview.
   - Open Palm check: Flash EMP shield aura preview.
   - Closed Fist check (or **Launch Mission** button): Hold Fist 0.8 s to launch into `PLAYING`.

Players may bypass webcam calibration completely at any time by selecting **Play with Mouse / Keyboard** or pressing `Enter` / `Space`.

## 5. Mouse, Keyboard & Touch Fallback Mapping

| Action | Gesture Mode | Mouse + Keyboard | Touch (Narrow Viewport) |
| :--- | :--- | :--- | :--- |
| Aim Reticle | Index pointing (EMA smoothed) | Mouse cursor move (or Arrow keys / WASD) | Drag inside viewport |
| Fire Twin Lasers | Thumb + Index pinch | Left Mouse Button hold or `Space` | Fire touch trigger / tap-hold |
| EMP Shield | Open palm | Right Mouse Button, `Shift`, or `E` | EMP HUD button |
| Lock-In / Launch / Replay | Closed Fist hold (0.8 s) | Click Launch / `Enter` | Tap Launch button |
| Pause / Resume | Top-bar button | `P` or `Escape` | Top-bar Pause button |
| Switch Theme | Top-bar preset buttons | Click or keys `1` / `2` / `3` | Top-bar preset buttons |
| Mute / Unmute Audio | Top-bar audio toggle | Click or key `M` | Top-bar audio toggle |

## 6. Local MediaPipe Integration Contract

The app defines a clean `HandLandmarkerProvider` interface in `src/gesture/GesturePipeline.ts`:
- When `@mediapipe/tasks-vision` and local WASM/model files are present in `/mediapipe/`, the pipeline loads them completely locally (zero remote API endpoints) and feeds 21-point landmarks into `classifyGesture`.
- In environments without bundled `.wasm` / `.task` model binaries, the pipeline falls back cleanly to a local optical hand-centroid & motion detector on the granted webcam feed (tracks bright/moving hand region to drive aiming and open-hand area heuristics for demonstration) OR pure Mouse/Keyboard mode, always reporting the exact active tracker mode (`MEDIAPIPE LOCAL`, `CAMERA MOTION`, or `MOUSE / KEYBOARD`) in the HUD.
