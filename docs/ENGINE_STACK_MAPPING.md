# GestureCraft 3D — Max-Power Web Engine Stack Mapping

Native C++/desktop game engines (Godot, The-Forge, Ozz-Animation, UnityVoxelTools, Terrain3D, FastNoise2, Recast, Effekseer) cannot execute natively inside a standard zero-install web browser bundle. Instead of dropping quality or faking effects, **GestureCraft 3D** maps each desktop engine 1-to-1 to its highest-power **Browser / WebAssembly (WASM) / WebGL2 GPU equivalent**, engineered to lock **60 FPS** on consumer laptops.

---

## 1-to-1 Architecture Mapping

| Native / Desktop Engine | Browser / WASM / GPU Equivalent in GestureCraft 3D | Source File(s) | Key Capabilities Delivered |
| :--- | :--- | :--- | :--- |
| **Jolt Physics** (C++ Rigid Body) | **`jolt-physics` (Official Real WASM Build)** | `src/physics/JoltPhysicsEngine.ts` | Real rigid-body simulation (`JoltInterface`, static canyon walls & floor, dynamic bodies), directional gun knockback impulses, shattering neon crate debris, radial EMP shockwave impulses, bouncing Medkit/Boost drops, and real-time spring-damper vehicle suspension tilt (`stepVehicleSuspension`). Capped pool of 42 dynamic bodies with 3s auto-recycle. |
| **The-Forge** (AAA Graphics / Post-FX) | **WebGL2 / Three.js `EffectComposer` Post-Processing Pipeline** | `src/game/postProcessing.ts`, `src/game/shaders.ts` | Multi-pass `RenderPass` → `UnrealBloomPass` → custom GLSL `CINEMATIC_FX_SHADER` (`ShaderPass` for chromatic aberration, hit-flash, heal-flash, Bullet Time cool tint, and Thermal Vision infrared scanlines) → ACES Filmic `OutputPass`. Dynamic spotlights, exponential fog, and real-time wet-road puddle reflections + rain ripples. |
| **Godot / Unity Terrain3D & UnityVoxelTools** | **GPU-Accelerated Procedural Voxel-Terraced Heightmap Canyon** | `src/game/proceduralTerrain.ts` | Live-generated cliff walls on both sides of the runway built at runtime using indexed `BufferGeometry`, vertex colors, flat-shaded normals, and quantized terrace heights (marching-cubes-inspired rock strata). Zero external assets; only 4 draw calls for infinite seamless looping. |
| **FastNoise2** | **High-Speed Seeded 2D Simplex / FBM / Ridged Noise** | `src/game/noise.ts` | Zero-dependency deterministic Mulberry32 + 2D Simplex noise with multi-octave Fractal Brownian Motion (`fbm`) and sharp ridged multifractal noise (`ridged`) sculpting unique canyon contours and strata per map seed. |
| **Material Maker** | **Real-Time Procedural PBR Texture Synthesizer** | `src/game/textures.ts` | Offscreen HTML5 `<canvas>` synthesizing crisp PBR maps at startup: brushed gun-metal (`map`, `roughnessMap`, `metalnessMap`, `bumpMap`), wet asphalt bump grain, destructible neon crates, megacity tower windows, and glowing holographic signage. |
| **MeshOptimizer** | **`InstancedMesh` Batching + Distance LOD / Pooled Geometry** | `src/game/ThreeSceneEngine.ts` | Megacity towers (64 pillars), glowing trims, canyon arches, laser bolts, and debris chunks are batched into `InstancedMesh` / reused pools to crush draw calls and eliminate GC stutter during locked 60 FPS gameplay. |
| **Recast Navigation** | **Lightweight A* Grid Pathfinding (`NavGrid`)** | `src/game/pathfinding.ts` | 8-directional A* pathfinder with capped iterations (`maxSteps`) and registered cover barrier cells. Shadow Strike patrolling guards dynamically route around tactical cover barriers and respond to Distraction Shuriken lures instead of walking blindly through walls. |
| **Ozz-Animation** | **Procedural Hierarchical Skeletal Rigging** | `src/game/skeletalRig.ts` | Joint hierarchy (`hips → spine → head / shoulders / legs`) driven by smooth sine/IK-inspired procedural math for `walk`, `sprint`, recoil `stagger`, and `collapse` poses on Cyber-Zombies and Shadow Strike guards — zero heavy FBX/GLTF rigs. |
| **Effekseer** | **High-Density GPU Particle VFX System** | `src/game/ThreeSceneEngine.ts` | Additive-blended `THREE.Points` pools (280 explosion/spark particles + 420 ambient dust + 360 rain streaks), muzzle flash bursts, piercing railgun beams, and expanding plasma EMP shockwave rings with zero frame drops. |

---

## Performance Budget (Locked 60 FPS Target)

- **Frame budget**: `16.67 ms` per frame (`requestAnimationFrame`).
- **CV inference throttling**: MediaPipe Hands runs at `~30 Hz` (`33 ms` gate) with asynchronous non-blocking `.send()`, keeping the main WebGL loop smooth.
- **Physics memory cap**: `mMaxBodies = 256`, strictly capped active debris pool (`42` dynamic chunks) auto-recycled after `3.0 s`.
- **Zero external runtime media assets**: All 3D meshes, textures, shaders, and audio SFX are synthesized procedurally in the browser (the only optional CDN script is `@mediapipe/hands`, with an instant offline optical-motion fallback + mouse/keyboard fallback).
- **Build check**: Verified with `tsc -b && vite build` targeting `es2022`.

---

## Related Docs

- [README.md](../README.md) — Setup, features, 7-gesture table, and Embarko deployment guide.
- [BEGINNER_CODE_GUIDE.md](../BEGINNER_CODE_GUIDE.md) — Plain-English walkthrough for 1st-year engineering students.
