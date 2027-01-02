// 自分以外の1人ぶんの自転車と体。部品を色ごとまとめて、描画回数を減らす
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loftGeometry, limbGeometry, placeLimb, annulusGeometry } from './meshes.js';
import { frameTubes, frameDrums, stemRings, octagonRing } from './shapes.js';
import { createFork } from './fork.js';
import { createWheel, sidewallMat } from './wheel.js';
import { createCockpit, tapeMat } from './cockpit.js';
import { createAeroBar } from './aero-bar.js';
import { createHand } from './hands.js';
import { createShoe } from './shoe.js';
import { createHelmet, shellMat } from './helmet.js';
import { HAIR_COLOR, SHORTS_ROWS, SLEEVE_ROWS, createHairGeometry, girthOf, torsoOutline, torsoProfile } from './body.js';
import { DEFAULT_FRAME, DEFAULT_SETUP, DEFAULT_RIDER, deriveFromHeight } from './defaults.js';
import { isFlatBar, computeBikeGeometry, computeRiderLandmarks, solveTorsoAngle, computePedalingFrame, solve2LinkIK3D, computeAeroBar, headPose } from './kinematics.js';
import { DANCE_STYLES, danceMotion, mixPoses, mixStyles, rollAbout, standingPoses } from './dance.js';

const vec = (p) => new THREE.Vector3(p.x, p.y, p.z);
const defaultMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, flatShading: true });
const SKIN = '#cdb5a2';
const CARBON = '#2b2d30';

