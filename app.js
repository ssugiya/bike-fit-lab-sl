import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  deg2rad,
  computeBikeGeometry,
  saddleSetbackFromNose,
  computeRiderLandmarks,
  solveTorsoAngle,
  computePedalingFrame,
  evaluateJointFit,
} from './kinematics.js';
import { createCockpit } from './cockpit.js';
import { createHand, createDropsHand } from './hands.js';
import { createShoe } from './shoe.js';
import { createHelmet } from './helmet.js';
import { initLanguageSwitcher, formatFitWarning, getUnreachableText } from './i18n.js';
import { createFork } from './fork.js';
import { createWheel } from './wheel.js';
import { frameTubes, frameDrums, logoQuads, stemRings, octagonRing, sectionAxes } from './shapes.js';
import { loftGeometry, mergeParts, limbGeometry, placeLimb, annulusGeometry } from './meshes.js';
import {
  DEFAULT_FRAME,
  DEFAULT_SETUP,
  DEFAULT_RIDER,
  UPPER_ARM_SHARE,
  deriveFromHeight,
  changeCrankLength,
} from './defaults.js';
import { encodeShareParams, applyShareParams, LEGACY_RIDER } from './share.js';

const toVec3 = (p) => new THREE.Vector3(p.x, p.y, p.z);

// ==========================================
// 1. データ構造・初期値・プリセット
// ==========================================
let frameModels = [];
const state = {
  frameColor: '#ffea00',
  frameColor2: '#111827',
  frameColorMode: 'solid',
  logoColor: '#111111',
  barTapeColor: '#222630',
  frame: { ...DEFAULT_FRAME },
  setup: { ...DEFAULT_SETUP },
  rider: { ...DEFAULT_RIDER },
};

// ==========================================
// 2. Three.js シーン初期化
// ==========================================
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(
  40,
  container.clientWidth / container.clientHeight,
  10,
  20000
);
camera.position.set(150, 550, 3200);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setSize(container.clientWidth, container.clientHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
container.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(150, 350, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.update();

// ライティング（空と地面の色で、下向きの面も黒くつぶさない）
scene.add(new THREE.HemisphereLight(0xffffff, 0x9aa3ad, 1.7));

const dirLight = new THREE.DirectionalLight(0xffffff, 2.0);
dirLight.position.set(1000, 2000, 1500);
scene.add(dirLight);

const backLight = new THREE.DirectionalLight(0xe6eeff, 0.9);
backLight.position.set(-1000, 1000, -1500);
scene.add(backLight);

// 画面に変化があったときだけ描画する
let needsRender = true;
function invalidate() {
  needsRender = true;
}
controls.addEventListener('change', invalidate);
renderer.domElement.addEventListener('webglcontextrestored', invalidate);

// 部品の材質。色は実物に合わせる。映り込む環境がないので、金属度は低くして色を出す
const standardMat = (color, roughness, metalness = 0.05, flatShading = true) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, flatShading });
const MATS = {
  carbon: standardMat(0x2b2d30, 0.45, 0.15),      // シートポスト、ステム、クランク
  chainring: standardMat(0x55595f, 0.4, 0.25),
  saddle: standardMat(0x232426, 0.75),
  rail: standardMat(0x9a9ea4, 0.4, 0.3, false),
  skin: standardMat(0xcdb5a2, 0.88),
  jersey: standardMat(0x4d7c7a, 0.85),
  shorts: standardMat(0x2f3947, 0.88),
  sock: standardMat(0xeef0f2, 0.85),
  shoe: standardMat(0x3a424e, 0.8),
  warning: new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x7f1d1d, roughness: 0.7, flatShading: true }),
  logo: standardMat(0x111111, 0.4, 0.05, false),
};

// フレームとフォークの塗装。色と塗り分けは uniform で変え、材質は使い回す
const twoTone = {
  uColor2: { value: new THREE.Color() },
  uSplit: { value: 0 },
  uIsVertical: { value: 0 },
};
const SOLID_COLOR_SPLIT = -1e6; // どの位置も境界より上になり、1色になる
function createPaintMat() {
  const mat = standardMat(0xffffff, 0.45, 0.1);
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, twoTone);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTwoToneWorldPos;')
      .replace(
        '#include <worldpos_vertex>',
        '#include <worldpos_vertex>\nvTwoToneWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;'
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform vec3 uColor2;\nuniform float uSplit;\nuniform float uIsVertical;\nvarying vec3 vTwoToneWorldPos;'
      )
      .replace(
        '#include <color_fragment>',
        '#include <color_fragment>\nfloat coord = mix(vTwoToneWorldPos.x, vTwoToneWorldPos.y, uIsVertical);\nif (coord < uSplit) { diffuseColor.rgb = uColor2; }'
      );
  };
  mat.customProgramCacheKey = () => 'two-tone';
  return mat;
}
const frameMat = createPaintMat();
const forkMat = createPaintMat();

// 動的グループ
const bikeGroup = new THREE.Group();
const riderGroup = new THREE.Group();
const crankLegGroup = new THREE.Group();
const groundGroup = new THREE.Group();
scene.add(groundGroup, bikeGroup, riderGroup, crankLegGroup);

// ==========================================
// 3. ユーティリティ
// ==========================================

/**
 * グループ内のジオメトリを解放してクリア（メモリリーク防止）
 */
function disposeGroup(group) {
  group.traverse((obj) => {
    if (obj.geometry && !obj.geometry.userData.shared) {
      obj.geometry.dispose();
    }
  });
  group.clear();
}

/**
 * 2点間を結ぶ円柱メッシュを生成
 */
function createTube(p1, p2, radius, material) {
  const dir = new THREE.Vector3().subVectors(p2, p1);
  const len = dir.length();
  if (len < 0.001) return new THREE.Object3D();

  const geo = new THREE.CylinderGeometry(radius, radius, len, 8);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.copy(p1).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return mesh;
}


/**
 * ローポリ・サドルを生成
 *
 * 上面輪郭（後部が広く、ノーズへ向けて細くなる）と側面プロファイル
 * （後部がわずかに高く、中央が沈み、ノーズがやや下がる）を
 * 断面ロフトでつなぐ。上面中央には浅い溝を付け、座面らしく見せる。
 * 原点は座面トップ中央付近、X+ が前方、単位は mm。
 */
