import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  deg2rad,
  computeBikeGeometry,
  computeRiderLandmarks,
  solveTorsoAngle,
  computePedalingFrame,
  evaluateJointFit,
  findKneeExtremes,
  kneeOverPedal,
  slideSaddle,
  heldTorsoAngle,
  elbowStatus,
  gripsOf,
  computeAeroBar,
  headPose,
  gripWeights,
  solve2LinkIK3D,
} from './kinematics.js';
import { createCockpit, tapeMat } from './cockpit.js';
import { createHand } from './hands.js';
import { createShoe } from './shoe.js';
import { createHelmet, shellMat } from './helmet.js';
import { HAIR_COLOR, createHairGeometry, girthOf, torsoProfile } from './body.js';
import { CADENCE_RANGE, STARTING_CADENCE, degPerSecond, parseCadence } from './cadence.js';
import { DANCE_STYLES, danceMotion, mixPoses, mixStyles, rollAbout, standingPose } from './dance.js';
import { HEAD_FOLLOW, ROLL_SHARE, fadeSway, shoulderSway } from './sway.js';
import { initLanguageSwitcher, getDockText, formatFitWarning, getUnreachableText } from './i18n.js';
import { createFork } from './fork.js';
import { createWheel, sidewallMat } from './wheel.js';
import { frameTubes, frameDrums, logoQuads, stemRings, octagonRing, sectionAxes } from './shapes.js';
import { loftGeometry, mergeParts, limbGeometry, placeLimb, annulusGeometry } from './meshes.js';
import {
  DEFAULT_FRAME,
  DEFAULT_SETUP,
  DEFAULT_RIDER,
  DEFAULT_COLORS,
  pickNeutralBike,
  saddleHeightFor,
  UPPER_ARM_SHARE,
  deriveFromHeight,
} from './defaults.js';
import { encodeShareParams, applyShareParams, LEGACY_RIDER } from './share.js';
import { orderedSizeKeys, nearestSizeKey, neighborSizeKey, stepLean, stepValue, shiftValue, lerpPose, WHEELS, nextWheel, wheelIndex } from './selection.js';
import { PALETTES, describePalette, luminance, randomColors } from './palettes.js';
import { cleanName, findSlot, freeSlot, moveSlot, nextSlot, usedSlots } from './garage.js';
import { BRIEF_GHOST, createGhost } from './ghost.js';
import { findSmallerSize } from './crank-advice.js';
import { createHistory } from './history.js';
import { createMobileDock, formatSigned } from './mobile-dock.js';
import { createJointFan, KNEE_MAX_FAN, KNEE_MIN_FAN, ELBOW_FAN, TORSO_FAN } from './joint-fan.js';
import { createPlumbLine } from './plumb-line.js';
import { coastCadence, coastSpeed, pickRivals, roadSpeed } from './pace.js';
import { createRivals } from './rivals.js';
import { RESTING_BPM, formatDistance, pulseScale, shownPower, stepBpm, stepPower } from './head-unit.js';
import { CLOSE_GAP, dragOf, COAST_S, FOLLOW_GAP, isMilestone, parseWins, rivalSkill } from './duel.js';
import { createConfetti } from './confetti.js';
import { fadeAtEdge, uBehind } from './edge-fade.js';
import { createBuildings } from './buildings.js';
import { createAeroBar } from './aero-bar.js';
import { createWorkshop } from './workshop.js';
import { createGroundShadow } from './shadow.js';

const toVec3 = (p) => new THREE.Vector3(p.x, p.y, p.z);

// ==========================================
// 1. データ構造・初期値・プリセット
// ==========================================
let frameModels = [];
const state = {
  ...DEFAULT_COLORS,
  frameColorMode: 'solid',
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

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, stencil: true });
renderer.setSize(container.clientWidth, container.clientHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
container.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(150, 350, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.update();

// 自転車とライダーの全身が収まる距離から見る。
// 身長195cmまで入る固定の枠に合わせるので、身長を変えると伸び縮みがそのまま見える。
// 「視差効果を減らす」では、カメラの移動や形が変わる途中の動きを省く。
// 漕ぐ動きと、それに伴う体やバイクの揺れは、自分で再生や姿勢を選んだときの動きなので止めない
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const mobileQuery = window.matchMedia('(max-width: 700px)');
const FULL_VIEW = { x: 90, y: 590, halfWidth: 880, halfHeight: 900, depth: 250 };
const GROUND_Y = -270; // 地面のおおよその高さ
const HEAD_TOP_Y = 1480; // 大柄な人の頭のおおよその高さ
const LEG_VIEW = { x: 0, y: 370, halfWidth: 450, halfHeight: 620, depth: 150 }; // 腰からペダルまで
const SADDLE_VIEW = { x: 20, y: 230, halfWidth: 450, halfHeight: 720, depth: 150 }; // 下端の部品選びに足元が隠れない範囲
const ARM_VIEW = { x: 190, y: 870, halfWidth: 500, halfHeight: 560, depth: 200 }; // 腰からハンドルと頭まで
const FRONT_VIEW = { x: 400, y: 800, halfWidth: 380, halfHeight: 640, depth: 450, turnDeg: 80 }; // 幅は真横から見えないので、正面へ回る
// 狭い画面のガレージの全身では、下端のボタンやカードが車輪に重ならないよう、地面を上げる (px)
const PAD_ROOM_PX = 146;
const TOP_ROOM_PX = 60; // 上端のボタン
// 広い画面のガレージでは、三本ローラーが下端の部品選びに隠れないところまで引く
const WORKSHOP_FLOOR_Y = -400; // 床のおおよその高さ
const PARTS_ROOM_PX = 96;
const ROAD_ROOM_PX = 28; // 道では操作盤が枠の外にあるので、影の分だけ
const HEAD_ROOM_PX = 10;
const WIDE_CLOSENESS = 0.5;
const VIEW_MS = 350;
// 勝負の間は、前後に並んだ2台が入るまで引く
const DUEL_VIEW_MS = 900;
const DUEL_HALF_WIDTH = 1950;
const DUEL_HALF_WIDTH_WIDE = 2500; // 広い画面では、右下の計器にも重ねない
const DUEL_GROUND_SHARE = 0.5; // 縦長の画面で、中央から地面までの、画面の高さの半分に対する割合
const DUEL_LINGER_S = 1.5;
let duelLinger = 0;
let roadView = null; // 道での特別な見せ方。'duel' = 2台を真横から / 'cheer' = ちぎった後、斜め前から振り返る
// ちぎった後の見せ方。moveMs かけて前へ回り込み、holdS たったら真横へ戻る。「視差効果を減らす」では、ゆっくり動かす
const CHEER = { moveMs: 1300, holdS: 3.4 };
const CHEER_REDUCED = { moveMs: 2200, holdS: 4.4 };
const CHEER_TURN_DEG = { wide: 58, narrow: 76 }; // 狭い画面では、正面近くまで回らないと、後ろの相手が枠に入らない
const CHEER_VIEW = { x: -250, halfWidth: 1050 };
const CHEER_ROAD = 13000; // 振り返る間、道を後ろへ延ばす長さ (mm)
const cheerStyle = () => (reducedMotion.matches ? CHEER_REDUCED : CHEER);
let cheerLeft = 0;
let duelPan = 0; // 2台の真ん中を映すために、カメラを前後へずらす量 (mm)
let viewMoved = false;
let viewMove = null; // カメラの移動中の { from, to, start }
let focus = 'rider'; // 注目している調整。'road' は道を走っている間。'saddle' 'pedal' 'setback' は膝、'bar' は上体に寄り、扇や線を重ねる
const FOCUS_VIEWS = { saddle: SADDLE_VIEW, setback: SADDLE_VIEW, bar: ARM_VIEW, handleWidth: FRONT_VIEW, pedal: LEG_VIEW };
const activeFocus = () => (focus in FOCUS_VIEWS ? focus : null);
const isKneeFocus = () => ['saddle', 'pedal', 'setback'].includes(activeFocus());

/** いまの画面と注目箇所に合う、カメラの位置と注視点 */
function idealView() {
  // 広い画面は全身のままでも見やすいので、寄せ方を控えめにする
  const closeness = mobileQuery.matches ? 1 : WIDE_CLOSENESS;
  const close = FOCUS_VIEWS[activeFocus()] ?? FULL_VIEW;
  const mix = (key) => THREE.MathUtils.lerp(FULL_VIEW[key], close[key], closeness);
  const tan = Math.tan(deg2rad(camera.fov / 2));
  const inDuel = focus === 'road' && roadView === 'duel';
  const isCheering = focus === 'road' && roadView === 'cheer';
  let distance = Math.max((isCheering ? CHEER_VIEW.halfWidth : !inDuel ? mix('halfWidth') : mobileQuery.matches ? DUEL_HALF_WIDTH : DUEL_HALF_WIDTH_WIDE) / (tan * camera.aspect), mix('halfHeight') / tan) + mix('depth');
  const x = (isCheering ? CHEER_VIEW.x : mix('x')) + (focus === 'road' ? duelPan : 0);
  let y = mix('y');
  if (mobileQuery.matches && !activeFocus() && !document.body.classList.contains('details-open')) {
    const halfHeight = tan * distance;
    const mmPerPx = (2 * halfHeight) / container.clientHeight;
    const groundAtPad = GROUND_Y + halfHeight - (focus === 'road' ? ROAD_ROOM_PX : PAD_ROOM_PX) * mmPerPx;
    const headAtTop = HEAD_TOP_Y - halfHeight + TOP_ROOM_PX * mmPerPx; // 低い画面では、頭が隠れない方を優先する
    y = inDuel ? GROUND_Y + halfHeight * DUEL_GROUND_SHARE : Math.min(y, Math.max(groundAtPad, headAtTop));
  } else if (!mobileQuery.matches && !activeFocus()) {
    const [bottomY, bottomRoom] = focus === 'road' ? [GROUND_Y, ROAD_ROOM_PX] : [WORKSHOP_FLOOR_Y, PARTS_ROOM_PX];
    const height = container.clientHeight;
    const fitMmPerPx = (HEAD_TOP_Y - bottomY) / Math.max(100, height - bottomRoom - HEAD_ROOM_PX);
    distance = Math.max(distance, (fitMmPerPx * height) / 2 / tan);
    const halfHeight = tan * distance;
    y = Math.min(y, bottomY + halfHeight - bottomRoom * (2 * halfHeight) / height);
  }
  const turn = deg2rad(isCheering ? CHEER_TURN_DEG[mobileQuery.matches ? 'narrow' : 'wide'] : close.turnDeg ?? 0);
  return {
    target: new THREE.Vector3(x, y, 0),
    position: new THREE.Vector3(x + distance * Math.sin(turn), y + distance * 0.06, distance * Math.cos(turn)),
  };
}

function resetView() {
  viewMoved = false;
  viewMove = null;
  const { target, position } = idealView();
  controls.target.copy(target);
  camera.position.copy(position);
  controls.update();
  document.body.classList.remove('view-moved');
}

/** 手で変えた向きをやめ、選んでいる項目に合う真横の視点へ滑らかに戻す */
function returnView() {
  viewMoved = false;
  document.body.classList.remove('view-moved');
  glideView();
}

/**
 * 注目箇所へカメラを寄せる。自分で視点を動かした後は、勝手に動かさない。
 * always なら、「視差効果を減らす」がオンでも、一気に切り替えずに動かす
 */
function glideView(duration = VIEW_MS, { always = false } = {}) {
  if (viewMoved) return;
  if (reducedMotion.matches && !always) {
    resetView();
    return;
  }
  viewMove = {
    from: { target: controls.target.clone(), position: camera.position.clone() },
    to: idealView(),
    start: performance.now(),
    duration,
  };
}

/** 枠の高さが変わっても、上端を基準に、同じ大きさで同じ場所に映す */
function keepPicture(oldHeight, newHeight) {
  const offset = camera.position.clone().sub(controls.target);
  const mmPerPx = (2 * Math.tan(deg2rad(camera.fov / 2)) * offset.length()) / oldHeight;
  controls.target.y -= ((newHeight - oldHeight) / 2) * mmPerPx;
  camera.position.copy(controls.target).add(offset.multiplyScalar(newHeight / oldHeight));
}

function updateViewMove(now) {
  if (!viewMove) return;
  const { from, to, start, duration } = viewMove;
  const t = Math.min(1, Math.max(0, (now - start) / duration));
  const eased = THREE.MathUtils.smoothstep(t, 0, 1);
  controls.target.lerpVectors(from.target, to.target, eased);
  // 直線で結ぶと反対側から戻るときに自転車を突き抜けるので、注視点の周りを回す
  const [a, b] = [from, to].map((view) => new THREE.Spherical().setFromVector3(view.position.clone().sub(view.target)));
  camera.position.setFromSphericalCoords(
    THREE.MathUtils.lerp(a.radius, b.radius, eased),
    THREE.MathUtils.lerp(a.phi, b.phi, eased),
    THREE.MathUtils.lerp(a.theta, b.theta, eased),
  ).add(controls.target);
  if (t === 1) viewMove = null;
}

// 触れただけでは向きを変えたとみなさず、これだけ動いてから寄せるのをやめる
const VIEW_MOVED_MM = 40;
let dragStart = null;
controls.addEventListener('start', () => {
  viewMove = null;
  dragStart = camera.position.clone();
});
controls.addEventListener('change', () => {
  if (!dragStart || viewMoved || camera.position.distanceTo(dragStart) < VIEW_MOVED_MM) return;
  viewMoved = true;
  document.body.classList.add('view-moved');
});
controls.addEventListener('end', () => {
  dragStart = null;
  glideView(); // 触れて止まった移動の続き
});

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
const ghost = createGhost();
const workshop = createWorkshop();
scene.add(ghost.group, groundGroup, workshop.group, bikeGroup, riderGroup, crankLegGroup);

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

const hairGeo = createHairGeometry();
hairGeo.userData.shared = true;
const hairMat = new THREE.MeshStandardMaterial({ color: HAIR_COLOR, roughness: 0.9, flatShading: true });

function createLimb(geometry, p1, p2, material, girth) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.userData.girth = girth;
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
function createSpineSections(hip, shoulder, torsoAngle, shoulderHalf, body) {
  const profile = torsoProfile(shoulderHalf, body);
  const lean = 1 - THREE.MathUtils.smoothstep(torsoAngle, 20, 65);
  const bulge = THREE.MathUtils.lerp(15, 50, lean); // 背中のふくらみ (mm)。見た目で決めた値
  const axis = shoulder.clone().sub(hip).normalize();
  const back = new THREE.Vector3(-axis.y, axis.x, 0);
  const points = profile.map(([t]) =>
    hip.clone().lerp(shoulder, t).addScaledVector(back, bulge * Math.sin(Math.PI * Math.min(1, t) ** 1.2)));

  return profile.map(([, rx, rz, front], i) => {
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    return { point: points[i], dir: next.clone().sub(prev).normalize(), rx, rz, front };
  });
}

/** 断面を六角形でつなぐ胴体メッシュ。断面を共有するので、曲げても継ぎ目が開かない */
function createTorsoLoft(sections, material) {
  const rings = sections.map(({ point, dir, rx, rz, front }) => Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2;
    const f = Math.sin(a) * (Math.sin(a) > 0 ? rx + front : rx); // 腹側が正
    return { x: point.x + dir.y * f, y: point.y - dir.x * f, z: point.z + Math.cos(a) * rz };
  }));
  return new THREE.Mesh(loftGeometry([rings]), material);
}

