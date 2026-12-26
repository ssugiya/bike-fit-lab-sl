import * as THREE from 'three';

/**
 * サイクリングシューズ（ローポリ）
 * ankle / shoeOrigin: THREE.Vector3。ペダルから離れたときも足首と靴の位置関係を保つ
 */
export function createShoe(ankle, shoeOrigin, upperMat, soleMat, footLength = 270) {
  const shoe = new THREE.Group();
  shoe.position.copy(shoeOrigin);
  // 元の靴モデルは足長270mm用。クリート位置を固定して前後方向だけ伸縮する。
  shoe.scale.x = footLength / 270;
  // computePedalingFrame の「足首はペダルより65mm上 + 傾き分」から角度を逆算
  shoe.rotation.z = -Math.atan2(ankle.y - shoeOrigin.y - 65, shoeOrigin.x - ankle.x);

  // 側面の輪郭を押し出して、角を1段だけ面取り（原点はペダル軸, X+がつま先）
  const extrude = (outline, width, bevel, material) => {
    const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: width - bevel * 2,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelOffset: -bevel,
      bevelSegments: 1,
    });
    geo.translate(0, 0, -(width - bevel * 2) / 2);
    const mesh = new THREE.Mesh(geo, material);
    shoe.add(mesh);
    return mesh;
  };


  // アッパー（かかと → 履き口 → 甲 → つま先）
  extrude([
    [-168, 19], [-170, 96], [-120, 82], [-85, 98],
    [-10, 68], [72, 52], [86, 30], [55, 19],
  ], 94, 14, soleMat);


  return shoe;
}