function createSaddle(material, railMaterial, length) {
  // [x, 半幅, 上面Y, 下面Y] 後端 → ノーズ先端
  const sections = [
    [-132, 46, -2, -16],
    [-118, 68, 2, -21],
    [-84, 70, 1, -23],
    [-40, 52, -3, -23],
    [10, 36, -5, -21],
    [62, 26, -5, -19],
    [104, 19, -3, -16],
    [132, 13, -3, -13],
    [142, 5, -5, -11],
  ];

  // 上面は左右の座骨部が高く中央が沈む八角形断面
  const ring = (halfWidth, topY, bottomY) => [
    [-halfWidth, topY - 9],
    [-halfWidth * 0.58, topY],
    [0, topY - 4],
    [halfWidth * 0.58, topY],
    [halfWidth, topY - 9],
    [halfWidth * 0.66, bottomY],
    [0, bottomY - 3],
    [-halfWidth * 0.66, bottomY],
  ];

  const positions = [];
  const indices = [];
  const ringSize = 8;

  sections.forEach(([x, halfWidth, topY, bottomY]) => {
    ring(halfWidth, topY, bottomY).forEach(([z, y]) => {
      positions.push(x, y, z);
    });
  });

  for (let s = 0; s < sections.length - 1; s++) {
    for (let i = 0; i < ringSize; i++) {
      const a = s * ringSize + i;
      const b = s * ringSize + ((i + 1) % ringSize);
      const c = (s + 1) * ringSize + i;
      const d = (s + 1) * ringSize + ((i + 1) % ringSize);
      indices.push(a, c, b, b, c, d);
    }
  }

  // 後端・ノーズ先端のキャップ（扇形）
  const capCenter = (sectionIndex) => {
    const [x, , topY, bottomY] = sections[sectionIndex];
    positions.push(x, (topY + bottomY) / 2, 0);
    return positions.length / 3 - 1;
  };
  const rearCenter = capCenter(0);
  const noseCenter = capCenter(sections.length - 1);
  const noseBase = (sections.length - 1) * ringSize;
  for (let i = 0; i < ringSize; i++) {
    const next = (i + 1) % ringSize;
    indices.push(rearCenter, next, i);
    indices.push(noseCenter, noseBase + i, noseBase + next);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals(); // flatShading 前提で面ごとに陰影が付く

  const group = new THREE.Group();
  group.add(new THREE.Mesh(geo, material));

  // サドルレール（後部からノーズへ収束する2本の細いチューブ）
  [-1, 1].forEach((side) => {
    const rear = new THREE.Vector3(-96, -30, side * 30);
    const mid = new THREE.Vector3(-8, -34, side * 24);
    const front = new THREE.Vector3(96, -24, side * 9);
    group.add(createTube(rear, mid, 3.2, railMaterial));
    group.add(createTube(mid, front, 3.2, railMaterial));
  });

  // 前後の中央で座面の上縁を測る。中央のくぼみは測定に含めない。
  const centerX = (sections[0][0] + sections[sections.length - 1][0]) / 2;
  const i = sections.findIndex(([x]) => x >= centerX);
  const [x0, , y0] = sections[i - 1];
  const [x1, , y1] = sections[i];
  const topY = THREE.MathUtils.lerp(y0, y1, (centerX - x0) / (x1 - x0));
  const modelLength = sections[sections.length - 1][0] - sections[0][0];
  group.scale.x = length / modelLength;
  group.position.set(-centerX * group.scale.x, -topY, 0);
  return group;
}



/** 向かい合う2点を結ぶ、八角断面の部品 */
function createBeam(p1, p2, sizes, material) {
  const axes = sectionAxes(p2.clone().sub(p1).normalize());
  const rings = sizes.map(([depth, width], i) =>
    octagonRing({ point: p1.clone().lerp(p2, i / (sizes.length - 1)), ...axes, depth, width }));
  return new THREE.Mesh(loftGeometry([rings]), material);
}

// 手足の断面 [位置 0〜1, 前後の半径, 左右の半径, 後ろ側へのずらし量]
const LIMBS = {
  shorts: limbGeometry([[-0.08, 58, 56], [0.08, 80, 74], [0.36, 76, 70], [0.74, 59, 56]]),
  lowerThigh: limbGeometry([[0.68, 55, 52], [0.9, 49, 47], [1, 45, 45]]),
  shin: limbGeometry([[0, 45, 44], [0.26, 50, 46, 9], [0.6, 36, 34, 5], [1, 27, 25]]),
  sleeve: limbGeometry([[-0.14, 24, 22], [0, 46, 42], [0.3, 44, 41], [0.62, 37, 35]]),
  upperArm: limbGeometry([[0.56, 33, 31], [1, 28, 27]]),
  forearm: limbGeometry([[0, 29, 28], [0.28, 32, 30], [1, 20, 19]]),
  neck: limbGeometry([[0, 50, 52], [0.5, 44, 44], [1, 42, 42]]),
  sock: limbGeometry([[0.72, 36, 34, 4], [1, 30, 29]]),
  collar: limbGeometry([[0, 30, 29], [1, 32, 32]]),
  knee: new THREE.IcosahedronGeometry(47, 1),
  elbow: new THREE.IcosahedronGeometry(29, 1),
};
// 形を使い回すジオメトリは disposeGroup で解放しない
Object.values(LIMBS).forEach((geo) => { geo.userData.shared = true; });

function createLimb(geometry, p1, p2, material) {
  const mesh = new THREE.Mesh(geometry, material);
  placeLimb(mesh, p1, p2);
  return mesh;
}

function createJoint(geometry, position, material) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.copy(position);
  return mesh;
}

/**
 * 股関節〜肩を結ぶ背骨の断面列。直線から背中側へふくらませ、前傾が深いほど丸める。
 */
function createSpineSections(hip, shoulder, torsoAngle, shoulderHalf) {
  // [股関節からの割合, 前後の半径, 左右の半径]
  const profile = [
    [0, 72, 108], [0.16, 76, 107], [0.35, 82, 106], [0.48, 89, 114],
    [0.6, 96, shoulderHalf * 0.67], [0.72, 100, shoulderHalf * 0.76],
    [0.86, 94, shoulderHalf * 0.88], [0.98, 74, shoulderHalf * 0.94], [1.08, 46, shoulderHalf * 0.4],
  ];
  const lean = 1 - THREE.MathUtils.smoothstep(torsoAngle, 20, 65);
  const bulge = THREE.MathUtils.lerp(15, 50, lean); // 背中のふくらみ (mm)。見た目で決めた値
  const axis = shoulder.clone().sub(hip).normalize();
  const back = new THREE.Vector3(-axis.y, axis.x, 0);
  const points = profile.map(([t]) =>
    hip.clone().lerp(shoulder, t).addScaledVector(back, bulge * Math.sin(Math.PI * Math.min(1, t) ** 1.2)));

  return profile.map(([, rx, rz], i) => {
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    return { point: points[i], dir: next.clone().sub(prev).normalize(), rx, rz };
  });
}

/** 断面を六角形でつなぐ胴体メッシュ。断面を共有するので、曲げても継ぎ目が開かない */
function createTorsoLoft(sections, material) {
  const rings = sections.map(({ point, dir, rx, rz }) => Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2;
    const f = Math.sin(a) * rx; // 腹側が正
    return { x: point.x + dir.y * f, y: point.y - dir.x * f, z: point.z + Math.cos(a) * rz };
  }));
  return new THREE.Mesh(loftGeometry([rings]), material);
}

// ペダリング更新用に共有する座標・マテリアル
let pedalingContext = null;
let wheelGroups = [];
let wheelAngle = 0;
const roadDashes = [];
let roadDistance = 0;
const GRID_HALF_SIZE = 1500;
const ROAD_DASH_LEN = 5000;
const ROAD_DASH_SPACING = 10000;
const ROAD_DASH_COUNT = 2;

function updateRoadDashes() {
  roadDashes.forEach((dash, i) => {
    // 最初はグリッド前端 (+GRID_HALF_SIZE) のすぐ外で待機し、走り出すと進入してくる
    const startFront = GRID_HALF_SIZE + i * ROAD_DASH_SPACING - roadDistance;
    const xMax = startFront + ROAD_DASH_LEN;
    const xMin = startFront;
    const visMin = Math.max(-GRID_HALF_SIZE, xMin);
    const visMax = Math.min(GRID_HALF_SIZE, xMax);
    const visLen = visMax - visMin;
    if (visLen <= 1) {
      dash.visible = false;
      return;
    }
    dash.visible = true;
    dash.scale.x = visLen / ROAD_DASH_LEN;
    dash.position.x = (visMin + visMax) / 2;
  });
}

