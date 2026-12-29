// ==========================================
// ガレージの中。木の床と三本ローラー
// 自転車は動かさず、床の方を下げて、車輪とローラーが接する高さに合わせる
// ==========================================
import * as THREE from 'three';
import { mergeParts } from './meshes.js';
import { createGroundShadow } from './shadow.js';

const DRUM_RADIUS = 52;
const DRUM_HALF_WIDTH = 200;
const REAR_DRUM_X = 130;   // 後輪の真下から、前後2本のローラーまで
const FRONT_DRUM_X = -25;  // 前輪の真下から。少し後ろに置く
const FLOOR_GAP = 20;      // 低い方のローラーと床のすき間
const FLOOR_HALF = 3000;
const PLANK_WIDTH = 200;
const WOOD = ['#b39270', '#aa8864', '#b89876', '#a5835f', '#ae8d6a'];

// 切り替えの途中だけ透ける材質。影 (ghost.js) より先に床を描けるよう、不透明な物として並べる
const fading = (options) => new THREE.MeshStandardMaterial({
  flatShading: true,
  blending: THREE.CustomBlending,
  blendSrc: THREE.SrcAlphaFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.OneFactor,
  blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  ...options,
});

const tinted = (geometry, color) => {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  const { r, g, b } = new THREE.Color(color);
  const colors = Array.from({ length: flat.attributes.position.count }, () => [r, g, b]).flat();
  return flat.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
};

/** 進行方向に並ぶ床板。1枚ごとに色を少し変え、継ぎ目をずらす */
function floorGeometry() {
  const parts = [];
  const rows = (FLOOR_HALF * 2) / PLANK_WIDTH;
  for (let row = 0; row < rows; row++) {
    const z = -FLOOR_HALF + (row + 0.5) * PLANK_WIDTH;
    const cut = -FLOOR_HALF + 900 + ((row * 1370) % 4200);
    [[-FLOOR_HALF, cut], [cut, FLOOR_HALF]].forEach(([from, to], i) => {
      const plank = new THREE.PlaneGeometry(to - from - 6, PLANK_WIDTH - 6).rotateX(-Math.PI / 2);
      parts.push(tinted(plank.translate((from + to) / 2, 0, z), WOOD[(row * 2 + i * 3) % WOOD.length]));
    });
  }
  // 板のすき間から見える下地
  parts.push(tinted(new THREE.PlaneGeometry(FLOOR_HALF * 2, FLOOR_HALF * 2).rotateX(-Math.PI / 2).translate(0, -3, 0), '#7d6248'));
  return mergeParts(parts);
}

/** ローラー1本。両端の帯の切れ目で、回っているのが分かる */
function drumGeometry() {
  const tube = (radius, from, to, color) => {
    const geo = new THREE.CylinderGeometry(radius, radius, to - from, 12).rotateX(Math.PI / 2);
    return tinted(geo.translate(0, 0, (from + to) / 2), color);
  };
  const marks = [0, 1, 2].flatMap((i) => [-1, 1].map((side) => tinted(
    new THREE.BoxGeometry(6, 34, 70).translate(DRUM_RADIUS - 1, 0, side * 130).rotateZ((i / 3) * Math.PI * 2), '#e0542f')));
  return mergeParts([
    tube(DRUM_RADIUS, -DRUM_HALF_WIDTH, DRUM_HALF_WIDTH, '#c9ced4'),
    tube(12, -DRUM_HALF_WIDTH - 40, DRUM_HALF_WIDTH + 40, '#55595f'),
    ...marks,
  ]);
}

export function createWorkshop() {
  const group = new THREE.Group();
  const floorMat = fading({ vertexColors: true, roughness: 0.95 });
  const metalMat = fading({ vertexColors: true, roughness: 0.5, metalness: 0.1 });
  const railMat = fading({ color: 0x33373d, roughness: 0.7 });
  const floor = new THREE.Mesh(floorGeometry(), floorMat);
  floor.renderOrder = -2;
  const drumGeo = drumGeometry();
  const drums = [0, 1, 2].map(() => new THREE.Mesh(drumGeo, metalMat));
  // 長さ1で作り、ホイールベースに合わせて伸ばす
  const rails = [-1, 1].map((side) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(1, 44, 26), railMat);
    rail.position.z = side * (DRUM_HALF_WIDTH + 30);
    return rail;
  });
  const feet = [0, 1].map(() => new THREE.Mesh(new THREE.BoxGeometry(50, 22, DRUM_HALF_WIDTH * 2 + 110), railMat));
  const shadow = createGroundShadow();
  group.add(floor, shadow.mesh, ...drums, ...rails, ...feet);
  group.visible = false;

  return {
    group,
    /** 前後のハブの位置と車輪の半径に、ローラーと床を合わせる */
    place({ RearHub, FrontHub }, wheelRadius) {
      const reach = wheelRadius + DRUM_RADIUS;
      const under = (hub, dx) => [hub.x + dx, hub.y - Math.sqrt(reach ** 2 - dx ** 2)];
      const spots = [under(RearHub, -REAR_DRUM_X), under(RearHub, REAR_DRUM_X), under(FrontHub, FRONT_DRUM_X)];
      drums.forEach((drum, i) => drum.position.set(...spots[i], 0));
      const floorY = Math.min(...spots.map(([, y]) => y)) - DRUM_RADIUS - FLOOR_GAP;
      floor.position.y = floorY;
      shadow.place(RearHub.x, FrontHub.x, floorY);
      const [from, to] = [spots[0][0] - 90, spots[2][0] + 90];
      rails.forEach((rail) => {
        rail.scale.x = to - from;
        rail.position.x = (from + to) / 2;
        rail.position.y = floorY + 48;
      });
      feet.forEach((foot, i) => foot.position.set(i ? to - 60 : from + 60, floorY + 11, 0));
    },
    /** 車輪が distance (mm) 進んだ分だけ回す。車輪とは逆向き */
    roll(distance) {
      drums.forEach((drum) => { drum.rotation.z = (drum.rotation.z + distance / DRUM_RADIUS) % (Math.PI * 2); });
    },
    /** 0 = 外、1 = ガレージの中 */
    setAmount(amount) {
      group.visible = amount > 0;
      shadow.setOpacity(amount);
      [floorMat, metalMat, railMat].forEach((mat) => { mat.opacity = amount; });
    },
  };
}
