import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  deg2rad,
  computeBikeGeometry,
  computeRiderLandmarks,
  solveTorsoAngle,
  computePedalingFrame,
  evaluateJointFit,
} from './kinematics.js';
import { createCockpit } from './cockpit.js';
import { createHand } from './hands.js';
import { createShoe } from './shoe.js';
import { initLanguageSwitcher, formatFitWarning, getUnreachableText } from './i18n.js';
import { createFork } from './fork.js';

const toVec3 = (p) => new THREE.Vector3(p.x, p.y, p.z);

// ==========================================
// 1. データ構造・初期値・プリセット
// ==========================================
let frameModels = [];
const DEFAULT_FRAME = {
  name: 'Specialized Tarmac SL8 (54)',
  stack: 544,
  reach: 384,
  headTubeAngle: 73.0,
  headTubeLength: 137,
  seatTubeAngle: 74.0,
  seatTubeLength: 473,
  bbDrop: 72,
  chainstayLength: 410,
  forkOffset: 44,
};

// 解剖学的オフセット定数（調整可能）
const HIP_SADDLE_OFFSET_Y = 60;

// 身長に対する腕の長さの比率。前腕は「肘〜手首」+「手首〜握り」で、入力定義の「肘〜握り」に合わせる。
const UPPER_ARM_RATIO = 0.186;
const ELBOW_TO_WRIST_RATIO = 0.146;
const WRIST_TO_GRIP_RATIO = 0.030; // ASSUMPTION: 身長1780mmで約54mm (WRIST_OFFSET の長さ)。実測して調整
const FOREARM_RATIO = ELBOW_TO_WRIST_RATIO + WRIST_TO_GRIP_RATIO;
const UPPER_ARM_SHARE = UPPER_ARM_RATIO / (UPPER_ARM_RATIO + FOREARM_RATIO);

const state = {
  frameColor: '#ffea00',
  frameColor2: '#111827',
  frameColorMode: 'solid',
  logoColor: '#111111',
  barTapeColor: '#222630',
  frame: { ...DEFAULT_FRAME },
  setup: {
    wheelOuterRadius: 339, // 700x28C (タイヤ幅28mm)
    rimOuterRadius: 311,   // 700C標準
    rimHeight: 50,
    crankLength: 170,
    saddleHeight: 720,
    saddleSetback: 50, // シートチューブ延長線から後方へのオフセット (mm)
    spacerHeight: 20,
    stemLength: 100,
    stemAngle: -6,
    handleReach: 80,
    handleAngle: 0,
    gripMode: 'hoods',
    seatstayJoinPct: 85,
    handleDrop: 125,
    handleWidth: 400,
    qFactor: 150,
  },
  rider: {
    height: 1780,
    inseam: 810,
    thighLength: 437,
    shinLength: 437,
    armLength: 644,
    upperArmLength: 331,
    forearmLength: 313,
    torsoLength: 534,
    torsoAngle: 45,
    torsoMode: 'auto', // 'auto' = 肘の角度から前傾角を逆算 / 'manual' = スライダーの値
    shoulderWidth: 400,
    crankAngle: 90,
    autoRotate: false,
  },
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

// ライティング
const ambientLight = new THREE.AmbientLight(0xffffff, 0.7);
scene.add(ambientLight);

const dirLight = new THREE.DirectionalLight(0xffffff, 1.2);
dirLight.position.set(1000, 2000, 1500);
scene.add(dirLight);

const backLight = new THREE.DirectionalLight(0x88aaff, 0.5);
backLight.position.set(-1000, 1000, -1500);
scene.add(backLight);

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
    if (obj.geometry) {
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

  const geo = new THREE.CylinderGeometry(radius, radius, len, 16);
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
function createSaddle(material) {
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
    group.add(createTube(rear, mid, 3.2, material));
    group.add(createTube(mid, front, 3.2, material));
  });

  // 前後の中央で座面の上縁を測る。中央のくぼみは測定に含めない。
  const centerX = (sections[0][0] + sections[sections.length - 1][0]) / 2;
  const i = sections.findIndex(([x]) => x >= centerX);
  const [x0, , y0] = sections[i - 1];
  const [x1, , y1] = sections[i];
  const topY = THREE.MathUtils.lerp(y0, y1, (centerX - x0) / (x1 - x0));
  group.position.set(-centerX, -topY, 0);
  return group;
}



/**
 * 2点間を結ぶローポリ角柱メッシュを生成（ミニマル・幾何学マネキン用）
 */
