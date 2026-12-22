// A JavaScript copy of the ray march in src/shaders/blackhole.frag, for a single ray.
// The shader colours every pixel; this answers "what did the light at this pixel
// come from?" so a tap or hover can explain it. Keep the numbers in step with the
// shader: if you change a constant there, change it here too.

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

const MAX_ITERATIONS = 256;
const STEP_SIZE = 0.1;
const MAX_STEP_SCALE = 3.0;
const ESCAPE_RADIUS = 20.0;
const HORIZON_RADIUS = 1.0; // the shader's unit of length
const INNER_DISK_RADIUS = 2.0;
const OUTER_DISK_RADIUS = 5.0;
// With this force law, light can orbit at 1.5 horizon radii (the photon sphere).
// Rays that come this close were bent round the hole before reaching the camera.
export const PHOTON_SPHERE_RADIUS = 1.5;
const PHOTON_RING_MARGIN = 0.12;

export type RayHitKind =
  | 'horizon'
  | 'photon-ring'
  | 'disk'
  | 'disk-far-side'
  | 'lensed-sky'
  | 'sky';

export interface RayHit {
  kind: RayHitKind;
  /** Closest the ray came to the centre, in horizon radii. */
  closestApproach: number;
  /** How far gravity turned the ray, in degrees. */
  bendDegrees: number;
  /** Where on the disk the ray landed, in horizon radii (disk hits only). */
  diskRadius?: number;
  /** The shader's Doppler brightness factor (disk hits only): above 1 is brighter. */
  dopplerFactor?: number;
}

const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z;
const len = (a: Vec3) => Math.sqrt(dot(a, a));
const cross = (a: Vec3, b: Vec3): Vec3 => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
const normalize = (a: Vec3): Vec3 => {
  const l = len(a) || 1;
  return { x: a.x / l, y: a.y / l, z: a.z / l };
};
const angleDegrees = (a: Vec3, b: Vec3) => {
  const c = dot(normalize(a), normalize(b));
  return (Math.acos(Math.min(1, Math.max(-1, c))) * 180) / Math.PI;
};

/**
 * Traces one ray from the camera. Position and direction are in Three.js world
 * space, as for the shader's uCamPos and the rotated view direction.
 */
export function traceRay(cameraPosition: Vec3, direction: Vec3): RayHit {
  // Same X mirror as the shader (MIRROR_X).
  const camera: Vec3 = { x: -cameraPosition.x, y: cameraPosition.y, z: cameraPosition.z };
  let pos: Vec3 = camera;
  let dir: Vec3 = normalize({ x: -direction.x, y: direction.y, z: direction.z });
  const startDir = dir;
  const camDistance = len(pos);
  let closest = camDistance;

  const result = (kind: RayHitKind, extra: Partial<RayHit> = {}): RayHit => ({
    kind,
    closestApproach: closest / HORIZON_RADIUS,
    bendDegrees: angleDegrees(startDir, dir),
    ...extra,
  });

  // Jump to the escape sphere when zoomed out, exactly as the shader does.
  const startDist2 = dot(pos, pos);
  if (startDist2 > ESCAPE_RADIUS * ESCAPE_RADIUS) {
    const b = dot(pos, dir);
    const c = startDist2 - ESCAPE_RADIUS * ESCAPE_RADIUS;
    const disc = b * b - c;
    if (b >= 0 || disc <= 0) {
      closest = b >= 0 ? camDistance : Math.sqrt(Math.max(0, startDist2 - b * b));
      return result('sky');
    }
    const t = -b - Math.sqrt(disc);
    pos = { x: pos.x + dir.x * t, y: pos.y + dir.y * t, z: pos.z + dir.z * t };
  }

  const h = cross(pos, dir);
  const h2 = dot(h, h);

  for (let i = 0; i < MAX_ITERATIONS; i++) {
    const dist = len(pos);
    closest = Math.min(closest, dist);
    if (dist < HORIZON_RADIUS) {
      return result('horizon');
    }
    if (dist > ESCAPE_RADIUS && dot(pos, dir) > 0) {
      break;
    }
    const stepSize =
      STEP_SIZE * Math.min(MAX_STEP_SCALE, Math.max(1, dist - OUTER_DISK_RADIUS));
    const dist2 = dist * dist;
    const pull = (-1.5 * h2 * stepSize) / (dist2 * dist2 * dist);
    dir = { x: dir.x + pos.x * pull, y: dir.y + pos.y * pull, z: dir.z + pos.z * pull };
    const next: Vec3 = {
      x: pos.x + dir.x * stepSize,
      y: pos.y + dir.y * stepSize,
      z: pos.z + dir.z * stepSize,
    };

    if (
      dist > INNER_DISK_RADIUS &&
      dist < OUTER_DISK_RADIUS &&
      pos.y * next.y < STEP_SIZE * STEP_SIZE * STEP_SIZE
    ) {
      // Same Doppler factor the shader multiplies the disk colour by.
      const nn = normalize(next);
      const shift = { x: -0.6 * nn.z, y: 0, z: 0.6 * nn.x }; // 0.6 * cross(n, up)
      const velocity = dot(dir, shift);
      const dopplerFactor = Math.sqrt((1 - velocity) / (1 + velocity));
      // The far side is the half of the disk behind the hole, as seen from the camera
      // (compared in the disk's own plane, so camera height doesn't matter).
      const farSide = next.x * camera.x + next.z * camera.z < 0;
      return result(farSide ? 'disk-far-side' : 'disk', {
        diskRadius: dist / HORIZON_RADIUS,
        dopplerFactor,
      });
    }
    pos = next;
  }

  if (closest < PHOTON_SPHERE_RADIUS + PHOTON_RING_MARGIN) {
    return result('photon-ring');
  }
  return result(angleDegrees(startDir, dir) >= 1 ? 'lensed-sky' : 'sky');
}
