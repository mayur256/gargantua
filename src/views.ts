import * as THREE from 'three';

export interface ViewPreset {
  id: string;
  name: string;
  /** Camera position; the camera always looks at the black hole at the origin. */
  position: THREE.Vector3;
  /** Which way is up on screen. Must not point along the line to the hole. */
  up: THREE.Vector3;
}

// Distances stay between the camera limits (6 to 30) in GargantuaVisualization.
export const VIEW_PRESETS: ViewPreset[] = [
  {
    id: 'classic',
    name: 'Classic view',
    position: new THREE.Vector3(0, 2, -10),
    up: new THREE.Vector3(0, 1, 0),
  },
  {
    id: 'edge-on',
    name: 'Edge-on',
    position: new THREE.Vector3(0, 0, -10),
    up: new THREE.Vector3(0, 1, 0),
  },
  {
    id: 'above',
    name: 'From above',
    position: new THREE.Vector3(0, 10, 0),
    up: new THREE.Vector3(0, 0, 1),
  },
  {
    id: 'below',
    name: 'From below',
    position: new THREE.Vector3(0, -10, 0),
    up: new THREE.Vector3(0, 0, 1),
  },
  {
    id: 'close',
    name: 'Close up',
    position: new THREE.Vector3(0, 0.9, -6.4),
    up: new THREE.Vector3(0, 1, 0),
  },
  {
    id: 'far',
    name: 'Far away',
    position: new THREE.Vector3(0, 5, -24),
    up: new THREE.Vector3(0, 1, 0),
  },
];
