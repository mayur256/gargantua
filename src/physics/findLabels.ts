import type * as THREE from 'three';
import type { RayHit } from './traceRay';
import { traceScreenPoint } from './screenRay';
import { dopplerSide } from './describeHit';

export type LabelId = 'horizon' | 'photon-ring' | 'bright' | 'dim' | 'far-side' | 'lensed-sky';

export interface ScreenLabel {
  id: LabelId;
  name: string;
  x: number;
  y: number;
  hit: RayHit;
}

const LABEL_NAMES: Record<LabelId, string> = {
  horizon: 'Event horizon',
  'photon-ring': 'Photon ring',
  bright: 'Bright side',
  dim: 'Dim side',
  'far-side': 'Far side of disk',
  'lensed-sky': 'Bent starlight',
};

// Grid columns across the screen. ~1,000 rays in all, run once after the camera stops.
const GRID_COLUMNS = 40;
const MIN_LABEL_GAP = 36; // px, so labels don't sit on top of each other

interface Sample {
  x: number;
  y: number;
  hit: RayHit;
}

const labelFor = (hit: RayHit): LabelId | null => {
  switch (hit.kind) {
    case 'horizon':
      return 'horizon';
    case 'photon-ring':
      return 'photon-ring';
    case 'disk-far-side':
      return 'far-side';
    case 'disk': {
      const side = dopplerSide(hit);
      return side === 'bright' ? 'bright' : side === 'dim' ? 'dim' : null;
    }
    case 'lensed-sky':
      // Only clearly bent sky, close enough to the hole to be worth pointing at.
      return hit.bendDegrees >= 15 ? 'lensed-sky' : null;
    default:
      return null;
  }
};

/** The sample nearest the middle of its group, so the label sits inside the region. */
const pickMiddle = (samples: Sample[]): Sample => {
  const cx = samples.reduce((s, p) => s + p.x, 0) / samples.length;
  const cy = samples.reduce((s, p) => s + p.y, 0) / samples.length;
  let best = samples[0];
  let bestD = Infinity;
  for (const p of samples) {
    const d = (p.x - cx) ** 2 + (p.y - cy) ** 2;
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
};

/**
 * Finds a screen position for each labelled region by tracing a coarse grid of rays,
 * so the labels follow the lensed image (the far side of the disk shows up above
 * the hole, not where it really is). Regions that are off screen get no label.
 */
export function findLabels(
  camera: THREE.PerspectiveCamera,
  width: number,
  height: number,
): ScreenLabel[] {
  const step = width / GRID_COLUMNS;
  const groups = new Map<LabelId, Sample[]>();
  for (let y = step / 2; y < height; y += step) {
    for (let x = step / 2; x < width; x += step) {
      const hit = traceScreenPoint(camera, width, height, x, y);
      const id = labelFor(hit);
      if (!id) continue;
      const list = groups.get(id) ?? [];
      list.push({ x, y, hit });
      groups.set(id, list);
    }
  }

  const picks = new Map<LabelId, Sample>();
  for (const [id, samples] of groups) picks.set(id, pickMiddle(samples));

  // The photon ring is too thin for the grid. Walk up from the middle of the shadow
  // one pixel at a time until the ray stops falling in: the ring is right there.
  const horizon = picks.get('horizon');
  if (horizon) {
    for (let y = horizon.y; y > 0; y -= 1) {
      const hit = traceScreenPoint(camera, width, height, horizon.x, y);
      if (hit.kind === 'horizon') continue;
      // Look a few pixels further out for the ring itself.
      for (let k = 0; k < 6; k++) {
        const ring = traceScreenPoint(camera, width, height, horizon.x, y - k);
        if (ring.kind === 'photon-ring') {
          picks.set('photon-ring', { x: horizon.x, y: y - k, hit: ring });
          break;
        }
      }
      break;
    }
  }

  const order: LabelId[] = ['horizon', 'photon-ring', 'bright', 'dim', 'far-side', 'lensed-sky'];
  const labels: ScreenLabel[] = [];
  for (const id of order) {
    const p = picks.get(id);
    if (!p) continue;
    const tooClose = labels.some((l) => (l.x - p.x) ** 2 + (l.y - p.y) ** 2 < MIN_LABEL_GAP ** 2);
    if (tooClose) continue;
    labels.push({ id, name: LABEL_NAMES[id], x: p.x, y: p.y, hit: p.hit });
  }
  return labels;
}
