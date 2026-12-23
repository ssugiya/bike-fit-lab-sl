import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// ==========================================
// 1. データ構造・初期値・プリセット
// ==========================================
const FRAME_PRESETS = {
  // 出典: Specialized 公式ジオメトリ表 (2024 Tarmac SL8, サイズ54)
  // https://www.specialized.com/jp/ja/s-works-tarmac-sl8-shimano-dura-ace-di2/p/216952
  tarmac: {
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
  },
  // 出典: Pinarello 公式ジオメトリ表 (2024 Dogma F, サイズ530)
  // https://pinarello.com/global/en/bikes/road/competition/dogma-f
  dogma: {
    name: 'Pinarello Dogma F (530)',
    stack: 538,
    reach: 386,
    headTubeAngle: 72.7,
    headTubeLength: 135,
    seatTubeAngle: 73.7,
    seatTubeLength: 530,
    bbDrop: 72,
    chainstayLength: 408,
    forkOffset: 43,
  },
  // 出典: Trek 公式ジオメトリ表 (2025 Madone Gen 8, サイズM/L)
  // https://www.trekbikes.com/jp/ja_JP/bikes/road-bikes/performance-road-bikes/madone/
  madone: {
    name: 'Trek Madone Gen 8 (M/L)',
    stack: 562,
    reach: 389,
    headTubeAngle: 73.5,
    headTubeLength: 150,
    seatTubeAngle: 73.3,
    seatTubeLength: 500,
    bbDrop: 70,
    chainstayLength: 410,
    forkOffset: 40,
  },
  // 出典: Trek 公式ジオメトリ表 (2024 Domane AL 5 Gen 4, サイズ56)
  // https://www.trekbikes.com/jp/ja_JP/bikes/road-bikes/performance-road-bikes/domane/domane-al/domane-al-5-gen-4/p/41395/
  domane_al5: {
    name: 'Trek Domane AL 5 Gen 4 (56)',
    stack: 591,
    reach: 377,
    headTubeAngle: 71.9,
    headTubeLength: 175,
    seatTubeAngle: 73.3,
    seatTubeLength: 525,
    bbDrop: 78,
    chainstayLength: 420,
    forkOffset: 48,
  },
};

// 解剖学的オフセット定数（調整可能）
const ANKLE_OFFSET = { x: -120, y: 90, z: 0 };
const HIP_SADDLE_OFFSET_Y = 60;