/** color は1色か、頂点の位置から色を返す関数 */
function tint(geometry, color) {
  const geo = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  geo.deleteAttribute('uv');
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const { position } = geo.attributes;
  const colorAt = typeof color === 'function' ? color : null;
  const single = colorAt ? null : new THREE.Color(color);
  const data = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const { r, g, b } = single ?? colorAt(position.getX(i), position.getY(i));
    data.set([r, g, b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(data, 3));
  return geo;
}

/** グループの中のメッシュを、今の位置と材質の色のまま1つにまとめる */
function flatten(object, color) {
  object.updateMatrixWorld(true);
  const parts = [];
  object.traverse((o) => {
    if (o.isMesh) parts.push(tint(o.geometry, color ?? o.material.color).applyMatrix4(o.matrixWorld));
  });
  return parts;
}

const block = (w, h, d, x, y, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

const LIMBS = {
  shorts: limbGeometry(SHORTS_ROWS),
  lowerThigh: limbGeometry([[0.68, 55, 52], [0.9, 49, 47], [1, 45, 45]]),
  shin: limbGeometry([[-0.08, 30, 30], [0, 46, 45], [0.26, 50, 46, 9], [0.6, 36, 34, 5], [1, 27, 25]]),
  sock: limbGeometry([[0.72, 36, 34, 4], [1.06, 30, 29]]),
  sleeve: limbGeometry(SLEEVE_ROWS),
  upperArm: limbGeometry([[0.56, 33, 31], [1.04, 28, 27]]),
  forearm: limbGeometry([[-0.06, 20, 20], [0, 29, 28], [0.28, 32, 30], [1, 20, 19]]),
  neck: limbGeometry([[0, 50, 52], [0.5, 44, 44], [1, 42, 42]]),
};

const DROPS_ELBOW_DEG = 60; // 下ハンのアタックでの肘の曲がり。ブラケットと同じだけ曲げると伏せすぎる
const REACH_BACK = 35;      // 持ち替える間、手をハンドルの手前へよける (mm)
const TUCK_DEG = 17; // 座ったまま上体を下げる角度。見た目で決めた値

function torsoGeometry(hip, shoulder, torsoAngle, half, body, jersey, shorts) {
  const profile = torsoProfile(half, body);
  const bulge = THREE.MathUtils.lerp(15, 50, 1 - THREE.MathUtils.smoothstep(torsoAngle, 20, 65));
  const axis = shoulder.clone().sub(hip).normalize();
  const back = new THREE.Vector3(-axis.y, axis.x, 0);
  const rings = profile.map(([t, rx, rz, front, flat]) => {
    const p = hip.clone().lerp(shoulder, t).addScaledVector(back, bulge * Math.sin(Math.PI * Math.max(0, Math.min(1, t)) ** 1.2));
    return torsoOutline(rx, rz, front, flat).map(({ f, z }) => ({ x: p.x + axis.y * f, y: p.y - axis.x * f, z }));
  });
  return [tint(loftGeometry([rings.slice(0, 4)]), shorts), tint(loftGeometry([rings.slice(3)]), jersey)];
}

const DEFAULT_COLORS = {
  frameColor: '#c8322d', barTapeColor: '#222630', tireColor: '#1d1d1f', helmetColor: '#f1f2f3',
  jerseyColor: '#4d7c7a', shortsColor: '#20262f', sockColor: '#eef0f2', shoeColor: '#eef0f2',
};

/** 塗り分けに合わせて、位置から色を返す。境目は app.js の塗装と同じ（4象限） */
function framePaint({ frameColor, frameColor2, frameColor3, frameColor4, frameColorMode }, frame) {
  const splitX = frame.reach * 0.35;
  const splitY = frame.stack * 0.52;
  if (frameColor3 && frameColor4) {
    const [c1, c2, c3, c4] = [frameColor, frameColor2 || frameColor, frameColor3, frameColor4].map((c) => new THREE.Color(c));
    return (x, y) => (y >= splitY ? (x >= splitX ? c2 : c1) : (x >= splitX ? c4 : c3));
  }
  if (!frameColor2 || !['vertical', 'horizontal'].includes(frameColorMode)) return frameColor;
  const [main, second] = [new THREE.Color(frameColor), new THREE.Color(frameColor2)];
  return frameColorMode === 'vertical'
    ? (x, y) => (y < splitY ? second : main)
    : (x) => (x < splitX ? second : main);
}

/**
 * frame / setup / rider: ガレージに保存した寸法。省くと標準の体格と自転車
 * colors: 保存した色 (frameColor, jerseyColor など)。省いた色は標準
 * attacksInDrops: アタックの間だけ下ハンドルに持ち替える。TTバーの相手には効かない
 */
export function createRacer({ frame: savedFrame, setup: savedSetup, rider: savedRider, colors: savedColors, attacksInDrops = false, material = defaultMaterial }) {
  const merged = (parts) => new THREE.Mesh(mergeGeometries(parts), material);
  const colors = { ...DEFAULT_COLORS, ...savedColors };
  const { jerseyColor: jersey, shortsColor: shorts } = colors;
  const sleeve = colors.sleeveColor || jersey;
  const fitted = deriveFromHeight(savedRider?.height ?? 1780, DEFAULT_SETUP.crankLength, savedRider?.body);
  const frame = { ...DEFAULT_FRAME, ...savedFrame };
  const setup = { ...DEFAULT_SETUP, ...fitted.setup, ...savedSetup };
  const rider = { ...DEFAULT_RIDER, ...fitted.rider, ...savedRider };
  const paint = framePaint(colors, frame);
  // 部品の材質は自分の自転車と共用なので、色を写し取ったら元に戻す
  const sharedColors = [tapeMat, sidewallMat, shellMat].map(({ color }) => [color, color.clone()]);
  sidewallMat.color.set(colors.tireColor);
  const bike = computeBikeGeometry(frame, setup);
  // TTバーの相手は、保存したときの手の位置によらず、伏せて走る
  const isAero = setup.aeroBar > 0;
  const wasAero = setup.gripMode === 'aero';
  if (isAero) setup.gripMode = 'aero';
  if (!savedRider?.torsoAngle || (isAero && !wasAero)) rider.torsoAngle = solveTorsoAngle(bike, setup, rider);
  const marks = computeRiderLandmarks(bike, setup, rider);
  const groundY = bike.RearHub.y - setup.wheelOuterRadius;
  // 下ハンドルを握ったときの手の位置。ふだんの上体では届かないことがあるので、下ハンドルに合う角度で求める
  let dropMarks = null;
  if (attacksInDrops && !isAero && !isFlatBar(setup) && marks.gripUsed !== 'drops') {
    const inDrops = { ...setup, gripMode: 'drops' };
    dropMarks = computeRiderLandmarks(bike, inDrops, { ...rider, torsoAngle: solveTorsoAngle(bike, inDrops, rider) });
  }

  const group = new THREE.Group();  // 地面に接する点が原点。単位は m
  group.scale.setScalar(0.001);
  const leaning = new THREE.Group();
  group.add(leaning);
  const body = new THREE.Group();   // BB が原点 (mm)
  body.position.y = -groundY;
  leaning.add(body);

  // --- 自転車と手（動かない部分） ---
  const saddle = vec(bike.Saddle);
  const post = new THREE.Mesh(limbGeometry([[0, 15, 13], [1, 15, 13]]));
  placeLimb(post, vec(bike.ST_top), vec(bike.seatpostTop));
  const tubes = frameTubes(bike, { ...frame, seatstayJoinPct: setup.seatstayJoinPct ?? 85 }, setup);
  const handMat = new THREE.MeshStandardMaterial({ color: SKIN });
  const barAngle = THREE.MathUtils.degToRad((setup.handleAngle || 0) + 6);
  const handsAt = ({ gripR, gripL, gripWeights, handYaw }) => {
    const hands = new THREE.Group();
    hands.add(...[[gripR, 1], [gripL, -1]].map(([grip, side]) => createHand(vec(grip), side, handMat, gripWeights, barAngle, handYaw)));
    return flatten(hands);
  };
  body.add(merged([
    tint(loftGeometry([...tubes.map((t) => t.sections.map(octagonRing)), ...frameDrums(bike)]), paint),
    ...flatten(createFork(bike, handMat, setup), paint),
    ...flatten(post, CARBON),
    tint(block(150, 14, 120, saddle.x - 60, saddle.y - 10), '#232426'),
    tint(block(140, 14, 44, saddle.x + 70, saddle.y - 10), '#232426'),
    tint(loftGeometry([stemRings(bike)]), CARBON),
    ...flatten(createCockpit(vec(bike.StemTip), vec(bike.Hood), setup, colors.barTapeColor)),
    ...(isAero ? flatten(createAeroBar(vec(bike.StemTip), computeAeroBar(bike, rider))) : []),
    ...(dropMarks ? [] : handsAt(marks)),
  ]));
  // 持ち替える人だけ、手を自転車から分ける。[ふだんの手, 下ハンドルの手]
  const looseHands = dropMarks ? [marks, dropMarks].map((each) => merged(handsAt(each))) : [];
  if (dropMarks) body.add(...looseHands);
  const toDrops = dropMarks ? vec(dropMarks.gripR).sub(vec(marks.gripR)) : null;
  const wheels = [bike.RearHub, bike.FrontHub].map((hub, i) => {
    const wheel = merged(flatten(createWheel(setup, i === 0)));
    wheel.position.copy(vec(hub));
    body.add(wheel);
    return wheel;
  });
  const L = setup.crankLength;
  const armZ = marks.pedalOffsetZ - 55;
  const crank = merged([
    tint(annulusGeometry(78, 105, 4, 4, 24).translate(0, 0, 45), '#55595f'),
    tint(block(150, 14, 5, 0, 0, 45), CARBON), tint(block(14, 150, 5, 0, 0, 45), CARBON),
    tint(block(L + 24, 26, 14, L / 2, 0, armZ), CARBON), tint(block(L + 24, 26, 14, -L / 2, 0, -armZ), CARBON),
    tint(block(24, 24, armZ * 2, 0, 0), CARBON),
    tint(block(50, 12, 60, L, 0, armZ + 40), CARBON), tint(block(50, 12, 60, -L, 0, -armZ - 40), CARBON),
  ]);
  body.add(crank);

  // --- 体 ---
  const hip = vec(marks.HipCenter);
  const shoulder = vec(marks.ShoulderCenter);
  const torso = merged(torsoGeometry(hip, shoulder, rider.torsoAngle, rider.shoulderWidth / 2, rider.body, jersey, shorts));
  torso.matrixAutoUpdate = false;
  const head = merged([tint(new THREE.IcosahedronGeometry(82, 0).scale(1.08, 1.05, 0.88), SKIN), ...flatten(createHelmet(colors.helmetColor)),
    ...(rider.body ? [tint(createHairGeometry(), HAIR_COLOR)] : [])]);
  head.scale.setScalar(girthOf('head', rider.body));
  const headAt = headPose(rider.torsoAngle, isAero ? 1 : 0);
  const headOffset = new THREE.Vector3(headAt.x, headAt.y, 0);
  head.rotation.z = -THREE.MathUtils.degToRad(headAt.pitchDeg);
  const neck = merged([tint(LIMBS.neck, SKIN)]);
  body.add(torso, head, neck);

  const thighGeo = [tint(LIMBS.shorts, shorts), tint(LIMBS.lowerThigh, SKIN)];
  const shinGeo = [tint(LIMBS.shin, SKIN), tint(LIMBS.sock, colors.sockColor)];
  const { footLength } = computePedalingFrame(setup, rider, marks, 0);
  const shoeGeo = flatten(createShoe(new THREE.Vector3(), 0, handMat, footLength), colors.shoeColor);
  const legs = [0, 1].map(() => ({ thigh: merged(thighGeo), shin: merged(shinGeo), shoe: merged(shoeGeo) }));
  const arms = [[marks.shoulderR, marks.wristR, marks.gripR, marks.elbowBendR, dropMarks?.wristR], [marks.shoulderL, marks.wristL, marks.gripL, marks.elbowBendL, dropMarks?.wristL]].map(([from, wrist, grip, bend, dropWrist]) => ({
    dropWrist: dropWrist ? vec(dropWrist) : null,
    from: vec(from), wrist: vec(wrist), hold: vec(isAero ? grip : wrist), bend, // TTバーでは、肘をパッドからずらさない
    upper: merged([tint(LIMBS.sleeve, sleeve), tint(LIMBS.upperArm, SKIN)]), fore: merged([tint(LIMBS.forearm, SKIN)]),
  }));
  legs.forEach((leg) => body.add(leg.thigh, leg.shin, leg.shoe));
  arms.forEach((arm) => body.add(arm.upper, arm.fore));

  sharedColors.forEach(([color, original]) => color.copy(original));

  neck.userData.girth = girthOf('neck', rider.body);
  legs.forEach(({ thigh, shin }) => {
    thigh.userData.girth = girthOf('thigh', rider.body);
    shin.userData.girth = girthOf('shin', rider.body);
  });
  arms.forEach(({ upper, fore }) => { upper.userData.girth = fore.userData.girth = girthOf('arm', rider.body); });

  const poses = [DANCE_STYLES.standing, DANCE_STYLES.attack].map((style) => standingPoses(setup, rider, marks, groundY, style));
  const dropsStyle = { ...DANCE_STYLES.attack, elbowFlexDeg: DROPS_ELBOW_DEG };
  const dropsPose = dropMarks ? standingPoses(setup, rider, dropMarks, groundY, dropsStyle) : null;
  let inDrops = 0; // 下ハンドルに持ち替えた割合
  let low = 0; // 立った姿勢のうち、アタックの伏せた形に近い割合
  let crankDeg = Math.random() * 360;
  let up = 0;
  const matrix = new THREE.Matrix4();

  /** 1こま進める。rpm: 足の速さ / speed: m/s / stance: seated / standing / attack / tuck: 上体を下げる割合 / slope: 坂の角度 (ラジアン) */
  function update(dt, { rpm, speed, stance: wanted, tuck: wantedTuck = 0, slope = 0 }) {
    const stance = isAero ? 'seated' : wanted;
    const tuck = isAero ? 0 : wantedTuck;
    crankDeg = (crankDeg + rpm * 6 * dt) % 360;
    up += ((stance === 'seated' ? 0 : 1) - up) * Math.min(1, dt * 6);
    if (stance !== 'seated') low += ((stance === 'attack' ? 1 : 0) - low) * Math.min(1, dt * 6);
    if (dropMarks) inDrops += ((stance === 'attack' ? 1 : 0) - inDrops) * Math.min(1, dt * 6);
    const attackPose = dropsPose ? mixPoses(poses[1](slope), dropsPose(slope), inDrops) : poses[1](slope);
    const standing = mixPoses(poses[0](slope), attackPose, low);
    const style = mixStyles(DANCE_STYLES.standing, DANCE_STYLES.attack, low);
    wheels.forEach((w) => { w.rotation.z -= (speed * dt) / (setup.wheelOuterRadius / 1000); });
    crank.rotation.z = -THREE.MathUtils.degToRad(crankDeg);

    const motion = danceMotion(crank.rotation.z, style);
    const roll = motion.bodyRoll * up;
    leaning.rotation.x = motion.lean * up;
    const newHip = new THREE.Vector3(
      THREE.MathUtils.lerp(hip.x, standing.hip.x, up), THREE.MathUtils.lerp(hip.y, standing.hip.y, up) + motion.bob * up, 0);
    const straighten = THREE.MathUtils.degToRad((standing.torsoAngle - rider.torsoAngle) * up - TUCK_DEG * tuck * (1 - up));
    torso.matrix.makeTranslation(-hip.x, -hip.y, 0)
      .premultiply(matrix.makeRotationZ(straighten))
      .premultiply(matrix.makeTranslation(newHip.x, newHip.y, 0))
      .premultiply(matrix.makeTranslation(0, -groundY, 0))
      .premultiply(matrix.makeRotationX(roll))
      .premultiply(matrix.makeTranslation(0, groundY, 0));
    torso.matrixWorldNeedsUpdate = true;
    const neckBase = shoulder.clone().applyMatrix4(torso.matrix);
    head.position.copy(neckBase).add(headOffset);
    head.rotation.x = roll;
    placeLimb(neck, neckBase, head.position);

    const moved = (p) => rollAbout({ x: p.x - hip.x + newHip.x, y: p.y - hip.y + newHip.y, z: p.z }, roll, groundY);
    const pose = computePedalingFrame(setup, rider, { ...marks, hipR: moved(marks.hipR), hipL: moved(marks.hipL) }, crankDeg);
    [[moved(marks.hipR), pose.kneeIK_R.C, pose.ankleR, pose.shoeOriginR, pose.footPitchR],
      [moved(marks.hipL), pose.kneeIK_L.C, pose.ankleL, pose.shoeOriginL, pose.footPitchL]].forEach(([h, k, a, shoe, pitch], i) => {
      const [hipAt, knee, ankle] = [vec(h), vec(k), vec(a)];
      placeLimb(legs[i].thigh, hipAt, knee);
      placeLimb(legs[i].shin, knee, ankle);
      legs[i].shoe.position.copy(vec(shoe));
      legs[i].shoe.rotation.z = -pitch;
    });
    const back = -REACH_BACK * 4 * inDrops * (1 - inDrops);
    looseHands.forEach((hand, i) => {
      hand.visible = (inDrops > 0.5) === (i === 1);
      hand.position.copy(toDrops).multiplyScalar(inDrops - i);
      hand.position.x += back;
    });
    arms.forEach(({ from, wrist: restWrist, hold: restHold, dropWrist, bend: rest, upper, fore }) => {
      const wrist = dropWrist ? restWrist.clone().lerp(dropWrist, inDrops) : restWrist;
      if (dropWrist) wrist.x += back;
      const hold = dropWrist ? wrist : restHold;
      const start = from.clone().applyMatrix4(torso.matrix);
      const bend = { ...rest, z: rest.z + Math.sign(from.z) * style.elbowOut * up };
      const elbow = vec(solve2LinkIK3D(start, hold, rider.upperArmLength, rider.forearmLength, bend).C);
      placeLimb(upper, start, elbow);
      placeLimb(fore, elbow, wrist);
    });
  }
  const dispose = () => group.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
  /** 頭の位置。group の原点から */
  const headPosition = () => head.position.clone().add(body.position);
  return { group, update, dispose, headPosition, wheelSpan: [bike.RearHub.x, bike.FrontHub.x], torsoAngle: rider.torsoAngle };
}
