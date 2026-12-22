import type { RayHit } from './traceRay';

export interface HitDescription {
  title: string;
  body: string;
  /** One live fact about this exact spot. */
  detail: string;
}

// Doppler factors this far from 1 are called the bright or dim side of the disk.
const BRIGHT_SIDE = 1.15;
const DIM_SIDE = 0.87;

const fmt = (n: number) => (n >= 10 ? n.toFixed(0) : n.toFixed(1));

export const dopplerSide = (hit: RayHit): 'bright' | 'dim' | null => {
  if (hit.kind !== 'disk' || hit.dopplerFactor === undefined) return null;
  if (hit.dopplerFactor >= BRIGHT_SIDE) return 'bright';
  if (hit.dopplerFactor <= DIM_SIDE) return 'dim';
  return null;
};

/** Plain-language text for what a ray hit. Distances are in horizon radii. */
export function describeHit(hit: RayHit, cameraDistance: number): HitDescription {
  switch (hit.kind) {
    case 'horizon':
      return {
        title: 'Event horizon',
        body:
          'Light that crosses the event horizon falls in and can never come back out, so this patch is black. ' +
          'The shadow looks about 2.6 times wider than the horizon itself, because gravity bends nearby light around it.',
        detail: `You are ${fmt(cameraDistance)} horizon radii from the centre.`,
      };
    case 'photon-ring':
      return {
        title: 'Photon ring',
        body:
          'This light skimmed the photon sphere, where gravity is strong enough to bend light into a circle. ' +
          'It swung round the black hole before escaping to you.',
        detail: `It came within ${fmt(hit.closestApproach)} horizon radii of the centre.`,
      };
    case 'disk-far-side':
      return {
        title: 'Far side of the disk',
        body:
          'This is the part of the disk behind the black hole, which should be hidden from you. ' +
          'Gravity bends its light over or under the hole, so you can still see it.',
        detail: `This light was bent by about ${fmt(hit.bendDegrees)}°.`,
      };
    case 'disk': {
      const r = fmt(hit.diskRadius ?? hit.closestApproach);
      const factor = hit.dopplerFactor ?? 1;
      const side = dopplerSide(hit);
      if (side === 'bright') {
        return {
          title: 'Bright side of the disk',
          body:
            'The gas on this side is moving toward you, so its light is boosted and looks brighter. ' +
            "That's the Doppler effect, the same one that raises a siren's pitch as it comes closer.",
          detail: `About ${fmt(factor)}x brighter than still gas, ${r} horizon radii out.`,
        };
      }
      if (side === 'dim') {
        return {
          title: 'Dim side of the disk',
          body:
            'The gas on this side is moving away from you, so its light is stretched and looks dimmer. ' +
            "That's the Doppler effect, the same one that lowers a siren's pitch as it drives away.",
          detail: `About ${fmt(factor)}x as bright as still gas, ${r} horizon radii out.`,
        };
      }
      return {
        title: 'Accretion disk',
        body:
          'Hot gas spirals into the black hole and glows as friction heats it. ' +
          'The gas orbits faster the closer it gets to the inner edge.',
        detail: `This gas is ${r} horizon radii from the centre.`,
      };
    }
    case 'lensed-sky':
      return {
        title: 'Bent starlight',
        body:
          'Gravity bends light from the stars behind the black hole on its way to you. ' +
          "That's why the sky near the hole looks stretched and warped.",
        detail: `This light was bent by about ${fmt(hit.bendDegrees)}°.`,
      };
    case 'sky':
      return {
        title: 'Distant stars',
        body: 'This light passes far from the black hole, so it reaches you almost unbent.',
        detail: 'It was bent by less than 1°.',
      };
  }
}