// 地面は一度だけ作り、高さだけ動かす
groundGroup.add(new THREE.GridHelper(GRID_HALF_SIZE * 2, 30, 0x5f7fb0, 0x98a2ae));
{
  // 走行演出用の白いセンターライン（破線: グリッド上のみ表示、初期は前端外で待機）
  const dashGeo = new THREE.BoxGeometry(ROAD_DASH_LEN, 2, 150);
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 });
  for (let i = 0; i < ROAD_DASH_COUNT; i++) {
    const dash = new THREE.Mesh(dashGeo, dashMat);
    dash.position.y = 1;
    groundGroup.add(dash);
    roadDashes.push(dash);
  }
  updateRoadDashes();
}

// ==========================================
// 4. ジオメトリ計算 & 3Dモデル再構築
// ==========================================
function rebuildScene() {
  updateCrankNote();
  disposeGroup(bikeGroup);
  disposeGroup(riderGroup);

  const f = state.frame;
  const s = state.setup;
  const r = state.rider;

  // --- 座標計算 (BB = 0, 0, 0) ---
  const bike = computeBikeGeometry(f, s);
  syncSliderUI('noseSetback', Math.round(bike.metrics.noseSetback), ' mm');
  const BB = toVec3(bike.BB);
  const ST_top = toVec3(bike.ST_top);
  const dirST = ST_top.clone().sub(BB).normalize();
  const RearHub = toVec3(bike.RearHub);
  const FrontHub = toVec3(bike.FrontHub);
  const Saddle = toVec3(bike.Saddle);
  const StemTip = toVec3(bike.StemTip);
  const Hood = toVec3(bike.Hood);

  groundGroup.position.y = f.bbDrop - s.wheelOuterRadius;

  // --- 塗装 ---
  const isVertical = state.frameColorMode === 'vertical';
  const isTwoTone = isVertical || state.frameColorMode === 'horizontal';
  frameMat.color.set(state.frameColor);
  forkMat.color.set(state.frameColor).multiplyScalar(0.85);
  twoTone.uColor2.value.set(state.frameColor2);
  twoTone.uIsVertical.value = isVertical ? 1 : 0;
  twoTone.uSplit.value = !isTwoTone ? SOLID_COLOR_SPLIT : isVertical ? f.stack * 0.52 : f.reach * 0.35;
  MATS.logo.color.set(state.logoColor);

  // --- フレーム描画（全チューブを1つのメッシュにまとめる） ---
  const tubes = frameTubes(bike, { ...f, seatstayJoinPct: s.seatstayJoinPct ?? 85 });
  bikeGroup.add(new THREE.Mesh(
    loftGeometry([...tubes.map((tube) => tube.sections.map(octagonRing)), ...frameDrums(bike)]),
    frameMat
  ));
  bikeGroup.add(createFork(bike, forkMat));

  // ダウンチューブのロゴ（側面に沿う四角を左右6個ずつ）
  const logoGeo = new THREE.BufferGeometry();
  const logoPoints = logoQuads(tubes.find((tube) => tube.name === 'down'))
    .flatMap(([a, b, c, d]) => [a, b, c, a, c, d])
    .flatMap((p) => [p.x, p.y, p.z]);
  logoGeo.setAttribute('position', new THREE.Float32BufferAttribute(logoPoints, 3));
  logoGeo.computeVertexNormals();
  bikeGroup.add(new THREE.Mesh(logoGeo, MATS.logo));

  // シートポスト & サドル（シートポストはシートチューブ延長線上に固定し、サドルのみ前後オフセット）
  const seatpostTop = toVec3(bike.seatpostTop);
  bikeGroup.add(createBeam(ST_top.clone().addScaledVector(dirST, -5), seatpostTop, [[31, 26], [31, 24]], MATS.carbon));
  const saddleMesh = createSaddle(MATS.saddle, MATS.rail, s.saddleLength);
  saddleMesh.position.add(Saddle);
  bikeGroup.add(saddleMesh);

  // スペーサー & ステム（ヘッド上端からハンドルまで1本でつなぐ）
  bikeGroup.add(new THREE.Mesh(loftGeometry([stemRings(bike)]), MATS.carbon));

  // ドロップハンドル + STI
  bikeGroup.add(createCockpit(StemTip, Hood, s, state.barTapeColor));

  // --- ホイール描画 ---
  wheelGroups = [RearHub, FrontHub].map((hub) => {
    const wheel = createWheel(s, hub === RearHub);
    wheel.position.copy(hub);
    wheel.rotation.z = wheelAngle;
    bikeGroup.add(wheel);
    return wheel;
  });

  // ==========================================
  // 5. ライダー簡易3Dモデル（上半身・腕IK）
  // ==========================================
  if (r.torsoMode === 'auto') {
    r.torsoAngle = solveTorsoAngle(bike, s, r);
    syncSliderUI('torsoAngle', r.torsoAngle, '°');
  }
  document.getElementById('inp-torsoAuto').checked = r.torsoMode === 'auto';
  document.getElementById('hud-torso').textContent = `${Math.round(r.torsoAngle)}°`;
  const landmarks = computeRiderLandmarks(bike, s, r);
  const HipCenter = toVec3(landmarks.HipCenter);
  const ShoulderCenter = toVec3(landmarks.ShoulderCenter);
  const shoulderR = toVec3(landmarks.shoulderR);
  const shoulderL = toVec3(landmarks.shoulderL);
  const elbowIK_R = { ...landmarks.elbowIK_R, C: toVec3(landmarks.elbowIK_R.C) };
  const elbowIK_L = { ...landmarks.elbowIK_L, C: toVec3(landmarks.elbowIK_L.C) };
  const armOverreach = landmarks.armOverreach;
  const wristR = toVec3(landmarks.wristR);
  const wristL = toVec3(landmarks.wristL);
  const armFlexionDeg = landmarks.elbowFlexionDeg;
  const fit = evaluateJointFit(s, r, landmarks);
  const armWarning = fit.items.find((i) => i.key === 'elbow').status === 'red';

  const armMat = armWarning ? MATS.warning : MATS.skin;

  // 骨盤（幾何学ブロック）
  const pelvisGeo = new THREE.CylinderGeometry(72, 62, 90, 6);
  pelvisGeo.scale(0.95, 1, 1.45);
  const pelvisMesh = new THREE.Mesh(pelvisGeo, MATS.shorts);
  pelvisMesh.position.copy(HipCenter);
  riderGroup.add(pelvisMesh);

  // 胴体（前傾が深いほど背中が丸まる。見た目だけで、股関節・肩の位置は変えない）
  const spine = createSpineSections(HipCenter, ShoulderCenter, r.torsoAngle, r.shoulderWidth / 2);
  pelvisMesh.rotation.z = Math.atan2(spine[0].dir.y, spine[0].dir.x) - Math.PI / 2;
  riderGroup.add(createTorsoLoft(spine.slice(0, 2), MATS.shorts));
  riderGroup.add(createTorsoLoft(spine.slice(1), MATS.jersey));

  // 首の付け根と上端
  const neckBase = ShoulderCenter.clone().add(new THREE.Vector3(12, 14, 0));
  const neckAngleRad = deg2rad(Math.min(82, r.torsoAngle + 26));
  const neckTop = neckBase.clone().add(
    new THREE.Vector3(Math.cos(neckAngleRad) * 80, Math.sin(neckAngleRad) * 80, 0)
  );

  // 頭部（顔のない単純な多面体）とヘルメット
  const headPitch = -deg2rad(Math.max(5, 28 - r.torsoAngle * 0.35));
  const headGroup = new THREE.Group();
  headGroup.position.copy(neckTop).add(new THREE.Vector3(18, 65, 0));
  headGroup.rotation.z = headPitch;

  const headGeo = new THREE.IcosahedronGeometry(82, 0);
  headGeo.scale(1.08, 1.05, 0.88);
  headGroup.add(new THREE.Mesh(headGeo, MATS.skin));
  headGroup.add(createHelmet());
  riderGroup.add(headGroup);
  riderGroup.add(createLimb(LIMBS.neck, ShoulderCenter, headGroup.position, MATS.skin));

  // 腕（肩から上腕の途中までは半袖）
  [
    [shoulderR, elbowIK_R.C, wristR, landmarks.gripR, 1],
    [shoulderL, elbowIK_L.C, wristL, landmarks.gripL, -1],
  ].forEach(([shoulder, elbow, wrist, grip, side]) => {
    riderGroup.add(
      createLimb(LIMBS.sleeve, shoulder, elbow, MATS.jersey),
      createLimb(LIMBS.upperArm, shoulder, elbow, armMat),
      createJoint(LIMBS.elbow, elbow, armMat),
      createLimb(LIMBS.forearm, elbow, wrist, armMat),
      landmarks.gripUsed === 'drops'
        ? createDropsHand(toVec3(grip), side, deg2rad((s.handleAngle || 0) + 6), MATS.skin)
        : createHand(toVec3(grip), side, MATS.skin)
    );
  });

  // HUD静的値更新
  const dropMm = Math.round(Saddle.y - StemTip.y);
  const reachMm = Math.round(bike.metrics.noseToHoodX);
  const elbowFlexDeg = Math.round(armFlexionDeg);

  document.getElementById('hud-drop').textContent = `${dropMm} mm`;
  document.getElementById('hud-reach').textContent = `${reachMm} mm`;

  // const elbowEl = document.getElementById('hud-elbow');
  // elbowEl.textContent = armOverreach ? '到達不能' : `${elbowFlexDeg}°`;
  // elbowEl.className = 'hud-value ' + (
  //   armWarning ? 'status-red' :
  //   elbowFlexDeg >= 15 && elbowFlexDeg <= 35 ? 'status-green' : 'status-yellow'
  // );

  const setHud = (id, item) => {
    const el = document.getElementById(id);
    el.textContent = `${Math.round(item.valueDeg)}°`;
    el.className = `hud-value status-${item.status}`;
  };
  setHud('hud-knee-max', fit.items.find((i) => i.key === 'kneeMax'));
  setHud('hud-knee-min', fit.items.find((i) => i.key === 'kneeMin'));
  setHud('hud-hip-min', fit.items.find((i) => i.key === 'hipMin'));
  const elbowEl = document.getElementById('hud-elbow');
  elbowEl.textContent = armOverreach ? getUnreachableText() : `${elbowFlexDeg}°`;
  elbowEl.className = `hud-value status-${fit.items.find((i) => i.key === 'elbow').status}`;

  const warnEl = document.getElementById('hud-warning');
  const problems = fit.items.filter((i) => i.status !== 'green');
  if (problems.length > 0) {
    warnEl.innerHTML = problems
      .map((i) => `${i.status === 'red' ? '🔴' : '🟡'} ${formatFitWarning(i)}`)
      .join('<br>');
    warnEl.classList.remove('hidden');
  } else {
    warnEl.classList.add('hidden');
  }


  buildCrankAndLegs(landmarks, fit);
  updatePedaling();
}