const state = {
  frame: { ...FRAME_PRESETS.tarmac },
  setup: {
    wheelOuterRadius: 339, // 700x28C (タイヤ幅28mm)
    rimOuterRadius: 311,   // 700C標準
    rimHeight: 50,
    crankLength: 170,
    saddleHeight: 717,
    saddleSetback: 99, // ASSUMPTION: BBからサドル先端までの水平距離 (mm)
    spacerHeight: 20,
    stemLength: 100,
    stemAngle: -6,
    handleReach: 80,
    handleDrop: 125,
    handleWidth: 400,
    qFactor: 150,
  },
  rider: {
    height: 1780,
    inseam: 810,
    thighLength: 437,
    shinLength: 437,
    armLength: 660,
    upperArmLength: 330,
    forearmLength: 330,
    torsoLength: 534,
    torsoAngle: 30,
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
camera.position.set(150, 500, 2600);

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
// 3. ユーティリティ & IKソルバー
// ==========================================
const deg2rad = (deg) => (deg * Math.PI) / 180;
const rad2deg = (rad) => (rad * 180) / Math.PI;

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
 * 3D 2リンク逆運動学（Z方向距離を正確に考慮した余弦定理ソルバー）
 * @param {THREE.Vector3} A 始点
 * @param {THREE.Vector3} B 終点
 * @param {number} L1 上側リンク長
 * @param {number} L2 下側リンク長
 * @param {THREE.Vector3} bendRefDir 関節が曲がる基準方向ベクトル
 */
function solve2LinkIK(A, B, L1, L2, bendRefDir) {
  const AB = new THREE.Vector3().subVectors(B, A);
  const d = AB.length();

  if (d >= L1 + L2 - 0.5) {
    const dir = AB.clone().normalize();
    const C = A.clone().addScaledVector(dir, L1);
    return { C, overreach: true, interiorAngleDeg: 180 };
  }

  const clampedD = Math.max(Math.abs(L1 - L2) + 0.5, d);
  const cosAlpha = THREE.MathUtils.clamp(
    (L1 * L1 + clampedD * clampedD - L2 * L2) / (2 * L1 * clampedD),
    -1,
    1
  );
  const alpha = Math.acos(cosAlpha);

  const cosGamma = THREE.MathUtils.clamp(
    (L1 * L1 + L2 * L2 - clampedD * clampedD) / (2 * L1 * L2),
    -1,
    1
  );
  const interiorAngleDeg = rad2deg(Math.acos(cosGamma));

  const u = AB.clone().normalize();
  const v = bendRefDir.clone().addScaledVector(u, -bendRefDir.dot(u));
  if (v.lengthSq() < 1e-6) {
    v.set(0, 0, 1).cross(u);
  }
  v.normalize();

  const C = A.clone()
    .addScaledVector(u, L1 * Math.cos(alpha))
    .addScaledVector(v, L1 * Math.sin(alpha));

  return {
    C,
    overreach: false,
    interiorAngleDeg,
  };
}

// ペダリング更新用に共有する座標・マテリアル
let pedalingContext = null;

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
  const BB = new THREE.Vector3(0, 0, 0);

  const htRad = deg2rad(f.headTubeAngle);
  const stRad = deg2rad(f.seatTubeAngle);

  // 1. ヘッドチューブ上端・下端
  const HT_top = new THREE.Vector3(f.reach, f.stack, 0);
  const dirHT = new THREE.Vector3(Math.cos(htRad), -Math.sin(htRad), 0);
  const HT_bottom = HT_top.clone().addScaledVector(dirHT, f.headTubeLength);

  // 2. シートチューブ上端
  const dirST = new THREE.Vector3(-Math.cos(stRad), Math.sin(stRad), 0);
  const ST_top = BB.clone().addScaledVector(dirST, f.seatTubeLength);

  // 3. リアハブ
  const rearHubX = -Math.sqrt(Math.max(0, f.chainstayLength ** 2 - f.bbDrop ** 2));
  const RearHub = new THREE.Vector3(rearHubX, f.bbDrop, 0);

  // 4. フロントハブ
  // フロントハブ
  // ステアリング軸をBBドロップと同じ高さまで延長
  const tAxis = (HT_bottom.y - f.bbDrop) / Math.sin(htRad);

  const steeringAxisAtHubHeight = HT_bottom.clone()
    .addScaledVector(dirHT, tAxis);

  // フォークオフセットは水平方向の距離として扱う
  const FrontHub = steeringAxisAtHubHeight.clone().add(
    new THREE.Vector3(f.forkOffset, 0, 0)
  );

  // 5. サドル座面トップ
  const Saddle = BB.clone()
    .addScaledVector(dirST, s.saddleHeight)
    .add(new THREE.Vector3(-s.saddleSetback, 0, 0));

  // 6. ステム・ハンドル・ブラケット
  const StemBase = HT_top.clone().addScaledVector(dirHT, -s.spacerHeight);
  const stemGroundAngleRad = deg2rad(90 - f.headTubeAngle + s.stemAngle);
  const dirStem = new THREE.Vector3(Math.cos(stemGroundAngleRad), Math.sin(stemGroundAngleRad), 0);
  const StemTip = StemBase.clone().addScaledVector(dirStem, s.stemLength);
  const Hood = StemTip.clone().add(new THREE.Vector3(s.handleReach, 15, 0));

  // --- 地面グリッド ---
  const groundY = f.bbDrop - s.wheelOuterRadius;
  const grid = new THREE.GridHelper(3000, 30, 0x3b82f6, 0x2a2f3d);
  grid.position.y = groundY;
  groundGroup.add(grid);

  // --- マテリアル ---
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.35, metalness: 0.6 });
  const forkMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.35, metalness: 0.6 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x222630, roughness: 0.4, metalness: 0.7 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.85 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.3, metalness: 0.5, side: THREE.DoubleSide });
  const spokeMat = new THREE.MeshStandardMaterial({ color: 0x71717a, roughness: 0.3, metalness: 0.8 });
  const saddleMat = new THREE.MeshStandardMaterial({ color: 0x111115, roughness: 0.6 });

  // --- フレーム描画 ---
  bikeGroup.add(createTube(BB, ST_top, 16, frameMat)); // シートチューブ
  bikeGroup.add(createTube(BB, HT_bottom, 22, frameMat)); // ダウンチューブ
  bikeGroup.add(createTube(ST_top, HT_top, 16, frameMat)); // トップチューブ
  bikeGroup.add(createTube(HT_bottom, HT_top, 20, frameMat)); // ヘッドチューブ

  // リア三角（左右）
  const rearHalfWidth = 65;
  const rearStayEndL = RearHub.clone().add(new THREE.Vector3(0, 0, -rearHalfWidth));
  const rearStayEndR = RearHub.clone().add(new THREE.Vector3(0, 0, rearHalfWidth));
  const bbL = BB.clone().add(new THREE.Vector3(0, 0, -25));
  const bbR = BB.clone().add(new THREE.Vector3(0, 0, 25));
  const stJoin = BB.clone().addScaledVector(dirST, f.seatTubeLength * 0.85);

  bikeGroup.add(createTube(bbL, rearStayEndL, 10, frameMat));
  bikeGroup.add(createTube(bbR, rearStayEndR, 10, frameMat));
  bikeGroup.add(createTube(stJoin, rearStayEndL, 7, frameMat));
  bikeGroup.add(createTube(stJoin, rearStayEndR, 7, frameMat));

  // フロントフォーク（左右）
  const forkHalfWidth = 50;
  bikeGroup.add(createTube(HT_bottom, FrontHub.clone().add(new THREE.Vector3(0, 0, -forkHalfWidth)), 13, forkMat));
  bikeGroup.add(createTube(HT_bottom, FrontHub.clone().add(new THREE.Vector3(0, 0, forkHalfWidth)), 13, forkMat));

  // シートポスト & サドル（シートポストはシートチューブ延長線上に固定し、サドルのみ前後オフセット）
  const seatpostTop = BB.clone()
    .addScaledVector(dirST, s.saddleHeight)
    .add(new THREE.Vector3(0, -18, 0));
  bikeGroup.add(createTube(ST_top, seatpostTop, 13, darkMetalMat));
  const saddleGeo = new THREE.BoxGeometry(270, 22, 135);
  const saddleMesh = new THREE.Mesh(saddleGeo, saddleMat);
  saddleMesh.position.copy(Saddle).add(new THREE.Vector3(-10, -11, 0));
  bikeGroup.add(saddleMesh);

  // スペーサー & ステム & ハンドル
  if (s.spacerHeight > 0) {
    bikeGroup.add(createTube(HT_top, StemBase, 15, darkMetalMat));
  }
  bikeGroup.add(createTube(StemBase, StemTip, 15, darkMetalMat));

  // ドロップハンドル
  const halfW = s.handleWidth / 2;
  const barL = StemTip.clone().add(new THREE.Vector3(0, 0, -halfW));
  const barR = StemTip.clone().add(new THREE.Vector3(0, 0, halfW));
  bikeGroup.add(createTube(barL, barR, 14, darkMetalMat));

  const hoodL = Hood.clone().add(new THREE.Vector3(0, 0, -halfW));
  const hoodR = Hood.clone().add(new THREE.Vector3(0, 0, halfW));
  bikeGroup.add(createTube(barL, hoodL, 12, darkMetalMat));
  bikeGroup.add(createTube(barR, hoodR, 12, darkMetalMat));

  // ドロップ部
  const dropBottomL = hoodL.clone().add(new THREE.Vector3(-20, -s.handleDrop, 0));
  const dropBottomR = hoodR.clone().add(new THREE.Vector3(-20, -s.handleDrop, 0));
  bikeGroup.add(createTube(hoodL, dropBottomL, 12, darkMetalMat));
  bikeGroup.add(createTube(hoodR, dropBottomR, 12, darkMetalMat));

  // --- ホイール描画（28Cタイヤと28mm幅リムをツライチに接合） ---
  const tireTubeRadius = 14; // タイヤ幅 28mm
  const tireCenterRadius = s.wheelOuterRadius - tireTubeRadius;
  const rimVisualOuterRadius = tireCenterRadius + 2;
  const rimInnerRadius = s.rimOuterRadius - s.rimHeight;

  [RearHub, FrontHub].forEach((hubPos) => {
    const wheel = new THREE.Group();
    wheel.position.copy(hubPos);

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

    bikeGroup.add(wheel);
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
  const torsoRad = deg2rad(r.torsoAngle);
  const HipCenter = Saddle.clone().add(new THREE.Vector3(0, HIP_SADDLE_OFFSET_Y, 0));
  const ShoulderCenter = HipCenter.clone().add(
    new THREE.Vector3(Math.cos(torsoRad) * r.torsoLength, Math.sin(torsoRad) * r.torsoLength, 0)
  );

  const pedalOffsetZ = s.qFactor / 2;
  const hipR = HipCenter.clone().add(new THREE.Vector3(0, 0, pedalOffsetZ));
  const hipL = HipCenter.clone().add(new THREE.Vector3(0, 0, -pedalOffsetZ));

  // 腕IK（Z方向距離を含む3D IK、上腕・前腕を独立長で計算）
  const armL1 = r.upperArmLength;
  const armL2 = r.forearmLength;
  const shoulderHalf = 180;
  const shoulderR = ShoulderCenter.clone().add(new THREE.Vector3(0, 0, shoulderHalf));
  const shoulderL = ShoulderCenter.clone().add(new THREE.Vector3(0, 0, -shoulderHalf));

  const elbowBendDir = new THREE.Vector3(-0.85, -0.55, 0);
  const elbowIK_R = solve2LinkIK(shoulderR, hoodR, armL1, armL2, elbowBendDir);
  const elbowIK_L = solve2LinkIK(shoulderL, hoodL, armL1, armL2, elbowBendDir);

  const armOverreach = elbowIK_R.overreach || elbowIK_L.overreach;
  const armFlexionDeg = 180 - elbowIK_R.interiorAngleDeg;
  const armWarning = armOverreach || armFlexionDeg < 10;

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
  pelvisMesh.rotation.z = torsoRad - Math.PI / 2;
  riderGroup.add(pelvisMesh);

  // 胴体（腰・胸をシンプルな幾何学多角柱で表現）
  const spineNormal = new THREE.Vector3(-Math.sin(torsoRad), Math.cos(torsoRad), 0);
  const WaistPos = HipCenter.clone().lerp(ShoulderCenter, 0.35).addScaledVector(spineNormal, 18);
  const ChestPos = HipCenter.clone().lerp(ShoulderCenter, 0.72).addScaledVector(spineNormal, 24);

  const addTorsoSegment = (p1, p2, rx1, rx2, rz1, rz2, mat) => {
    const dir = new THREE.Vector3().subVectors(p2, p1);
    const len = dir.length();
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    const geo = new THREE.CylinderGeometry(rx2, rx1, len, 6);
    const avgZScale = ((rz1 + rz2) * 0.5) / ((rx1 + rx2) * 0.5);
    geo.scale(1, 1, avgZScale);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(p1).lerp(p2, 0.5);
    mesh.quaternion.copy(quat);
    riderGroup.add(mesh);
  };

  const BeltPos = HipCenter.clone().lerp(WaistPos, 0.45);
  addTorsoSegment(HipCenter, BeltPos, 72, 76, 108, 107, pelvisMat);
  addTorsoSegment(BeltPos, WaistPos, 76, 82, 107, 106, torsoMat);
  addTorsoSegment(WaistPos, ChestPos, 82, 102, 106, 128, torsoMat);
  addTorsoSegment(ChestPos, ShoulderCenter, 102, 94, 128, 134, torsoMat);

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
  riderGroup.add(createLimb(elbowIK_R.C, hoodR, 24, 17, armMat));
  riderGroup.add(createLimb(shoulderL, elbowIK_L.C, 36, 27, armMat));
  riderGroup.add(createLimb(elbowIK_L.C, hoodL, 24, 17, armMat));

  [hoodR, hoodL].forEach((hoodPos) => {
    const handGeo = new THREE.BoxGeometry(50, 28, 30);
    const handMesh = new THREE.Mesh(handGeo, gloveMat);
    handMesh.position.copy(hoodPos).add(new THREE.Vector3(10, 4, 0));
    riderGroup.add(handMesh);
  });

  // HUD静的値更新
  const dropMm = Math.round(Saddle.y - StemTip.y);
  const reachMm = Math.round(Hood.x - Saddle.x);
  const elbowFlexDeg = Math.round(armFlexionDeg);

  document.getElementById('hud-drop').textContent = `${dropMm} mm`;
  document.getElementById('hud-reach').textContent = `${reachMm} mm`;

  const elbowEl = document.getElementById('hud-elbow');
  elbowEl.textContent = armOverreach ? '到達不能' : `${elbowFlexDeg}°`;
  elbowEl.className = 'hud-value ' + (
    armWarning ? 'status-red' :
    elbowFlexDeg >= 15 && elbowFlexDeg <= 35 ? 'status-green' : 'status-yellow'
  );

  pedalingContext = {
    hipR,
    hipL,
    pedalOffsetZ,
    darkMetalMat,
    bodyLightMat,
    pelvisMat,
    shoeMat,
    gloveMat,
    armWarning,
  };

  updatePedaling();
}

/**
 * クランク・ペダル・脚IKのみを高速更新（毎フレーム呼び出し用）
 */
function updatePedaling() {
  if (!pedalingContext) return;
  disposeGroup(crankLegGroup);

  const s = state.setup;
  const r = state.rider;
  const { hipR, hipL, pedalOffsetZ, darkMetalMat, bodyLightMat, pelvisMat, shoeMat, gloveMat, armWarning } = pedalingContext;

  const crankRad = deg2rad(r.crankAngle);
  const PedalR = new THREE.Vector3(
    Math.cos(crankRad) * s.crankLength,
    -Math.sin(crankRad) * s.crankLength,
    pedalOffsetZ
  );
  const PedalL = new THREE.Vector3(
    Math.cos(crankRad + Math.PI) * s.crankLength,
    -Math.sin(crankRad + Math.PI) * s.crankLength,
    -pedalOffsetZ
  );

  crankLegGroup.add(createTube(new THREE.Vector3(0, 0, pedalOffsetZ - 10), PedalR, 9, darkMetalMat));
  crankLegGroup.add(createTube(new THREE.Vector3(0, 0, -pedalOffsetZ + 10), PedalL, 9, darkMetalMat));

  // 足首位置（ペダル軸 + ANKLE_OFFSET）
  const ankleR = PedalR.clone().add(new THREE.Vector3(ANKLE_OFFSET.x, ANKLE_OFFSET.y, ANKLE_OFFSET.z));
  const ankleL = PedalL.clone().add(new THREE.Vector3(ANKLE_OFFSET.x, ANKLE_OFFSET.y, ANKLE_OFFSET.z));

  const legL1 = r.thighLength;
  const legL2 = r.shinLength;
  const kneeBendDir = new THREE.Vector3(1, 0, 0);
  const kneeIK_R = solve2LinkIK(hipR, ankleR, legL1, legL2, kneeBendDir);
  const kneeIK_L = solve2LinkIK(hipL, ankleL, legL1, legL2, kneeBendDir);
  const legOverreach = kneeIK_R.overreach || kneeIK_L.overreach;

  const legMat = legOverreach
    ? new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x7f1d1d, roughness: 0.7, flatShading: true })
    : pelvisMat;

  // 大腿・下腿（ローポリ6角柱テーパー、太ももを太めに）
  crankLegGroup.add(createLimb(hipR, kneeIK_R.C, 68, 46, legMat));
  crankLegGroup.add(createLimb(kneeIK_R.C, ankleR, 35, 22, bodyLightMat));
  crankLegGroup.add(createLimb(hipL, kneeIK_L.C, 68, 46, legMat));
  crankLegGroup.add(createLimb(kneeIK_L.C, ankleL, 35, 22, bodyLightMat));

  // サイクリングシューズ形状（かかとは足首の後ろ下、つま先はペダル軸より約70mm前、靴底はペダル軸の上）
  [
    { ankle: ankleR, pedal: PedalR },
    { ankle: ankleL, pedal: PedalL },
  ].forEach(({ ankle, pedal }) => {
    const shoeGroup = new THREE.Group();
    const heelX = ankle.x - 25;
    const toeX = pedal.x + 70;
    const soleY = pedal.y + 8;
    const shoeLen = toeX - heelX;

    // 靴底（ソール）
    const soleGeo = new THREE.BoxGeometry(shoeLen, 12, 52);
    const soleMesh = new THREE.Mesh(soleGeo, gloveMat);
    soleMesh.position.set(heelX + shoeLen / 2, soleY, pedal.z);
    shoeGroup.add(soleMesh);

    // アッパー（甲・かかと側を高く、つま先側を低く）
    const upperGeo = new THREE.BoxGeometry(shoeLen * 0.92, 34, 48);
    const upperMesh = new THREE.Mesh(upperGeo, shoeMat);
    upperMesh.position.set(heelX + shoeLen * 0.48, soleY + 20, pedal.z);
    shoeGroup.add(upperMesh);

    // 足首〜シューズの接続
    shoeGroup.add(createLimb(ankle, new THREE.Vector3(ankle.x, soleY + 22, pedal.z), 24, 22, shoeMat));
    crankLegGroup.add(shoeGroup);
  });

  // クランク1周の最大膝内角を計算してHUD判定
  let maxKneeDeg = 0;
  for (let deg = 0; deg < 360; deg += 10) {
    const rad = deg2rad(deg);
    const pTest = new THREE.Vector3(
      Math.cos(rad) * s.crankLength,
      -Math.sin(rad) * s.crankLength,
      pedalOffsetZ
    );
    const aTest = pTest.clone().add(new THREE.Vector3(ANKLE_OFFSET.x, ANKLE_OFFSET.y, ANKLE_OFFSET.z));
    const ikTest = solve2LinkIK(hipR, aTest, legL1, legL2, kneeBendDir);
    if (ikTest.interiorAngleDeg > maxKneeDeg) {
      maxKneeDeg = ikTest.interiorAngleDeg;
    }
  }
  maxKneeDeg = Math.round(maxKneeDeg);

  const kneeMaxEl = document.getElementById('hud-knee-max');
  kneeMaxEl.textContent = `${maxKneeDeg}°`;
  kneeMaxEl.className = 'hud-value ' + (
    maxKneeDeg >= 140 && maxKneeDeg <= 150 ? 'status-green' :
    maxKneeDeg >= 130 && maxKneeDeg <= 158 ? 'status-yellow' : 'status-red'
  );

  const kneeDeg = Math.round(kneeIK_R.interiorAngleDeg);
  const kneeEl = document.getElementById('hud-knee');
  kneeEl.textContent = `${kneeDeg}°`;
  kneeEl.className = 'hud-value';

  const warnEl = document.getElementById('hud-warning');
  if (armWarning || legOverreach) {
    warnEl.classList.remove('hidden');
  } else {
    warnEl.classList.add('hidden');
  }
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

