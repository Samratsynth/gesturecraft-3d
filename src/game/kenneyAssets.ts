import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * Cached GLTFLoader manager for the extracted Kenney 3D asset packs inside:
 *   /public/assets/Models/GLB format/
 *     - Industrial City Kit (buildings, chimneys, water towers, tanks, shipping containers)
 *     - Road Block Kit 2.0 (road tiles, concrete barriers, cones, crates)
 *     - Car Kit (player racers, Level 5+ Hyper-Car, 4-lane traffic vehicles)
 *
 * Loads every model once, caches the template scene, clones on demand for 60 FPS,
 * and gracefully returns null if any individual GLB fails so fallback geometry never crashes.
 */

const GLB_BASE_URL = '/assets/Models/GLB%20format/';

export const KENNEY_MANIFEST = {
  buildings: [
    'building-a',
    'building-b',
    'building-c',
    'building-d',
    'building-e',
    'building-f',
    'chimney-large',
    'chimney-medium',
    'detail-tank-large',
    'water-tower',
  ],
  road: [
    'pavement-road',
    'empty-road-wall-side',
    'cone',
    'box',
    'shipping-container-a',
  ],
  vehicles: [
    'race',
    'race-future',
    'sedan-sports',
    'hatchback-sports',
    'police',
    'taxi',
    'suv-luxury',
    'van',
  ],
} as const;

export type KenneyModelName =
  | (typeof KENNEY_MANIFEST.buildings)[number]
  | (typeof KENNEY_MANIFEST.road)[number]
  | (typeof KENNEY_MANIFEST.vehicles)[number];

export interface AssetLoadProgress {
  loaded: number;
  total: number;
  progress: number; // 0..1
  ready: boolean;
  failedCount: number;
}

export class KenneyAssetManager {
  private loader: GLTFLoader;
  private templates = new Map<string, THREE.Group>();
  private loadingPromise: Promise<void> | null = null;
  private progress: AssetLoadProgress = {
    loaded: 0,
    total: 0,
    progress: 0,
    ready: false,
    failedCount: 0,
  };
  private onProgress?: (p: AssetLoadProgress) => void;

  constructor(onProgress?: (p: AssetLoadProgress) => void) {
    this.loader = new GLTFLoader();
    this.onProgress = onProgress;
  }

  public getProgress(): AssetLoadProgress {
    return { ...this.progress };
  }

  public hasModel(name: KenneyModelName): boolean {
    return this.templates.has(name);
  }

  public getLoadedCount(): number {
    return this.templates.size;
  }

  public preloadAll(): Promise<void> {
    if (this.loadingPromise) return this.loadingPromise;

    const allNames: string[] = [
      ...KENNEY_MANIFEST.buildings,
      ...KENNEY_MANIFEST.road,
      ...KENNEY_MANIFEST.vehicles,
    ];
    this.progress = {
      loaded: 0,
      total: allNames.length,
      progress: 0,
      ready: false,
      failedCount: 0,
    };
    this.onProgress?.(this.getProgress());

    this.loadingPromise = Promise.all(
      allNames.map(async (name) => {
        try {
          const url = `${GLB_BASE_URL}${name}.glb`;
          const gltf = await this.loader.loadAsync(url);
          const root = gltf.scene;
          // Ensure meshes cast no costly dynamic shadows at 60 FPS and receive theme lighting cleanly
          root.traverse((obj) => {
            if (obj instanceof THREE.Mesh) {
              obj.castShadow = false;
              obj.receiveShadow = false;
              obj.frustumCulled = true;
            }
          });
          this.templates.set(name, root);
        } catch (err) {
          this.progress.failedCount += 1;
          console.warn(`[KenneyAssetManager] Could not load ${name}.glb:`, err);
        } finally {
          this.progress.loaded += 1;
          this.progress.progress =
            this.progress.total > 0 ? this.progress.loaded / this.progress.total : 1;
          this.onProgress?.(this.getProgress());
        }
      })
    ).then(() => {
      this.progress.ready = true;
      this.progress.progress = 1;
      this.onProgress?.(this.getProgress());
    });

    return this.loadingPromise;
  }

  /**
   * Returns a lightweight cloned instance of a cached Kenney GLB model
   * with independent materials only when requested for tinting.
   */
  public cloneModel(name: KenneyModelName, cloneMaterials = false): THREE.Group | null {
    const tpl = this.templates.get(name);
    if (!tpl) return null;
    const cloned = tpl.clone(true);
    if (cloneMaterials) {
      cloned.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.material) {
          obj.material = Array.isArray(obj.material)
            ? obj.material.map((m) => m.clone())
            : obj.material.clone();
        }
      });
    }
    return cloned;
  }

  /**
   * Enhances Kenney low-poly PBR materials with cyberpunk metallic sheen & subtle neon emissive glow
   * while preserving the crisp original colormap texture.
   */
  public styleNeonMaterial(
    root: THREE.Object3D,
    emissiveHex: string,
    emissiveIntensity = 0.24,
    metalness = 0.52,
    roughness = 0.42
  ): THREE.MeshStandardMaterial[] {
    const mats: THREE.MeshStandardMaterial[] = [];
    const emColor = new THREE.Color(emissiveHex);

    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const list = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of list) {
        if (m instanceof THREE.MeshStandardMaterial) {
          m.emissive.copy(emColor);
          m.emissiveIntensity = emissiveIntensity;
          m.metalness = metalness;
          m.roughness = roughness;
          m.needsUpdate = true;
          mats.push(m);
        }
      }
    });
    return mats;
  }

  /**
   * Collects all wheel meshes from a Kenney car-kit GLB (`wheel-front-left`, etc.)
   * so the game loop can spin them smoothly at vehicle speed.
   */
  public collectWheelMeshes(root: THREE.Object3D): THREE.Object3D[] {
    const wheels: THREE.Object3D[] = [];
    root.traverse((obj) => {
      if (obj.name && obj.name.toLowerCase().startsWith('wheel-')) {
        wheels.push(obj);
      }
    });
    return wheels;
  }

  public dispose(): void {
    this.templates.forEach((root) => {
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
    });
    this.templates.clear();
  }
}
