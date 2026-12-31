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

const LIGHT_LIFT = 3; // 床とちらつかない高さ
/** 開いたシャッターから床に落ちる、縁のぼけた光。右前から斜めに差し込む */
function createLightPool() {
  const material = new THREE.ShaderMaterial({
    vertexShader: `
varying vec2 vAt;
void main() {
  vAt = position.xz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
    // 光の向きに沿った along と、横の across で四角を作る。入口から遠いほど、縁がぼけて弱まる
    fragmentShader: `
uniform float uOpacity;
varying vec2 vAt;
void main() {
  vec2 dir = normalize(vec2(1.9, 1.5));
  float along = dot(vAt, dir);
  float across = abs(dot(vAt, vec2(-dir.y, dir.x)));
  float blur = mix(700.0, 200.0, smoothstep(-1500.0, 2500.0, along));
  float pool = (1.0 - smoothstep(1150.0 - blur, 1150.0 + blur, across)) * smoothstep(-1500.0, 1100.0, along);
  float edge = 1.0 - smoothstep(2300.0, 3000.0, max(abs(vAt.x), abs(vAt.y)));
  gl_FragColor = vec4(1.0, 0.93, 0.82, uOpacity * pool * edge * 0.3);
}`,
    uniforms: { uOpacity: { value: 1 } },
    transparent: true,
    depthWrite: false,
    // 床に光を足す。背景との重なり具合 (アルファ) は変えない
    blending: THREE.CustomBlending,
    blendSrc: THREE.SrcAlphaFactor,
    blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(FLOOR_HALF * 2, FLOOR_HALF * 2).rotateX(-Math.PI / 2), material);
}

export function createWorkshop() {
  const group = new THREE.Group();
  const floorMat = fading({ vertexColors: true, roughness: 0.95, color: new THREE.Color().setScalar(0.72) }); // 光だまりが見えるよう、床そのものは抑える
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
  const pool = createLightPool();
  group.add(floor, pool, shadow.mesh, ...drums, ...rails, ...feet);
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
      pool.position.y = floorY + LIGHT_LIFT;
      shadow.place(RearHub.x - 90, FrontHub.x - 90, floorY, -80); // 光と反対側へずらす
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
      pool.material.uniforms.uOpacity.value = amount;
      [floorMat, metalMat, railMat].forEach((mat) => { mat.opacity = amount; });
    },
  };
}
