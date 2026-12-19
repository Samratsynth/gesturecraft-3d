import { useCallback, useEffect, useRef, useState } from 'react';
import { AudioSynthManager } from './audio/AudioSynthManager';
import { ArenaWidgets } from './components/ArenaWidgets';
import { ArmoryPage } from './components/ArmoryPage';
import { CalibrationOverlay } from './components/CalibrationOverlay';
import { CanyonEffectsOverlay } from './components/CanyonEffectsOverlay';
import { CockpitHUD, CockpitHUDHandle } from './components/CockpitHUD';
import { ConsentBanner } from './components/ConsentBanner';
import { GameOverOverlay } from './components/GameOverOverlay';
import { HandPreview } from './components/HandPreview';
import { HubOverlay } from './components/HubOverlay';
import { LegalModal } from './components/LegalModal';
import { NotFoundPage } from './components/NotFoundPage';
import { ObjectiveTracker } from './components/ObjectiveTracker';
import { Reticle } from './components/Reticle';
import { SniperScopeOverlay } from './components/SniperScopeOverlay';
import { TopBar } from './components/TopBar';
import { GAME_MODES } from './game/levelScaling';
import { loadPlayerProgress } from './game/progressStore';
import { ThreeSceneEngine } from './game/ThreeSceneEngine';
import { GesturePipeline } from './gesture/GesturePipeline';
import { THEME_PRESETS } from './themes/presets';
import {
  CalibrationChecks,
  GameModeId,
  HudSnapshot,
  LegalDocId,
  LevelTierId,
  ThemeId,
  WeaponId,
  WeaponSkinId,
} from './types/game';
import { VoiceAction, VoiceCommandEngine } from './voice/VoiceCommandEngine';

const CONSENT_KEY = 'gesturecraft3d_consent_v1';
const FIST_HOLD_MS = 800;

const INITIAL_HUD: HudSnapshot = {
  gameState: 'HUB',
  gameMode: 'canyon',
  weapon: 'deagle',
  weaponSkin: 'standard',
  levelTier: 1,
  levelCurrent: 1,
  themeId: 'cyberpunk',
  inputMode: 'mouse',
  trackerStatus: 'OFFLINE',
  voiceStatus: 'OFF',
  lastVoiceCommand: '',
  activeGesture: 'NONE',
  launchHoldProgress: 0,
  score: 0,
  bestScore: 0,
  combo: 1,
  peakCombo: 1,
  comboTimer: 0,
  hp: 100,
  shieldEnergy: 100,
  weaponEnergy: 100,
  medkitCharges: 1,
  medkitMax: 2,
  shieldActive: false,
  nitroActive: false,
  cloakActive: false,
  slowMoActive: false,
  thermalActive: false,
  slowMoEnergy: 100,
  reloadFlash: 0,
  hyperCarActive: false,
  upgradeBanner: null,
  mapName: 'Neon Canyon',
  mapThumbnail: '/assets/11-35-01-842_720x720.webp',
  mapBanner: null,
  mapIndex: 0,
  objectives: [],
  missionProgress: 0,
  kills: 0,
  speedKmh: 240,
  targetLocked: false,
  hitMarker: 0,
  fps: 60,
  joltReady: false,
  activeDebris: 0,
  assetProgress: 0,
  assetsReady: false,
  loadedModels: 0,
  muted: false,
  webglError: null,
  damageFlash: 0,
  healFlash: 0,
  finishFlash: 0,
  scopeZoom: false,
  boss: null,
  outcome: null,
  popups: [],
  lockBoxes: [],
  radarBlips: [],
  playerProgress: loadPlayerProgress(),
};

const INITIAL_CHECKS: CalibrationChecks = {
  aim: false,
  fire: false,
  shield: false,
  launch: false,
};

const CALIB_TARGET_PCT = { xPct: 50, yPct: 50 };

function parseLegalPath(pathname: string): LegalDocId | null {
  const clean = pathname.replace(/\/+$/, '').toLowerCase();
  if (clean === '/privacy') return 'privacy';
  if (clean === '/terms') return 'terms';
  if (clean === '/cookies') return 'cookies';
  return null;
}

function isValidBasePath(pathname: string): boolean {
  const clean = pathname.replace(/\/+$/, '').toLowerCase();
  return clean === '' || clean === '/' || clean === '/index.html' || parseLegalPath(pathname) !== null;
}

