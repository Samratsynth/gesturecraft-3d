export interface EmaState2D {
  x: number;
  y: number;
  initialized: boolean;
}

/**
 * Adaptive 2D Exponential Moving Average filter.
 * Steady during fine aiming tremor; increases responsiveness during rapid flicks.
 */
export function updateEma2D(
  state: EmaState2D,
  targetX: number,
  targetY: number,
  baseAlpha = 0.24,
  fastAlpha = 0.58,
  deadzone = 0.003
): { x: number; y: number } {
  if (!state.initialized) {
    state.x = targetX;
    state.y = targetY;
    state.initialized = true;
    return { x: state.x, y: state.y };
  }

  const dx = targetX - state.x;
  const dy = targetY - state.y;
  const dist = Math.hypot(dx, dy);

  if (dist < deadzone) {
    return { x: state.x, y: state.y };
  }

  // Ramp alpha up when hand moves quickly across screen
  const boost = Math.min(1, Math.max(0, (dist - 0.08) / 0.35));
  const alpha = baseAlpha + (fastAlpha - baseAlpha) * boost;

  state.x += dx * alpha;
  state.y += dy * alpha;

  return { x: state.x, y: state.y };
}

export function resetEma2D(state: EmaState2D): void {
  state.x = 0;
  state.y = 0;
  state.initialized = false;
}
