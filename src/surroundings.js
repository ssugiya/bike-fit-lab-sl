// ==========================================
// 周りから届く光。室内は開いたシャッターからの外光、屋外は青空と地面の照り返し
// 小さな画像に1度だけ焼いて使い回すので、描く部品は増えない
// ふつうの部品にはツヤを足さず、面の向きごとの明るさと色の差だけを出す。フレームの塗装だけ、灯りをぼかさずに映す
// ==========================================
import * as THREE from 'three';

const BLUR = 0.06; // 灯りの形がくっきり映ると、つるつるして見えるので、ぼかす

/** strength は明るさ。1を超えると光源になる */
const glow = (geometry, color, strength, [x, y, z] = [0, 0, 0]) => {
  const material = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength), side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  return mesh;
};
const ground = (color, strength) => glow(new THREE.CircleGeometry(19, 24).rotateX(-Math.PI / 2), color, strength, [0, -1.5, 0]);

// 原点が自転車。大きさは見た目だけの単位。+x が自転車の前、+z が右側
// 右前の開いたシャッターから外の光が入り、反対の壁は暗く、床は木の色に照り返す
const garage = () => {
  const shutter = glow(new THREE.PlaneGeometry(7, 4.2), 0xf4f8ff, 5);
  shutter.position.set(4.6, 1.2, 3.4);
  shutter.lookAt(0, 0.6, 0);
  return [
    glow(new THREE.BoxGeometry(12, 6, 12), 0xb9b0a4, 0.5, [0, 1, 0]),
    ground(0xa07a54, 0.6),
    glow(new THREE.PlaneGeometry(5, 0.8).rotateX(Math.PI / 2), 0xf4f8ff, 3, [0.5, 3.6, 0]), // 天窓。上を向いた面を沈ませない
    shutter,
  ];
};
// 太陽は平行光源 (app.js) が受け持つ。ここにも置くと、光の点が二重に映る
// isSharp: 塗装に映す方
const sky = (isSharp) => [
  glow(new THREE.SphereGeometry(20, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0x9cc4ee, 1),
  glow(new THREE.CylinderGeometry(19, 19, 7, 16, 1, true), 0xe6eef5, 1.05, [0, 2, 0]), // 地平線の近くは白っぽい
  ground(0x8a8c88, 0.55),
  // 薄い雲の明るい帯。塗装にうっすら白い筋が映る
  ...(isSharp ? [-7, 7].map((z) => glow(new THREE.BoxGeometry(24, 0.1, 1), 0xffffff, 4, [0, 8, z])) : []),
];

export function createSurroundings(renderer) {
  const bake = (parts, blur) => {
    const scene = new THREE.Scene();
    scene.add(...parts);
    const generator = new THREE.PMREMGenerator(renderer);
    const target = generator.fromScene(scene, blur);
    generator.dispose();
    parts.forEach(({ geometry, material }) => { geometry.dispose(); material.dispose(); });
    return target;
  };
  let indoor;
  let outdoor;
  const bakeAll = () => {
    [indoor, outdoor].forEach((place) => Object.values(place ?? {}).forEach((target) => target.dispose()));
    [indoor, outdoor] = [garage, sky].map((parts) => ({ soft: bake(parts(false), BLUR), sharp: bake(parts(true), 0) }));
  };
  bakeAll();
  return {
    /** 描画の状態が失われた後に、焼き直す */
    bakeAll,
    /** amount: 0 = 外、1 = ガレージの中。soft はふつうの部品、sharp は塗装に使う */
    at(amount) {
      const { soft, sharp } = amount > 0.5 ? indoor : outdoor;
      return { soft: soft.texture, sharp: sharp.texture };
    },
  };
}