// ペダリング更新用に共有する座標・マテリアル
let pedalingContext = null;
let kneeGuides = []; // 脚が計測位置 crankAngle を通る間だけ白い線を出すもの { fan, crankAngle }
let wheelGroups = [];
let wheelAngle = 0;
const roadDashes = [];
let roadDistance = 0;
const GRID_HALF_SIZE = 5000; // カメラが引いても途切れない広さ。見える範囲は edge-fade.js で決める
// スマホ幅でも常に切れ目が映り、流れる速さが分かる長さ
const ROAD_DASH_LEN = 2000;
const ROAD_DASH_SPACING = 4000;
const ROAD_DASH_COUNT = 7;
const ROAD_BACK = 17000; // 後ろは、斜め前から振り返ったときに見える長さまで

function updateRoadDashes() {
  roadDashes.forEach((dash, i) => {
    // 最初はグリッド前端 (+GRID_HALF_SIZE) のすぐ外で待機し、走り出すと進入してくる
    let startFront = GRID_HALF_SIZE + i * ROAD_DASH_SPACING - roadDistance;
    // 後ろの端から出たものだけを、前の列の先頭へ回す
    const cycle = ROAD_DASH_SPACING * ROAD_DASH_COUNT;
    const gone = -ROAD_BACK - ROAD_DASH_LEN - startFront;
    if (gone > 0) startFront += Math.ceil(gone / cycle) * cycle;
    const xMax = startFront + ROAD_DASH_LEN;
    const xMin = startFront;
    const visMin = Math.max(-ROAD_BACK, xMin);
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

let riderHead = null; // 体力を頭の上に出すため

// 地面は一度だけ作り、高さだけ動かす
const roadGrid = new THREE.GridHelper(GRID_HALF_SIZE * 2, 100, 0x5f7fb0, 0x98a2ae);
roadGrid.material.transparent = true;
fadeAtEdge(roadGrid.material, { fadesBack: true });
roadGrid.position.z = -700; // 奥のレーンの2台目まで地面を届かせる
// 進む向きと直角の線は、走り出すと流れて見えなくなる。止まって見える線が残ると、速さを感じにくい
const crossLines = new THREE.LineSegments(roadGrid.geometry.clone(), roadGrid.material.clone());
fadeAtEdge(crossLines.material, { fadesBack: true });
{
  // GridHelper は、進む向きの線と直角の線を交互に持つ
  const vertices = Array.from({ length: roadGrid.geometry.attributes.position.count }, (_, i) => i);
  roadGrid.geometry.setIndex(vertices.filter((i) => i % 4 < 2));
  crossLines.geometry.setIndex(vertices.filter((i) => i % 4 >= 2));
}
crossLines.position.copy(roadGrid.position);
roadGrid.scale.x = ROAD_BACK / GRID_HALF_SIZE; // 進む向きの線だけなので、伸ばしても間隔は変わらない
const CROSS_LINES_GONE = 3000; // この速さ (mm/s) で消える
const buildings = createBuildings();
function updateScenery() {
  crossLines.material.opacity = (1 - indoor) * Math.max(0, 1 - speedMmPerSec / CROSS_LINES_GONE);
  // 大きな背景が流れるので、「視差効果を減らす」では出さない
  buildings.update({ distance: roadDistance, cameraZ: camera.position.z, amount: reducedMotion.matches ? 0 : 1 - indoor });
}
const dashMat = fadeAtEdge(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true }));
const roadShadow = createGroundShadow();
groundGroup.add(roadGrid, crossLines, roadShadow.mesh, buildings.group);
{
  // 走行演出用の白いセンターライン（破線: グリッド上のみ表示、初期は前端外で待機）
  const dashGeo = new THREE.BoxGeometry(ROAD_DASH_LEN, 2, 150);
  for (let i = 0; i < ROAD_DASH_COUNT; i++) {
    const dash = new THREE.Mesh(dashGeo, dashMat);
    dash.position.y = 1;
    groundGroup.add(dash);
    roadDashes.push(dash);
  }
  updateRoadDashes();
}

// 道では走るだけ、調整はガレージの三本ローラーの上でする
const INDOOR_MS = 350;
let indoor = 1;       // 0 = 外、1 = ガレージの中
let indoorGoal = 1;

function showIndoor(amount) {
  indoor = amount;
  workshop.setAmount(amount);
  groundGroup.visible = amount < 1;
  roadGrid.material.opacity = 1 - amount;
  roadShadow.setOpacity(1 - amount);
  dashMat.opacity = 0.85 * (1 - amount);
  document.getElementById('stage-indoor').style.opacity = amount;
  invalidate();
}
showIndoor(1);

function updateIndoor(elapsedMs) {
  if (indoor === indoorGoal) return;
  const step = reducedMotion.matches ? 1 : elapsedMs / INDOOR_MS;
  showIndoor(indoorGoal > indoor ? Math.min(1, indoor + step) : Math.max(0, indoor - step));
}

// ==========================================
// 4. ジオメトリ計算 & 3Dモデル再構築
// ==========================================
const copyPose = ({ frame, setup, rider }) => ({ frame: { ...frame }, setup: { ...setup }, rider: { ...rider } });
const MORPH_MS = 220;
// ハンドルを替えたとき: 手が動く → 間 → 上体がついてくる
const HAND_MS = 240;
const PAUSE_MS = 260;
const LEAN_MS = 420;
const GRIP_MS = 450; // 手を持ち替えるとき。動く距離が長いので、ハンドルを替えたときよりゆっくり動かす
let shownPose = null;   // いま画面に出ている姿
let morph = null;       // 変形中の { from, to, held, handMs, start }。held は上体だけ元の角度に残した途中の姿
let spinRemaining = 0;  // 止めた後、計測位置まで回す残りの角度
let fitOfState = null;  // state に対する判定
let gripOfState = 'hoods'; // state で実際に握っている位置。「自動」では、届かないときだけ下ハンドルになる
let summary = { drop: 0, torsoAngle: 0, noseSetback: 0, kneeOffset: 0, post: 0 };
let dock = null;

const easeOut = (t) => 1 - (1 - t) ** 3;

/**
 * state を変え、いま見えている姿から新しい姿へなめらかに変形させる。
 * handsFirst なら、上体を残して手だけ先に動かし、その後で上体を合わせる。
 * showsGhost が false なら、直前の姿の影を出さない。
 * always なら、端末の「視差効果を減らす」がオンでも動かす。
 */
function morphTo(change, options) {
  recordHistory();
  animateChange(change, options);
}

function animateChange(change, { handsFirst = false, handMs = HAND_MS, always = false, showsGhost = true, ghostTiming } = {}) {
  const from = shownPose;
  // ハンドルでは、上体が合わせ終わるまで影を残す
  if (!showsGhost) ghost.clear();
  else if (from && !isKneeFocus()) showGhost(handsFirst ? handMs + PAUSE_MS + LEAN_MS : 0, ghostTiming);
  change();
  rebuildScene();
  if (!from || (reducedMotion.matches && !always)) return;
  const to = shownPose;
  morph = { from, to, held: handsFirst ? holdTorso(to, from.rider.torsoAngle) : null, handMs, start: performance.now() };
  rebuildScene(from);
}

// 「元に戻す」。長押しやスライダーのドラッグは、始める前の設定を1回分として残す
const history = createHistory();
let mergeChanges = false;
let previousValues = null; // 「元に戻す」で戻る先の計測値。扇の印と、数字の横の差に使う

/** いまの設定のコピー。メモリーと「元に戻す」に使う */
function takeSnapshot() {
  return {
    ...currentColors(),
    frameModel: frameModelSelect.value,
    frameSize: frameSizeSelect.value,
    ...copyPose(state),
  };
}

/** 漕ぐ動きは設定ではないので、履歴に含めない */
function takeHistorySnapshot() {
  const { rider: { crankAngle, autoRotate, ...rider }, ...snapshot } = takeSnapshot();
  return { ...snapshot, rider, sizeAnchor };
}

function recordHistory() {
  if (mergeChanges || !fitOfState) return;
  history.record(takeHistorySnapshot());
  previousValues = { kneeMax: fitOfState.kneeMaxDeg, kneeMin: fitOfState.kneeMinDeg, elbow: fitOfState.elbowFlexDeg, torso: state.rider.torsoAngle, ...summary };
}

function undo() {
  const saved = history.undo(takeHistorySnapshot());
  previousValues = null;
  torsoChange = 0;
  kneeOffsetChange = 0;
  if (saved) {
    animateChange(() => applySnapshot(saved));
    sizeAnchor = saved.sizeAnchor;
  }
  dock.refresh();
}

/** 変える直前の姿を影に残す。長押しの間は、押し始めた姿を残し続ける */
function showGhost(delay = 0, timing) {
  if (!mergeChanges || !ghost.isVisible) {
    if (morph) rebuildScene(); // 変形の途中なら、途中の形ではなく行き着く先の姿を写す
    ghost.capture([bikeGroup, riderGroup]);
  }
  ghost.restart(performance.now() + delay, timing);
}

function updateMorph(now) {
  if (!morph) return;
  const { from, to, held, handMs, start } = morph;
  const elapsed = Math.max(0, now - start);
  if (!held) {
    const t = Math.min(1, elapsed / MORPH_MS);
    if (t === 1) morph = null;
    rebuildScene(lerpPose(from, to, easeOut(t)));
  } else if (elapsed < handMs + PAUSE_MS) {
    const t = Math.min(1, elapsed / handMs);
    // 持ち替えは、ゆっくり離れてゆっくり握る
    rebuildScene(lerpPose(from, held, handMs === GRIP_MS ? THREE.MathUtils.smoothstep(t, 0, 1) : easeOut(t)));
  } else {
    const t = Math.min(1, (elapsed - handMs - PAUSE_MS) / LEAN_MS);
    if (t === 1) morph = null;
    rebuildScene(lerpPose(held, to, THREE.MathUtils.smoothstep(t, 0, 1)));
  }
}

function holdTorso(pose, heldAngle) {
  const { frame, setup, rider } = pose;
  const torsoAngle = heldTorsoAngle(computeBikeGeometry(frame, setup), setup, rider, heldAngle);
  return { ...pose, rider: { ...rider, torsoAngle } };
}

const PAINT_TARGETS = {
  frameColor: [frameMat.color, forkMat.color],
  frameColor2: [twoTone.uColor2.value],
  logoColor: [MATS.logo.color],
  barTapeColor: [tapeMat.color],
  tireColor: [sidewallMat.color],
  helmetColor: [shellMat.color],
  jerseyColor: [MATS.jersey.color],
  shortsColor: [MATS.shorts.color],
  sockColor: [MATS.sock.color],
  shoeColor: [MATS.shoe.color],
};
const FLASH_MS = 700;
const FLASH_COUNT = 2;
const flashColor = new THREE.Color();
let flash = null; // 選んだ場所を知らせる点滅 { key, startedAt }

/** 塗装とウェアの色を塗る。strength (0〜1) は、点滅している場所をどれだけ光らせるか */
function paint(strength = 0) {
  Object.entries(PAINT_TARGETS).forEach(([key, colors]) => colors.forEach((color) => {
    color.set(state[key]);
    if (color === forkMat.color) color.multiplyScalar(0.85);
    if (!strength || key !== flash?.key) return;
    // 明るい色は暗く、暗い色は明るくして、どの色でも点滅が分かるようにする
    color.lerp(flashColor.set(luminance(state[key]) > 0.4 ? 0x1f2937 : 0xffffff), strength);
  }));
}

function updateFlash(now) {
  if (!flash) return;
  const progress = (now - flash.startedAt) / FLASH_MS;
  if (progress >= 1) flash = null;
  paint(flash ? 0.75 * Math.sin(Math.max(0, progress) * FLASH_COUNT * Math.PI) ** 2 : 0);
  invalidate();
}

/**
 * pose の姿を描く。省略すると state を描き、判定と画面の数値も更新する。
 * 変形の途中では、判定と数値は行き先のものを保つ。
 */
function rebuildScene(pose = state) {
  const isFinal = pose === state;
  if (isFinal) {
    morph = null;
    updateCrankNote();
  }
  disposeGroup(bikeGroup);
  disposeGroup(riderGroup);

  const f = pose.frame;
  const s = pose.setup;
  const r = pose.rider;

  // --- 座標計算 (BB = 0, 0, 0) ---
  const bike = computeBikeGeometry(f, s);
  if (isFinal) syncSliderUI('noseSetback', Math.round(bike.metrics.noseSetback), ' mm');
  const BB = toVec3(bike.BB);
  const ST_top = toVec3(bike.ST_top);
  const dirST = ST_top.clone().sub(BB).normalize();
  const RearHub = toVec3(bike.RearHub);
  const FrontHub = toVec3(bike.FrontHub);
  const Saddle = toVec3(bike.Saddle);
  const StemTip = toVec3(bike.StemTip);
  const Hood = toVec3(bike.Hood);

  groundGroup.position.y = f.bbDrop - s.wheelOuterRadius;
  workshop.place(bike, s.wheelOuterRadius);
  roadShadow.place(bike.RearHub.x, bike.FrontHub.x, 0);

  // --- 塗装 ---
  const isVertical = state.frameColorMode === 'vertical';
  const isTwoTone = isVertical || state.frameColorMode === 'horizontal';
  paint();
  twoTone.uIsVertical.value = isVertical ? 1 : 0;
  twoTone.uSplit.value = !isTwoTone ? SOLID_COLOR_SPLIT : isVertical ? f.stack * 0.52 : f.reach * 0.35;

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
  if (s.aeroBar > 0) bikeGroup.add(createAeroBar(StemTip, computeAeroBar(bike, r), s.aeroBar));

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
  if (isFinal && r.torsoMode === 'auto') {
    r.torsoAngle = solveTorsoAngle(bike, s, r);
    syncSliderUI('torsoAngle', r.torsoAngle, '°');
  }
  const landmarks = computeRiderLandmarks(bike, s, r, pose.grip);
  const HipCenter = toVec3(landmarks.HipCenter);
  const ShoulderCenter = toVec3(landmarks.ShoulderCenter);
  const shoulderR = toVec3(landmarks.shoulderR);
  const shoulderL = toVec3(landmarks.shoulderL);
  const elbowIK_R = { ...landmarks.elbowIK_R, C: toVec3(landmarks.elbowIK_R.C) };
  const elbowIK_L = { ...landmarks.elbowIK_L, C: toVec3(landmarks.elbowIK_L.C) };
  const wristR = toVec3(landmarks.wristR);
  const wristL = toVec3(landmarks.wristL);
  if (isFinal) {
    fitOfState = evaluateJointFit(s, r, landmarks);
    gripOfState = landmarks.gripUsed;
  }
  const fit = fitOfState;
  const armWarning = fit.items.find((i) => i.key === 'elbow').status === 'red';

  const armMat = armWarning ? MATS.warning : MATS.skin;

  // 骨盤（幾何学ブロック）
  const pelvisGeo = new THREE.CylinderGeometry(72, 62, 90, 6);
  pelvisGeo.scale(0.95, 1, 1.45 * girthOf('pelvis', r.body));
  const pelvisMesh = new THREE.Mesh(pelvisGeo, MATS.shorts);
  pelvisMesh.position.copy(HipCenter);

  // 胴体（前傾が深いほど背中が丸まる。見た目だけで、股関節・肩の位置は変えない）
  const spine = createSpineSections(HipCenter, ShoulderCenter, r.torsoAngle, r.shoulderWidth / 2, r.body);
  pelvisMesh.rotation.z = Math.atan2(spine[0].dir.y, spine[0].dir.x) - Math.PI / 2;
  const torso = new THREE.Group();
  torso.matrixAutoUpdate = false; // 揺らすときに、行列を直接入れる
  torso.add(pelvisMesh, createTorsoLoft(spine.slice(0, 2), MATS.shorts), createTorsoLoft(spine.slice(1), MATS.jersey));
  riderGroup.add(torso);

  // 頭部（顔のない単純な多面体）とヘルメット
  const headAt = headPose(r.torsoAngle, landmarks.gripWeights.aero);
  const headGroup = new THREE.Group();
  headGroup.position.copy(ShoulderCenter).add(new THREE.Vector3(headAt.x, headAt.y, 0));
  headGroup.rotation.z = -deg2rad(headAt.pitchDeg);

  const headGeo = new THREE.IcosahedronGeometry(82, 0);
  headGeo.scale(1.08, 1.05, 0.88);
  headGroup.add(new THREE.Mesh(headGeo, MATS.skin));
  headGroup.add(createHelmet(state.helmetColor));
  headGroup.scale.setScalar(girthOf('head', r.body));
  if (r.body > 0) {
    const hair = new THREE.Mesh(hairGeo, hairMat);
    hair.scale.setScalar(r.body); // 切り替えの途中は、少しずつ伸びる
    headGroup.add(hair);
  }
  riderGroup.add(headGroup);
  riderHead = headGroup;
  const neck = createLimb(LIMBS.neck, ShoulderCenter, headGroup.position, MATS.skin, girthOf('neck', r.body));
  riderGroup.add(neck);

  // 腕（肩から上腕の途中までは半袖）
  const armGirth = girthOf('arm', r.body);
  const arms = [
    [shoulderR, elbowIK_R.C, wristR, landmarks.gripR, 1, landmarks.elbowBendR],
    [shoulderL, elbowIK_L.C, wristL, landmarks.gripL, -1, landmarks.elbowBendL],
  ].map(([shoulder, elbow, wrist, grip, side, bend]) => {
    const sleeve = createLimb(LIMBS.sleeve, shoulder, elbow, MATS.jersey, armGirth);
    const upperArm = createLimb(LIMBS.upperArm, shoulder, elbow, armMat, armGirth);
    const elbowJoint = createJoint(LIMBS.elbow, elbow, armMat);
    elbowJoint.scale.setScalar(armGirth);
    const forearm = createLimb(LIMBS.forearm, elbow, wrist, armMat, armGirth);
    riderGroup.add(
      sleeve, upperArm, elbowJoint, forearm,
      createHand(toVec3(grip), side, MATS.skin, landmarks.gripWeights, deg2rad((s.handleAngle || 0) + 6))
    );
    return { sleeve, upperArm, elbowJoint, forearm, shoulder, wrist, grip, bend };
  });
  upperBody = {
    torso, head: headGroup, headRest: headGroup.position.clone(), neck, arms,
    hip: HipCenter, shoulderCenter: ShoulderCenter, rider: r, canSway: !landmarks.armOverreach,
    groundY: groundGroup.position.y, standing: null, // standing は、立ったときに初めて求める
  };

  updateJointFan(landmarks, fit, s, r);
  buildCrankAndLegs(landmarks, fit, s, r);
  updatePedaling();
  // 握っている場所も割合で残す。持ち替えの途中で別の位置を選んでも、そこから続けて動く
  shownPose = { ...copyPose(pose), grip: landmarks.gripWeights };
  if (isFinal) updateHud(bike, fit, Math.round(kneeOverPedal(s, r, landmarks).offset));
}

function currentModel() {
  return frameModels.find((m) => m.id === frameModelSelect.value);
}

/** 計測値と警告の表示を state に合わせる */
function updateHud(bike, fit, kneeOffset) {
  const r = state.rider;
  document.getElementById('inp-torsoAuto').checked = r.torsoMode === 'auto';
  document.getElementById('hud-torso').textContent = `${Math.round(r.torsoAngle)}°`;
  const dropMm = Math.round(bike.Saddle.y - bike.StemTip.y);
  const reachMm = Math.round(bike.metrics.noseToHoodX);

  document.getElementById('hud-drop').textContent = `${dropMm} mm`;
  document.getElementById('hud-reach').textContent = `${reachMm} mm`;

  const setHud = (id, item) => {
    const el = document.getElementById(id);
    el.textContent = `${Math.round(item.valueDeg)}°`;
    el.className = `hud-value status-${item.status}`;
  };
  setHud('hud-knee-max', fit.items.find((i) => i.key === 'kneeMax'));
  setHud('hud-knee-min', fit.items.find((i) => i.key === 'kneeMin'));
  setHud('hud-hip-min', fit.items.find((i) => i.key === 'hipMin'));
  const elbowEl = document.getElementById('hud-elbow');
  elbowEl.textContent = fit.armOverreach ? getUnreachableText() : `${Math.round(fit.elbowFlexDeg)}°`;
  elbowEl.className = `hud-value status-${fit.items.find((i) => i.key === 'elbow').status}`;

  const kneeMin = fit.items.find((i) => i.key === 'kneeMin');
  if (kneeMin.status !== 'green' && kneeMin.cause === 'crank') {
    kneeMin.smallerSize = findSmallerSize(currentModel(), frameSizeSelect.value, state);
  }

  const warnEl = document.getElementById('hud-warning');
  // 扇を出している関節は、扇と操作部の言葉で伝える
  const fanKey = { saddle: 'kneeMax', setback: 'kneeMax', bar: 'elbow', handleWidth: 'elbow', pedal: 'kneeMin' }[activeFocus()];
  // クランクでは、曲がりに問題がなければ、膝の伸びも操作部で伝えている
  const saidInDock = (key) => key === fanKey || (fanKey === 'kneeMin' && key === 'kneeMax' && kneeMin.status === 'green');
  const problems = fit.items.filter((i) => i.status !== 'green' && !saidInDock(i.key));
  if (problems.length > 0) {
    warnEl.innerHTML = problems
      .map((i) => `${i.status === 'red' ? '🔴' : '🟡'} ${formatFitWarning(i)}`)
      .join('<br>');
    warnEl.classList.remove('hidden');
  } else {
    warnEl.classList.add('hidden');
  }

  summary = {
    drop: dropMm,
    torsoAngle: Math.round(r.torsoAngle),
    noseSetback: Math.round(bike.metrics.noseSetback),
    kneeOffset,
    post: Math.max(0, Math.round(bike.metrics.seatpostExposure)),
  };
  dock?.refresh();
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

/** チェーンリングを支える4本の太い腕の1本。中心側が太く、外へ少し絞る */
function spiderArmGeometry(angle, z) {
  const shape = new THREE.Shape(
    [[0, -27], [30, -25], [86, -17], [86, 17], [30, 25], [0, 27]].map(([x, y]) => new THREE.Vector2(x, y))
  );
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 7, bevelEnabled: false });
  return geo.translate(0, 0, z - 3.5).rotateZ(angle);
}