/** BBから +X へ伸びる、先細りのクランクアーム */
function crankArmGeometry(len, z) {
  const shape = new THREE.Shape(
    [[-24, -12], [-12, -24], [12, -24], [len, -16], [len + 14, -8],
    [len + 14, 8], [len, 16], [12, 24], [-12, 24], [-24, 12]]
      .map(([x, y]) => new THREE.Vector2(x, y))
  );
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 18, bevelEnabled: false });
  return geo.translate(0, 0, z - 9);
}

/** 寸法が変わったときだけ、クランクと脚のメッシュを作り直す */
function buildCrankAndLegs(landmarks, fit) {
  disposeGroup(crankLegGroup);

  const s = state.setup;
  const { pedalOffsetZ } = landmarks;
  const crankInward = 55;
  const armZ = pedalOffsetZ - crankInward;
  const rod = (radius, x, z0, z1) => {
    const geo = new THREE.CylinderGeometry(radius, radius, z1 - z0, 8);
    geo.rotateX(Math.PI / 2);
    return geo.translate(x, 0, (z0 + z1) / 2);
  };

  // 右クランクが +X を向いた状態で作り、全体を回す
  const crankset = new THREE.Group();
  crankset.add(new THREE.Mesh(mergeParts([
    crankArmGeometry(s.crankLength, armZ),
    crankArmGeometry(s.crankLength, -armZ).rotateZ(Math.PI),
    rod(14, 0, -armZ, armZ), // BBシャフト
    rod(8, s.crankLength, armZ, pedalOffsetZ), // ペダル軸
    rod(8, -s.crankLength, -pedalOffsetZ, -armZ),
    new THREE.BoxGeometry(170, 20, 4).rotateZ(Math.PI / 4).translate(0, 0, 45), // チェーンリングを支える腕
    new THREE.BoxGeometry(170, 20, 4).rotateZ(-Math.PI / 4).translate(0, 0, 45),
  ]), MATS.carbon));
  const chainring = new THREE.Mesh(annulusGeometry(80, 105, 4, 4, 32), MATS.chainring);
  chainring.position.z = 45;
  crankset.add(chainring);
  crankLegGroup.add(crankset);

  const footLength = computePedalingFrame(s, state.rider, landmarks, state.rider.crankAngle).footLength;
  const legs = [landmarks.hipR, landmarks.hipL].map((hip) => {
    const meshes = {
      shorts: new THREE.Mesh(LIMBS.shorts, MATS.shorts),
      lowerThigh: new THREE.Mesh(LIMBS.lowerThigh, MATS.skin),
      knee: new THREE.Mesh(LIMBS.knee, MATS.skin),
      shin: new THREE.Mesh(LIMBS.shin, MATS.skin),
      sock: new THREE.Mesh(LIMBS.sock, MATS.sock),
      collar: new THREE.Mesh(LIMBS.collar, MATS.sock),
      shoe: createShoe(new THREE.Vector3(), 0, MATS.shoe, footLength),
    };
    crankLegGroup.add(...Object.values(meshes));
    return { hip: toVec3(hip), ...meshes };
  });

  pedalingContext = { landmarks, fit, crankset, legs };
}

/**
 * クランク・ペダル・脚の位置と向きだけを更新（毎フレーム呼び出し用）
 */
