import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

/**
 * The-Forge Equivalent — Maxed-Out WebGL2 / Three.js Post-Processing Pipeline.
 * Combines:
 *   1. Scene RenderPass
 *   2. Multi-pass UnrealBloomPass for luminous neon highlights
 *   3. Custom GLSL FX pass: chromatic aberration, hit-flash, Bullet Time cyan tint,
 *      and Thermal Vision high-contrast infrared filter
 *   4. ACES Filmic OutputPass
 */

const CINEMATIC_FX_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uChromatic: { value: 0.0 },
    uHitFlash: { value: 0.0 },
    uHealFlash: { value: 0.0 },
    uSlowMo: { value: 0.0 },
    uThermal: { value: 0.0 },
    uTime: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uChromatic;
    uniform float uHitFlash;
    uniform float uHealFlash;
    uniform float uSlowMo;
    uniform float uThermal;
    uniform float uTime;

    varying vec2 vUv;

    void main() {
      vec2 centered = vUv - 0.5;
      float dist = length(centered);

      // Subtle radial chromatic aberration on recoil, boost, or slow-mo
      float ca = uChromatic * (0.002 + dist * 0.009);
      vec2 dir = dist > 0.0001 ? normalize(centered) : vec2(0.0);
      float r = texture2D(tDiffuse, vUv + dir * ca).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - dir * ca).b;
      vec3 col = vec3(r, g, b);

      // Tactical Slow-Mo (Bullet Time): slight cool cyan tint + gentle edge contrast
      if (uSlowMo > 0.01) {
        float lum = dot(col, vec3(0.299, 0.587, 0.114));
        vec3 slowTint = mix(vec3(lum) * vec3(0.55, 0.92, 1.18), col, 0.62);
        col = mix(col, slowTint, uSlowMo);
      }

      // Stealth Thermal Vision: infrared heat palette highlighting silhouettes
      if (uThermal > 0.01) {
        float heat = clamp(dot(col, vec3(0.35, 0.5, 0.15)) * 1.45, 0.0, 1.0);
        vec3 cold = vec3(0.02, 0.04, 0.18);
        vec3 mid = vec3(0.55, 0.06, 0.62);
        vec3 hot = vec3(1.0, 0.88, 0.25);
        vec3 ir = heat < 0.5
          ? mix(cold, mid, heat * 2.0)
          : mix(mid, hot, (heat - 0.5) * 2.0);
        float scan = 0.92 + 0.08 * sin(vUv.y * 280.0 + uTime * 8.0);
        col = mix(col, ir * scan, uThermal * 0.88);
      }

      // Radial hit flash & soothing heal flash
      float edge = smoothstep(0.28, 0.78, dist);
      col = mix(col, vec3(1.0, 0.18, 0.34), uHitFlash * edge * 0.58);
      col = mix(col, vec3(0.18, 0.95, 0.48), uHealFlash * edge * 0.42);

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export interface PostProcessingPipeline {
  composer: EffectComposer;
  bloomPass: UnrealBloomPass;
  fxPass: ShaderPass;
  resize: (width: number, height: number, pixelRatio: number) => void;
  updateFx: (params: {
    chromatic: number;
    hitFlash: number;
    healFlash: number;
    slowMo: number;
    thermal: number;
    time: number;
  }) => void;
  render: () => void;
  dispose: () => void;
}

export function createPostProcessingPipeline(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  width: number,
  height: number
): PostProcessingPipeline | null {
  try {
    const composer = new EffectComposer(renderer);
    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);

    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, width), Math.max(1, height)),
      0.42, // crisp restrained neon bloom
      0.48,
      0.78
    );
    composer.addPass(bloomPass);

    const fxPass = new ShaderPass(CINEMATIC_FX_SHADER);
    composer.addPass(fxPass);

    const outputPass = new OutputPass();
    composer.addPass(outputPass);

    return {
      composer,
      bloomPass,
      fxPass,
      resize: (w: number, h: number, pr: number) => {
        composer.setPixelRatio(pr);
        composer.setSize(Math.max(1, w), Math.max(1, h));
        bloomPass.setSize(Math.max(1, w), Math.max(1, h));
      },
      updateFx: ({ chromatic, hitFlash, healFlash, slowMo, thermal, time }) => {
        fxPass.uniforms.uChromatic.value = chromatic;
        fxPass.uniforms.uHitFlash.value = hitFlash;
        fxPass.uniforms.uHealFlash.value = healFlash;
        fxPass.uniforms.uSlowMo.value = slowMo;
        fxPass.uniforms.uThermal.value = thermal;
        fxPass.uniforms.uTime.value = time;
        bloomPass.strength = 0.42 + chromatic * 0.25 + slowMo * 0.14;
      },
      render: () => composer.render(),
      dispose: () => {
        composer.dispose();
      },
    };
  } catch (err) {
    console.warn('[PostProcessing] Falling back to direct WebGL render:', err);
    return null;
  }
}
