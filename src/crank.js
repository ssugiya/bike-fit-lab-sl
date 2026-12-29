// ==========================================
// クランクの形
// ==========================================

import * as THREE from 'three';

/** BBから +X へ伸びる、先細りのクランクアーム */
export function crankArmGeometry(len, z) {
  const shape = new THREE.Shape(
    [[-24, -12], [-12, -24], [12, -24], [len, -16], [len + 14, -8],
    [len + 14, 8], [len, 16], [12, 24], [-12, 24], [-24, 12]]
      .map(([x, y]) => new THREE.Vector2(x, y))
  );
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 18, bevelEnabled: false });
  return geo.translate(0, 0, z - 9);
}

/** チェーンリングを支える4本の太い腕の1本。中心側が太く、外へ少し絞る */
export function spiderArmGeometry(angle, z) {
  const shape = new THREE.Shape(
    [[0, -27], [30, -25], [86, -17], [86, 17], [30, 25], [0, 27]].map(([x, y]) => new THREE.Vector2(x, y))
  );
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 7, bevelEnabled: false });
  return geo.translate(0, 0, z - 3.5).rotateZ(angle);
}