export function App() {
  const containerRef = useRef<HTMLDivElement>(null);
  const reticleRef = useRef<HTMLDivElement>(null);
  const cockpitRef = useRef<CockpitHUDHandle>(null);

  const engineRef = useRef<ThreeSceneEngine | null>(null);
  const audioRef = useRef<AudioSynthManager | null>(null);
  const pipelineRef = useRef<GesturePipeline | null>(null);
  const voiceRef = useRef<VoiceCommandEngine | null>(null);

  const checksRef = useRef<CalibrationChecks>(INITIAL_CHECKS);
  const launchingRef = useRef(false);
  const calibFistStartRef = useRef<number | null>(null);
  const hudRef = useRef<HudSnapshot>(INITIAL_HUD);

  const [pathname, setPathname] = useState(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );
  const [legalDoc, setLegalDoc] = useState<LegalDocId | null>(() =>
    typeof window !== 'undefined' ? parseLegalPath(window.location.pathname) : null
  );
  const [consentNeeded, setConsentNeeded] = useState<boolean>(() => {
    try {
      return !localStorage.getItem(CONSENT_KEY);
    } catch {
      return true;
    }
  });
  const [runtimeError, setRuntimeError] = useState<string | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [checks, setChecks] = useState<CalibrationChecks>(INITIAL_CHECKS);
  const [calibFistProgress, setCalibFistProgress] = useState(0);
  const [launching, setLaunching] = useState(false);
  const [pipelineInstance, setPipelineInstance] = useState<GesturePipeline | null>(null);

  hudRef.current = hud;
  const isNotFound = !isValidBasePath(pathname);

  const currentStep: 1 | 2 | 3 | 4 = !checks.aim
    ? 1
    : !checks.fire
      ? 2
      : !checks.shield
        ? 3
        : 4;

  const cycleMode = useCallback((dir: 'LEFT' | 'RIGHT') => {
    const engine = engineRef.current;
    if (!engine) return;
    const idx = GAME_MODES.findIndex((m) => m.id === hudRef.current.gameMode);
    const nextIdx =
      dir === 'RIGHT'
        ? (idx + 1) % GAME_MODES.length
        : (idx - 1 + GAME_MODES.length) % GAME_MODES.length;
    engine.setGameMode(GAME_MODES[nextIdx].id);
  }, []);

  const handleVoiceCommand = useCallback(
    (action: VoiceAction, transcript: string) => {
      const engine = engineRef.current;
      if (!engine) return;
      engine.setVoiceInfo(voiceRef.current?.getStatus() ?? 'LISTENING', transcript);

      const st = hudRef.current.gameState;
      switch (action) {
        case 'START':
        case 'LAUNCH':
          if (st === 'HUB' || st === 'CALIBRATION') engine.launchMissionWithZoom();
          break;
        case 'REPLAY':
          if (st === 'GAME_OVER') {
            if (hudRef.current.outcome?.victory) engine.launchNextLevel();
            else engine.launchMissionWithZoom();
          }
          break;
        case 'LEFT':
          if (st === 'HUB') cycleMode('LEFT');
          else engine.steerByVoice('LEFT');
          break;
        case 'RIGHT':
          if (st === 'HUB') cycleMode('RIGHT');
          else engine.steerByVoice('RIGHT');
          break;
        case 'FIRE':
          engine.triggerVoicePulseFire();
          break;
        case 'SHIELD':
          engine.triggerVoiceShield();
          break;
        case 'MEDKIT':
          engine.collectMedkitByVoice();
          break;
        case 'ARMORY':
          engine.openArmory();
          break;
        case 'SNIPER':
          engine.setWeapon('sniper');
          break;
        case 'DEAGLE':
          engine.setWeapon('deagle');
          break;
        case 'SHOTGUN':
          engine.setWeapon('shotgun');
          break;
        case 'SMG':
          engine.setWeapon('smg');
          break;
        case 'RIFLE':
          engine.setWeapon('rifle');
          break;
        case 'EMP_LAUNCHER':
          engine.setWeapon('emp_launcher');
          break;
        case 'SWITCH':
          if (st === 'PLAYING') engine.triggerSecondaryAction();
          else cycleMode('RIGHT');
          break;
        case 'SLOWMO':
        case 'THERMAL':
          engine.triggerSlowMoVoice();
          break;
        case 'SHURIKEN':
        case 'DRIFT':
          engine.triggerSecondaryAction();
          break;
        case 'RELOAD':
          engine.reloadWeapon();
          break;
      }
    },
    [cycleMode]
  );

  useEffect(() => {
    const onPopState = () => {
      const nextPath = window.location.pathname;
      setPathname(nextPath);
      setLegalDoc(parseLegalPath(nextPath));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const onError = (event: ErrorEvent) => {
      if (event.message) setRuntimeError(`Runtime error: ${event.message}`);
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason instanceof Error ? event.reason.message : String(event.reason);
      if (reason && !reason.includes('play()')) setRuntimeError(`Async error: ${reason}`);
    };
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
    };
  }, []);

  useEffect(() => {
    const css = THEME_PRESETS[hud.themeId].css;
    const root = document.documentElement;
    root.style.setProperty('--accent-primary', css.accentPrimary);
    root.style.setProperty('--accent-secondary', css.accentSecondary);
    root.style.setProperty('--accent-soft', css.accentSoft);
    root.style.setProperty('--hud-surface', css.hudSurface);
    root.style.setProperty('--hud-border', css.hudBorder);
    root.style.setProperty('--text-primary', css.textPrimary);
    root.style.setProperty('--text-muted', css.textMuted);
    root.style.setProperty('--horizon-tint', css.horizonTint);
  }, [hud.themeId]);

  useEffect(() => {
    if (isNotFound) return;
    const mount = containerRef.current;
    if (!mount) return;

    const audio = new AudioSynthManager();
    const pipeline = new GesturePipeline((status) => {
      engineRef.current?.setTrackerStatus(status);
    });
    const voice = new VoiceCommandEngine(handleVoiceCommand, (vStatus) => {
      engineRef.current?.setVoiceInfo(vStatus);
    });

    audioRef.current = audio;
    pipelineRef.current = pipeline;
    voiceRef.current = voice;
    setPipelineInstance(pipeline);

    const engine = new ThreeSceneEngine(mount, audio, pipeline, {
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
        if (snapshot.gameState === 'PLAYING' && launchingRef.current) {
          launchingRef.current = false;
          setLaunching(false);
        }
      },
      onMenuSwipe: (dir) => {
        cycleMode(dir);
      },
      onReticleUpdate: (update) => {
        const el = reticleRef.current;
        if (el) {
          const x = (update.nx * 0.5 + 0.5) * window.innerWidth;
          const y = (update.ny * 0.5 + 0.5) * window.innerHeight;
          const scale = update.firing ? 0.86 : update.targetLocked ? 1.18 : 1;
          el.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${scale})`;
        }
        cockpitRef.current?.triggerRecoil(
          update.lastShotSide,
          update.nx,
          update.ny,
          update.firing
        );
      },
      onCalibrationGesture: (gesture, aimX, aimY, firing, shield, fromGesture) => {
        if (launchingRef.current) return;
        const c = checksRef.current;
        let changed = false;
        const next: CalibrationChecks = { ...c };

        if (!c.aim) {
          const targetNx = (CALIB_TARGET_PCT.xPct / 100) * 2 - 1;
          const targetNy = (CALIB_TARGET_PCT.yPct / 100) * 2 - 1;
          if (Math.hypot(aimX - targetNx, aimY - targetNy) < 0.2) {
            next.aim = true;
            changed = true;
            audio.unlock();
            audio.playHit();
          }
        } else if (!c.fire) {
          if (gesture === 'FIRE' || firing) {
            next.fire = true;
            changed = true;
            engineRef.current?.triggerTestLaser();
          }
        } else if (!c.shield) {
          if (gesture === 'SHIELD' || shield) {
            next.shield = true;
            changed = true;
            engineRef.current?.triggerTestShieldFlash();
          }
        } else if (!c.launch) {
          // Closed FIST 0.8s hold with circular progress ring
          if (fromGesture && gesture === 'LAUNCH') {
            const now = performance.now();
            if (calibFistStartRef.current === null) calibFistStartRef.current = now;
            const prog = Math.min(1, (now - calibFistStartRef.current) / FIST_HOLD_MS);
            setCalibFistProgress(prog);
            if (prog >= 1) {
              next.launch = true;
              changed = true;
              launchingRef.current = true;
              setLaunching(true);
              engineRef.current?.launchMissionWithZoom();
            }
          } else {
            calibFistStartRef.current = null;
            setCalibFistProgress(0);
          }
        }

        if (changed) {
          checksRef.current = next;
          setChecks(next);
        }
      },
    });
    engineRef.current = engine;

    if (!voice.isSupported()) {
      engine.setVoiceInfo('UNSUPPORTED');
    }

    try {
      if (localStorage.getItem('gesturecraft3d_safe_mouse') === '1') {
        localStorage.removeItem('gesturecraft3d_safe_mouse');
        engine.setInputMode('mouse');
      }
    } catch {
      /* ignore */
    }

    return () => {
      engine.dispose();
      pipeline.dispose();
      voice.dispose();
      audio.dispose();
      engineRef.current = null;
      pipelineRef.current = null;
      voiceRef.current = null;
      audioRef.current = null;
      setPipelineInstance(null);
    };
  }, [isNotFound, cycleMode, handleVoiceCommand]);

  const handleReturnBase = useCallback(() => {
    window.history.pushState({}, '', '/');
    setPathname('/');
    setLegalDoc(null);
  }, []);

  const handleOpenLegal = useCallback((doc: LegalDocId) => {
    window.history.pushState({}, '', `/${doc}`);
    setPathname(`/${doc}`);
    setLegalDoc(doc);
  }, []);

  const handleCloseLegal = useCallback(() => {
    window.history.pushState({}, '', '/');
    setPathname('/');
    setLegalDoc(null);
  }, []);

  const handleConsent = useCallback((accepted: boolean) => {
    try {
      localStorage.setItem(CONSENT_KEY, accepted ? 'accepted' : 'declined');
    } catch {
      /* ignore */
    }
    setConsentNeeded(false);
  }, []);

  const handleSelectMode = useCallback((mode: GameModeId) => {
    engineRef.current?.setGameMode(mode);
  }, []);

  const handleSelectLevel = useCallback((tier: LevelTierId) => {
    engineRef.current?.setLevelTier(tier);
  }, []);

  const handleSelectWeapon = useCallback((w: WeaponId) => {
    engineRef.current?.setWeapon(w);
  }, []);

  const handleSelectSkin = useCallback((skin: WeaponSkinId) => {
    engineRef.current?.setWeaponSkin(skin);
  }, []);

  const handleOpenArmory = useCallback(() => {
    engineRef.current?.openArmory();
  }, []);

  const handleUseMedkit = useCallback(() => {
    engineRef.current?.useMedkit();
  }, []);

  const handleStartCalibration = useCallback(() => {
    launchingRef.current = false;
    setLaunching(false);
    calibFistStartRef.current = null;
    setCalibFistProgress(0);
    checksRef.current = INITIAL_CHECKS;
    setChecks(INITIAL_CHECKS);
    engineRef.current?.openCalibration();
  }, []);

  const handleInstantPlay = useCallback(() => {
    engineRef.current?.setInputMode('mouse');
    engineRef.current?.launchMissionWithZoom();
  }, []);

  const handleOpenHub = useCallback(() => {
    launchingRef.current = false;
    setLaunching(false);
    engineRef.current?.openHub();
  }, []);

  const handleSelectTheme = useCallback((id: ThemeId) => {
    engineRef.current?.applyTheme(id, true);
  }, []);

  const handleToggleInput = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (hud.inputMode === 'gesture') engine.setInputMode('mouse');
    else void engine.enableGestureMode();
  }, [hud.inputMode]);

  const handleToggleVoice = useCallback(() => {
    const voice = voiceRef.current;
    if (!voice) return;
    if (voice.getStatus() === 'LISTENING') voice.stop();
    else voice.start();
  }, []);

  const handleEnableCamera = useCallback(() => {
    void engineRef.current?.enableGestureMode();
  }, []);

  const handleSwitchMouse = useCallback(() => {
    engineRef.current?.setInputMode('mouse');
    setRuntimeError(null);
  }, []);

  const handleTriggerLaunch = useCallback(() => {
    if (launchingRef.current) return;
    launchingRef.current = true;
    setLaunching(true);
    const next = { ...checksRef.current, launch: true };
    checksRef.current = next;
    setChecks(next);
    engineRef.current?.launchMissionWithZoom();
  }, []);

  const handleNextLevel = useCallback(() => {
    engineRef.current?.launchNextLevel();
  }, []);

  const handleToggleMute = useCallback(() => {
    engineRef.current?.toggleMute();
  }, []);

  const handleTogglePause = useCallback(() => {
    engineRef.current?.togglePause();
  }, []);

  const handleTouchFire = useCallback((firing: boolean) => {
    engineRef.current?.setTouchFire(firing);
  }, []);

  const handleTouchShield = useCallback((active: boolean) => {
    engineRef.current?.setTouchShield(active);
  }, []);

  if (isNotFound) {
    return <NotFoundPage path={pathname} onReturnHome={handleReturnBase} />;
  }

  return (
    <main
      data-theme={hud.themeId}
      className="relative h-screen w-screen overflow-hidden bg-[#070B14]"
      style={{
        cursor:
          hud.gameState === 'PLAYING' && (hud.gameMode === 'canyon' || hud.gameMode === 'titan')
            ? 'crosshair'
            : 'default',
      }}
    >
      <div ref={containerRef} className="fixed inset-0 z-0 h-full w-full" />
      <div aria-hidden="true" className="viewport-vignette pointer-events-none fixed inset-0 z-10" />

      {/* Blue Hexagonal EMP Shield / Shadow Cloak Overlay */}
      <div
        aria-hidden="true"
        className="shield-screen-aura pointer-events-none fixed inset-0 z-10"
        style={{ opacity: hud.shieldActive ? 1 : 0 }}
      />

      {/* Soothing Green Medkit Heal Screen Pulse */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-10 transition-opacity duration-150"
        style={{
          opacity: hud.healFlash,
          boxShadow: 'inset 0 0 120px rgba(34, 197, 94, 0.72)',
        }}
      />

      {/* Checkered Flag Finish Line Slow-Mo Flash (Mode 2) */}
      {hud.finishFlash > 0.01 && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-30 flex items-center justify-center transition-opacity duration-75"
          style={{
            opacity: hud.finishFlash,
            border: '18px solid transparent',
            backgroundImage:
              'repeating-conic-gradient(#ffffff 0% 25%, #0b1120 0% 50%)',
            backgroundSize: '36px 36px',
            WebkitMaskImage:
              'linear-gradient(#000,#000), radial-gradient(circle at 50% 50%, transparent 56%, #000 72%)',
            maskComposite: 'intersect',
          }}
        >
          <div className="border-2 border-amber-300 bg-[#0B1120] px-8 py-4 text-center shadow-2xl">
            <div className="text-xs font-extrabold uppercase tracking-[0.25em] text-amber-300">
              Checkered Flag
            </div>
            <div className="mt-1 text-3xl font-black uppercase tracking-wider text-white">
              Finish Line!
            </div>
          </div>
        </div>
      )}

      {/* Damage Impact Edge Flash */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-10 transition-opacity duration-75"
        style={{
          opacity: hud.damageFlash,
          boxShadow: 'inset 0 0 110px rgba(255, 48, 88, 0.85)',
        }}
      />

      {/* Tactical Slow-Mo (Bullet Time) Edge Aura */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-10 transition-opacity duration-200"
        style={{
          opacity: hud.slowMoActive ? 1 : 0,
          boxShadow: 'inset 0 0 140px rgba(192, 132, 252, 0.52)',
        }}
      />

      {/* Thermal Vision HUD Badge */}
      {hud.thermalActive && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed left-1/2 top-24 z-30 -translate-x-1/2 border border-amber-400/70 bg-[#0B1120] px-3 py-1 text-[10px] font-black uppercase tracking-[0.2em] text-amber-300"
        >
          Thermal Vision Active
        </div>
      )}

      {hud.slowMoActive && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed left-1/2 top-24 z-30 -translate-x-1/2 border border-purple-400/70 bg-[#0B1120] px-3 py-1 text-[10px] font-black uppercase tracking-[0.2em] text-purple-200"
        >
          Bullet Time 0.38×
        </div>
      )}

      {/* Subtle Kenney 3D GLB Asset Preload Indicator (auto-hides once ready) */}
      {!hud.assetsReady && (
        <div
          aria-live="polite"
          className="pointer-events-none fixed bottom-16 left-3 z-30 flex items-center gap-2 border border-slate-700 bg-[#0B1120] px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-cyan-300 sm:left-5"
        >
          <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-cyan-400" />
          <span>Loading 3D Kits</span>
          <span className="tabular-nums text-white">{Math.round(hud.assetProgress * 100)}%</span>
          <span className="h-1 w-14 overflow-hidden bg-white/15">
            <span
              className="block h-full bg-cyan-400 transition-[width] duration-150"
              style={{ width: `${Math.round(hud.assetProgress * 100)}%` }}
            />
          </span>
        </div>
      )}

      <SniperScopeOverlay visible={hud.scopeZoom} />

      <CanyonEffectsOverlay
        lockBoxes={hud.lockBoxes}
        popups={hud.popups}
        hitMarker={hud.hitMarker}
        visible={hud.gameState === 'PLAYING'}
      />

      <ObjectiveTracker
        mapName={hud.mapName}
        mapThumbnail={hud.mapThumbnail}
        objectives={hud.objectives}
        mapBanner={hud.mapBanner}
        upgradeBanner={hud.upgradeBanner}
        visible={hud.gameState === 'PLAYING'}
      />

      {(hud.webglError || runtimeError) && (
        <div role="alert" className="fixed inset-x-0 top-24 z-40 mx-auto max-w-xl px-3">
          <div className="flex flex-col gap-2 border border-rose-500/70 bg-[#0B1120] p-3.5 text-xs shadow-2xl sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="font-extrabold uppercase tracking-wider text-rose-400">
                System Warning
              </div>
              <div className="mt-0.5 text-slate-200">{hud.webglError || runtimeError}</div>
            </div>
            <div className="flex shrink-0 gap-2">
              <button
                type="button"
                onClick={handleSwitchMouse}
                className="neu-btn min-h-[34px] cursor-pointer px-3 font-bold uppercase text-white"
              >
                Mouse Mode
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="min-h-[34px] cursor-pointer bg-rose-500 px-3 font-extrabold uppercase text-white hover:opacity-90"
              >
                Reload
              </button>
            </div>
          </div>
        </div>
      )}

      <TopBar
        themeId={hud.themeId}
        gameState={hud.gameState}
        inputMode={hud.inputMode}
        voiceStatus={hud.voiceStatus}
        muted={hud.muted}
        fps={hud.fps}
        joltReady={hud.joltReady}
        levelCurrent={hud.levelCurrent}
        onSelectTheme={handleSelectTheme}
        onToggleInput={handleToggleInput}
        onToggleVoice={handleToggleVoice}
        onToggleMute={handleToggleMute}
        onTogglePause={handleTogglePause}
        onOpenHub={handleOpenHub}
        onOpenArmory={handleOpenArmory}
        onOpenCalibration={handleStartCalibration}
        onLaunchMissions={handleInstantPlay}
      />

      {pipelineInstance && (
        <HandPreview
          pipeline={pipelineInstance}
          inputMode={hud.inputMode}
          status={hud.trackerStatus}
          activeGesture={hud.activeGesture}
          launchHoldProgress={
            hud.gameState === 'CALIBRATION' ? calibFistProgress : hud.launchHoldProgress
          }
          visible={hud.inputMode === 'gesture'}
          onToggleMode={handleToggleInput}
        />
      )}

      {(hud.gameState === 'CALIBRATION' ||
        (hud.gameState === 'PLAYING' &&
          (hud.gameMode === 'canyon' || hud.gameMode === 'titan') &&
          !hud.scopeZoom)) && (
        <Reticle ref={reticleRef} />
      )}

      {hud.gameState === 'HUB' && !hud.webglError && (
        <HubOverlay
          selectedMode={hud.gameMode}
          selectedLevel={hud.levelTier}
          xp={hud.playerProgress.xp}
          coins={hud.playerProgress.coins}
          unlockCount={hud.playerProgress.unlocks.length}
          lastVoiceCommand={hud.lastVoiceCommand}
          onSelectMode={handleSelectMode}
          onSelectLevel={handleSelectLevel}
          onOpenArmory={handleOpenArmory}
          onStartCalibration={handleStartCalibration}
          onInstantPlay={handleInstantPlay}
          onOpenLegal={handleOpenLegal}
        />
      )}

      {hud.gameState === 'ARMORY' && !hud.webglError && (
        <ArmoryPage
          gameMode={hud.gameMode}
          selectedWeapon={hud.weapon}
          selectedSkin={hud.weaponSkin}
          selectedLevel={hud.levelTier}
          empUnlocked={
            hud.levelTier >= 10 ||
            hud.levelCurrent >= 10 ||
            hud.playerProgress.unlocks.includes('emp_rail_launcher')
          }
          onSelectWeapon={handleSelectWeapon}
          onSelectSkin={handleSelectSkin}
          onSelectLevel={handleSelectLevel}
          onBackToHub={handleOpenHub}
          onGoToCalibration={handleStartCalibration}
          onLaunchNow={handleInstantPlay}
        />
      )}

      {hud.gameState === 'CALIBRATION' && !hud.webglError && (
        <CalibrationOverlay
          inputMode={hud.inputMode}
          trackerStatus={hud.trackerStatus}
          activeGesture={hud.activeGesture}
          checks={checks}
          currentStep={currentStep}
          fistHoldProgress={calibFistProgress}
          targetPos={CALIB_TARGET_PCT}
          launching={launching}
          onEnableCamera={handleEnableCamera}
          onSwitchMouse={handleSwitchMouse}
          onTriggerLaunch={handleTriggerLaunch}
        />
      )}

      {hud.gameState === 'PAUSED' && (
        <section
          role="dialog"
          aria-modal="false"
          aria-label="Mission Paused"
          className="fixed inset-0 z-20 flex items-center justify-center bg-[#070B14] px-4 pb-28"
        >
          <div className="panel-enter w-full max-w-sm border border-slate-700 bg-[#0B1120] p-6 text-center shadow-2xl">
            <h2 className="text-2xl font-extrabold uppercase tracking-wider text-[var(--text-primary)]">
              Paused
            </h2>
            <p className="mt-1.5 text-sm text-[var(--text-muted)]">
              Switch themes anytime, resume, or change game mode.
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={handleTogglePause}
                className="neu-cta min-h-[44px] cursor-pointer px-5 py-2.5 text-sm font-extrabold uppercase tracking-wider"
              >
                Resume Mission
              </button>
              <button
                type="button"
                onClick={handleOpenHub}
                className="neu-btn min-h-[44px] cursor-pointer px-5 py-2.5 text-sm font-bold uppercase tracking-wider text-[var(--text-primary)]"
              >
                Switch Game / Level
              </button>
            </div>
          </div>
        </section>
      )}

      {hud.gameState === 'GAME_OVER' && hud.outcome && (
        <GameOverOverlay
          outcome={hud.outcome}
          fistHoldProgress={hud.launchHoldProgress}
          onNextLevel={handleNextLevel}
          onReplay={handleTriggerLaunch}
          onSwitchGame={handleOpenHub}
        />
      )}

      <ArenaWidgets
        gameMode={hud.gameMode}
        speedKmh={hud.speedKmh}
        hyperCarActive={hud.hyperCarActive}
        boss={hud.boss}
        activeWeapon={hud.weapon}
        empUnlocked={
          hud.levelTier >= 10 ||
          hud.levelCurrent >= 10 ||
          hud.playerProgress.unlocks.includes('emp_rail_launcher')
        }
        joltReady={hud.joltReady}
        activeDebris={hud.activeDebris}
        onSelectWeapon={handleSelectWeapon}
        visible={hud.gameState === 'PLAYING'}
      />

      {hud.gameState !== 'HUB' && hud.gameState !== 'ARMORY' && (
        <CockpitHUD
          ref={cockpitRef}
          hud={hud}
          onTouchFire={handleTouchFire}
          onTouchShield={handleTouchShield}
          onUseMedkit={handleUseMedkit}
        />
      )}

      {legalDoc && (
        <LegalModal doc={legalDoc} onSelectDoc={handleOpenLegal} onClose={handleCloseLegal} />
      )}

      <ConsentBanner
        visible={consentNeeded && !legalDoc}
        onAccept={() => handleConsent(true)}
        onDecline={() => handleConsent(false)}
        onOpenLegal={handleOpenLegal}
      />
    </main>
  );
}

export default App;