// カメラプリセット
const CAMERA_PRESETS = {
  side: { pos: [150, 450, 2500], target: [150, 350, 0] },
  angle: { pos: [1400, 900, 1800], target: [150, 350, 0] },
  front: { pos: [2400, 500, 0], target: [150, 350, 0] },
  top: { pos: [150, 2600, 10], target: [150, 350, 0] },
};

document.querySelectorAll('.cam-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.cam-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    const p = CAMERA_PRESETS[btn.dataset.cam];
    camera.position.set(...p.pos);
    controls.target.set(...p.target);
    controls.update();
  });
});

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
  state.rider.armLength = Math.round(h * 0.37);
  state.rider.upperArmLength = Math.round(state.rider.armLength * 0.50);
  state.rider.forearmLength = state.rider.armLength - state.rider.upperArmLength;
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
  state.rider.upperArmLength = Math.round(v * 0.50);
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
bindSlider('torsoAngle', state.rider, 'torsoAngle', '°');
bindSlider('crankAngle', state.rider, 'crankAngle', '°');

document.getElementById('inp-autoRotate').addEventListener('change', (e) => {
  state.rider.autoRotate = e.target.checked;
});

// フレーム
document.getElementById('inp-framePreset').addEventListener('change', (e) => {
  const preset = FRAME_PRESETS[e.target.value];
  if (!preset) return;
  Object.assign(state.frame, preset);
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
});