/** 寸法が変わったときだけ、クランクと脚のメッシュを作り直す */
function buildCrankAndLegs(landmarks, fit, s, r) {
  disposeGroup(crankLegGroup);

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
    ...[45, 135, 225, 315].map((deg) => spiderArmGeometry(deg2rad(deg), 45)),
  ]), MATS.carbon));
  const chainring = new THREE.Mesh(annulusGeometry(80, 105, 4, 4, 32), MATS.chainring);
  chainring.position.z = 45;
  crankset.add(chainring);
  crankLegGroup.add(crankset);

  const footLength = computePedalingFrame(s, r, landmarks, state.rider.crankAngle).footLength;
  const legs = [1, -1].map(() => {
    const meshes = {
      shorts: new THREE.Mesh(LIMBS.shorts, MATS.shorts),
      lowerThigh: new THREE.Mesh(LIMBS.lowerThigh, MATS.skin),
      knee: new THREE.Mesh(LIMBS.knee, MATS.skin),
      shin: new THREE.Mesh(LIMBS.shin, MATS.skin),
      sock: new THREE.Mesh(LIMBS.sock, MATS.sock),
      collar: new THREE.Mesh(LIMBS.collar, MATS.sock),
      shoe: createShoe(new THREE.Vector3(), 0, MATS.shoe, footLength),
    };
    [meshes.shorts, meshes.lowerThigh].forEach((mesh) => { mesh.userData.girth = girthOf('thigh', r.body); });
    [meshes.shin, meshes.sock, meshes.collar].forEach((mesh) => { mesh.userData.girth = girthOf('shin', r.body); });
    meshes.knee.scale.setScalar(girthOf('shin', r.body));
    crankLegGroup.add(...Object.values(meshes));
    return meshes;
  });

  pedalingContext = { landmarks, fit, crankset, legs, setup: s, rider: r };
}

/**
 * クランク・ペダル・脚の位置と向きだけを更新（毎フレーム呼び出し用）
 */