function createLimb(p1, p2, r1, r2, material) {
  if (typeof r2 === 'object') {
    material = r2;
    r2 = r1;
  }
  const dir = new THREE.Vector3().subVectors(p2, p1);
  const len = dir.length();
  if (len < 0.001) return new THREE.Object3D();

  const group = new THREE.Group();
  const geo = new THREE.CylinderGeometry(r2, r1, len, 6);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.copy(p1).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  group.add(mesh);

  // 小さな関節マーカー（強調しない控えめな多面体）
  const jointGeo = new THREE.IcosahedronGeometry(Math.min(r1, r2) * 0.65, 0);
  const jointMesh = new THREE.Mesh(jointGeo, material);
  jointMesh.position.copy(p2);
  group.add(jointMesh);

  return group;
}

/**
 * 股関節〜肩を結ぶ背骨の断面列。直線から背中側へふくらませ、前傾が深いほど丸める。
 */
function createSpineSections(hip, shoulder, torsoAngle) {
  // [股関節からの割合, 前後の半径, 左右の半径]
  const profile = [
    [0, 72, 108], [0.16, 76, 107], [0.35, 82, 106], [0.48, 89, 114],
    [0.6, 96, 121], [0.72, 102, 128], [0.86, 100, 132], [1, 94, 134],
  ];
  const lean = 1 - THREE.MathUtils.smoothstep(torsoAngle, 20, 65);
  const bulge = THREE.MathUtils.lerp(15, 50, lean); // 背中のふくらみ (mm)。見た目で決めた値
  const axis = shoulder.clone().sub(hip).normalize();
  const back = new THREE.Vector3(-axis.y, axis.x, 0);
  const points = profile.map(([t]) =>
    hip.clone().lerp(shoulder, t).addScaledVector(back, bulge * Math.sin(Math.PI * t ** 1.2)));

  return profile.map(([, rx, rz], i) => {
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    return { point: points[i], dir: next.clone().sub(prev).normalize(), rx, rz };
  });
}

/**
 * 断面を六角形でつなぐ胴体メッシュ。断面を共有するので、曲げても継ぎ目が開かない。
 */
function createTorsoLoft(sections, material) {
  const SIDES = 6;
  const positions = [];
  const indices = [];
  sections.forEach(({ point, dir, rx, rz }) => {
    for (let i = 0; i < SIDES; i++) {
      const a = (i / SIDES) * Math.PI * 2;
      const f = Math.sin(a) * rx; // 腹側が正
      positions.push(point.x + dir.y * f, point.y - dir.x * f, point.z + Math.cos(a) * rz);
    }
  });
  for (let s = 0; s < sections.length - 1; s++) {
    for (let i = 0; i < SIDES; i++) {
      const next = (i + 1) % SIDES;
      const a = s * SIDES + i;
      const b = s * SIDES + next;
      indices.push(a, b, a + SIDES, b, b + SIDES, a + SIDES);
    }
  }
  // 両端のふた
  const top = (sections.length - 1) * SIDES;
  for (let i = 1; i < SIDES - 1; i++) {
    indices.push(0, i + 1, i, top, top + i, top + i + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, material);
}

// ペダリング更新用に共有する座標・マテリアル
let pedalingContext = null;
let wheelGroups = [];
let wheelAngle = 0;
let roadDashes = [];
let roadDistance = 0;
const GRID_HALF_SIZE = 1500;
const ROAD_DASH_LEN = 5000;
const ROAD_DASH_SPACING = 10000;
const ROAD_DASH_COUNT = 2;

function updateRoadDashes(groundY = null) {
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
    if (groundY !== null) dash.position.y = groundY + 1;
  });
}