function updatePedaling() {
  if (!pedalingContext) return;
  invalidate();

  const { landmarks, fit, crankset, legs } = pedalingContext;
  const pedaling = computePedalingFrame(state.setup, state.rider, landmarks, state.rider.crankAngle);
  crankset.rotation.z = Math.atan2(pedaling.PedalR.y, pedaling.PedalR.x);

  const legWarning = pedaling.legOverreach || fit.items.some(
    (i) => (i.key === 'kneeMax' || i.key === 'kneeMin' || i.key === 'hipMin') && i.status === 'red'
  );

  // 脚が届かないときは足首と靴がペダルから離れる。
  [
    [pedaling.kneeIK_R.C, pedaling.ankleR, pedaling.shoeOriginR, pedaling.footPitchR],
    [pedaling.kneeIK_L.C, pedaling.ankleL, pedaling.shoeOriginL, pedaling.footPitchL],
  ].forEach(([kneePoint, anklePoint, shoeOrigin, footPitch], i) => {
    const leg = legs[i];
    const knee = toVec3(kneePoint);
    const ankle = toVec3(anklePoint);
    placeLimb(leg.shorts, leg.hip, knee);
    placeLimb(leg.lowerThigh, leg.hip, knee);
    leg.knee.position.copy(knee);
    placeLimb(leg.shin, knee, ankle);
    placeLimb(leg.sock, knee, ankle);
    placeLimb(leg.collar, ankle, new THREE.Vector3(ankle.x, ankle.y - 25, ankle.z)); // 足首〜履き口
    leg.shoe.position.copy(shoeOrigin);
    leg.shoe.rotation.z = -footPitch;

    leg.shorts.material = legWarning ? MATS.warning : MATS.shorts;
    leg.lowerThigh.material = legWarning ? MATS.warning : MATS.skin;
    leg.knee.material = legWarning ? MATS.warning : MATS.skin;
  });
}

// ==========================================
// 7. UIイベントバインド
// ==========================================
// タブ切り替え
document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach((c) => c.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
  });
});

// ==========================================
// 3Dギズモ (Unity/Blender風・右上)
// カメラの向きに連動してXYZ軸が回転する。
// 軸の丸をクリックでその方向からの視点にスナップ、
// ドラッグでカメラをオービット回転できる。
// 軸の対応: X=赤(前方) / Y=緑(上) / Z=青(横) ※Three.js座標系
// ==========================================
const gizmoCanvas = document.getElementById('gizmo-canvas');
const gizmoCtx = gizmoCanvas.getContext('2d');
const GIZMO_SIZE = 112;
const gizmoDpr = Math.min(window.devicePixelRatio || 1, 2);
gizmoCanvas.width = GIZMO_SIZE * gizmoDpr;
gizmoCanvas.height = GIZMO_SIZE * gizmoDpr;

// 表示はBlender式 Z-up: X=横(赤) / Y=前方(緑) / Z=上(青)
// 内部座標はThree.js標準のY-upのまま、ラベルだけ対応付けている
const GIZMO_AXES = [
  { label: 'X', dir: new THREE.Vector3(0, 0, 1), color: '#f87171' }, // 横
  { label: 'Y', dir: new THREE.Vector3(1, 0, 0), color: '#4ade80' }, // 前方
  { label: 'Z', dir: new THREE.Vector3(0, 1, 0), color: '#60a5fa' }, // 上
];
let gizmoBalls = []; // {x, y, r, dir, label} クリック判定用
let gizmoHover = null;