function updatePedaling() {
  if (!pedalingContext) return;
  invalidate();

  const { landmarks: seated, fit, crankset, legs, setup, rider } = pedalingContext;
  crankset.rotation.z = -deg2rad(state.rider.crankAngle);
  const toBody = placeUpperBody();
  const landmarks = toBody ? { ...seated, hipR: toBody(seated.hipR), hipL: toBody(seated.hipL) } : seated;
  const pedaling = computePedalingFrame(setup, rider, landmarks, state.rider.crankAngle);

  const legWarning = pedaling.legOverreach || fit.items.some(
    (i) => (i.key === 'kneeMax' || i.key === 'kneeMin' || i.key === 'hipMin') && i.status === 'red'
  );

  // 脚が届かないときは足首と靴がペダルから離れる。
  [
    [pedaling.kneeIK_R.C, pedaling.ankleR, pedaling.shoeOriginR, pedaling.footPitchR],
    [pedaling.kneeIK_L.C, pedaling.ankleL, pedaling.shoeOriginL, pedaling.footPitchL],
  ].forEach(([kneePoint, anklePoint, shoeOrigin, footPitch], i) => {
    const leg = legs[i];
    const hip = toVec3([landmarks.hipR, landmarks.hipL][i]);
    const knee = toVec3(kneePoint);
    const ankle = toVec3(anklePoint);
    placeLimb(leg.shorts, hip, knee);
    placeLimb(leg.lowerThigh, hip, knee);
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
  updateKneeGuide();
}

let upperBody = null;
let swayAmount = 0; // 上半身の揺れの強さ (0〜1)

// 前傾や腕に扇を出す項目。扇と体がずれないように、揺らさない
const STILL_FOCUS = ['bar', 'handleWidth'];

const STANCES = ['seated', 'standing', 'attack'];
let stance = 'seated'; // 漕ぐ姿勢。設定ではないので、ガレージや共有には含めない
let danceAmount = 0;   // 立ち上がり具合 (0〜1)
let attackAmount = 0;  // 立った姿勢のうち、アタックの形に近い割合 (0〜1)
const STAND_UP_MS = 600;

/**
 * 上半身を、クランクの角度に合わせて動かす。手はハンドルに残す。
 * 座っている間は股関節をサドルの上に残し、立っている間は、股関節を移す関数を返す
 */
function placeUpperBody() {
  const leaning = [bikeGroup, riderGroup, crankLegGroup];
  leaning.forEach((group) => { group.rotation.x = 0; group.position.set(0, 0, 0); });
  if (!upperBody.canSway) return null; // 腕が届かない姿勢では、手がハンドルから離れて見えてしまう
  const { torso, head, headRest, neck, arms, hip, shoulderCenter, rider, groundY } = upperBody;
  const pedalAngle = pedalingContext.crankset.rotation.z;
  const { lateral, bob } = shoulderSway(pedalAngle);
  const up = THREE.MathUtils.smoothstep(danceAmount, 0, 1);
  const sway = swayAmount * (1 - up);
  const spine = shoulderCenter.clone().sub(hip);
  const length = spine.length();
  spine.divideScalar(length);
  const side = (lateral * sway) / length;
  const shift = side * (1 - ROLL_SHARE);
  const toHip = new THREE.Matrix4().makeTranslation(-hip.x, -hip.y, -hip.z);
  // 股関節を中心に、肩に近いほど大きく横へずらし、残りは傾ける
  torso.matrix
    .makeTranslation(hip.x, hip.y, hip.z)
    .multiply(new THREE.Matrix4().set(
      1, 0, 0, 0,
      0, 1, 0, 0,
      shift * spine.x, shift * spine.y, 1, 0,
      0, 0, 0, 1))
    .multiply(new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(spine.y, -spine.x, 0), side * ROLL_SHARE))
    .multiply(new THREE.Matrix4().makeRotationZ((bob * sway) / length))
    .multiply(toHip);

  let toBody = null;
  let elbowOut = 0;
  head.rotation.x = 0;
  const neckBase = shoulderCenter.clone().applyMatrix4(torso.matrix);
  head.position.copy(neckBase).sub(shoulderCenter).multiplyScalar(HEAD_FOLLOW).add(headRest);
  if (up > 0) {
    upperBody.standing ??= [DANCE_STYLES.standing, DANCE_STYLES.attack].map((style) =>
      standingPose(pedalingContext.setup, rider, pedalingContext.landmarks, groundY, style));
    const attack = THREE.MathUtils.smoothstep(attackAmount, 0, 1);
    const standing = mixPoses(...upperBody.standing, attack);
    const style = mixStyles(DANCE_STYLES.standing, DANCE_STYLES.attack, attack);
    const motion = danceMotion(pedalAngle, style);
    elbowOut = style.elbowOut * up;
    const roll = motion.bodyRoll * up;
    const newHip = new THREE.Vector3(
      THREE.MathUtils.lerp(hip.x, standing.hip.x, up),
      THREE.MathUtils.lerp(hip.y, standing.hip.y, up) + motion.bob * up, 0);
    const straighten = deg2rad(standing.torsoAngle - rider.torsoAngle) * up;
    // 自転車から見て、地面の線を軸に起き上がらせる
    const rollMatrix = new THREE.Matrix4().makeTranslation(0, groundY, 0)
      .multiply(new THREE.Matrix4().makeRotationX(roll))
      .multiply(new THREE.Matrix4().makeTranslation(0, -groundY, 0));
    const headOffset = head.position.clone().sub(neckBase);
    torso.matrix.premultiply(toHip)
      .premultiply(new THREE.Matrix4().makeRotationZ(straighten))
      .premultiply(new THREE.Matrix4().makeTranslation(newHip.x, newHip.y, newHip.z));
    // 頭は、上体が起きても向きを保つ
    head.position.copy(shoulderCenter).applyMatrix4(torso.matrix).add(headOffset).applyMatrix4(rollMatrix);
    head.rotation.x = roll;
    torso.matrix.premultiply(rollMatrix);
    neckBase.copy(shoulderCenter).applyMatrix4(torso.matrix);
    toBody = (point) => rollAbout(
      { x: point.x - hip.x + newHip.x, y: point.y - hip.y + newHip.y, z: point.z }, roll, groundY);

    const lean = motion.lean * up;
    leaning.forEach((group) => {
      group.rotation.x = lean;
      group.position.set(0, groundY * (1 - Math.cos(lean)), -groundY * Math.sin(lean));
    });
  }
  torso.matrixWorldNeedsUpdate = true;

  placeLimb(neck, neckBase, head.position);
  arms.forEach(({ sleeve, upperArm, elbowJoint, forearm, shoulder, wrist, grip, bend }) => {
    const from = shoulder.clone().applyMatrix4(torso.matrix);
    const bendDir = { ...bend, z: bend.z + Math.sign(shoulder.z) * elbowOut };
    const elbow = toVec3(solve2LinkIK3D(from, grip, rider.upperArmLength, rider.forearmLength, bendDir).C);
    placeLimb(sleeve, from, elbow);
    placeLimb(upperArm, from, elbow);
    elbowJoint.position.copy(elbow);
    placeLimb(forearm, elbow, wrist);
  });
  return toBody;
}

/** 上半身の揺れと立ち上がりを進める。止めるときも、なめらかに元の姿勢へ戻す。体を置き直す必要があれば true */
function updateStance(elapsedMs) {
  const sways = state.rider.autoRotate && !isCoasting() && !STILL_FOCUS.includes(activeFocus());
  // ガレージでは座る。扇は座った姿勢に重ね、寸法も座って見比べるため
  const stands = stance !== 'seated' && gripOfState !== 'aero' && indoorGoal === 0;
  const before = [swayAmount, danceAmount, attackAmount];
  swayAmount = fadeSway(swayAmount, sways, elapsedMs);
  const step = elapsedMs / STAND_UP_MS;
  danceAmount = stands ? Math.min(1, danceAmount + step) : Math.max(0, danceAmount - step);
  // 座っている間に形を決めておき、立ち上がりながら別の形を経由しないようにする
  const attackGoal = stance === 'attack' ? 1 : stance === 'standing' ? 0 : attackAmount;
  attackAmount = danceAmount <= step ? attackGoal
    : attackAmount < attackGoal ? Math.min(attackGoal, attackAmount + step) : Math.max(attackGoal, attackAmount - step);
  return [swayAmount, danceAmount, attackAmount].some((amount, i) => amount !== before[i]);
}

// 白い線は、クランクが計測位置からこの角度まで近づいたら出始め、内側の角度ではっきり出る
const GUIDE_FULL_DEG = 25;
const GUIDE_FADE_DEG = 50;

/** 脚が計測位置を通る間だけ、白い線を出す */
function updateKneeGuide() {
  kneeGuides.forEach(({ fan, crankAngle }) => {
    const turned = Math.abs(((state.rider.crankAngle - crankAngle + 540) % 360) - 180);
    fan.setGuide(1 - THREE.MathUtils.smoothstep(turned, GUIDE_FULL_DEG, GUIDE_FADE_DEG));
  });
}

const jointLabel = document.getElementById('joint-label');
const jointLabelPoint = new THREE.Vector3();
const kneeMaxTarget = { fan: createJointFan(KNEE_MAX_FAN), side: 'max', key: 'kneeMax' };
const KNEE_TARGETS = {
  saddle: kneeMaxTarget,
  setback: kneeMaxTarget, // 前後にずらすと膝の伸びも変わる。縦線と一緒に出す
  pedal: { fan: createJointFan(KNEE_MIN_FAN), side: 'min', key: 'kneeMin' },
};
const elbowFan = createJointFan(ELBOW_FAN);
const torsoFan = createJointFan(TORSO_FAN);
const fanEnds = ['fan-end-low', 'fan-end-high'].map((id) => document.getElementById(id));
const plumbLine = createPlumbLine();
const jointFans = [kneeMaxTarget.fan, KNEE_TARGETS.pedal.fan, elbowFan, torsoFan];
scene.add(plumbLine.group, ...jointFans.map((fan) => fan.group));

/** 注目している関節の扇と数字を、描いた姿に合わせる */
function updateJointFan(landmarks, fit, s, r) {
  const current = activeFocus();
  const target = KNEE_TARGETS[current];
  // 前傾角が自動なら、ハンドルの影響は肘ではなく背中に出る。上体で合わせきれないときは肘を見せる
  const elbowMatters = r.torsoMode === 'manual' || fit.items.find((i) => i.key === 'elbow').status !== 'green';
  // TTバーでは肘の目安が違うので、いつも背中を見せる
  const barFan = elbowMatters && landmarks.gripUsed !== 'aero' ? elbowFan : torsoFan;
  const shown = target?.fan ?? (current === 'bar' ? barFan : null);
  jointFans.forEach((fan) => { fan.group.visible = fan === shown; });
  plumbLine.group.visible = current === 'setback';
  jointLabel.hidden = !shown;
  fanEnds.forEach((el) => { el.hidden = shown !== torsoFan; });
  kneeGuides = [];
  if (!shown) return;

  if (target) {
    const extreme = findKneeExtremes(s, r, landmarks)[target.side];
    // 止めている間は、扇と脚が重なる計測位置に置く
    if (!state.rider.autoRotate && spinRemaining === 0) state.rider.crankAngle = extreme.crankAngle;
    // 扇は膝が一番伸びる（曲がる）位置に置いたままにし、回る脚が1周ごとに重なるようにする
    const { kneeIK_R, ankleR } = computePedalingFrame(s, r, landmarks, extreme.crankAngle);
    shown.update(toVec3(landmarks.hipR), toVec3(kneeIK_R.C), toVec3(ankleR), extreme.kneeDeg);
    showJointAngle(shown, extreme.kneeDeg, previousValues?.[target.key], (deg) => deg);
    jointLabel.dataset.status = fit.items.find((i) => i.key === target.key).status;
    jointLabelPoint.copy(shown.labelPosition());
    kneeGuides.push({ fan: shown, crankAngle: extreme.crankAngle });
    if (current === 'setback') {
      const { crankAngle, knee, pedal } = kneeOverPedal(s, r, landmarks);
      plumbLine.update(knee, pedal);
      kneeGuides.push({ fan: plumbLine, crankAngle });
    }
    return;
  }

  if (shown === torsoFan) {
    const hip = toVec3(landmarks.HipCenter);
    shown.update(hip.clone().add(new THREE.Vector3(1, 0, 0)), hip, toVec3(landmarks.ShoulderCenter), r.torsoAngle);
    // 差は、上体が合わせ終わってから出す。途中の角度と比べると、数字が行ったり来たりして見える
    const isSettled = Math.abs(r.torsoAngle - state.rider.torsoAngle) < 0.05;
    showJointAngle(shown, r.torsoAngle, isSettled ? previousValues?.torso : null, (deg) => deg, 1);
    jointLabel.dataset.status = '';
    jointLabelPoint.copy(shown.labelPosition());
    const text = getDockText();
    [text.racy, text.relaxed].forEach((word, i) => { fanEnds[i].textContent = word; });
    return;
  }

  const { shoulderR, gripR, elbowIK_R, elbowFlexionDeg, armOverreach } = landmarks;
  shown.update(toVec3(shoulderR), toVec3(elbowIK_R.C), toVec3(gripR), elbowIK_R.interiorAngleDeg);
  // 上体が合わせる途中の揺れに惑わされないよう、最後の角度が前と違うときだけ印を出す
  const settled = previousValues && Math.round(previousValues.elbow) === Math.round(fit.elbowFlexDeg);
  showJointAngle(shown, elbowFlexionDeg, settled ? null : previousValues?.elbow, (deg) => 180 - deg);
  jointLabel.dataset.status = elbowStatus(elbowFlexionDeg, armOverreach, landmarks.gripUsed);
  jointLabelPoint.copy(shown.labelPosition());
}

/** 関節の角度と、直前からの差を出す。toFan は、表示する角度を扇の上の角度に直す */
function showJointAngle(fan, deg, previousDeg, toFan, digits = 0) {
  const round = (value) => Number(value.toFixed(digits));
  const change = Number.isFinite(previousDeg) ? round(round(deg) - round(previousDeg)) : 0;
  fan.setMark(change ? toFan(previousDeg) : null);
  jointLabel.textContent = `${deg.toFixed(digits)}°`;
  if (change) {
    const small = document.createElement('small');
    small.textContent = `${formatSigned(change, digits)}°`;
    jointLabel.append(small);
  }
}

/** 関節の角度の数字を、扇の横に置く */
function placeJointLabel() {
  if (jointLabel.hidden) return;
  placeAt(jointLabel, jointLabelPoint);
  if (!fanEnds[0].hidden) torsoFan.endPositions().forEach((point, i) => placeAt(fanEnds[i], point));
}

/** 3Dの点の横に文字を置く。画面の左右で切れないようにする。isCentered なら、点を文字の中央に合わせる */
function placeAt(el, point, isCentered = false) {
  const p = point.clone().project(camera);
  const maxX = container.clientWidth - el.offsetWidth - 6;
  const left = ((p.x + 1) / 2) * container.clientWidth - (isCentered ? el.offsetWidth / 2 : 0);
  const x = Math.max(6, Math.min(maxX, left));
  const y = ((1 - p.y) / 2) * container.clientHeight;
  el.style.transform = `translate(${x}px, ${y}px) translateY(-50%)`;
}

/** 止めたときに、あと何度回すか。膝の扇を出していれば計測位置まで、道ではペダルが水平になるまで */
function turnToRest() {
  if (focus === 'road') return reducedMotion.matches ? 0 : (180 - (state.rider.crankAngle % 180)) % 180;
  const target = KNEE_TARGETS[activeFocus()];
  if (!target || !pedalingContext || reducedMotion.matches) return 0;
  const { setup, rider, landmarks } = pedalingContext;
  const { crankAngle } = findKneeExtremes(setup, rider, landmarks)[target.side];
  return (crankAngle - state.rider.crankAngle + 360) % 360;
}

/** 注目する調整を切り替える。null なら全身に戻る */
function setFocus(next) {
  if (next === focus) return;
  // サドルの高さと前後は同じ扇を使うので、切り替えても印を残す
  if (KNEE_TARGETS[next]?.fan !== KNEE_TARGETS[focus]?.fan || !KNEE_TARGETS[next]) previousValues = null;
  focus = next;
  if (focus !== null) indoorGoal = focus === 'road' ? 0 : 1; // null は狭い画面の詳細設定。場所は変えない
  ghost.clear();
  torsoChange = 0;
  kneeOffsetChange = 0;
  spinRemaining = state.rider.autoRotate ? 0 : turnToRest();
  glideView();
  rebuildScene();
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

const unitOf = (key) => (key.includes('Angle') ? '°' : key.endsWith('Pct') ? '%' : ' mm');

function syncSliderUI(id, value, unit) {
  const inp = document.getElementById(`inp-${id}`);
  const val = document.getElementById(`val-${id}`);
  if (inp) inp.value = value;
  if (val) val.textContent = `${value}${unit}`;
}

// ライダー体型
function applyHeight(h) {
  const derived = deriveFromHeight(h, state.setup.crankLength, state.rider.body);
  Object.assign(state.rider, derived.rider);
  Object.assign(state.setup, derived.setup);
  syncSliderUI('inseam', state.rider.inseam, ' mm');
  syncSliderUI('thighLength', state.rider.thighLength, ' mm');
  syncSliderUI('shinLength', state.rider.shinLength, ' mm');
  syncSliderUI('armLength', state.rider.armLength, ' mm');
  syncSliderUI('upperArmLength', state.rider.upperArmLength, ' mm');
  syncSliderUI('forearmLength', state.rider.forearmLength, ' mm');
  syncSliderUI('torsoLength', state.rider.torsoLength, ' mm');
  syncSliderUI('shoulderWidth', state.rider.shoulderWidth, ' mm');
  syncSliderUI('saddleHeight', state.setup.saddleHeight, ' mm');
}
bindSlider('height', state.rider, 'height', ' mm', applyHeight);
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
bindSlider('shoulderWidth', state.rider, 'shoulderWidth', ' mm');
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

const PLAYING_STORAGE_KEY = 'bikeFitAutoRotate_v1';

/** 漕ぐ・止める。ボタン、チェックボックス、スペースキーのどれからも、ここを通す */
// 漕ぐ・止まると同じく設定ではないので、ガレージや共有には含めず、端末にだけ残す
const CADENCE_STORAGE_KEY = 'bikeFitCadence_v1';
let cadence = parseCadence(null);
try { cadence = parseCadence(localStorage.getItem(CADENCE_STORAGE_KEY)); } catch { }

function setCadence(next) {
  const wasStopped = cadence === 0;
  cadence = next;
  try { localStorage.setItem(CADENCE_STORAGE_KEY, String(next)); } catch { }
  if (next === 0) {
    if (state.rider.autoRotate) setPlaying(false);
  } else if (wasStopped || !state.rider.autoRotate) {
    setPlaying(true);
  }
  dock.refresh();
}

function setPlaying(playing) {
  if (playing && cadence === 0) {
    cadence = STARTING_CADENCE; // 0 のままでは、漕ぎ始めたことが分からない
    try { localStorage.setItem(CADENCE_STORAGE_KEY, String(cadence)); } catch { }
  }
  state.rider.autoRotate = playing;
  document.getElementById('inp-autoRotate').checked = playing;
  try { localStorage.setItem(PLAYING_STORAGE_KEY, String(playing)); } catch { }
  spinRemaining = playing ? 0 : turnToRest();
  if (!playing && focus === 'road') stance = 'seated'; // 足を止めたら、座って惰性で進む
  dock.refresh();
}

const isPedaling = () => state.rider.autoRotate && cadence > 0;
const togglePedaling = () => setPlaying(!isPedaling());

document.getElementById('inp-autoRotate').addEventListener('change', (e) => setPlaying(e.target.checked));

// 指やマウスで押したボタンにはフォーカスを残さない。残ると、次のスペースキーがそのボタンに取られる
window.addEventListener('click', (e) => {
  if (e.detail > 0 && document.activeElement?.tagName === 'BUTTON') document.activeElement.blur();
});

window.addEventListener('keydown', (e) => {
  if (e.code !== 'Space') return;
  const tag = document.activeElement?.tagName;
  if (['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(tag)) return;
  e.preventDefault();
  togglePedaling();
});

// フレーム（frames.json からモデル・サイズを読み込み）
const frameModelSelect = document.getElementById('inp-frameModel');
const frameSizeSelect = document.getElementById('inp-frameSize');

// クランク長を変えるのは、フレームサイズの選択とクランクのスライダーだけ。身長では変えない。
function setCrankLength(crankLength) {
  state.setup.crankLength = crankLength; // サドル高は動かさない。触っていない数字が変わると混乱する
  syncSliderUI('crankLength', crankLength, ' mm');
}

// 選んだサイズに完成車のクランク長がなく、直前の値を引き継いでいることを知らせる
function updateCrankNote() {
  const model = frameModels.find((m) => m.id === frameModelSelect.value);
  const geom = model?.sizes?.[frameSizeSelect.value];
  document.getElementById('crank-note').hidden = !geom || Number.isFinite(geom.crankLength);
}

// モデルを順に見ていく間、サイズ選びの基準にする寸法。サイズを選び直すまで保つので、
// 何台見ても大きさが少しずつずれていかない
let sizeAnchor = null;

function applyFrameGeometry(model, sizeKey) {
  const geom = model?.sizes?.[sizeKey];
  if (!geom) return;
  sizeAnchor = null;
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
  const sizeKeys = orderedSizeKeys(model);
  sizeKeys.forEach((sizeKey) => {
    const opt = document.createElement('option');
    opt.value = sizeKey;
    opt.textContent = sizeKey;
    frameSizeSelect.appendChild(opt);
  });
  const customOpt = document.createElement('option');
  customOpt.value = 'custom';
  customOpt.textContent = getDockText().custom;
  frameSizeSelect.appendChild(customOpt);

  const defaultSize = sizeKeys[Math.floor(sizeKeys.length / 2)];
  const selectedSize = preferredSize && sizeKeys.includes(preferredSize) ? preferredSize : defaultSize;
  if (selectedSize) {
    frameSizeSelect.value = selectedSize;
    applyFrameGeometry(model, selectedSize);
  }
}

// 共有URLで開いたときは、開くたびに変わらないよう従来の初期値を土台にする
const isSharedUrl = ['m', 'sz', 'c', 'sh'].some((key) => new URLSearchParams(window.location.search).has(key));
const initialBike = isSharedUrl ? { modelId: 'tarmac_sl8', size: '54', colors: {} } : pickNeutralBike();
Object.assign(state, initialBike.colors);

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
      const initial = frameModels.find((m) => m.id === initialBike.modelId) || frameModels[0];
      frameModelSelect.value = initial.id;
      populateFrameSizes(initial.id, initialBike.size);
    }
  } catch (err) {
    console.warn('frames.json の読み込みに失敗しました:', err);
  }
}

/** 直前の大きさに一番近いサイズで、モデルを切り替える */
function selectModel(modelId) {
  const model = frameModels.find((m) => m.id === modelId);
  if (!model) return;
  const anchor = sizeAnchor
    ?? { stack: state.frame.stack, reach: state.frame.reach, crankLength: state.setup.crankLength };
  const sizeKey = nearestSizeKey(model, anchor);
  morphTo(() => {
    frameModelSelect.value = modelId;
    // 標準のクランク長が未掲載なら、途中で見たモデルの値ではなく、見始めたときの値に戻す
    if (!Number.isFinite(model.sizes[sizeKey].crankLength)) setCrankLength(anchor.crankLength);
    populateFrameSizes(modelId, sizeKey);
  }, { ghostTiming: BRIEF_GHOST });
  sizeAnchor = anchor;
}

/** 乗る姿勢には影響しない、見た目だけの寸法を変える */
function setLook(changes) {
  morphTo(() => {
    Object.assign(state.setup, changes);
    Object.entries(changes).forEach(([key, value]) => syncSliderUI(key, value, unitOf(key)));
  });
}

function selectSize(sizeKey) {
  const model = frameModels.find((m) => m.id === frameModelSelect.value);
  if (!model?.sizes[sizeKey]) return;
  morphTo(() => {
    frameSizeSelect.value = sizeKey;
    applyFrameGeometry(model, sizeKey);
  });
}

function setHeight(height) {
  morphTo(() => {
    state.rider.height = height;
    syncSliderUI('height', height, ' mm');
    applyHeight(height);
  });
}

/** 体型を変える。肩幅は、詳細設定で変えた分を残したまま、体型の差だけ動かす */
function setBody(body) {
  const { rider, setup } = state;
  if (body === rider.body) return;
  const shoulderOf = (each) => deriveFromHeight(rider.height, setup.crankLength, each).rider.shoulderWidth;
  morphTo(() => {
    rider.shoulderWidth += shoulderOf(body) - shoulderOf(rider.body);
    rider.body = body;
    syncSliderUI('shoulderWidth', rider.shoulderWidth, ' mm');
  }, { showsGhost: false });
}

function setSaddleHeight(saddleHeight) {
  morphTo(() => {
    state.setup.saddleHeight = saddleHeight;
    syncSliderUI('saddleHeight', saddleHeight, ' mm');
  });
}

/** 利用者がクランク長を選んだとき。モデルを見ていく間も、この値を引き継ぐ */
function chooseCrankLength(crankLength) {
  setCrankLength(crankLength);
  if (sizeAnchor) sizeAnchor.crankLength = crankLength;
}

let kneeOffsetChange = 0; // 直前のサドル前後の調整で、膝がペダル軸に対してどれだけ動いたか
function setNoseSetback(noseSetback) {
  const before = summary.kneeOffset;
  morphTo(() => applyNoseSetback(noseSetback));
  kneeOffsetChange = summary.kneeOffset - before;
  dock.refresh();
}

let torsoChange = 0; // 直前のハンドル調整で、前傾角がどれだけ変わったか

/** ステム長・スペーサー・ハンドル幅を変える。前傾角が自動なら、手が先に動き、上体が後からついてくる */
function setBarPart(key, value) {
  const before = state.rider.torsoAngle;
  morphTo(() => {
    state.setup[key] = value;
    syncSliderUI(key, value, ' mm');
  }, { handsFirst: state.rider.torsoMode === 'auto' });
  torsoChange = state.rider.torsoAngle - before;
  dock.refresh();
}

/**
 * 手の位置を変える。前の角度のままだと手が届かないことがあるので、前傾角は自動に戻し、上体を合わせる。
 * 「自動」は前傾が手動のときに働くので、前傾角には触らない。
 * 自分で選んだ動きなので、「視差効果を減らす」がオンでも動かす。
 */
function setGripMode(gripMode) {
  const before = state.rider.torsoAngle;
  morphTo(() => {
    state.setup.gripMode = gripMode;
    if (gripMode === 'aero') state.setup.aeroBar = 1;
    gripModeSel.value = gripMode;
    if (gripMode !== 'auto') state.rider.torsoMode = 'auto';
  }, { handsFirst: true, handMs: GRIP_MS, always: true, showsGhost: false });
  torsoChange = state.rider.torsoAngle - before;
  dock.refresh();
}

/** TTバーの付け外し。付けたら伏せて見せ、外したらブラケットへ戻す */
function setAeroBar(aeroBar) {
  const before = state.rider.torsoAngle;
  morphTo(() => {
    state.setup.aeroBar = aeroBar;
    state.setup.gripMode = aeroBar ? 'aero' : 'hoods';
    gripModeSel.value = state.setup.gripMode;
    state.rider.torsoMode = 'auto';
  }, { handsFirst: true, handMs: GRIP_MS, always: true });
  torsoChange = state.rider.torsoAngle - before;
  dock.refresh();
}

/** 前傾角と、ハンドルに合わせた（肘に余裕の残る）角度 */
function describeLean() {
  const { frame, setup, rider } = state;
  const isAuto = rider.torsoMode === 'auto';
  return {
    angle: rider.torsoAngle,
    isAuto,
    autoAngle: isAuto ? rider.torsoAngle : solveTorsoAngle(computeBikeGeometry(frame, setup), setup, rider),
  };
}

function setLean({ angle, isAuto }) {
  morphTo(() => {
    state.rider.torsoMode = isAuto ? 'auto' : 'manual';
    state.rider.torsoAngle = angle;
    syncSliderUI('torsoAngle', angle, '°');
  }, { showsGhost: false });
}

frameModelSelect.addEventListener('change', (e) => selectModel(e.target.value));

frameSizeSelect.addEventListener('change', (e) => {
  selectSize(e.target.value);
});

/** 色の入力欄を state に合わせる。2色目は塗り分けのときだけ表示する */
function syncColorUI() {
  Object.keys(DEFAULT_COLORS).forEach((key) => {
    document.getElementById(`inp-${key}`).value = state[key];
    document.getElementById(`val-${key}`).textContent = state[key];
  });
  document.getElementById('inp-frameColorMode').value = state.frameColorMode;
  document.getElementById('row-frameColor2').hidden = state.frameColorMode === 'solid';
}

document.getElementById('inp-frameColorMode').addEventListener('change', (e) => {
  state.frameColorMode = e.target.value;
  syncColorUI();
  rebuildScene();
});
Object.keys(DEFAULT_COLORS).forEach((key) => {
  document.getElementById(`inp-${key}`).addEventListener('input', (e) => {
    state[key] = e.target.value;
    document.getElementById(`val-${key}`).textContent = state[key];
    rebuildScene();
  });
});

const currentColors = () => ({
  frameColorMode: state.frameColorMode,
  ...Object.fromEntries(Object.keys(DEFAULT_COLORS).map((key) => [key, state[key]])),
});

/** 自転車とウェアの色をまとめて変える。形は変わらないので、変形も影も出さない */
function applyColors({ frameColorMode, colors }) {
  recordHistory();
  Object.assign(state, colors, { frameColorMode });
  syncColorUI();
  rebuildScene();
}

const markCustom = () => {
  frameSizeSelect.value = 'custom';
  sizeAnchor = null;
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
// 実車のレールと同じく座面の高さを保つので、サドル高も一緒に変わる。
// フレームを替えたときは、シートポストごと付け替えた位置になる。
function applyNoseSetback(noseSetback, base = state.setup) {
  Object.assign(state.setup, slideSaddle(state.frame, base, noseSetback));
  syncSliderUI('saddleHeight', state.setup.saddleHeight, ' mm');
}
{
  const slider = document.getElementById('inp-noseSetback');
  let base = null; // ドラッグを始めたときの設定。丸めの誤差がたまらないよう、ここから計算する
  slider.addEventListener('input', () => {
    base ??= { ...state.setup };
    applyNoseSetback(parseFloat(slider.value), base);
    rebuildScene();
  });
  slider.addEventListener('change', () => { base = null; });
}
bindSlider('saddleLength', state.setup, 'saddleLength', ' mm');
bindSlider('spacerHeight', state.setup, 'spacerHeight', ' mm');
bindSlider('stemLength', state.setup, 'stemLength', ' mm');
bindSlider('stemAngle', state.setup, 'stemAngle', '°');
bindSlider('handleWidth', state.setup, 'handleWidth', ' mm');
bindSlider('handleReach', state.setup, 'handleReach', ' mm');
bindSlider('handleDrop', state.setup, 'handleDrop', ' mm');
bindSlider('handleAngle', state.setup, 'handleAngle', '°');
const gripModeSel = document.getElementById('inp-gripMode');
gripModeSel.addEventListener('change', (e) => setGripMode(e.target.value));
document.getElementById('inp-crankLength').addEventListener('input', (e) => {
  chooseCrankLength(parseFloat(e.target.value));
  rebuildScene();
});
bindSlider('rimHeight', state.setup, 'rimHeight', ' mm');

// リサイズ対応（画面の大きさは変わらず、3D表示の枠だけが変わることもある）
new ResizeObserver(() => {
  const { clientWidth, clientHeight } = container;
  if (!clientWidth || !clientHeight) return;
  const oldHeight = renderer.domElement.clientHeight;
  camera.aspect = clientWidth / clientHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(clientWidth, clientHeight);
  if (viewMove) {
    // 道とガレージの行き来では、操作部の分だけ枠が変わる。絵を飛ばさず、いまの見え方から寄せ直す
    keepPicture(oldHeight, clientHeight);
    glideView();
  } else if (!viewMoved) resetView();
  renderer.render(scene, camera); // 大きさを変えると絵が消えるので、すぐに描き直す
  invalidate();
}).observe(container);
mobileQuery.addEventListener('change', () => {
  spinRemaining = 0;
  resetView();
  dock.applyLayout();
  rebuildScene();
});

// ==========================================
// 8. アニメーションループ
// ==========================================
let lastTime = performance.now();
let speedMmPerSec = 0;

// 愛車とすれ違うのは、道を走っている間だけ
// サイクルコンピューターのパワーと心拍数。見せるだけで、体力には影響しない
const powerValueEl = document.getElementById('road-power-value');
const POWER_REFRESH_S = 0.5; // 数字が読めるよう、間を置いて書き換える
const distanceValueEl = document.getElementById('road-distance-value');
let rideKm = 0; // 開いてから道を走った距離。ガレージのローラーの分は数えない
let watts = 0;
let rideSeconds = 0;
let powerShownAt = -Infinity;
const heartIconEl = document.getElementById('road-heart-icon');
const crankIconEl = document.getElementById('road-crank-icon');
const heartValueEl = document.getElementById('road-heart-value');
let bpm = RESTING_BPM;
let heartBeat = 0;
function updateHeadUnit(dt, me) {
  const { duel } = rivals;
  const effort = { ...me, isSheltered: duel?.place === 'behind' && duel.x >= CLOSE_GAP, drag: dragOf(me) };
  bpm = stepBpm(bpm, dt, effort);
  watts = stepPower(watts, dt, effort);
  rideSeconds += dt;
  if (!isRidingView()) return;
  rideKm += (speedMmPerSec * dt) / 1e6;
  const distance = formatDistance(rideKm);
  if (distanceValueEl.textContent !== distance) distanceValueEl.textContent = distance;
  if (rideSeconds - powerShownAt >= POWER_REFRESH_S) {
    powerShownAt = rideSeconds;
    powerValueEl.textContent = shownPower(watts, rideSeconds);
  }
  crankIconEl.style.transform = `rotate(${Math.round(state.rider.crankAngle)}deg)`; // 実際の足に合わせて回る
  heartBeat += (bpm / 60) * dt;
  const shown = String(Math.round(bpm));
  if (heartValueEl.textContent !== shown) heartValueEl.textContent = shown;
  if (!reducedMotion.matches) heartIconEl.style.transform = `scale(${pulseScale(heartBeat).toFixed(3)})`;
}

const isRidingView = () => focus === 'road' && !document.hidden;
let lastRival = null;
const WINS_STORAGE_KEY = 'bikeFitWins_v1';
let wins = 0; // ちぎった台数。この端末での通算
try { wins = parseWins(localStorage.getItem(WINS_STORAGE_KEY)); } catch { }
const crownEl = document.getElementById('crown');
const stanceButton = document.querySelector('.action-pad [data-act="stance"]');
function showWins() {
  crownEl.hidden = wins === 0;
  crownEl.querySelector('b').textContent = wins;
}
showWins();

// 実物のように、サイクルコンピューターを長押しすると、距離と勝ち数を0に戻す
const HOLD_MS = 700;
const HOLD_SLIP_PX = 10; // 指がこれより動いたら、長押しとみなさない
const headUnitEl = document.querySelector('.head-unit');
let holdTimer = 0;
let holdFrom = null;
const cancelHold = () => clearTimeout(holdTimer);
function resetHeadUnit() {
  if (!window.confirm(getDockText().resetConfirm)) return;
  rideKm = 0;
  wins = 0;
  try { localStorage.removeItem(WINS_STORAGE_KEY); } catch { }
  showWins();
}
headUnitEl.addEventListener('pointerdown', (event) => {
  cancelHold();
  if (!event.isPrimary || event.button !== 0) return;
  holdFrom = event;
  holdTimer = setTimeout(resetHeadUnit, HOLD_MS);
});
headUnitEl.addEventListener('pointermove', ({ clientX, clientY }) => {
  if (holdFrom && Math.hypot(clientX - holdFrom.clientX, clientY - holdFrom.clientY) > HOLD_SLIP_PX) cancelHold();
});
for (const type of ['pointerup', 'pointercancel', 'pointerleave']) headUnitEl.addEventListener(type, cancelHold);
headUnitEl.addEventListener('contextmenu', (event) => event.preventDefault()); // Android の長押しメニューを出さない

const confetti = createConfetti();
scene.add(confetti.mesh);

/** いま乗っているのが、愛車の slot の1台か。姿勢や色を変えていても、同じ1台とみなす */
const isRiding = (slot) => slot === openedSlot
  && memorySlots[slot].frameModel === frameModelSelect.value && memorySlots[slot].frameSize === frameSizeSelect.value;
/** いま乗っている1台の名前。愛車でなければモデル名 */
const ridingName = () => (openedSlot && isRiding(openedSlot) ? savedName(memorySlots[openedSlot]) : savedModelName(takeSnapshot()));

const rivals = createRivals({
  skill: () => rivalSkill(wins),
  onWin({ frameColor }) {
    wins++;
    try { localStorage.setItem(WINS_STORAGE_KEY, String(wins)); } catch { }
    showWins();
    crownEl.classList.remove('won');
    void crownEl.offsetWidth; // 続けて勝っても、毎回動かし直す
    crownEl.classList.add('won');
    confetti.burst({ color: frameColor ?? DEFAULT_COLORS.frameColor, isMilestone: isMilestone(wins), isReduced: reducedMotion.matches });
    cheerLeft = cheerStyle().holdS;
  },
  pick(count) {
    const slots = usedSlots(memorySlots);
    // 開いた1台の姿勢だけを変えて遊んでいる間も、その1台は今の1台とみなす
    const current = findSlot(memorySlots, takeSnapshot()) ?? slots.find(isRiding);
    const chosen = pickRivals(slots, { current, last: lastRival, count });
    lastRival = chosen[0] ?? lastRival;
    return chosen.map((slot) => {
      const saved = memorySlots[slot];
      return { saved: { ...saved, rider: { ...LEGACY_RIDER, ...saved.rider } }, name: savedName(saved) };
    });
  },
});
scene.add(rivals.group);

/** 奥行き z で、画面に映る幅の半分 (mm)。注視点が中央からずれている分も足す */
const laneViewHalf = (z) =>
  (camera.position.distanceTo(controls.target) - z) * Math.tan(deg2rad(camera.fov / 2)) * camera.aspect + Math.abs(controls.target.x);

const rivalNameEls = [...document.querySelectorAll('.rival-name')];
const NAME_GAP_PX = 4;
/** 表示の下端を point に合わせる。行数が増えてもヘルメットに被らない */
function placeAboveHead(el, point) {
  placeAt(el, point, true);
  el.style.transform += ' translateY(-50%)';
}

function placeRivalNames() {
  const labels = rivals.labels();
  rivalNameEls.forEach((el, i) => {
    const label = labels[i];
    el.hidden = !label || label.opacity <= 0;
    if (el.hidden) return;
    el.firstElementChild.textContent = label.name;
    setStamina(el, label.stamina);
    el.classList.toggle('attacking', label.isAttacking);
    el.style.opacity = label.opacity;
    placeAboveHead(el, label.point);
  });
}

/** 重なる表示を上へよける。よけた先で重ならないよう、下のものから順に決める */
function separateHeadLabels() {
  const shown = [meStaminaEl, ...rivalNameEls].filter((el) => !el.hidden);
  shown.forEach((el, i) => shown.slice(0, i).forEach((lower) => liftAbove(el, lower)));
}

/** 2人が重なる間は、el の表示を other の上へよける */
function liftAbove(el, other) {
  const [a, b] = [other, el].map((each) => each.getBoundingClientRect());
  const gap = Math.max(a.left - b.right, b.left - a.right);
  const lift = Math.max(0, b.bottom - a.top + NAME_GAP_PX) * (1 - THREE.MathUtils.smoothstep(gap, 0, 40));
  el.style.transform += ` translateY(${-lift}px)`;
}

const meStaminaEl = document.getElementById('my-stamina');
const HEAD_LABEL_GAP = 190;
/** 自分の頭の上の体力。勝負の間だけ出す */
function placeMyStamina() {
  const { duel } = rivals;
  if (duel && meStaminaEl.hidden) meStaminaEl.firstElementChild.textContent = ridingName(); // 勝負の間は変わらない
  meStaminaEl.hidden = !duel;
  if (!duel || !riderHead) return;
  setStamina(meStaminaEl, duel.stamina.me, isCoasting());
  const point = riderHead.getWorldPosition(new THREE.Vector3());
  point.y += HEAD_LABEL_GAP;
  placeAboveHead(meStaminaEl, point);
}

/** 勝負で体力が尽きたら、しばらく足を止めて惰性で走る。その後は、座って休める回転数から漕ぎ直す */
let coastLeft = 0;
let wasSpent = false;
let pedalShare = 1; // 足を止める・動かし始める途中は、間の値になる
const isCoasting = () => coastLeft > 0;
function updateCoasting(dt) {
  const wasCoasting = isCoasting();
  coastLeft = focus === 'road' && isPedaling() ? Math.max(0, coastLeft - dt) : 0;
  const isSpent = rivals.duel?.isCoasting ?? false;
  const hasJustSpent = isSpent && !wasSpent;
  wasSpent = isSpent;
  if (hasJustSpent) {
    coastLeft = COAST_S;
    stance = 'seated';
    setCadence(STARTING_CADENCE);
  }
  if (isCoasting() !== wasCoasting) dock.refresh();
  pedalShare += ((isCoasting() ? 0 : 1) - pedalShare) * Math.min(1, dt * 5);
}

function setStamina(el, value, isSpent = false) {
  const bar = el.querySelector('.stamina');
  bar.hidden = value === null;
  if (value === null) return;
  bar.firstElementChild.style.width = `${value * 100}%`;
  bar.dataset.level = isSpent || value < 0.2 ? 'low' : value < 0.5 ? 'mid' : 'high';
  bar.classList.toggle('spent', isSpent);
}

/** 勝負の間はカメラを引き、2台の真ん中をゆっくり追う。自分で向きを変えた後は動かさない */
function updateDuelView(dt) {
  const { duel } = rivals;
  // 負けた直後は、離れていく姿が見えるよう、少しだけ引いたまま残す
  duelLinger = duel ? DUEL_LINGER_S : Math.max(0, duelLinger - dt);
  cheerLeft = duel || focus !== 'road' ? 0 : Math.max(0, cheerLeft - dt);
  const nextView = duel ? 'duel' : cheerLeft > 0 ? 'cheer' : duelLinger > 0 && focus === 'road' && roadView === 'duel' ? 'duel' : null;
  if (roadView !== nextView) {
    // 始まったら、斜めから見ていても真横へ戻す。前後の並びを見て駆け引きするため
    if (duel && !dragStart) {
      viewMoved = false;
      document.body.classList.remove('view-moved');
    }
    const isCheer = [roadView, nextView].includes('cheer');
    roadView = nextView;
    if (focus === 'road') glideView(isCheer ? cheerStyle().moveMs : DUEL_VIEW_MS, { always: true });
  }
  const behind = uBehind.value + ((roadView === 'cheer' ? CHEER_ROAD : 0) - uBehind.value) * Math.min(1, dt * 3);
  if (Math.abs(behind - uBehind.value) > 1) invalidate();
  uBehind.value = behind < 1 ? 0 : behind;
  // 「視差効果を減らす」でも同じように追う。一気に切り替えると、自分の位置が飛んで見える
  const goal = duel ? duel.x / 2 : roadView === 'duel' ? duelPan : 0;
  const next = duelPan + (goal - duelPan) * Math.min(1, dt * 3);
  const delta = next - duelPan;
  duelPan = next;
  if (Math.abs(delta) < 0.01 || viewMoved || focus !== 'road') return;
  [controls.target, camera.position].forEach((point) => { point.x += delta; });
  if (viewMove) [viewMove.from, viewMove.to].forEach(({ target, position }) => { target.x += delta; position.x += delta; });
}

function animate(now = performance.now()) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;

  updateMorph(now);
  if (ghost.update(now)) invalidate();
  updateFlash(now);

  updateViewMove(now);
  updateIndoor(dt * 1000);
  let isMoved = updateStance(dt * 1000);
  if (state.rider.autoRotate || spinRemaining > 0) {
    // 0 にして止めたときも、計測位置までは回し切る
    const step = degPerSecond(state.rider.autoRotate ? cadence : cadence || STARTING_CADENCE) * dt * (state.rider.autoRotate ? pedalShare : 1);
    const turn = state.rider.autoRotate ? step : Math.min(step, spinRemaining);
    spinRemaining = Math.max(0, spinRemaining - turn);
    state.rider.crankAngle = (state.rider.crankAngle + turn) % 360;
    document.getElementById('inp-crankAngle').value = state.rider.crankAngle;
    document.getElementById('val-crankAngle').textContent = `${Math.round(state.rider.crankAngle)}°`;
    updatePedaling();
    isMoved = false;
  }

  // ケイデンスに見合う速さで走る。道で足を止めたら、惰性で進みながらだんだん遅くなる
  const isRolling = focus === 'road' && (isCoasting() || !isPedaling());
  const speedGoal = isPedaling() ? roadSpeed(cadence) * 1000 : 0;
  if (isRolling) speedMmPerSec = coastSpeed(speedMmPerSec / 1000, dt, dragOf({ stance: 'seated', torsoAngle: state.rider.torsoAngle })) * 1000;
  else speedMmPerSec += (speedGoal - speedMmPerSec) * Math.min(1, dt * 3);
  if (speedMmPerSec < 20 && speedGoal === 0) speedMmPerSec = 0;
  if (speedMmPerSec > 0) {
    invalidate();
    // 進行方向+Xのためrotation.zはマイナス
    const wheelOmega = speedMmPerSec / state.setup.wheelOuterRadius;
    wheelAngle = (wheelAngle - wheelOmega * dt) % (Math.PI * 2);
    wheelGroups.forEach((w) => {
      w.rotation.z = wheelAngle;
    });

    workshop.roll(speedMmPerSec * dt);

    // センターラインを前(+X)から後ろ(-X)へ同じ速度で流す（グリッド範囲内にクリップ）
    roadDistance += speedMmPerSec * dt;
    updateRoadDashes();
  }

  if (isMoved) updatePedaling();

  const me = { stance: gripOfState === 'aero' ? 'seated' : stance, cadence: isPedaling() && !isCoasting() ? cadence : 0, speed: speedMmPerSec / 1000, torsoAngle: state.rider.torsoAngle };
  // 足を止めても、すぐには置いていかれない。落ちた速さの分だけ離される
  const pace = isRolling && !isCoasting() ? { ...me, stance: 'seated', cadence: coastCadence(me.speed) } : me;
  const needsDraw = rivals.update(dt, { isOn: isRidingView(), me: pace, groundY: groundGroup.position.y, viewHalfAt: laneViewHalf });
  if (needsDraw) invalidate();
  // まだ1台もちぎっていなければ、仕掛けどきにアタックのボタンを光らせる。言葉では教えない
  stanceButton.classList.toggle('is-calling', wins === 0 && isRidingView() && rivals.isCatchable);
  if (confetti.update(dt, { isOn: isRidingView(), speed: speedMmPerSec, groundY: groundGroup.position.y })) invalidate();
  updateHeadUnit(dt, me);
  updateCoasting(dt);
  updateDuelView(dt);

  controls.update();
  if (!needsRender) return;
  needsRender = false;
  updateScenery();
  updateGizmo();
  renderer.render(scene, camera);
  placeJointLabel();
  placeRivalNames();
  placeMyStamina();
  separateHeadLabels();
}

// 起動時に state から全スライダーUIを同期
function syncAllSlidersFromState() {
  gripModeSel.value = state.setup.gripMode;
  syncColorUI();
  Object.entries(state.frame).forEach(([k, v]) => {
    if (k === 'name') return;
    syncSliderUI(k, v, unitOf(k));
  });
  Object.entries(state.setup).forEach(([k, v]) => {
    syncSliderUI(k, v, unitOf(k));
  });
  Object.entries(state.rider).forEach(([k, v]) => {
    if (k === 'autoRotate') return;
    syncSliderUI(k, v, unitOf(k));
  });
}

// 比較メモリー (M1 / M2 / M3) - localStorage に永続化
const MEMORY_STORAGE_KEY = 'bikeFitMemorySlots_v1';
let memorySlots = {};
try {
  memorySlots = JSON.parse(localStorage.getItem(MEMORY_STORAGE_KEY) || '{}') || {};
  // 後から増えた項目がない保存データは、増える前の見た目として扱う
  Object.values(memorySlots).forEach((saved) => {
    saved.tireColor ??= DEFAULT_COLORS.tireColor;
    if (saved.setup) saved.setup.rearDisc ??= 0;
    if (saved.setup) saved.setup.aeroBar ??= 0;
    if (saved.rider) saved.rider.body ??= 0;
  });
} catch {
  memorySlots = {};
}

/** モデルとサイズ。モデルが見つからなければ、保存したときの名前 */
function savedModelName(saved) {
  const name = frameModels.find((m) => m.id === saved.frameModel)?.name;
  return [name, saved.frameSize === 'custom' ? '' : saved.frameSize].filter(Boolean).join(' ') || saved.label;
}

/** ガレージの1台の名前。付けていなければモデルとサイズ */
const savedName = (saved) => saved.name || savedModelName(saved);

let openedSlot = null; // 最後に出した（保存した）1台。手を加えた後、上書きする先になる
let garageRevision = 0; // 保存の内容が変わるたびに増やし、カードを作り直す合図にする

/** 端末に残せたら true。残せなくても、ページを開いている間は使える */
function storeMemorySlots() {
  garageRevision++;
  try {
    localStorage.setItem(MEMORY_STORAGE_KEY, JSON.stringify(memorySlots));
    return true;
  } catch {
    dock.showStoreError();
    return false;
  }
}

function saveMemorySlot(slot) {
  const name = memorySlots[slot]?.name; // 「通勤用」のような名前は、上書きしても残す
  memorySlots[slot] = {
    ...(name && { name }),
    label: state.frame.name || `M${slot}`,
    ...takeSnapshot(),
    thumb: takeThumbnail(),
  };
  openedSlot = slot;
  const isStored = storeMemorySlots();
  dock.refresh();
  return isStored;
}

function renameMemorySlot(slot, input) {
  const name = cleanName(input);
  if (name) memorySlots[slot].name = name;
  else delete memorySlots[slot].name;
  storeMemorySlots();
  dock.refresh();
}

function removeMemorySlot(slot) {
  delete memorySlots[slot];
  if (openedSlot === slot) openedSlot = null;
  storeMemorySlots();
  dock.refresh();
}

/** 1台を左から index 番目へ移す */
function moveMemorySlot(slot, index) {
  const moved = moveSlot(memorySlots, slot, index);
  memorySlots = moved.slots;
  openedSlot = moved.slotOf[openedSlot] ?? null;
  storeMemorySlots();
  dock.refresh();
}

/** ガレージから1台を出す。画像がない以前の保存データには、変形が終わってから画像を付ける */
/** 新しい1台から始める。乗る人の体型は残し、サイズはいまの大きさに近いものを選ぶ */
function createNewBike() {
  const { rider, setup, frame } = state;
  const bike = pickNeutralBike(Math.random, frameModelSelect.value);
  const model = frameModels.find((m) => m.id === bike.modelId);
  if (!model) return;
  const size = nearestSizeKey(model, { stack: frame.stack, reach: frame.reach, crankLength: setup.crankLength });
  morphTo(() => {
    openedSlot = null;
    Object.assign(state, DEFAULT_COLORS, bike.colors, { frameColorMode: 'solid' });
    Object.assign(setup, DEFAULT_SETUP);
    rider.torsoMode = 'auto';
    frameModelSelect.value = model.id;
    populateFrameSizes(model.id, size);
    setup.saddleHeight = saddleHeightFor(rider.inseam, setup.crankLength);
    syncAllSlidersFromState();
  });
}

function openMemorySlot(slot) {
  morphTo(() => loadMemorySlot(slot));
  if (!memorySlots[slot] || memorySlots[slot].thumb) return;
  setTimeout(() => {
    if (morph || findSlot(memorySlots, takeSnapshot()) !== slot) return;
    memorySlots[slot].thumb = takeThumbnail();
    storeMemorySlots();
    dock.refresh();
  }, MORPH_MS + 200);
}

const THUMB_PX = 144;
const THUMB_HALF_MM = 900;

/** いまの姿を真横から見た小さな画像。視点や画面の大きさに左右されない */
function takeThumbnail() {
  if (morph) rebuildScene();
  const standing = danceAmount;
  danceAmount = 0; // 立ち漕ぎの途中でも、座った姿で残す
  updatePedaling();
  const { width, height } = renderer.domElement;
  const side = Math.min(width, height);
  const scale = THUMB_HALF_MM / side;
  const thumbCamera = new THREE.OrthographicCamera(-width * scale, width * scale, height * scale, -height * scale, 10, 10000);
  thumbCamera.position.set(FULL_VIEW.x, FULL_VIEW.y, 5000);

  const hidden = [groundGroup, workshop.group, ghost.group, rivals.group, confetti.mesh].filter((group) => group.visible);
  hidden.forEach((group) => { group.visible = false; });
  renderer.render(scene, thumbCamera);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = THUMB_PX;
  canvas.getContext('2d').drawImage(
    renderer.domElement, (width - side) / 2, (height - side) / 2, side, side, 0, 0, THUMB_PX, THUMB_PX);
  hidden.forEach((group) => { group.visible = true; });
  danceAmount = standing;
  updatePedaling();
  renderer.render(scene, camera);
  invalidate();
  return canvas.toDataURL('image/png');
}

function loadMemorySlot(slot) {
  const saved = memorySlots[slot];
  if (!saved) return;
  applySnapshot(saved);
  openedSlot = slot;
}

function applySnapshot(saved) {
  // 色の項目がない以前の保存データは、その項目を初期の色で表示する
  Object.entries(DEFAULT_COLORS).forEach(([key, color]) => { state[key] = saved[key] || color; });
  if (saved.frameColorMode) state.frameColorMode = saved.frameColorMode;
  Object.assign(state.frame, saved.frame);
  // 項目を持たない以前の保存データは、保存時の姿勢を維持する
  // 漕ぐ・止まるは設定ではないので、いまの状態を保つ
  const { autoRotate, crankAngle } = state.rider;
  Object.assign(state.rider, LEGACY_RIDER, saved.rider, { autoRotate, crankAngle });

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
  Object.assign(state.setup, { saddleLength: DEFAULT_SETUP.saddleLength, rearDisc: 0, aeroBar: 0 }, saved.setup);
  syncAllSlidersFromState();
  rebuildScene();
}

// 詳細設定のパネルで値を変える直前の設定を残す。各項目の処理より先に受け取る
{
  const panel = document.getElementById('control-panel');
  const notSettings = ['inp-lang', 'inp-autoRotate', 'inp-crankAngle'];
  panel.addEventListener('input', (e) => {
    if (notSettings.includes(e.target.id)) return;
    recordHistory();
    mergeChanges = true;
  }, true);
  panel.addEventListener('change', () => { mergeChanges = false; }, true);
}
window.addEventListener('keydown', (e) => {
  if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'z') return;
  e.preventDefault();
  undo();
});

