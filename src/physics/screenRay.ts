import * as THREE from 'three';
import { traceRay, type RayHit } from './traceRay';

const _dir = new THREE.Vector3();

/**
 * Traces the ray behind a point on the screen (CSS pixels from the canvas's top-left),
 * built the same way as the shader builds it in main().
 */
export function traceScreenPoint(
  camera: THREE.PerspectiveCamera,
  width: number,
  height: number,
  x: number,
  y: number,
): RayHit {
  const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  const ndcX = (x / width) * 2 - 1;
  const ndcY = 1 - (y / height) * 2;
  _dir
    .set(ndcX * (width / height) * tanHalfFov, ndcY * tanHalfFov, -1)
    .normalize()
    .applyQuaternion(camera.quaternion);
  return traceRay(camera.position, _dir);
}

/**
 * For a finger tap: the photon ring is only a pixel or two wide, so if any ray
 * within `radius` pixels of the tap skimmed it, report the ring. Otherwise report
 * what is under the centre of the tap.
 */
export function traceTap(
  camera: THREE.PerspectiveCamera,
  width: number,
  height: number,
  x: number,
  y: number,
  radius: number,
): RayHit {
  const centre = traceScreenPoint(camera, width, height, x, y);
  if (radius <= 0) return centre;
  for (let dy = -radius; dy <= radius; dy += radius / 2) {
    for (let dx = -radius; dx <= radius; dx += radius / 2) {
      if (dx === 0 && dy === 0) continue;
      const hit = traceScreenPoint(camera, width, height, x + dx, y + dy);
      if (hit.kind === 'photon-ring') return hit;
    }
  }
  return centre;
}
