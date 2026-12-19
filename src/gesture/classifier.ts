import { GestureType, HandLandmark } from '../types/game';

export interface ClassificationResult {
  gesture: GestureType;
  aimX: number;
  aimY: number;
  pinchRatio: number;
  palmScale: number;
  extendedCount: number;
  confidence: number;
}

export interface HysteresisState {
  activeGesture: GestureType;
  fireCount: number;
  shieldCount: number;
  launchCount: number;
  switchCount: number;
  medkitCount: number;
  slowMoCount: number;
  releaseFireCount: number;
  releaseShieldCount: number;
  releaseSlowMoCount: number;
}

export function createHysteresisState(): HysteresisState {
  return {
    activeGesture: 'NONE',
    fireCount: 0,
    shieldCount: 0,
    launchCount: 0,
    switchCount: 0,
    medkitCount: 0,
    slowMoCount: 0,
    releaseFireCount: 0,
    releaseShieldCount: 0,
    releaseSlowMoCount: 0,
  };
}

function dist2D(a: HandLandmark, b: HandLandmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Classifies 21 MediaPipe hand landmarks into all 7 GestureCraft 3D commands
 * (strictly ZERO thumbs-up detection anywhere):
 *   1. Closed FIST ✊       -> LAUNCH / Confirm / Replay / Reload (0.8s hold)
 *   2. Index Pointing ☝️    -> AIM / Steer / Move
 *   3. Pinch 🤏             -> FIRE / Nitro Boost / Dash-Assassinate
 *   4. Open Palm ✋         -> EMP SHIELD / Brake / Cloak (+ Menu Swipe L/R)
 *   5. Two Fingers ✌️       -> SWITCH Weapon (1-6) / Distraction Shuriken / Drift Cut
 *   6. Three Fingers 🤟     -> MEDKIT (+35 HP) / Repair Kit
 *   7. Four Fingers 🖖      -> SLOWMO (Bullet Time) / Thermal Vision
 */
export function classifyLandmarks(
  landmarks: HandLandmark[],
  hysteresis: HysteresisState,
  allowLaunch: boolean
): ClassificationResult {
  if (landmarks.length < 21) {
    return {
      gesture: 'NONE',
      aimX: 0,
      aimY: 0,
      pinchRatio: 1,
      palmScale: 0,
      extendedCount: 0,
      confidence: 0,
    };
  }

  const wrist = landmarks[0];
  const thumbIp = landmarks[3];
  const thumbTip = landmarks[4];
  const indexMcp = landmarks[5];
  const indexPip = landmarks[6];
  const indexTip = landmarks[8];
  const middleMcp = landmarks[9];
  const middlePip = landmarks[10];
  const middleTip = landmarks[12];
  const ringPip = landmarks[14];
  const ringTip = landmarks[16];
  const pinkyMcp = landmarks[17];
  const pinkyPip = landmarks[18];
  const pinkyTip = landmarks[20];

  const palmScale = Math.max(0.05, dist2D(wrist, middleMcp));

  const rawMirroredX = 1 - indexTip.x;
  const rawY = indexTip.y;
  const aimX = clamp((rawMirroredX - 0.16) / 0.68, 0, 1) * 2 - 1;
  const aimY = clamp((rawY - 0.14) / 0.72, 0, 1) * 2 - 1;

  const indexExtended = indexTip.y < indexPip.y - 0.015;
  const middleExtended = middleTip.y < middlePip.y - 0.015;
  const ringExtended = ringTip.y < ringPip.y - 0.015;
  const pinkyExtended = pinkyTip.y < pinkyPip.y - 0.015;

  const thumbSpreadFromIndex = dist2D(thumbTip, indexMcp) / palmScale;
  const thumbFromPinky = dist2D(thumbTip, pinkyMcp) / palmScale;
  const thumbIpFromPinky = dist2D(thumbIp, pinkyMcp) / palmScale;
  const thumbExtended = thumbSpreadFromIndex > 0.48 && thumbFromPinky > thumbIpFromPinky;

  const extendedCount =
    (thumbExtended ? 1 : 0) +
    (indexExtended ? 1 : 0) +
    (middleExtended ? 1 : 0) +
    (ringExtended ? 1 : 0) +
    (pinkyExtended ? 1 : 0);

  // Curled checks for closed Fist (all 4 fingers tightly curled toward palm)
  const indexCurled = indexTip.y > indexPip.y + 0.005 || dist2D(indexTip, wrist) < palmScale * 1.18;
  const middleCurled =
    middleTip.y > middlePip.y + 0.005 || dist2D(middleTip, wrist) < palmScale * 1.16;
  const ringCurled = ringTip.y > ringPip.y + 0.005 || dist2D(ringTip, wrist) < palmScale * 1.12;
  const pinkyCurled = pinkyTip.y > pinkyPip.y + 0.005 || dist2D(pinkyTip, wrist) < palmScale * 1.06;

  const pinchRatio = dist2D(thumbTip, indexTip) / palmScale;
  const spreadDist = dist2D(indexTip, pinkyTip) / palmScale;

  // 1. Closed Fist ✊ (Launch / Confirm / Replay / Reload)
  const isClosedFist =
    allowLaunch &&
    indexCurled &&
    middleCurled &&
    ringCurled &&
    pinkyCurled &&
    !thumbExtended &&
    spreadDist < 0.8;

  // 4. Open Palm ✋ (all 5 fingers extended & wide spread)
  const isOpenPalm =
    thumbExtended &&
    indexExtended &&
    middleExtended &&
    ringExtended &&
    pinkyExtended &&
    spreadDist > 0.88;

  // 7. Four Fingers 🖖 (index+middle+ring+pinky up, thumb tucked)
  const isFourFingers =
    indexExtended &&
    middleExtended &&
    ringExtended &&
    pinkyExtended &&
    !thumbExtended &&
    spreadDist > 0.55;

  // 6. Three Fingers 🤟 (either 3-up index+middle+ring OR ILY index+pinky+thumb)
  const isThreeUp = indexExtended && middleExtended && ringExtended && !pinkyExtended;
  const isIlyPose =
    thumbExtended && indexExtended && pinkyExtended && !middleExtended && !ringExtended;
  const isThreeFingers = (isThreeUp || isIlyPose) && !isOpenPalm && !isFourFingers;

  // 5. Two Fingers / Victory ✌️ (index + middle extended, ring + pinky curled)
  const isVictory =
    indexExtended &&
    middleExtended &&
    !ringExtended &&
    !pinkyExtended &&
    pinchRatio > 0.42;

  // 3. Pinch 🤏 (dual-threshold hysteresis; excluded during Fist/Victory/3/4/Palm)
  const blockPinch = isClosedFist || isOpenPalm || isFourFingers || isThreeFingers || isVictory;
  const pinchEngage = !blockPinch && pinchRatio < 0.34;
  const pinchHeld = !blockPinch && hysteresis.activeGesture === 'FIRE' && pinchRatio < 0.44;
  const isPinching = pinchEngage || pinchHeld;

  hysteresis.launchCount = isClosedFist ? hysteresis.launchCount + 1 : 0;
  hysteresis.switchCount = isVictory ? hysteresis.switchCount + 1 : 0;
  hysteresis.medkitCount = isThreeFingers ? hysteresis.medkitCount + 1 : 0;

  if (isOpenPalm) {
    hysteresis.shieldCount += 1;
    hysteresis.releaseShieldCount = 0;
  } else {
    hysteresis.shieldCount = 0;
    hysteresis.releaseShieldCount += 1;
  }

  if (isFourFingers) {
    hysteresis.slowMoCount += 1;
    hysteresis.releaseSlowMoCount = 0;
  } else {
    hysteresis.slowMoCount = 0;
    hysteresis.releaseSlowMoCount += 1;
  }

  if (isPinching) {
    hysteresis.fireCount += 1;
    hysteresis.releaseFireCount = 0;
  } else {
    hysteresis.fireCount = 0;
    hysteresis.releaseFireCount += 1;
  }

  let nextGesture: GestureType = 'AIM';
  if (allowLaunch && hysteresis.launchCount >= 2) {
    nextGesture = 'LAUNCH';
  } else if (
    hysteresis.shieldCount >= 3 ||
    (hysteresis.activeGesture === 'SHIELD' && hysteresis.releaseShieldCount < 4)
  ) {
    nextGesture = 'SHIELD';
  } else if (
    hysteresis.slowMoCount >= 3 ||
    (hysteresis.activeGesture === 'SLOWMO' && hysteresis.releaseSlowMoCount < 4)
  ) {
    nextGesture = 'SLOWMO';
  } else if (hysteresis.medkitCount >= 4) {
    nextGesture = 'MEDKIT';
  } else if (hysteresis.switchCount >= 3) {
    nextGesture = 'SWITCH';
  } else if (
    hysteresis.fireCount >= 2 ||
    (hysteresis.activeGesture === 'FIRE' && hysteresis.releaseFireCount < 3)
  ) {
    nextGesture = 'FIRE';
  } else {
    nextGesture = 'AIM';
  }

  hysteresis.activeGesture = nextGesture;

  return {
    gesture: nextGesture,
    aimX,
    aimY,
    pinchRatio,
    palmScale,
    extendedCount,
    confidence: 0.94,
  };
}