// 数字キー 1〜9 で、ガレージの左から何台目かを出す
window.addEventListener('keydown', (e) => {
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
  const match = /^Digit([1-9])$/.exec(e.code);
  if (!match) return;
  const slot = usedSlots(memorySlots)[match[1] - 1];
  if (!slot) return;
  e.preventDefault();
  openMemorySlot(slot);
});

// 前回の状態を引き継ぐ。初めてなら、漕いだ状態から始める
{
  let saved = null;
  try { saved = localStorage.getItem(PLAYING_STORAGE_KEY); } catch { }
  state.rider.autoRotate = saved === null ? !reducedMotion.matches : saved === 'true';
  document.getElementById('inp-autoRotate').checked = state.rider.autoRotate;
}

const hudPanelEl = document.getElementById('hud-panel');
const hudToggleBtn = document.getElementById('hud-toggle');
if (hudPanelEl && hudToggleBtn) {
  const toggleHud = () => {
    const collapsed = hudPanelEl.classList.toggle('collapsed');
    hudToggleBtn.textContent = collapsed ? '+' : '−';
  };
  hudToggleBtn.addEventListener('click', toggleHud);
  if (window.innerWidth < 1120) toggleHud(); // 3D表示が狭いときは自転車を隠さないよう、畳んでおく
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
      shareBtn.textContent = getDockText().copied;
      setTimeout(() => { shareBtn.textContent = prev; }, 1600);
    } catch {
      window.prompt(getDockText().copyUrl, shareUrl);
    }
  });
}

