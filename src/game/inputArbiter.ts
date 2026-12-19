export interface RawInputState {
  aimX: number; // -1..1
  aimY: number; // -1..1
  firing: boolean;
  shield: boolean;
  slowMo: boolean;
  keyLeft: boolean;
  keyRight: boolean;
  keyUp: boolean;
  keyDown: boolean;
  keyFire: boolean;
  keyShield: boolean;
  keySlowMo: boolean;
  mouseFire: boolean;
  mouseShield: boolean;
  touchFire: boolean;
  touchShield: boolean;
}

export function createInitialInputState(): RawInputState {
  return {
    aimX: 0,
    aimY: 0,
    firing: false,
    shield: false,
    slowMo: false,
    keyLeft: false,
    keyRight: false,
    keyUp: false,
    keyDown: false,
    keyFire: false,
    keyShield: false,
    keySlowMo: false,
    mouseFire: false,
    mouseShield: false,
    touchFire: false,
    touchShield: false,
  };
}

export function applyKeyboardAim(state: RawInputState, dt: number): void {
  const speed = 1.65;
  if (state.keyLeft) state.aimX -= speed * dt;
  if (state.keyRight) state.aimX += speed * dt;
  if (state.keyUp) state.aimY -= speed * dt;
  if (state.keyDown) state.aimY += speed * dt;
  state.aimX = Math.max(-0.96, Math.min(0.96, state.aimX));
  state.aimY = Math.max(-0.88, Math.min(0.76, state.aimY));
  state.firing = state.keyFire || state.mouseFire || state.touchFire;
  state.shield = state.keyShield || state.mouseShield || state.touchShield;
  state.slowMo = state.keySlowMo;
}
