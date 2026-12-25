export interface LensSample {
  /** Normalized horizontal displacement in [-1, 1]. Positive pulls sample from right. */
  dx: number;
  /** Normalized vertical displacement in [-1, 1]. Positive pulls sample from bottom. */
  dy: number;
  /** Signed distance to capsule perimeter in px (<= 0 inside, > 0 outside). */
  sdf: number;
  /** Normalized bezel curvature intensity in [0, 1] for optional specular shading. */
  bezel: number;
}

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));

/**
 * Pure optical displacement math for a rounded-capsule Liquid Glass lens.
 *
 * Inside the center dome it applies a gentle inward magnification pull so icons
 * and text read crisp and slightly enlarged. Along the outer bezel it applies a
 * steep convex Snell-like bend that curls background strokes around the rim.
 */
export function sampleCapsuleLens(
  x: number,
  y: number,
  width: number,
  height: number,
  bezelRatio = 0.28,
  centerMagnify = 0.18
): LensSample {
  const halfW = width / 2;
  const halfH = height / 2;
  const r = Math.min(halfW, halfH);
  const px = x - halfW;
  const py = y - halfH;

  // Signed distance to capsule spine segment along X axis
  const innerHalfW = Math.max(0, halfW - r);
  const qx = Math.max(0, Math.abs(px) - innerHalfW);
  const qy = Math.abs(py);
  const spineDist = Math.hypot(qx, qy);
  const sdf = spineDist - r;

  if (sdf > 0.5) {
    return { dx: 0, dy: 0, sdf, bezel: 0 };
  }

  // Outward unit normal pointing toward the capsule perimeter
  let outX = 0;
  let outY = 0;
  if (spineDist > 1e-4) {
    outX = (px >= 0 ? 1 : -1) * (qx / spineDist);
    outY = (py >= 0 ? 1 : -1) * (qy / spineDist);
  }

  const distFromEdge = Math.max(0, -sdf);
  const bezelPx = Math.max(4, r * clamp(bezelRatio, 0.12, 0.85));

  // Gentle convex magnification across the interior (pulls samples inward toward center)
  const domeMag = clamp(centerMagnify, 0, 0.65);
  const normX = halfW > 0 ? px / halfW : 0;
  const normY = halfH > 0 ? py / halfH : 0;
  let dx = -normX * domeMag * 0.48;
  let dy = -normY * domeMag * 0.48;

  // Steep curved glass refraction right along the rounded outer bezel
  let bezel = 0;
  if (distFromEdge < bezelPx) {
    const t = 1 - clamp(distFromEdge / bezelPx, 0, 1);
    // Smooth convex glass slope: crystal-clear inner ring, crisp curl at the rim
    const slope = Math.pow(t, 2.4) * 0.94 + Math.sin(t * Math.PI) * 0.1;
    bezel = clamp(slope, 0, 1);

    // Pull inward sharply so nearby lines/text curl smoothly along the curved edge
    const edgeStrength = bezel * 0.92;
    dx = dx * (1 - t * 0.5) - outX * edgeStrength;
    dy = dy * (1 - t * 0.5) - outY * edgeStrength;
  }

  // Feather the outermost 0.5px boundary to avoid harsh pixel clipping
  if (sdf > -0.5) {
    const alpha = clamp(0.5 - sdf, 0, 1);
    dx *= alpha;
    dy *= alpha;
  }

  return {
    dx: clamp(dx, -1, 1) || 0,
    dy: clamp(dy, -1, 1) || 0,
    sdf,
    bezel,
  };
}

/** Encode a signed [-1, 1] displacement channel into an 8-bit PNG byte around 128. */
export function encodeDisplacementChannel(normalized: number): number {
  return Math.round(clamp(128 + normalized * 127, 0, 255));
}

/** Compute slight R / G / B displacement scales for authentic chromatic edge dispersion. */
export function computeChromaticScales(baseScale: number, dispersion = 3.2): {
  r: number;
  g: number;
  b: number;
} {
  const safeBase = Math.max(0, baseScale);
  const spread = safeBase > 0.5 ? Math.min(dispersion, safeBase * 0.22) : 0;
  return {
    r: Number((safeBase + spread).toFixed(2)),
    g: Number(safeBase.toFixed(2)),
    b: Number(Math.max(0, safeBase - spread).toFixed(2)),
  };
}

/**
 * Compute elastic velocity-driven squash & stretch for the gliding liquid droplet.
 * Holding/dragging swells the bob into a bold oversized dome rising above and below
 * the dock bar; quick tab switches use a lighter hop.
 */
export function computeDropletStretch(
  velocitySlotsPerSec: number,
  isLifted: boolean,
  isHeld = false
): { scaleX: number; scaleY: number } {
  const speed = clamp(Math.abs(velocitySlotsPerSec), 0, 18);
  const stretch = Math.min(0.22, speed * 0.016);
  if (!isLifted && !isHeld) {
    return { scaleX: 1, scaleY: 1 };
  }
  if (isHeld) {
    return {
      scaleX: Number((1.3 + stretch * 0.6).toFixed(3)),
      scaleY: Number((1.62 - stretch * 0.14).toFixed(3)),
    };
  }
  return {
    scaleX: Number((1.16 + stretch * 0.7).toFixed(3)),
    scaleY: Number((1.3 - stretch * 0.18).toFixed(3)),
  };
}