// 狭い画面用の操作部。値の変更は、スライダーやプルダウンと同じ関数を通す
const sliderRange = (id, step) => {
  const { min, max } = document.getElementById(`inp-${id}`);
  return { step, min: Number(min), max: Number(max) };
};
const heightRange = sliderRange('height', 10);
const saddleRange = sliderRange('saddleHeight', 5);
const setbackRange = sliderRange('noseSetback', 5);
const crankRange = sliderRange('crankLength', 2.5);
const leanRange = sliderRange('torsoAngle', 1);
const stayRange = sliderRange('seatstayJoinPct', 5);
const barRanges = { stemLength: sliderRange('stemLength', 10), spacerHeight: sliderRange('spacerHeight', 5), handleWidth: sliderRange('handleWidth', 20) };
const stepBarPart = (key) => (direction) => {
  const next = stepValue(state.setup[key], direction, barRanges[key]);
  if (next !== state.setup[key]) setBarPart(key, next);
};
const nextOf = (list, current) => list[(list.indexOf(current) + 1) % list.length];
/** 前傾の範囲。道では警告を出さないので、手がハンドルから離れる手前までしか起こせない */
function leanRangeOf({ angle, autoAngle }) {
  if (focus !== 'road') return leanRange;
  const { frame, setup, rider } = state;
  const reach = Math.floor(heldTorsoAngle(computeBikeGeometry(frame, setup), setup, rider, leanRange.max));
  return { ...leanRange, max: Math.min(leanRange.max, Math.max(reach, autoAngle, angle)) };
}
function leanBy(direction) {
  const lean = describeLean();
  const next = stepLean(lean, direction, leanRangeOf(lean));
  if (next.angle !== lean.angle) setLean(next);
}
function cadenceBy(direction) {
  const next = stepValue(cadence, direction, CADENCE_RANGE);
  if (next !== cadence) setCadence(next);
}
dock = createMobileDock({
  getView() {
    const model = currentModel();
    const lean = describeLean();
    return {
      ...summary,
      previous: previousValues,
      colors: currentColors(),
      palettes: PALETTES,
      palette: describePalette(currentColors()),
      garage: {
        slots: memorySlots,
        current: findSlot(memorySlots, takeSnapshot()),
        opened: openedSlot,
        revision: `${garageRevision}/${frameModels.length}`,
        nameOf: savedName,
        modelNameOf: savedModelName,
      },
      isPedaling: isPedaling(),
      isCoasting: isCoasting(),
      cadence,
      stance,
      cadenceRange: CADENCE_RANGE,
      height: state.rider.height,
      body: state.rider.body,
      heightRange,
      saddleHeight: state.setup.saddleHeight,
      saddleRange,
      setup: state.setup,
      crankRange,
      setbackRange,
      kneeOffsetChange,
      kneeMin: fitOfState.items.find((i) => i.key === 'kneeMin'),
      barRanges,
      shoulderWidth: state.rider.shoulderWidth,
      torso: { angle: state.rider.torsoAngle, change: torsoChange, onFan: !fanEnds[0].hidden },
      lean,
      leanRange: leanRangeOf(lean),
      grip: gripOfState,
      elbowFlex: Math.round(fitOfState.elbowFlexDeg),
      elbowStatus: fitOfState.items.find((i) => i.key === 'elbow').status,
      kneeDeg: Math.round(fitOfState.kneeMaxDeg),
      kneeStatus: fitOfState.items.find((i) => i.key === 'kneeMax').status,
      model,
      modelIndex: frameModels.indexOf(model),
      models: frameModels,
      sizeKey: frameSizeSelect.value,
      seatstayJoinPct: state.setup.seatstayJoinPct,
      stayRange,
      rimHeight: state.setup.rimHeight,
      wheels: WHEELS,
      wheelIndex: wheelIndex(state.setup),
      canWheel: [-1, 1].map((direction) => nextWheel(state.setup, direction) !== null),
      sizeKeys: model ? orderedSizeKeys(model) : [],
    };
  },
  step: {
    garage(direction) {
      const slot = nextSlot(memorySlots, findSlot(memorySlots, takeSnapshot()), direction);
      if (slot) openMemorySlot(slot);
    },
    lean: leanBy,
    height(direction) {
      const next = stepValue(state.rider.height, direction, heightRange);
      if (next !== state.rider.height) setHeight(next);
    },
    model(direction) {
      const index = frameModels.indexOf(currentModel());
      if (index < 0) return;
      selectModel(frameModels[(index + direction + frameModels.length) % frameModels.length].id);
    },
    size(direction) {
      const model = currentModel();
      if (!model) return;
      const next = neighborSizeKey(model, frameSizeSelect.value, direction, state.frame);
      if (next !== frameSizeSelect.value) selectSize(next);
    },
    wheel(direction) {
      const next = nextWheel(state.setup, direction);
      if (next) setLook(next);
    },
    stay(direction) {
      const next = stepValue(state.setup.seatstayJoinPct, direction, stayRange);
      if (next !== state.setup.seatstayJoinPct) setLook({ seatstayJoinPct: next });
    },
    saddleHeight(direction) {
      const next = shiftValue(state.setup.saddleHeight, direction, saddleRange);
      if (next !== state.setup.saddleHeight) setSaddleHeight(next);
    },
    // 自転車は右を向いているので、右の矢印で前へ動かす。前へ動くと後退量は減る
    setback(direction) {
      const next = shiftValue(summary.noseSetback, -direction, setbackRange);
      if (next !== summary.noseSetback) setNoseSetback(next);
    },
    pedal(direction) {
      const next = stepValue(state.setup.crankLength, direction, crankRange);
      if (next !== state.setup.crankLength) morphTo(() => chooseCrankLength(next));
    },
    // 端まで行ったら反対側へ回る。おまかせなど元のセットがない色からは、端のセットに移る
    color(direction) {
      const { index } = describePalette(currentColors());
      const next = index < 0 ? (direction > 0 ? 0 : PALETTES.length - 1) : index + direction;
      applyColors(PALETTES[(next + PALETTES.length) % PALETTES.length]);
    },
    stemLength: stepBarPart('stemLength'),
    spacerHeight: stepBarPart('spacerHeight'),
    handleWidth: stepBarPart('handleWidth'),
    aero(direction) {
      const next = direction > 0 ? 1 : 0;
      if (next !== state.setup.aeroBar) setAeroBar(next);
    },
  },
  selectModel,
  onFocus: setFocus,
  setBody,
  shuffleColors: () => applyColors(randomColors()),
  setColor: (key, color) => applyColors({ frameColorMode: state.frameColorMode, colors: { [key]: color } }),
  garage: {
    /** slot を省略すると、空いている場所に新しく保存する。端末に残せたら true */
    save(slot = freeSlot(memorySlots)) {
      return Boolean(slot) && saveMemorySlot(slot);
    },
    load: openMemorySlot,
    create: createNewBike,
    remove: removeMemorySlot,
    rename: renameMemorySlot,
    move: moveMemorySlot,
  },
  flashPart(key) { flash = { key, startedAt: performance.now() }; },
  actions: {
    leanUp: () => leanBy(1),
    leanDown: () => leanBy(-1),
    leanAuto: () => setLean({ angle: describeLean().autoAngle, isAuto: true }),
    hands() {
      const next = nextOf(gripsOf(state.setup), gripOfState);
      if (next === 'aero') stance = 'seated'; // 肘を乗せたままでは立てない
      setGripMode(next);
    },
    stance() {
      if (gripOfState === 'aero') setGripMode('hoods');
      stance = nextOf(STANCES, stance);
      if (stance !== 'seated' && !isPedaling()) setPlaying(true);
      dock.refresh();
    },
    faster: () => cadenceBy(1),
    slower: () => cadenceBy(-1),
    pedal: togglePedaling,
  },
  onRepeat: (repeating) => { mergeChanges = repeating; },
  returnView,
  isNarrow: () => mobileQuery.matches,
  getShareUrl: buildShareUrl,
});

// 保存した自転車があれば、左端の1台を出し、一覧を開いて始める
const startSlot = isSharedUrl ? null : usedSlots(memorySlots)[0] ?? null;
if (startSlot) applySnapshot(memorySlots[startSlot]); // モデルの一覧を読み込む間に、別の自転車を見せない
// サイズ別の初期値を適用した後で共有URLの手動設定を復元する。
loadFrames().then(() => {
  applyUrlParams();
  if (startSlot) loadMemorySlot(startSlot);
  if (startSlot || isSharedUrl) dock.showGarage();
});

initLanguageSwitcher(() => {
  const customOption = frameSizeSelect.querySelector('option[value="custom"]');
  if (customOption) customOption.textContent = getDockText().custom;
  rebuildScene();
});
// 開いた直後だけ「Language」の文字を添え、使い始めたら地球儀だけにする
for (const id of ['mobile-dock', 'stage-save', 'stage-garage', 'stage-place', 'garage-strip', 'canvas-container']) {
  document.getElementById(id).addEventListener('pointerdown', () => {
    document.getElementById('stage-lang').classList.add('compact');
  }, { once: true });
}
syncAllSlidersFromState();
rebuildScene();
animate();
