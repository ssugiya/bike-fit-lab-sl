import * as THREE from 'three';
import { forkSolids } from './shapes.js';
import { loftGeometry } from './meshes.js';

/** カーボン風ロードフォーク（ローポリ）。クラウン上端はヘッドチューブ下端と同じ断面 */
export function createFork(bike, material, wheel) {
  return new THREE.Mesh(loftGeometry(forkSolids(bike, wheel)), material);
}