// ==========================================
// 4. ジオメトリ計算 & 3Dモデル再構築
// ==========================================
function rebuildScene() {
  disposeGroup(bikeGroup);
  disposeGroup(riderGroup);
  disposeGroup(groundGroup);

  const f = state.frame;
  const s = state.setup;
  const r = state.rider;

  // --- 座標計算 (BB = 0, 0, 0) ---
  const bike = computeBikeGeometry(f, s);
  const BB = toVec3(bike.BB);
  const HT_top = toVec3(bike.HT_top);
  const HT_bottom = toVec3(bike.HT_bottom);
  const ST_top = toVec3(bike.ST_top);
  const dirST = ST_top.clone().sub(BB).normalize();
  const RearHub = toVec3(bike.RearHub);
  const FrontHub = toVec3(bike.FrontHub);
  const Saddle = toVec3(bike.Saddle);
  const StemBase = toVec3(bike.StemBase);
  const StemTip = toVec3(bike.StemTip);
  const Hood = toVec3(bike.Hood);

  // --- 地面グリッド ---
  const groundY = f.bbDrop - s.wheelOuterRadius;
  const grid = new THREE.GridHelper(3000, 30, 0x3b82f6, 0x2a2f3d);
  grid.position.y = groundY;
  groundGroup.add(grid);

  // 走行演出用の白いセンターライン（破線: グリッド上のみ表示、初期は前端外で待機）
  roadDashes = [];
  const dashGeo = new THREE.BoxGeometry(ROAD_DASH_LEN, 2, 150);
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.75 });
  for (let i = 0; i < ROAD_DASH_COUNT; i++) {
    const dash = new THREE.Mesh(dashGeo, dashMat);
    dash.position.set(0, groundY + 1, 0);
    dash.visible = false;
    groundGroup.add(dash);
    roadDashes.push(dash);
  }
  updateRoadDashes(groundY);

  // --- マテリアル ---
  const baseFrameColor = new THREE.Color(state.frameColor);
  const secondFrameColor = new THREE.Color(state.frameColor2);
  const makeTwoToneMat = (primaryColor, mode) => {
    const mat = new THREE.MeshStandardMaterial({ color: primaryColor, roughness: 0.35, metalness: 0.6 });
    if (mode === 'vertical' || mode === 'horizontal') {
      const isVertical = mode === 'vertical';
      const splitVal = isVertical ? f.stack * 0.52 : f.reach * 0.35;
      const c2 = mode === 'vertical'
        ? (mat === null ? secondFrameColor : secondFrameColor.clone())
        : secondFrameColor.clone();
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uColor2 = { value: c2 };
        shader.uniforms.uSplit = { value: splitVal };
        shader.uniforms.uIsVertical = { value: isVertical ? 1.0 : 0.0 };
        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            '#include <common>\nvarying vec3 vTwoToneWorldPos;'
          )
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
      mat.customProgramCacheKey = () => `two-tone-${mode}-${splitVal.toFixed(1)}`;
    }
    return mat;
  };
  const frameMat = makeTwoToneMat(baseFrameColor, state.frameColorMode);
  const forkMat = makeTwoToneMat(baseFrameColor.clone().multiplyScalar(0.85), state.frameColorMode);
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x222630, roughness: 0.4, metalness: 0.7 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.85 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.3, metalness: 0.5, side: THREE.DoubleSide });
  const spokeMat = new THREE.MeshStandardMaterial({ color: 0x71717a, roughness: 0.3, metalness: 0.8 });
  const saddleMat = new THREE.MeshStandardMaterial({ color: 0x111115, roughness: 0.6, flatShading: true });
  const logoMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(state.logoColor), roughness: 0.3, metalness: 0.2 });


  // --- フレーム描画 ---
  bikeGroup.add(createTube(BB, ST_top, 16, frameMat)); // シートチューブ
  bikeGroup.add(createTube(BB, HT_bottom, 22, frameMat)); // ダウンチューブ

  // ダウンチューブのロゴ（四角を6個・左右両面に配置）
  const dtDir = HT_bottom.clone().sub(BB);
  const dtAngle = Math.atan2(dtDir.y, dtDir.x);
  const logoCount = 6;
  const logoStart = 0.42;
  const logoEnd = 0.76;
  const logoGeo = new THREE.BoxGeometry(26, 22, 2);
  for (let i = 0; i < logoCount; i++) {
    const t = logoStart + ((logoEnd - logoStart) * i) / (logoCount - 1);
    const pos = BB.clone().lerp(HT_bottom, t);
    [-22.5, 22.5].forEach((zOff) => {
      const m = new THREE.Mesh(logoGeo, logoMat);
      m.position.set(pos.x, pos.y, zOff);
      m.rotation.z = dtAngle;
      bikeGroup.add(m);
    });
  }
  bikeGroup.add(createTube(ST_top, HT_top, 16, frameMat)); // トップチューブ
  bikeGroup.add(createTube(HT_bottom, HT_top, 20, frameMat)); // ヘッドチューブ

  // リア三角（左右）
  const rearHalfWidth = 65;
  const rearStayEndL = RearHub.clone().add(new THREE.Vector3(0, 0, -rearHalfWidth));
  const rearStayEndR = RearHub.clone().add(new THREE.Vector3(0, 0, rearHalfWidth));
  const bbL = BB.clone().add(new THREE.Vector3(0, 0, -25));
  const bbR = BB.clone().add(new THREE.Vector3(0, 0, 25));
  const stJoin = BB.clone().addScaledVector(dirST, f.seatTubeLength * ((s.seatstayJoinPct ?? 85) / 100));

  bikeGroup.add(createTube(bbL, rearStayEndL, 10, frameMat));
  bikeGroup.add(createTube(bbR, rearStayEndR, 10, frameMat));
  bikeGroup.add(createTube(stJoin, rearStayEndL, 7, frameMat));
  bikeGroup.add(createTube(stJoin, rearStayEndR, 7, frameMat));

  // フロントフォーク
  bikeGroup.add(createFork(HT_bottom, HT_top, FrontHub, forkMat));

  // シートポスト & サドル（シートポストはシートチューブ延長線上に固定し、サドルのみ前後オフセット）
  const seatpostTop = toVec3(bike.seatpostTop);
  bikeGroup.add(createTube(ST_top, seatpostTop, 13, darkMetalMat));
  const saddleMesh = createSaddle(saddleMat);
  saddleMesh.position.add(Saddle);
  bikeGroup.add(saddleMesh);

  // スペーサー & ステム & ハンドル
  if (s.spacerHeight > 0) {
    bikeGroup.add(createTube(HT_top, StemBase, 15, darkMetalMat));
  }
  bikeGroup.add(createTube(StemBase, StemTip, 15, darkMetalMat));

  // ドロップハンドル + STI
  const halfW = s.handleWidth / 2;
  const hoodL = Hood.clone().add(new THREE.Vector3(0, 0, -halfW));
  const hoodR = Hood.clone().add(new THREE.Vector3(0, 0, halfW));
  bikeGroup.add(createCockpit(StemTip, Hood, s, state.barTapeColor));

  // --- ホイール描画（28Cタイヤと28mm幅リムをツライチに接合） ---
  const tireTubeRadius = 14; // タイヤ幅 28mm
  const tireCenterRadius = s.wheelOuterRadius - tireTubeRadius;
  const rimVisualOuterRadius = tireCenterRadius + 2;
  const rimInnerRadius = s.rimOuterRadius - s.rimHeight;

  wheelGroups = [];
  [RearHub, FrontHub].forEach((hubPos) => {
    const wheel = new THREE.Group();
    wheel.position.copy(hubPos);
    wheel.rotation.z = wheelAngle;

    // タイヤ
    const tireGeo = new THREE.TorusGeometry(tireCenterRadius, tireTubeRadius, 16, 64);
    const tireMesh = new THREE.Mesh(tireGeo, tireMat);
    wheel.add(tireMesh);

    // リム（リムハイト可変）
    const rimShape = new THREE.Shape();
    rimShape.absarc(0, 0, rimVisualOuterRadius, 0, Math.PI * 2, false);
    const holePath = new THREE.Path();
    holePath.absarc(0, 0, rimInnerRadius, 0, Math.PI * 2, true);
    rimShape.holes.push(holePath);

    const rimGeo = new THREE.ExtrudeGeometry(rimShape, {
      depth: 28,
      bevelEnabled: false,
      curveSegments: 48,
    });
    rimGeo.translate(0, 0, -14);
    const rimMesh = new THREE.Mesh(rimGeo, rimMat);
    wheel.add(rimMesh);

    // ハブ
    const hubGeo = new THREE.CylinderGeometry(16, 16, 100, 16);
    hubGeo.rotateX(Math.PI / 2);
    wheel.add(new THREE.Mesh(hubGeo, darkMetalMat));

    // スポーク (16本)
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2;
      const pRim = new THREE.Vector3(Math.cos(ang) * rimInnerRadius, Math.sin(ang) * rimInnerRadius, 0);
      const pHub = new THREE.Vector3(0, 0, i % 2 === 0 ? 25 : -25);
      wheel.add(createTube(pHub, pRim, 1.2, spokeMat));
    }

    // スプロケット（後輪の駆動側のみ）
    if (hubPos === RearHub) {
      [66, 52, 40, 28].forEach((radius, i) => {
        const geo = new THREE.CylinderGeometry(radius, radius, 4, 16);
        geo.rotateX(Math.PI / 2);
        const cog = new THREE.Mesh(geo, spokeMat);
        cog.position.z = 26 + i * 8; // +z がドライブ側
        wheel.add(cog);
      });
    }

    bikeGroup.add(wheel);
    wheelGroups.push(wheel);
  });

  // チェーンリング
  const ringGeo = new THREE.CylinderGeometry(105, 105, 4, 32);
  ringGeo.rotateX(Math.PI / 2);
  const ringMesh = new THREE.Mesh(ringGeo, darkMetalMat);
  ringMesh.position.set(0, 0, 42);
  bikeGroup.add(ringMesh);

  // ==========================================
  // 5. ライダー簡易3Dモデル（上半身・腕IK）
  // ==========================================
  if (r.torsoMode === 'auto') {
    r.torsoAngle = solveTorsoAngle(bike, s, r, HIP_SADDLE_OFFSET_Y);
    syncSliderUI('torsoAngle', r.torsoAngle, '°');
  }
  document.getElementById('inp-torsoAuto').checked = r.torsoMode === 'auto';
  document.getElementById('hud-torso').textContent = `${Math.round(r.torsoAngle)}°`;
  const landmarks = computeRiderLandmarks(bike, s, r, HIP_SADDLE_OFFSET_Y);
  const HipCenter = toVec3(landmarks.HipCenter);
  const ShoulderCenter = toVec3(landmarks.ShoulderCenter);
  const pedalOffsetZ = landmarks.pedalOffsetZ;
  const hipR = toVec3(landmarks.hipR);
  const hipL = toVec3(landmarks.hipL);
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

  // ローポリ・マネキン用マットマテリアル（落ち着いた配色・フラットシェーディング）
  const bodyLightMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.88,
    metalness: 0.04,
    flatShading: true,
  });
  const torsoMat = new THREE.MeshStandardMaterial({
    color: 0x0f766e,
    roughness: 0.85,
    metalness: 0.05,
    flatShading: true,
  });
  const pelvisMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.88,
    metalness: 0.05,
    flatShading: true,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.85,
    metalness: 0.05,
    flatShading: true,
  });
  const gloveMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.9,
    metalness: 0.05,
    flatShading: true,
  });
  const armMat = armWarning
    ? new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x7f1d1d, roughness: 0.7, flatShading: true })
    : bodyLightMat;

  // 骨盤（幾何学ブロック）
  const pelvisGeo = new THREE.CylinderGeometry(72, 62, 90, 6);
  pelvisGeo.scale(0.95, 1, 1.45);
  const pelvisMesh = new THREE.Mesh(pelvisGeo, pelvisMat);
  pelvisMesh.position.copy(HipCenter);
  riderGroup.add(pelvisMesh);

  // 胴体（前傾が深いほど背中が丸まる。見た目だけで、股関節・肩の位置は変えない）
  const spine = createSpineSections(HipCenter, ShoulderCenter, r.torsoAngle);
  pelvisMesh.rotation.z = Math.atan2(spine[0].dir.y, spine[0].dir.x) - Math.PI / 2;
  riderGroup.add(createTorsoLoft(spine.slice(0, 2), pelvisMat));
  riderGroup.add(createTorsoLoft(spine.slice(1), torsoMat));

  // 首（非表示・頭の位置計算のみ維持）
  const neckBase = ShoulderCenter.clone().add(new THREE.Vector3(12, 14, 0));
  const neckAngleRad = deg2rad(Math.min(82, r.torsoAngle + 26));
  const neckTop = neckBase.clone().add(
    new THREE.Vector3(Math.cos(neckAngleRad) * 80, Math.sin(neckAngleRad) * 80, 0)
  );

  // 頭部（顔のない単純な多面体）& ローポリヘルメット
  const headPitch = -deg2rad(Math.max(5, 28 - r.torsoAngle * 0.35));
  const headGroup = new THREE.Group();
  headGroup.position.copy(neckTop).add(new THREE.Vector3(18, 65, 0));
  headGroup.rotation.z = headPitch;

  const headGeo = new THREE.IcosahedronGeometry(82, 0);
  headGeo.scale(1.08, 1.05, 0.88);
  headGroup.add(new THREE.Mesh(headGeo, bodyLightMat));
  riderGroup.add(headGroup);

  // 腕メッシュ（6角柱テーパー + 手、二の腕を太めに）
  riderGroup.add(createLimb(shoulderR, elbowIK_R.C, 36, 27, armMat));
  riderGroup.add(createLimb(shoulderL, elbowIK_L.C, 36, 27, armMat));
  riderGroup.add(createLimb(elbowIK_R.C, wristR, 30, 20, armMat));
  riderGroup.add(createLimb(elbowIK_L.C, wristL, 30, 20, armMat));

  // 半袖：肩から上腕の途中までシャツ色で覆う
  const sleeveEndR = shoulderR.clone().lerp(elbowIK_R.C, 0.62);
  const sleeveEndL = shoulderL.clone().lerp(elbowIK_L.C, 0.62);
  riderGroup.add(createLimb(shoulderR, sleeveEndR, 40, 31, torsoMat));
  riderGroup.add(createLimb(shoulderL, sleeveEndL, 40, 31, torsoMat));

  // 手（ミトン型）
  riderGroup.add(createHand(toVec3(landmarks.gripR), 1, gloveMat, bodyLightMat));
  riderGroup.add(createHand(toVec3(landmarks.gripL), -1, gloveMat, bodyLightMat));

  // HUD静的値更新
  const dropMm = Math.round(Saddle.y - StemTip.y);
  const reachMm = Math.round(Hood.x - Saddle.x);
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


  pedalingContext = {
    landmarks,
    hipR,
    hipL,
    pedalOffsetZ,
    darkMetalMat,
    bodyLightMat,
    pelvisMat,
    shoeMat,
    gloveMat,
    armWarning,
    fit,
  };

  updatePedaling();
}

