import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { LEVEL_TIERS, MODE_MAPS } from '../game/levelScaling';
import { createBrushedMetalPbrSet } from '../game/textures';
import { SKIN_PALETTE, WEAPON_LIST, WEAPON_MAP, buildWeaponModel } from '../game/weapons';
import { GameModeId, LevelTierId, WeaponId, WeaponSkinId } from '../types/game';

interface ArmoryPageProps {
  gameMode: GameModeId;
  selectedWeapon: WeaponId;
  selectedSkin: WeaponSkinId;
  selectedLevel: LevelTierId;
  empUnlocked: boolean;
  onSelectWeapon: (w: WeaponId) => void;
  onSelectSkin: (s: WeaponSkinId) => void;
  onSelectLevel: (tier: LevelTierId) => void;
  onBackToHub: () => void;
  onGoToCalibration: () => void;
  onLaunchNow: () => void;
}

const FEATURED_LEVELS: ReadonlyArray<{ id: LevelTierId; label: string; tag?: string; color: string }> = [
  { id: 1, label: 'Level 1', color: '#4ade80' },
  { id: 50, label: 'Level 50', color: '#00f5ff' },
  { id: 1000, label: 'Level 1000', color: '#ffb347' },
  { id: 100000, label: 'Level 100000', tag: 'INSANE', color: '#ff2a85' },
];