function updateGizmo() {
  const ctx = gizmoCtx;
  ctx.setTransform(gizmoDpr, 0, 0, gizmoDpr, 0, 0);
  ctx.clearRect(0, 0, GIZMO_SIZE, GIZMO_SIZE);

  const cx = GIZMO_SIZE / 2;
  const cy = GIZMO_SIZE / 2;
  const R = 36;

  // 背景の円
  ctx.beginPath();
  ctx.arc(cx, cy, 52, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(24, 27, 36, 0.8)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // ワールド軸をカメラ座標系へ変換して2D投影
  const invQuat = camera.quaternion.clone().invert();
  const items = [];
  GIZMO_AXES.forEach((axis) => {
    [1].forEach((sign) => {
      const v = axis.dir.clone().multiplyScalar(sign).applyQuaternion(invQuat);
      items.push({
        label: axis.label,
        color: axis.color,
        sign,
        dir: axis.dir.clone().multiplyScalar(sign),
        x: cx + v.x * R,
        y: cy - v.y * R,
        depth: v.z, // + が手前
      });
    });
  });
  items.sort((a, b) => a.depth - b.depth); // 奥から描く

  gizmoBalls = [];
  items.forEach((it) => {
    const alpha = 0.35 + 0.65 * ((it.depth + 1) / 2); // 奥は薄く
    ctx.globalAlpha = alpha;

    // 軸の線（正方向のみ）
    if (it.sign > 0) {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(it.x, it.y);
      ctx.strokeStyle = it.color;
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    const isHover = gizmoHover?.label === it.label;
    const r = it.sign > 0 ? (isHover ? 12 : 10.5) : (isHover ? 8 : 6.5);
    ctx.beginPath();
    ctx.arc(it.x, it.y, r, 0, Math.PI * 2);
    if (it.sign > 0) {
      ctx.fillStyle = it.color;
      ctx.fill();
      ctx.fillStyle = '#0f1117';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(it.label, it.x, it.y + 0.5);
    } else {
      ctx.fillStyle = 'rgba(24, 27, 36, 0.9)';
      ctx.fill();
      ctx.strokeStyle = it.color;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    gizmoBalls.push({ x: it.x, y: it.y, r: Math.max(r, 11), dir: it.dir, item: it });
  });

  // 中心点
  ctx.beginPath();
  ctx.arc(cx, cy, 3, 0, Math.PI * 2);
  ctx.fillStyle = '#e2e8f0';
  ctx.fill();
}

// 軸クリックでその方向からの視点へスナップ（距離と注視点は維持）
function snapCameraToAxis(dir) {
  const offset = camera.position.clone().sub(controls.target);
  const dist = offset.length();
  const d = dir.clone();
  if (Math.abs(d.y) > 0.99) d.z += 0.02; // 真上/真下のジンバル回避
  d.normalize();
  camera.position.copy(controls.target).addScaledVector(d, dist);
  controls.update();
}

function gizmoHitTest(e) {
  const rect = gizmoCanvas.getBoundingClientRect();
  const mx = e.clientX - rect.left;
  const my = e.clientY - rect.top;
  // 手前の丸を優先（後から描いたものが手前）
  for (let i = gizmoBalls.length - 1; i >= 0; i--) {
    const b = gizmoBalls[i];
    if ((mx - b.x) ** 2 + (my - b.y) ** 2 <= b.r ** 2) return b;
  }
  return null;
}

gizmoCanvas.addEventListener('pointermove', (e) => {
  const hit = gizmoHitTest(e);
  gizmoHover = hit ? hit.item : null;
  invalidate();
  gizmoCanvas.style.cursor = hit ? 'pointer' : 'default';
});
gizmoCanvas.addEventListener('click', (e) => {
  const hit = gizmoHitTest(e);
  if (hit) snapCameraToAxis(hit.dir);
});
gizmoCanvas.addEventListener('pointerleave', () => { gizmoHover = null; invalidate(); });

// スライダーバインドヘルパー
function bindSlider(id, obj, key, unit, onChange) {
  const inp = document.getElementById(`inp-${id}`);
  const val = document.getElementById(`val-${id}`);
  if (!inp || !val) return;
  inp.addEventListener('input', () => {
    const num = parseFloat(inp.value);
    obj[key] = num;
    val.textContent = `${num}${unit}`;
    if (onChange) onChange(num);
    rebuildScene();
  });
}

function syncSliderUI(id, value, unit) {
  const inp = document.getElementById(`inp-${id}`);
  const val = document.getElementById(`val-${id}`);
  if (inp) inp.value = value;
  if (val) val.textContent = `${value}${unit}`;
}

// ライダー体型
bindSlider('height', state.rider, 'height', ' mm', (h) => {
  const derived = deriveFromHeight(h, state.setup.crankLength);
  Object.assign(state.rider, derived.rider);
  Object.assign(state.setup, derived.setup);
  syncSliderUI('inseam', state.rider.inseam, ' mm');
  syncSliderUI('thighLength', state.rider.thighLength, ' mm');
  syncSliderUI('shinLength', state.rider.shinLength, ' mm');
  syncSliderUI('armLength', state.rider.armLength, ' mm');
  syncSliderUI('upperArmLength', state.rider.upperArmLength, ' mm');
  syncSliderUI('forearmLength', state.rider.forearmLength, ' mm');
  syncSliderUI('torsoLength', state.rider.torsoLength, ' mm');
  syncSliderUI('saddleHeight', state.setup.saddleHeight, ' mm');
});
bindSlider('inseam', state.rider, 'inseam', ' mm', (v) => {
  state.rider.thighLength = Math.round(v * 0.54);
  state.rider.shinLength = Math.round(v * 0.54);
  syncSliderUI('thighLength', state.rider.thighLength, ' mm');
  syncSliderUI('shinLength', state.rider.shinLength, ' mm');
});
bindSlider('thighLength', state.rider, 'thighLength', ' mm');
bindSlider('shinLength', state.rider, 'shinLength', ' mm');
bindSlider('armLength', state.rider, 'armLength', ' mm', (v) => {
  state.rider.upperArmLength = Math.round(v * UPPER_ARM_SHARE);
  state.rider.forearmLength = v - state.rider.upperArmLength;
  syncSliderUI('upperArmLength', state.rider.upperArmLength, ' mm');
  syncSliderUI('forearmLength', state.rider.forearmLength, ' mm');
});
bindSlider('upperArmLength', state.rider, 'upperArmLength', ' mm', (v) => {
  state.rider.armLength = v + state.rider.forearmLength;
  syncSliderUI('armLength', state.rider.armLength, ' mm');
});
bindSlider('forearmLength', state.rider, 'forearmLength', ' mm', (v) => {
  state.rider.armLength = state.rider.upperArmLength + v;
  syncSliderUI('armLength', state.rider.armLength, ' mm');
});
bindSlider('torsoLength', state.rider, 'torsoLength', ' mm');
bindSlider('hipHeight', state.rider, 'hipHeight', ' mm');
bindSlider('hipSetback', state.rider, 'hipSetback', ' mm');
bindSlider('torsoAngle', state.rider, 'torsoAngle', '°', () => {
  state.rider.torsoMode = 'manual';
});
document.getElementById('inp-torsoAuto').addEventListener('change', (e) => {
  state.rider.torsoMode = e.target.checked ? 'auto' : 'manual';
  rebuildScene();
});
bindSlider('crankAngle', state.rider, 'crankAngle', '°');

document.getElementById('inp-autoRotate').addEventListener('change', (e) => {
  state.rider.autoRotate = e.target.checked;
  try { localStorage.setItem('bikeFitAutoRotate_v1', String(state.rider.autoRotate)); } catch { }
});

window.addEventListener('keydown', (e) => {
  if (e.code !== 'Space') return;
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  e.preventDefault();
  state.rider.autoRotate = !state.rider.autoRotate;
  const chk = document.getElementById('inp-autoRotate');
  if (chk) chk.checked = state.rider.autoRotate;
  try { localStorage.setItem('bikeFitAutoRotate_v1', String(state.rider.autoRotate)); } catch { }
});

// フレーム（frames.json からモデル・サイズを読み込み）
const frameModelSelect = document.getElementById('inp-frameModel');
const frameSizeSelect = document.getElementById('inp-frameSize');

// クランク長を変えるのは、フレームサイズの選択とクランクのスライダーだけ。身長では変えない。
function setCrankLength(crankLength) {
  Object.assign(state.setup, changeCrankLength(state.setup, crankLength));
  syncSliderUI('crankLength', state.setup.crankLength, ' mm');
  syncSliderUI('saddleHeight', state.setup.saddleHeight, ' mm');
}

// 選んだサイズに完成車のクランク長がなく、直前の値を引き継いでいることを知らせる
function updateCrankNote() {
  const model = frameModels.find((m) => m.id === frameModelSelect.value);
  const geom = model?.sizes?.[frameSizeSelect.value];
  document.getElementById('crank-note').hidden = !geom || Number.isFinite(geom.crankLength);
}

function applyFrameGeometry(model, sizeKey) {
  const geom = model?.sizes?.[sizeKey];
  if (!geom) return;
  const { crankLength, ...frame } = geom;
  Object.assign(state.frame, frame, { name: `${model.brand} ${model.name} (${sizeKey})` });
  // 完成車の公表値があるサイズだけ反映。未掲載なら現在の設定を維持する。
  if (Number.isFinite(crankLength)) {
    setCrankLength(crankLength);
  }
  ['stack', 'reach', 'headTubeAngle', 'headTubeLength', 'seatTubeAngle', 'bbDrop', 'chainstayLength', 'forkOffset'].forEach((k) => {
    const inp = document.getElementById(`inp-${k}`);
    const val = document.getElementById(`val-${k}`);
    const unit = k.includes('Angle') ? '°' : ' mm';
    if (inp && val) {
      inp.value = state.frame[k];
      val.textContent = `${state.frame[k]}${unit}`;
    }
  });
  rebuildScene();
}

function populateFrameSizes(modelId, preferredSize = null) {
  const model = frameModels.find((m) => m.id === modelId);
  frameSizeSelect.innerHTML = '';
  if (!model) return;
  const sizeKeys = Object.keys(model.sizes || {});
  sizeKeys.forEach((sizeKey) => {
    const opt = document.createElement('option');
    opt.value = sizeKey;
    opt.textContent = sizeKey;
    frameSizeSelect.appendChild(opt);
  });
  const customOpt = document.createElement('option');
  customOpt.value = 'custom';
  customOpt.textContent = 'カスタム';
  frameSizeSelect.appendChild(customOpt);

  const defaultSize = sizeKeys[Math.floor(sizeKeys.length / 2)];
  const selectedSize = preferredSize && sizeKeys.includes(preferredSize) ? preferredSize : defaultSize;
  if (selectedSize) {
    frameSizeSelect.value = selectedSize;
    applyFrameGeometry(model, selectedSize);
  }
}

async function loadFrames() {
  try {
    const res = await fetch('./frames.json');
    const data = await res.json();
    frameModels = Array.isArray(data.models) ? data.models : [];
    frameModels.sort((a, b) => a.brand.localeCompare(b.brand, 'en') || a.name.localeCompare(b.name, 'en', { numeric: true }));
    frameModelSelect.innerHTML = '';
    frameModels.forEach((model) => {
      const opt = document.createElement('option');
      opt.value = model.id;
      opt.textContent = `${model.brand} ${model.name}`;
      frameModelSelect.appendChild(opt);
    });
    if (frameModels.length > 0) {
      const initial = frameModels.find((m) => m.id === 'tarmac_sl8') || frameModels[0];
      frameModelSelect.value = initial.id;
      populateFrameSizes(initial.id, '54');
    }
  } catch (err) {
    console.warn('frames.json の読み込みに失敗しました:', err);
  }
}

frameModelSelect.addEventListener('change', (e) => {
  populateFrameSizes(e.target.value);
});

frameSizeSelect.addEventListener('change', (e) => {
  const sizeKey = e.target.value;
  if (sizeKey === 'custom') return;
  const model = frameModels.find((m) => m.id === frameModelSelect.value);
  if (model) applyFrameGeometry(model, sizeKey);
});

document.getElementById('inp-frameColorMode').addEventListener('change', (e) => {
  state.frameColorMode = e.target.value;
  rebuildScene();
});
document.getElementById('inp-frameColor').addEventListener('input', (e) => {
  state.frameColor = e.target.value;
  document.getElementById('val-frameColor').textContent = state.frameColor;
  rebuildScene();
});
document.getElementById('inp-frameColor2').addEventListener('input', (e) => {
  state.frameColor2 = e.target.value;
  document.getElementById('val-frameColor2').textContent = state.frameColor2;
  rebuildScene();
});
document.getElementById('inp-logoColor').addEventListener('input', (e) => {
  state.logoColor = e.target.value;
  document.getElementById('val-logoColor').textContent = state.logoColor;
  rebuildScene();
});
document.getElementById('inp-barTapeColor').addEventListener('input', (e) => {
  state.barTapeColor = e.target.value;
  document.getElementById('val-barTapeColor').textContent = state.barTapeColor;
  rebuildScene();
});

const markCustom = () => {
  frameSizeSelect.value = 'custom';
};
bindSlider('stack', state.frame, 'stack', ' mm', markCustom);
bindSlider('reach', state.frame, 'reach', ' mm', markCustom);
bindSlider('headTubeAngle', state.frame, 'headTubeAngle', '°', markCustom);
bindSlider('headTubeLength', state.frame, 'headTubeLength', ' mm', markCustom);
bindSlider('seatTubeAngle', state.frame, 'seatTubeAngle', '°', markCustom);
bindSlider('bbDrop', state.frame, 'bbDrop', ' mm', markCustom);
bindSlider('chainstayLength', state.frame, 'chainstayLength', ' mm', markCustom);
bindSlider('forkOffset', state.frame, 'forkOffset', ' mm', markCustom);
bindSlider('seatstayJoinPct', state.setup, 'seatstayJoinPct', '%');

// ポジション・パーツ
bindSlider('saddleHeight', state.setup, 'saddleHeight', ' mm');
// 実車で測れる先端の後退量で入力し、シートチューブ基準の値に換算して持つ。
// フレームを替えたときは、シートポストごと付け替えた位置になる。
document.getElementById('inp-noseSetback').addEventListener('input', (e) => {
  const setback = saddleSetbackFromNose(state.frame, state.setup, parseFloat(e.target.value));
  state.setup.saddleSetback = Math.round(setback * 10) / 10;
  rebuildScene();
});
bindSlider('saddleLength', state.setup, 'saddleLength', ' mm');
bindSlider('spacerHeight', state.setup, 'spacerHeight', ' mm');
bindSlider('stemLength', state.setup, 'stemLength', ' mm');
bindSlider('stemAngle', state.setup, 'stemAngle', '°');
bindSlider('handleWidth', state.setup, 'handleWidth', ' mm');
bindSlider('handleReach', state.setup, 'handleReach', ' mm');
bindSlider('handleDrop', state.setup, 'handleDrop', ' mm');
bindSlider('handleAngle', state.setup, 'handleAngle', '°');
const gripModeSel = document.getElementById('inp-gripMode');
if (gripModeSel) {
  gripModeSel.addEventListener('change', (e) => {
    state.setup.gripMode = e.target.value;
    rebuildScene();
  });
}
document.getElementById('inp-crankLength').addEventListener('input', (e) => {
  setCrankLength(parseFloat(e.target.value));
  rebuildScene();
});
bindSlider('rimHeight', state.setup, 'rimHeight', ' mm');

// リサイズ対応
window.addEventListener('resize', () => {
  camera.aspect = container.clientWidth / container.clientHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(container.clientWidth, container.clientHeight);
  invalidate();
});

// ==========================================
// 8. アニメーションループ (80 RPM = 480 deg/sec)
// ==========================================
let lastTime = performance.now();

function animate(now = performance.now()) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;

  if (state.rider.autoRotate) {
    state.rider.crankAngle = (state.rider.crankAngle + 480 * dt) % 360;
    document.getElementById('inp-crankAngle').value = state.rider.crankAngle;
    document.getElementById('val-crankAngle').textContent = `${Math.round(state.rider.crankAngle)}°`;
    updatePedaling();

    // 時速30km想定でホイールを回転（進行方向+Xのためrotation.zはマイナス）
    const speedMmPerSec = (33 * 1000 * 1000) / 3600;
    const wheelOmega = speedMmPerSec / state.setup.wheelOuterRadius;
    wheelAngle = (wheelAngle - wheelOmega * dt) % (Math.PI * 2);
    wheelGroups.forEach((w) => {
      w.rotation.z = wheelAngle;
    });

    // センターラインを前(+X)から後ろ(-X)へ同じ速度で流す（グリッド範囲内にクリップ）
    roadDistance = (roadDistance + speedMmPerSec * dt) % (ROAD_DASH_SPACING * ROAD_DASH_COUNT);
    updateRoadDashes();
  }

  controls.update();
  if (!needsRender) return;
  needsRender = false;
  updateGizmo();
  renderer.render(scene, camera);
}

// 起動時に state から全スライダーUIを同期
function syncAllSlidersFromState() {
  Object.entries(state.frame).forEach(([k, v]) => {
    if (k === 'name') return;
    syncSliderUI(k, v, k.includes('Angle') ? '°' : ' mm');
  });
  Object.entries(state.setup).forEach(([k, v]) => {
    syncSliderUI(k, v, k.includes('Angle') ? '°' : ' mm');
  });
  Object.entries(state.rider).forEach(([k, v]) => {
    if (k === 'autoRotate') return;
    syncSliderUI(k, v, k.includes('Angle') ? '°' : ' mm');
  });
}

// 比較メモリー (M1 / M2 / M3) - localStorage に永続化
const MEMORY_STORAGE_KEY = 'bikeFitMemorySlots_v1';
let memorySlots = {};
try {
  memorySlots = JSON.parse(localStorage.getItem(MEMORY_STORAGE_KEY) || '{}') || {};
} catch {
  memorySlots = {};
}

function updateMemoryButtonsUI(activeSlot = null) {
  document.querySelectorAll('.mem-load-btn').forEach((btn) => {
    const slot = btn.dataset.slot;
    const saved = memorySlots[slot];
    btn.disabled = !saved;
    btn.title = saved ? `${saved.label || '保存済み'} を呼び出す` : '未保存';
    btn.classList.toggle('active', activeSlot === slot);
  });
}

function saveMemorySlot(slot) {
  memorySlots[slot] = {
    label: state.frame.name || `M${slot}`,
    frameColor: state.frameColor,
    frameColor2: state.frameColor2,
    frameColorMode: state.frameColorMode,
    logoColor: state.logoColor,
    barTapeColor: state.barTapeColor,
    frameModel: frameModelSelect?.value || '',
    frameSize: frameSizeSelect?.value || '',
    frame: { ...state.frame },
    setup: { ...state.setup },
    rider: { ...state.rider },
  };
  try {
    localStorage.setItem(MEMORY_STORAGE_KEY, JSON.stringify(memorySlots));
  } catch {
    // storage が使えない環境でもメモリ上では動作させる
  }
  updateMemoryButtonsUI(slot);
}

function loadMemorySlot(slot) {
  const saved = memorySlots[slot];
  if (!saved) return;
  if (saved.frameColor) state.frameColor = saved.frameColor;
  if (saved.frameColor2) state.frameColor2 = saved.frameColor2;
  if (saved.frameColorMode) state.frameColorMode = saved.frameColorMode;
  if (saved.logoColor) state.logoColor = saved.logoColor;
  if (saved.barTapeColor) state.barTapeColor = saved.barTapeColor;
  Object.assign(state.frame, saved.frame);
  // 項目を持たない以前の保存データは、保存時の姿勢を維持する
  Object.assign(state.rider, LEGACY_RIDER, saved.rider);

  const frameColorInp = document.getElementById('inp-frameColor');
  const frameColorVal = document.getElementById('val-frameColor');
  if (frameColorInp) frameColorInp.value = state.frameColor;
  if (frameColorVal) frameColorVal.textContent = state.frameColor;

  const frameColor2Inp = document.getElementById('inp-frameColor2');
  const frameColor2Val = document.getElementById('val-frameColor2');
  if (frameColor2Inp) frameColor2Inp.value = state.frameColor2;
  if (frameColor2Val) frameColor2Val.textContent = state.frameColor2;

  const frameColorModeSel = document.getElementById('inp-frameColorMode');
  if (frameColorModeSel) frameColorModeSel.value = state.frameColorMode;

  const logoColorInp = document.getElementById('inp-logoColor');
  const logoColorVal = document.getElementById('val-logoColor');
  if (logoColorInp) logoColorInp.value = state.logoColor;
  if (logoColorVal) logoColorVal.textContent = state.logoColor;

  const barTapeInp = document.getElementById('inp-barTapeColor');
  const barTapeVal = document.getElementById('val-barTapeColor');
  if (barTapeInp) barTapeInp.value = state.barTapeColor;
  if (barTapeVal) barTapeVal.textContent = state.barTapeColor;

  const autoChk = document.getElementById('inp-autoRotate');
  if (autoChk) autoChk.checked = Boolean(state.rider.autoRotate);

  if (saved.frameModel && frameModelSelect) {
    const modelExists = frameModels.some((m) => m.id === saved.frameModel);
    if (modelExists) {
      frameModelSelect.value = saved.frameModel;
      populateFrameSizes(saved.frameModel, saved.frameSize);
      // スライダーで調整済みの値を上書きしないよう saved.frame を再適用
      Object.assign(state.frame, saved.frame);
      if (saved.frameSize && [...frameSizeSelect.options].some((o) => o.value === saved.frameSize)) {
        frameSizeSelect.value = saved.frameSize;
      }
    }
  }

  // 完成車の初期値より保存したクランク長を優先する。
  Object.assign(state.setup, { saddleLength: DEFAULT_SETUP.saddleLength }, saved.setup);
  syncAllSlidersFromState();
  rebuildScene();
  updateMemoryButtonsUI(slot);
}

document.querySelectorAll('.mem-save-btn').forEach((btn) => {
  btn.addEventListener('click', () => saveMemorySlot(btn.dataset.slot));
});
document.querySelectorAll('.mem-load-btn').forEach((btn) => {
  btn.addEventListener('click', () => loadMemorySlot(btn.dataset.slot));
});

// 数字キー 1〜6 でメモリー呼び出し（Shift + 1〜6 で保存）
window.addEventListener('keydown', (e) => {
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const match = /^Digit([1-6])$/.exec(e.code);
  if (!match) return;
  const slot = match[1];
  e.preventDefault();
  if (e.shiftKey) {
    saveMemorySlot(slot);
  } else {
    loadMemorySlot(slot);
  }
});

try {
  const savedAuto = localStorage.getItem('bikeFitAutoRotate_v1');
  if (savedAuto !== null) {
    state.rider.autoRotate = savedAuto === 'true';
    const autoChk = document.getElementById('inp-autoRotate');
    if (autoChk) autoChk.checked = state.rider.autoRotate;
  }
} catch { }

const hudPanelEl = document.getElementById('hud-panel');
const hudToggleBtn = document.getElementById('hud-toggle');
if (hudPanelEl && hudToggleBtn) {
  hudToggleBtn.addEventListener('click', () => {
    const collapsed = hudPanelEl.classList.toggle('collapsed');
    hudToggleBtn.textContent = collapsed ? '+' : '−';
  });
}

// 共有URLの生成 & 読み込み
function buildShareUrl() {
  const params = encodeShareParams(state, {
    modelId: frameModelSelect?.value,
    sizeKey: frameSizeSelect?.value,
  });
  const url = new URL(window.location.href);
  url.search = params.toString();
  return url.toString();
}

function applyUrlParams() {
  const params = new URLSearchParams(window.location.search);
  if (![...params.keys()].length) return;

  // フレームの寸法とサイズ別の初期値を先に適用し、共有された設定で上書きする
  const modelId = params.get('m');
  const sizeKey = params.get('sz');
  if (modelId && frameModelSelect && frameModels.some((m) => m.id === modelId)) {
    frameModelSelect.value = modelId;
    populateFrameSizes(modelId, sizeKey && sizeKey !== 'custom' ? sizeKey : null);
  }
  if (sizeKey === 'custom' && frameSizeSelect) frameSizeSelect.value = 'custom';

  applyShareParams(params, state);

  const gmSel = document.getElementById('inp-gripMode');
  if (gmSel) gmSel.value = state.setup.gripMode;
  const cmSel = document.getElementById('inp-frameColorMode');
  if (cmSel) cmSel.value = state.frameColorMode;

  ['frameColor', 'frameColor2', 'logoColor', 'barTapeColor'].forEach((id) => {
    const inp = document.getElementById(`inp-${id}`);
    const out = document.getElementById(`val-${id}`);
    if (inp) inp.value = state[id];
    if (out) out.textContent = state[id];
  });

  syncAllSlidersFromState();
  rebuildScene();
}

const shareBtn = document.getElementById('btn-share-url');
if (shareBtn) {
  shareBtn.addEventListener('click', async () => {
    const shareUrl = buildShareUrl();
    try {
      await navigator.clipboard.writeText(shareUrl);
      const prev = shareBtn.textContent;
      shareBtn.textContent = 'コピー済!';
      setTimeout(() => { shareBtn.textContent = prev; }, 1600);
    } catch {
      window.prompt('このURLをコピーしてください:', shareUrl);
    }
  });
}

// サイズ別の初期値を適用した後で共有URLの手動設定を復元する。
loadFrames().then(applyUrlParams);

initLanguageSwitcher(() => rebuildScene());
updateMemoryButtonsUI();
syncAllSlidersFromState();
rebuildScene();
animate();