const crankMat = new THREE.MeshStandardMaterial({ color: 0x222630, roughness: 0.4, metalness: 0.7 });

// BBから (end.x, end.y) へ伸びる、先細りのクランクアーム
function createCrankArm(end, z) {
  const len = Math.hypot(end.x, end.y);
  const shape = new THREE.Shape(
    [[-24, -12], [-12, -24], [12, -24], [len, -16], [len + 14, -8],
    [len + 14, 8], [len, 16], [12, 24], [-12, 24], [-24, 12]]
      .map(([x, y]) => new THREE.Vector2(x, y))
  );
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 18, bevelEnabled: false });
  geo.translate(0, 0, -9);
  const mesh = new THREE.Mesh(geo, crankMat);
  mesh.position.z = z;
  mesh.rotation.z = Math.atan2(end.y, end.x);
  return mesh;
}

/**
 * クランク・ペダル・脚IKのみを高速更新（毎フレーム呼び出し用）
 */
function updatePedaling() {
  if (!pedalingContext) return;
  disposeGroup(crankLegGroup);

  const s = state.setup;
  const r = state.rider;
  const { landmarks, hipR, hipL, pedalOffsetZ, darkMetalMat, bodyLightMat, pelvisMat, shoeMat, gloveMat, fit } = pedalingContext;

  const pedaling = computePedalingFrame(s, r, landmarks, r.crankAngle);
  const PedalR = toVec3(pedaling.PedalR);
  const PedalL = toVec3(pedaling.PedalL);

  const crankInward = 55;
  const crankEndR = new THREE.Vector3(PedalR.x, PedalR.y, pedalOffsetZ - crankInward);
  const crankEndL = new THREE.Vector3(PedalL.x, PedalL.y, -pedalOffsetZ + crankInward);
  const armZ = pedalOffsetZ - crankInward;
  crankLegGroup.add(createCrankArm(PedalR, armZ));
  crankLegGroup.add(createCrankArm(PedalL, -armZ));
  // BBシャフトとペダル軸
  crankLegGroup.add(createTube(new THREE.Vector3(0, 0, -armZ), new THREE.Vector3(0, 0, armZ), 14, crankMat));
  crankLegGroup.add(createTube(crankEndR, PedalR, 8, crankMat));
  crankLegGroup.add(createTube(crankEndL, PedalL, 8, crankMat));

  // 脚が届かないときは足首と靴がペダルから離れる。
  const ankleR = toVec3(pedaling.ankleR);
  const ankleL = toVec3(pedaling.ankleL);

  const kneeIK_R = { ...pedaling.kneeIK_R, C: toVec3(pedaling.kneeIK_R.C) };
  const kneeIK_L = { ...pedaling.kneeIK_L, C: toVec3(pedaling.kneeIK_L.C) };
  const legOverreach = pedaling.legOverreach;

  const legWarning = legOverreach || fit.items.some(
    (i) => (i.key === 'kneeMax' || i.key === 'kneeMin' || i.key === 'hipMin') && i.status === 'red'
  );
  const legMat = legWarning
    ? new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x7f1d1d, roughness: 0.7, flatShading: true })
    : pelvisMat;


  // 大腿・下腿（ローポリ6角柱テーパー、太ももを太めに）
  crankLegGroup.add(createLimb(hipR, kneeIK_R.C, 70, 55, legMat));
  crankLegGroup.add(createLimb(kneeIK_R.C, ankleR, 48, 28, bodyLightMat));
  crankLegGroup.add(createLimb(hipL, kneeIK_L.C, 70, 55, legMat));
  crankLegGroup.add(createLimb(kneeIK_L.C, ankleL, 48, 28, bodyLightMat));


  // サイクリングシューズ
  [
    { ankle: ankleR, shoeOrigin: toVec3(pedaling.shoeOriginR), footPitch: pedaling.footPitchR },
    { ankle: ankleL, shoeOrigin: toVec3(pedaling.shoeOriginL), footPitch: pedaling.footPitchL },
  ].forEach(({ ankle, shoeOrigin, footPitch }) => {
    crankLegGroup.add(createShoe(shoeOrigin, footPitch, shoeMat, gloveMat, pedaling.footLength));
    // 足首〜履き口の接続
    const collar = new THREE.Vector3(ankle.x, ankle.y - 25, ankle.z);
    crankLegGroup.add(createLimb(ankle, collar, 28, 30, shoeMat));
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
  ctx.fillStyle = 'rgba(24, 27, 36, 0.55)';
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

    const isHover = gizmoHover === it;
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
  gizmoCanvas.style.cursor = hit ? 'pointer' : 'default';
});
gizmoCanvas.addEventListener('click', (e) => {
  const hit = gizmoHitTest(e);
  if (hit) snapCameraToAxis(hit.dir);
});
gizmoCanvas.addEventListener('pointerleave', () => { gizmoHover = null; });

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
  state.rider.inseam = Math.round(h * 0.455);
  state.rider.thighLength = Math.round(state.rider.inseam * 0.54);
  state.rider.shinLength = Math.round(state.rider.inseam * 0.54);
  state.rider.upperArmLength = Math.round(h * UPPER_ARM_RATIO);
  state.rider.forearmLength = Math.round(h * FOREARM_RATIO);
  state.rider.armLength = state.rider.upperArmLength + state.rider.forearmLength;
  state.rider.torsoLength = Math.round(h * 0.30);
  state.setup.saddleHeight = Math.round(state.rider.inseam * 0.885);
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

