/**
 * Custom GLSL shaders for the glowing neon grid canyon, sky dome, and horizon landmark.
 * Uses screen-space derivatives (fwidth) for crisp, anti-aliased grid lines at 60 FPS.
 */

export const GRID_VERTEX_SHADER = /* glsl */ `
  varying vec2 vWorldPos;
  varying float vDist;

  void main() {
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPosition.xz;
    vec4 mvPosition = viewMatrix * worldPosition;
    vDist = -mvPosition.z;
    gl_Position = projectionMatrix * mvPosition;
  }
`;

export const GRID_FRAGMENT_SHADER = /* glsl */ `
  uniform float uScroll;
  uniform float uTime;
  uniform vec3 uPrimaryColor;
  uniform vec3 uSecondaryColor;
  uniform vec3 uFloorColor;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform float uCanyonWidth;

  varying vec2 vWorldPos;
  varying float vDist;

  void main() {
    vec2 coord = vec2(vWorldPos.x * 0.32, (vWorldPos.y - uScroll) * 0.24);
    vec2 grid = abs(fract(coord - 0.5) - 0.5) / max(fwidth(coord), vec2(0.001));
    float line = 1.0 - min(min(grid.x, grid.y), 1.0);

    // Sub-grid for extra depth perception inside the runway
    vec2 subCoord = coord * 2.0;
    vec2 subGrid = abs(fract(subCoord - 0.5) - 0.5) / max(fwidth(subCoord), vec2(0.001));
    float subLine = (1.0 - min(min(subGrid.x, subGrid.y), 1.0)) * 0.28;

    float absX = abs(vWorldPos.x);
    float runwayFactor = 1.0 - smoothstep(uCanyonWidth * 0.42, uCanyonWidth * 0.72, absX);
    float edgeRail = smoothstep(uCanyonWidth * 0.44, uCanyonWidth * 0.49, absX)
                   * (1.0 - smoothstep(uCanyonWidth * 0.49, uCanyonWidth * 0.54, absX));

    // Subtle traveling energy pulse down the runway
    float pulse = 0.5 + 0.5 * sin((vWorldPos.y - uScroll * 1.4) * 0.14 - uTime * 2.4);
    float centerGuide = smoothstep(0.32, 0.0, absX) * (0.35 + 0.35 * pulse);

    vec3 lineColor = mix(uSecondaryColor, uPrimaryColor, runwayFactor);
    vec3 color = uFloorColor;
    color += lineColor * line * (0.72 + 0.28 * runwayFactor);
    color += uPrimaryColor * subLine * runwayFactor * 0.65;
    color += uSecondaryColor * edgeRail * 1.5;
    color += uPrimaryColor * centerGuide * 0.8;

    // Real-time wet-road puddle sheen + animated rain-ripple streaks
    float puddleNoise = sin(vWorldPos.x * 0.42) * cos((vWorldPos.y - uScroll) * 0.16)
                      + 0.5 * sin(vWorldPos.x * 0.95 + (vWorldPos.y - uScroll) * 0.28);
    float puddleMask = smoothstep(0.18, 0.95, puddleNoise) * runwayFactor;
    float streak = pow(max(0.0, 1.0 - abs(fract(vWorldPos.x * 0.19) - 0.5) * 4.0), 3.0);
    float ripplePhase = fract((vWorldPos.y - uScroll) * 0.11 + vWorldPos.x * 0.07 - uTime * 0.65);
    float rippleRing = smoothstep(0.08, 0.0, abs(ripplePhase - 0.5)) * puddleMask * 0.25;
    float sheen = exp(-absX * 0.11) * exp(-max(vDist, 0.0) * 0.007) * 0.22;
    color += uPrimaryColor * (sheen + puddleMask * 0.12 + rippleRing);
    color += uSecondaryColor * puddleMask * streak * 0.18 * (0.65 + 0.35 * sin(uTime * 1.9 + vWorldPos.y * 0.05));

    // Exponential squared fog matching scene.fog
    float fogFactor = 1.0 - exp(-pow(vDist * uFogDensity, 2.0));
    color = mix(color, uFogColor, clamp(fogFactor, 0.0, 1.0));

    gl_FragColor = vec4(color, 1.0);
  }
`;

export const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uTopColor;
  uniform vec3 uBottomColor;
  uniform vec3 uGlowColor;
  uniform float uTime;

  varying vec3 vDir;

  void main() {
    float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
    float horizon = smoothstep(0.28, 0.85, h);
    vec3 col = mix(uBottomColor, uTopColor, horizon);

    // Subtle atmospheric horizon band facing forward (-Z)
    float forward = max(dot(normalize(vec3(vDir.x, vDir.y * 0.6, vDir.z)), vec3(0.0, 0.04, -1.0)), 0.0);
    float band = pow(forward, 6.0) * exp(-abs(vDir.y - 0.04) * 5.5);
    col += uGlowColor * band * (0.45 + 0.08 * sin(uTime * 0.7));

    gl_FragColor = vec4(col, 1.0);
  }
`;

export const SUN_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const SUN_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uTopColor;
  uniform vec3 uBottomColor;
  uniform float uTime;
  uniform float uStriped;

  varying vec2 vUv;

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float d = length(p);

    // Soft outer corona
    float halo = exp(-d * d * 2.6) * 0.55;
    // Crisp disc
    float disc = 1.0 - smoothstep(0.48, 0.505, d);

    float gradY = clamp((p.y + 0.5) / 1.0, 0.0, 1.0);
    vec3 discCol = mix(uBottomColor, uTopColor, gradY);

    // Retro horizontal slices in lower half when synthwave/cyberpunk
    float stripeMask = 1.0;
    if (uStriped > 0.5 && p.y < 0.12) {
      float wave = sin((p.y - uTime * 0.025) * 44.0);
      float thickness = mix(-0.18, 0.72, clamp((-p.y) / 0.55, 0.0, 1.0));
      stripeMask = smoothstep(thickness - 0.12, thickness + 0.06, wave);
    }

    float alpha = clamp(halo + disc * stripeMask, 0.0, 1.0);
    vec3 color = mix(uBottomColor * 0.9, discCol, disc);

    if (alpha < 0.01) discard;
    gl_FragColor = vec4(color, alpha);
  }
`;