export function ArmoryPage({
  gameMode,
  selectedWeapon,
  selectedSkin,
  selectedLevel,
  empUnlocked,
  onSelectWeapon,
  onSelectSkin,
  onSelectLevel,
  onBackToHub,
  onGoToCalibration,
  onLaunchNow,
}: ArmoryPageProps) {
  const previewRef = useRef<HTMLDivElement>(null);
  const spec = WEAPON_MAP[selectedWeapon];
  const maps = MODE_MAPS[gameMode];

  // Left 3D Rotating Weapon Showcase Stage with glowing cyan holographic rings + brushed metal PBR
  useEffect(() => {
    const mount = previewRef.current;
    if (!mount) return;

    const w = Math.max(1, mount.clientWidth);
    const h = Math.max(1, mount.clientHeight);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 40);
    camera.position.set(0, 0.9, 4.4);
    camera.lookAt(0, 0.08, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    mount.replaceChildren();
    mount.appendChild(renderer.domElement);

    const amb = new THREE.AmbientLight('#8fb8ff', 1.35);
    const key = new THREE.DirectionalLight('#00f5ff', 2.8);
    key.position.set(3.5, 5, 4);
    const rim = new THREE.DirectionalLight('#ff2a85', 2.1);
    rim.position.set(-4, -1.5, -2.5);
    const under = new THREE.PointLight('#00f5ff', 2.4, 8);
    under.position.set(0, -1.4, 0.4);
    scene.add(amb, key, rim, under);

    // Holographic rotating cyan rings stage
    const holoGroup = new THREE.Group();
    holoGroup.position.y = -0.68;
    const outerRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.75, 0.025, 10, 64),
      new THREE.MeshBasicMaterial({ color: '#00f5ff', transparent: true, opacity: 0.78 })
    );
    outerRing.rotation.x = Math.PI / 2;
    const innerRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.25, 0.018, 8, 48),
      new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.62 })
    );
    innerRing.rotation.x = Math.PI / 2;
    const tiltRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.52, 0.014, 8, 56),
      new THREE.MeshBasicMaterial({ color: '#22d3ee', transparent: true, opacity: 0.42 })
    );
    tiltRing.rotation.set(Math.PI / 2.25, 0.2, 0);
    const gridHelper = new THREE.GridHelper(3.8, 12, '#00f5ff', '#0ea5e9');
    (gridHelper.material as THREE.Material).transparent = true;
    (gridHelper.material as THREE.Material).opacity = 0.22;
    holoGroup.add(outerRing, innerRing, tiltRing, gridHelper);
    scene.add(holoGroup);

    const pbr = createBrushedMetalPbrSet();
    const model = buildWeaponModel(selectedWeapon, selectedSkin, pbr);
    model.position.y = 0.2;
    scene.add(model);

    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const t = performance.now() * 0.001;
      model.rotation.y += 0.011;
      model.position.y = 0.22 + Math.sin(t * 2.0) * 0.07;
      outerRing.rotation.z = t * 0.4;
      innerRing.rotation.z = -t * 0.7;
      tiltRing.rotation.z = t * 0.55;
      renderer.render(scene, camera);
    };
    tick();

    const onResize = () => {
      if (!mount) return;
      const nw = Math.max(1, mount.clientWidth);
      const nh = Math.max(1, mount.clientHeight);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    window.addEventListener('resize', onResize);

    return () => {
      window.removeEventListener('resize', onResize);
      cancelAnimationFrame(raf);
      pbr.dispose();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
      renderer.dispose();
    };
  }, [selectedWeapon, selectedSkin]);

  return (
    <section
      aria-label="Armory and Loadout"
      className="fixed inset-0 z-20 flex items-start justify-center overflow-y-auto px-3 pb-16 pt-24 sm:px-6 sm:pt-24"
    >
      <div className="panel-enter my-auto grid w-full max-w-6xl grid-cols-1 gap-5 border border-slate-700 bg-[#0B1120] p-4 shadow-2xl lg:grid-cols-12 sm:p-6">
        {/* Left: 3D Rotating Weapon Showcase Stage + 6-Gun Selector Strip */}
        <div className="flex flex-col justify-between gap-3 lg:col-span-7">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[10px] font-extrabold uppercase tracking-widest text-[var(--accent-primary)]">
                Armory · Holographic Weapons Stage
              </div>
              <h1 className="text-xl font-extrabold uppercase tracking-wide text-[var(--text-primary)] sm:text-2xl">
                {spec.name}
              </h1>
            </div>
            <button
              type="button"
              onClick={onBackToHub}
              className="neu-btn cursor-pointer px-3 py-1.5 text-[11px] font-bold uppercase text-[var(--text-muted)]"
            >
              ← Command Hub
            </button>
          </div>

          {/* 3D Showcase Viewport with Holographic Cyan Rings */}
          <div
            className="relative h-64 w-full overflow-hidden border border-cyan-400/35 sm:h-80"
            style={{
              background:
                'radial-gradient(circle at 50% 58%, rgba(0, 245, 255, 0.14), rgba(7, 11, 20, 0.94) 68%)',
              boxShadow: 'inset 0 0 42px rgba(0, 245, 255, 0.12)',
            }}
          >
            <div ref={previewRef} className="h-full w-full" />
            <div className="pointer-events-none absolute left-3 top-2.5 flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-cyan-300/90">
              <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 shadow-[0_0_8px_#00f5ff]" />
              Live Brushed-Metal PBR · 360° Holo-Stage
            </div>
            <div
              className="pointer-events-none absolute bottom-2.5 left-3 text-[10px] font-bold uppercase tracking-wider text-slate-300"
            >
              {spec.category}
            </div>
            <div
              className="pointer-events-none absolute bottom-2.5 right-3 text-xs font-black uppercase"
              style={{ color: spec.beamColor }}
            >
              [{spec.keyNum}] {spec.shortName}
            </div>
          </div>

          {/* 6-Gun Selector Strip */}
          <div>
            <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              6-Weapon Arsenal Strip (Two Fingers ✌️ or Keys 1–6)
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              {WEAPON_LIST.map((w) => {
                const locked = w.id === 'emp_launcher' && !empUnlocked;
                const active = selectedWeapon === w.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    disabled={locked}
                    onClick={() => onSelectWeapon(w.id)}
                    aria-pressed={active}
                    className="neu-btn flex cursor-pointer flex-col items-start justify-between p-2 text-left disabled:cursor-not-allowed disabled:opacity-45"
                    style={{ borderColor: active ? w.beamColor : undefined }}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span className="text-[10px] font-black" style={{ color: w.beamColor }}>
                        [{w.keyNum}]
                      </span>
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{
                          background: active ? w.beamColor : 'rgba(255,255,255,0.16)',
                          boxShadow: active ? `0 0 8px ${w.beamColor}` : 'none',
                        }}
                      />
                    </div>
                    <div className="mt-1.5 text-[11px] font-extrabold leading-tight text-[var(--text-primary)]">
                      {w.name}
                    </div>
                    {locked && (
                      <div className="mt-0.5 text-[9px] font-bold uppercase text-rose-400">
                        LVL 10+
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Skin Selector */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Finish:
            </span>
            {(['standard', 'golden', 'chrome', 'violet'] as const).map((sk) => (
              <button
                key={sk}
                type="button"
                onClick={() => onSelectSkin(sk)}
                aria-pressed={selectedSkin === sk}
                className="neu-btn cursor-pointer px-2.5 py-1 text-[10px] font-bold uppercase"
                style={{
                  color: selectedSkin === sk ? SKIN_PALETTE[sk].accent : 'var(--text-muted)',
                }}
              >
                {SKIN_PALETTE[sk].label}
              </button>
            ))}
          </div>
        </div>

        {/* Right Panel: Weapon Stat Bars + Textured 3D Map Preview Thumbnail + Level Selector */}
        <div className="flex flex-col justify-between gap-4 border-t border-white/10 pt-4 lg:col-span-5 lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0">
          <div className="space-y-4">
            <div>
              <p className="text-xs leading-relaxed text-[var(--text-muted)]">{spec.description}</p>
              <div className="mt-3 space-y-2.5">
                {(
                  [
                    ['Damage', spec.stats.damage, '#ff2a85'],
                    ['Recoil', spec.stats.recoil, '#ffb347'],
                    ['Fire Rate', spec.stats.fireRate, '#00f5ff'],
                    ['Range', spec.stats.range, '#4ade80'],
                  ] as const
                ).map(([label, val, col]) => (
                  <div key={label}>
                    <div className="mb-1 flex justify-between text-[11px] font-bold uppercase tracking-wider">
                      <span className="text-[var(--text-muted)]">{label}</span>
                      <span className="tabular-nums text-[var(--text-primary)]">{val} / 100</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full transition-[width] duration-200"
                        style={{
                          width: `${val}%`,
                          backgroundColor: col,
                          boxShadow: `0 0 12px ${col}`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Textured Map Preview Thumbnails */}
            <div>
              <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Textured Map Sequence
              </div>
              <div className="grid grid-cols-3 gap-2">
                {maps.map((m, idx) => (
                  <div
                    key={m.name}
                    className="relative overflow-hidden border border-white/15 bg-[#050914]"
                  >
                    <img
                      src={m.thumbnail}
                      alt={`${m.name} map preview`}
                      className="block h-16 w-full object-cover"
                      style={{
                        background:
                          'radial-gradient(circle at 50% 40%, rgba(56, 189, 248, 0.2), rgba(5, 9, 20, 0.96) 75%)',
                      }}
                      loading="lazy"
                      onError={(e) => {
                        const img = e.currentTarget;
                        if (img.dataset.fallbackApplied) return;
                        img.dataset.fallbackApplied = '1';
                        img.src = '/assets/maps/neon-highway.svg';
                      }}
                    />
                    <span className="absolute inset-x-0 bottom-0 truncate bg-[#0B1120] px-1.5 py-0.5 text-[9px] font-bold uppercase text-white">
                      {idx + 1}. {m.name}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Level Selector: Level 1, Level 50, Level 1000, Level 100000 INSANE + extra tiers */}
            <div className="border border-slate-700 bg-[#0F172A] p-2.5">
              <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-200">
                Select Level
              </div>
              <div className="grid grid-cols-2 gap-2">
                {FEATURED_LEVELS.map((tier) => {
                  const active = selectedLevel === tier.id;
                  return (
                    <button
                      key={tier.id}
                      type="button"
                      onClick={() => onSelectLevel(tier.id)}
                      aria-pressed={active}
                      className="neu-btn flex cursor-pointer items-center justify-between px-3 py-2 text-left"
                      style={{ borderColor: active ? tier.color : undefined }}
                    >
                      <span className="tabular-nums text-xs font-extrabold text-[var(--text-primary)]">
                        {tier.label}
                      </span>
                      {tier.tag && (
                        <span
                          className="px-1.5 py-0.5 text-[9px] font-black uppercase"
                          style={{
                            color: '#070b14',
                            backgroundColor: tier.color,
                          }}
                        >
                          {tier.tag}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {LEVEL_TIERS.filter((t) => ![1, 50, 1000, 100000].includes(t.id)).map((tier) => (
                  <button
                    key={tier.id}
                    type="button"
                    onClick={() => onSelectLevel(tier.id)}
                    aria-pressed={selectedLevel === tier.id}
                    className="neu-btn cursor-pointer px-2 py-1 text-[10px] font-bold uppercase"
                    style={{
                      color: selectedLevel === tier.id ? tier.badgeColor : 'var(--text-muted)',
                    }}
                  >
                    {tier.label} · {tier.rank}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={onGoToCalibration}
              className="neu-cta min-h-[44px] cursor-pointer px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider"
            >
              Calibrate & Deploy
            </button>
            <button
              type="button"
              onClick={onLaunchNow}
              className="neu-btn min-h-[40px] cursor-pointer px-4 py-2 text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]"
            >
              Deploy Instant (Mouse / Keys)
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