function applyFrameGeometry(model, sizeKey) {
  const geom = model?.sizes?.[sizeKey];
  if (!geom) return;
  const { crankLength, ...frame } = geom;
  Object.assign(state.frame, frame, { name: `${model.brand} ${model.name} (${sizeKey})` });
  // 完成車の公表値があるサイズだけ反映。未掲載なら現在の設定を維持する。
  if (Number.isFinite(crankLength)) {
    state.setup.crankLength = crankLength;
    syncSliderUI('crankLength', crankLength, ' mm');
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
bindSlider('saddleSetback', state.setup, 'saddleSetback', ' mm');
bindSlider('spacerHeight', state.setup, 'spacerHeight', ' mm');
bindSlider('stemLength', state.setup, 'stemLength', ' mm');
bindSlider('stemAngle', state.setup, 'stemAngle', '°');
bindSlider('handleWidth', state.setup, 'handleWidth', ' mm');
bindSlider('handleAngle', state.setup, 'handleAngle', '°');
const gripModeSel = document.getElementById('inp-gripMode');
if (gripModeSel) {
  gripModeSel.addEventListener('change', (e) => {
    state.setup.gripMode = e.target.value;
    rebuildScene();
  });
}
bindSlider('crankLength', state.setup, 'crankLength', ' mm');
bindSlider('rimHeight', state.setup, 'rimHeight', ' mm');

// リサイズ対応
window.addEventListener('resize', () => {
  camera.aspect = container.clientWidth / container.clientHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(container.clientWidth, container.clientHeight);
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
  // モードを持たない以前の保存データは、保存時の前傾角を維持する
  Object.assign(state.rider, { torsoMode: 'manual' }, saved.rider);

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
  Object.assign(state.setup, saved.setup);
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
const URL_SETUP_KEYS = {
  sh: 'saddleHeight',
  sb: 'saddleSetback',
  sp: 'spacerHeight',
  sl: 'stemLength',
  sa: 'stemAngle',
  hw: 'handleWidth',
  ha: 'handleAngle',
  cl: 'crankLength',
  rh: 'rimHeight',
  ss: 'seatstayJoinPct',
};
const URL_RIDER_KEYS = {
  h: 'height',
  in: 'inseam',
  th: 'thighLength',
  sn: 'shinLength',
  al: 'armLength',
  ua: 'upperArmLength',
  fa: 'forearmLength',
  tl: 'torsoLength',
  ta: 'torsoAngle',
};
const URL_FRAME_KEYS = {
  st: 'stack',
  rc: 'reach',
  hta: 'headTubeAngle',
  htl: 'headTubeLength',
  sta: 'seatTubeAngle',
  bbd: 'bbDrop',
  cs: 'chainstayLength',
  fo: 'forkOffset',
};

function buildShareUrl() {
  const params = new URLSearchParams();
  if (frameModelSelect?.value) params.set('m', frameModelSelect.value);
  if (frameSizeSelect?.value) params.set('sz', frameSizeSelect.value);
  params.set('c', state.frameColor.replace('#', ''));
  params.set('c2', state.frameColor2.replace('#', ''));
  params.set('cm', state.frameColorMode);
  params.set('lc', state.logoColor.replace('#', ''));
  params.set('bc', state.barTapeColor.replace('#', ''));
  params.set('gm', state.setup.gripMode || 'hoods');
  params.set('tm', state.rider.torsoMode);

  if (frameSizeSelect?.value === 'custom') {
    Object.entries(URL_FRAME_KEYS).forEach(([shortKey, key]) => {
      if (state.frame[key] !== undefined) params.set(shortKey, String(state.frame[key]));
    });
  }
  Object.entries(URL_SETUP_KEYS).forEach(([shortKey, key]) => {
    if (state.setup[key] !== undefined) params.set(shortKey, String(state.setup[key]));
  });
  Object.entries(URL_RIDER_KEYS).forEach(([shortKey, key]) => {
    if (state.rider[key] !== undefined) params.set(shortKey, String(state.rider[key]));
  });

  const url = new URL(window.location.href);
  url.search = params.toString();
  return url.toString();
}

function applyUrlParams() {
  const params = new URLSearchParams(window.location.search);
  if (![...params.keys()].length) return;

  const modelId = params.get('m');
  const sizeKey = params.get('sz');
  if (modelId && frameModelSelect && frameModels.some((m) => m.id === modelId)) {
    frameModelSelect.value = modelId;
    populateFrameSizes(modelId, sizeKey && sizeKey !== 'custom' ? sizeKey : null);
  }
  if (sizeKey === 'custom' && frameSizeSelect) {
    frameSizeSelect.value = 'custom';
    Object.entries(URL_FRAME_KEYS).forEach(([shortKey, key]) => {
      const val = params.get(shortKey);
      if (val !== null && !Number.isNaN(parseFloat(val))) state.frame[key] = parseFloat(val);
    });
  }

  const c = params.get('c');
  const c2 = params.get('c2');
  const cm = params.get('cm');
  const gm = params.get('gm');
  const lc = params.get('lc');
  const bc = params.get('bc');
  if (c) state.frameColor = c.startsWith('#') ? c : `#${c}`;
  if (c2) state.frameColor2 = c2.startsWith('#') ? c2 : `#${c2}`;
  if (cm) state.frameColorMode = cm;
  if (gm && ['hoods', 'drops', 'auto'].includes(gm)) {
    state.setup.gripMode = gm;
    const gmSel = document.getElementById('inp-gripMode');
    if (gmSel) gmSel.value = gm;
  }
  if (lc) state.logoColor = lc.startsWith('#') ? lc : `#${lc}`;
  if (bc) state.barTapeColor = bc.startsWith('#') ? bc : `#${bc}`;

  const cmSel = document.getElementById('inp-frameColorMode');
  if (cmSel) cmSel.value = state.frameColorMode;

  [
    ['frameColor', state.frameColor],
    ['frameColor2', state.frameColor2],
    ['logoColor', state.logoColor],
    ['barTapeColor', state.barTapeColor],
  ].forEach(([id, val]) => {
    const inp = document.getElementById(`inp-${id}`);
    const out = document.getElementById(`val-${id}`);
    if (inp) inp.value = val;
    if (out) out.textContent = val;
  });

  Object.entries(URL_SETUP_KEYS).forEach(([shortKey, key]) => {
    const val = params.get(shortKey);
    if (val !== null && !Number.isNaN(parseFloat(val))) state.setup[key] = parseFloat(val);
  });
  Object.entries(URL_RIDER_KEYS).forEach(([shortKey, key]) => {
    const val = params.get(shortKey);
    if (val !== null && !Number.isNaN(parseFloat(val))) state.rider[key] = parseFloat(val);
  });
  // tm がない以前の共有URLは、共有時の前傾角を維持する
  if (params.has('ta')) state.rider.torsoMode = params.get('tm') === 'auto' ? 'auto' : 'manual';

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