const markCustom = () => {
  document.getElementById('inp-framePreset').value = 'custom';
};
bindSlider('stack', state.frame, 'stack', ' mm', markCustom);
bindSlider('reach', state.frame, 'reach', ' mm', markCustom);
bindSlider('headTubeAngle', state.frame, 'headTubeAngle', '°', markCustom);
bindSlider('headTubeLength', state.frame, 'headTubeLength', ' mm', markCustom);
bindSlider('seatTubeAngle', state.frame, 'seatTubeAngle', '°', markCustom);
bindSlider('bbDrop', state.frame, 'bbDrop', ' mm', markCustom);
bindSlider('chainstayLength', state.frame, 'chainstayLength', ' mm', markCustom);
bindSlider('forkOffset', state.frame, 'forkOffset', ' mm', markCustom);

// ポジション・パーツ
bindSlider('saddleHeight', state.setup, 'saddleHeight', ' mm');
bindSlider('saddleSetback', state.setup, 'saddleSetback', ' mm');
bindSlider('spacerHeight', state.setup, 'spacerHeight', ' mm');
bindSlider('stemLength', state.setup, 'stemLength', ' mm');
bindSlider('stemAngle', state.setup, 'stemAngle', '°');
bindSlider('handleWidth', state.setup, 'handleWidth', ' mm');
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
  }

  controls.update();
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

syncAllSlidersFromState();
rebuildScene();
animate();
