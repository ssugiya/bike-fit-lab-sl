// ==========================================
// 純粋幾何学・人体運動学計算モジュール (単位: mm, deg)
// ==========================================

import { flatBarShape } from './flat-bar.js';
export const deg2rad = (deg) => (deg * Math.PI) / 180;
const rad2deg = (rad) => (rad * 180) / Math.PI;

function vecAdd(a, b) {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}
function vecSub(a, b) {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}
function vecScale(v, s) {
  return { x: v.x * s, y: v.y * s, z: v.z * s };
}
function vecDot(a, b) {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}
function vecLen(v) {
  return Math.hypot(v.x, v.y, v.z);
}
function vecNorm(v) {
  const l = vecLen(v);
  return l > 1e-9 ? vecScale(v, 1 / l) : { x: 0, y: 0, z: 0 };
}
function vecCross(a, b) {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}
function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

/**
 * 2ベクトル間の角度 (deg)
 */
function angleBetweenDeg(u, v) {
  const nu = vecNorm(u);
  const nv = vecNorm(v);
  return rad2deg(Math.acos(clamp(vecDot(nu, nv), -1, 1)));
}

/**
 * バイクジオメトリ座標・検証値の算出
 */
export function computeBikeGeometry(frame, setup) {
  const warnings = [];
  const BB = { x: 0, y: 0, z: 0 };

  const htRad = deg2rad(frame.headTubeAngle);
  const stRad = deg2rad(frame.seatTubeAngle);

  // 1. ヘッドチューブ上下端
  const HT_top = { x: frame.reach, y: frame.stack, z: 0 };
  const dirHT = { x: Math.cos(htRad), y: -Math.sin(htRad), z: 0 };
  const HT_bottom = vecAdd(HT_top, vecScale(dirHT, frame.headTubeLength));

  // 2. シートチューブ上端
  const dirST = { x: -Math.cos(stRad), y: Math.sin(stRad), z: 0 };
  const ST_top = vecAdd(BB, vecScale(dirST, frame.seatTubeLength));

  // 3. リアハブ
  if (frame.chainstayLength <= Math.abs(frame.bbDrop)) {
    warnings.push(`チェーンステー長 (${frame.chainstayLength}mm) がBBドロップ (${frame.bbDrop}mm) 以下です。`);
  }
  const rearHubX = -Math.sqrt(Math.max(0, frame.chainstayLength ** 2 - frame.bbDrop ** 2));
  const RearHub = { x: rearHubX, y: frame.bbDrop, z: 0 };

  // 4. フロントハブ（ステアリング軸に垂直なフォークオフセット -> 車軸高さでの水平シフト = forkOffset / sin(htRad)）
  const sinHT = Math.sin(htRad);
  const tAxis = sinHT > 1e-4 ? (HT_bottom.y - frame.bbDrop) / sinHT : 0;
  const P_axis = vecAdd(HT_bottom, vecScale(dirHT, tAxis));
  const FrontHub = {
    x: P_axis.x + (sinHT > 1e-4 ? frame.forkOffset / sinHT : frame.forkOffset),
    y: frame.bbDrop,
    z: 0,
  };

  // トレイル・ホイールベース・BBハイト
  const trail = sinHT > 1e-4
    ? (setup.wheelOuterRadius * Math.cos(htRad) - frame.forkOffset) / sinHT
    : 0;
  const wheelbase = vecLen(vecSub(FrontHub, RearHub));
  const bbHeight = setup.wheelOuterRadius - frame.bbDrop;

  if (wheelbase <= 0) warnings.push('ホイールベースが0以下です。');
  if (trail <= 0) warnings.push(`トレイルが0以下 (${trail.toFixed(1)}mm) です。ヘッド角またはフォークオフセットを確認してください。`);

  // 5. サドル位置 & シートポスト上端
  // saddleSetback: シートチューブ延長線上の基準点から後方への水平オフセット (mm)
  // BB中心から座面中央までの直線距離を保つ。水平移動した軸と半径saddleHeightの円の上側の交点。
  const perpendicular = setup.saddleSetback * dirST.y;
  const axisLength = Math.sqrt(setup.saddleHeight ** 2 - perpendicular ** 2)
    + setup.saddleSetback * dirST.x;
  const saddleOnSeatTube = vecScale(dirST, axisLength);
  const Saddle = vecAdd(BB, {
    x: saddleOnSeatTube.x - setup.saddleSetback,
    y: saddleOnSeatTube.y,
    z: saddleOnSeatTube.z,
  });
  const seatpostTop = vecAdd(BB, vecScale(dirST, axisLength - 18));

  // 6. ステム・ハンドル・ブラケット（スペーサー + ヘッドセット上蓋 + ステムクランプ半高）
  const HEADSET_CAP_HEIGHT = 10; // ASSUMPTION: ヘッドセット上蓋厚 (mm)
  const STEM_CLAMP_HALF_HEIGHT = 20; // ASSUMPTION: ステムコラムクランプ半高 (mm)
  const stemOffsetAlongHT = setup.spacerHeight + HEADSET_CAP_HEIGHT + STEM_CLAMP_HALF_HEIGHT;
  const StemBase = vecAdd(HT_top, vecScale(dirHT, -stemOffsetAlongHT));
  const stemGroundAngleRad = deg2rad(90 - frame.headTubeAngle + setup.stemAngle);
  const dirStem = { x: Math.cos(stemGroundAngleRad), y: Math.sin(stemGroundAngleRad), z: 0 };
  const StemTip = vecAdd(StemBase, vecScale(dirStem, setup.stemLength));
  const barAngleRad = deg2rad((setup.handleAngle || 0) + 6);
  const hx = setup.handleReach;
  const hy = 15;
  const flatGrip = flatBarShape(setup).grip;
  const Hood = vecAdd(StemTip, {
    x: hx * Math.cos(barAngleRad) - hy * Math.sin(barAngleRad),
    y: hx * Math.sin(barAngleRad) + hy * Math.cos(barAngleRad),
    z: 0,
  });

  if (warnings.length > 0) {
    console.warn('[BikeGeometry Warning]', warnings.join(' / '));
  }

  return {
    BB,
    HT_top,
    HT_bottom,
    dirHT,
    ST_top,
    dirST,
    RearHub,
    FrontHub,
    seatpostTop,
    Saddle,
    StemBase,
    StemTip,
    Hood,
    metrics: {
      wheelbase,
      trail,
      bbHeight,
      saddleHeight: setup.saddleHeight,
      saddleSetback: setup.saddleSetback,
      noseSetback: -Saddle.x - setup.saddleLength / 2,
      seatpostExposure: axisLength - 18 - frame.seatTubeLength, // フレームの上に見えているシートポストの長さ
      saddleDrop: Saddle.y - StemTip.y,
      noseToHoodX: (isFlatBar(setup) ? StemTip.x + flatGrip.x : Hood.x) - (Saddle.x + setup.saddleLength / 2), // サドル先端から握り（ブラケットかグリップ）までの水平距離
    },
    warnings,
  };
}

/**
 * BBからサドル先端までの水平後退量 (実車で測る値) を、シートチューブ基準の saddleSetback に換算する
 */
export function saddleSetbackFromNose(frame, setup, noseSetback) {
  const saddleBehindBB = noseSetback + setup.saddleLength / 2;
  const saddleY = Math.sqrt(setup.saddleHeight ** 2 - saddleBehindBB ** 2);
  return saddleBehindBB - saddleY / Math.tan(deg2rad(frame.seatTubeAngle));
}

/**
 * 座面の高さを保ったまま、サドルをレールに沿って前後にずらす。
 * BBから座面までの距離が変わるので、サドル高も一緒に変わる
 */
export function slideSaddle(frame, setup, noseSetback) {
  const seatY = computeBikeGeometry(frame, setup).Saddle.y;
  const saddleHeight = Math.round(Math.hypot(noseSetback + setup.saddleLength / 2, seatY) * 10) / 10;
  const saddleSetback = Math.round(saddleSetbackFromNose(frame, { ...setup, saddleHeight }, noseSetback) * 10) / 10;
  return { saddleHeight, saddleSetback };
}

/**
 * 3D 2リンク逆運動学ソルバー（骨格長L1, L2を厳密維持）
 */
export function solve2LinkIK3D(A, B, L1, L2, bendRefDir, extensionMargin = 0.5) {
  const AB = vecSub(B, A);
  const d = vecLen(AB);

  if (d >= L1 + L2 - extensionMargin) {
    const dir = vecNorm(AB);
    const C = vecAdd(A, vecScale(dir, L1));
    return { C, overreach: true, tooClose: false, interiorAngleDeg: 180 };
  }

  const minD = Math.abs(L1 - L2) + 0.5;
  const tooClose = d < minD;
  const clampedD = Math.max(minD, d);

  const cosAlpha = clamp((L1 * L1 + clampedD * clampedD - L2 * L2) / (2 * L1 * clampedD), -1, 1);
  const alpha = Math.acos(cosAlpha);

  const cosGamma = clamp((L1 * L1 + L2 * L2 - clampedD * clampedD) / (2 * L1 * L2), -1, 1);
  const interiorAngleDeg = rad2deg(Math.acos(cosGamma));

  const u = vecNorm(AB);
  let v = vecSub(bendRefDir, vecScale(u, vecDot(bendRefDir, u)));
  if (vecLen(v) < 1e-6) {
    v = vecCross({ x: 0, y: 0, z: 1 }, u);
  }
  v = vecNorm(v);

  const C = vecAdd(
    vecAdd(A, vecScale(u, L1 * Math.cos(alpha))),
    vecScale(v, L1 * Math.sin(alpha))
  );

  return {
    C,
    overreach: false,
    tooClose,
    interiorAngleDeg,
  };
}

// ブラケット接点(Hood)から見た手首の位置 (mm)。ASSUMPTION: 実測して調整
export const WRIST_OFFSET = { x: -50, y: 20 };
// 下ハンでは、手首がバーの後ろ上に来る（描画用。長さは上とほぼ同じ）
export const DROPS_WRIST_OFFSET = { x: -38, y: 38 };

// 上ハンドルでは、手のひらをバーの上に載せる
export const FLAT_WRIST_OFFSET = { x: -48, y: 25 };
/** 握り位置からバーの中心までの前後の距離 */
export const FLAT_BAR_AHEAD = 18;

// TTバーでは、肘をパッドに乗せて前腕を前へ伸ばす。どれも見た目で決めた値 (mm)
const AERO_PAD_BACK = 35;    // ハンドルの中心から、肘を置く所まで後ろへ
const AERO_ELBOW_UP = 145;   // ハンドルの中心から、肘の関節まで上へ。ハイハンドなので、パッドを台座で5cm高くしてある
export const AERO_ELBOW_ABOVE_PAD = 36; // パッドの上面から、肘の関節まで
const AERO_ELBOW_Z = 92;
const AERO_HAND_Z = 48;
export const AERO_TILT = deg2rad(20); // 前腕を起こし、手を顔の前に置く
const WRIST_TO_GRIP = 54;
const AERO_WRIST_OFFSET = { x: -WRIST_TO_GRIP * Math.cos(AERO_TILT), y: -WRIST_TO_GRIP * Math.sin(AERO_TILT) };

/** TTバーの肘と手の位置（右側）。棒の長さは、乗る人の前腕に合わせて切る */
export function computeAeroBar(bike, rider) {
  const elbow = { x: bike.StemTip.x - AERO_PAD_BACK, y: bike.StemTip.y + AERO_ELBOW_UP, z: AERO_ELBOW_Z };
  const reach = Math.sqrt(rider.forearmLength ** 2 - (AERO_ELBOW_Z - AERO_HAND_Z) ** 2);
  return { elbow, hand: { x: elbow.x + reach * Math.cos(AERO_TILT), y: elbow.y + reach * Math.sin(AERO_TILT), z: AERO_HAND_Z } };
}

/** フラットバーか。替える途中は、近い方の形で扱う */
export const isFlatBar = ({ barType = 0 }) => barType >= 0.5;

/** 手の位置。上から順に並べ、切り替えると隣へ動くようにする */
export const GRIPS = ['flat', 'hoods', 'drops'];
const ALL_GRIPS = [...GRIPS, 'aero'];
/** その自転車で握れる位置 */
export const gripsOf = ({ aeroBar, barType }) => [...(isFlatBar({ barType }) ? ['flat'] : GRIPS), ...(aeroBar ? ['aero'] : [])];
const GRIP_WRIST_OFFSETS = { hoods: WRIST_OFFSET, flat: FLAT_WRIST_OFFSET, drops: DROPS_WRIST_OFFSET, aero: AERO_WRIST_OFFSET };

/** 握っている割合。1か所を握っていれば、そこだけが 1 */
export const gripWeights = (grip) => Object.fromEntries(ALL_GRIPS.map((key) => [key, key === grip ? 1 : 0]));

// 持ち替えの途中で、手がバーやブラケットを突き抜けないようによける向き (mm, z は外側が正)。真ん中で一番大きい
const GRIP_DETOURS = [
  ['hoods', 'flat', { x: 0, y: 35, z: 0 }],
  ['hoods', 'drops', { x: -35, y: 0, z: 15 }],
  ['flat', 'drops', { x: -45, y: 0, z: 0 }],
  ...GRIPS.map((grip) => [grip, 'aero', { x: 0, y: 50, z: 10 }]),
];

/** 肘を曲げる向き（後ろ下） */
export const ELBOW_BEND_DIR = { x: -0.85, y: -0.55, z: 0 };

/**
 * ライダー上半身・骨格ランドマーク・腕IKの算出
 * weights は、手を持ち替える途中の姿を描くときだけ渡す（gripWeights の中間の値）
 */
export function computeRiderLandmarks(bike, setup, rider, weights = null) {
  const torsoRad = deg2rad(rider.torsoAngle);
  const HipCenter = vecAdd(bike.Saddle, { x: -rider.hipSetback, y: rider.hipHeight, z: 0 });
  const ShoulderCenter = vecAdd(HipCenter, {
    x: Math.cos(torsoRad) * rider.torsoLength,
    y: Math.sin(torsoRad) * rider.torsoLength,
    z: 0,
  });

  const spineNormal = { x: -Math.sin(torsoRad), y: Math.cos(torsoRad), z: 0 };
  const WaistPos = vecAdd(
    {
      x: HipCenter.x + (ShoulderCenter.x - HipCenter.x) * 0.35,
      y: HipCenter.y + (ShoulderCenter.y - HipCenter.y) * 0.35,
      z: 0,
    },
    vecScale(spineNormal, 18)
  );
  const ChestPos = vecAdd(
    {
      x: HipCenter.x + (ShoulderCenter.x - HipCenter.x) * 0.72,
      y: HipCenter.y + (ShoulderCenter.y - HipCenter.y) * 0.72,
      z: 0,
    },
    vecScale(spineNormal, 24)
  );

  const pedalOffsetZ = (setup.stanceWidth || 250) / 2;
  const hipHalfZ = (rider.hipWidth || 180) / 2;
  const hipR = vecAdd(HipCenter, { x: 0, y: 0, z: hipHalfZ });
  const hipL = vecAdd(HipCenter, { x: 0, y: 0, z: -hipHalfZ });

  // 肩幅は state.rider.shoulderWidth を使用
  const shoulderHalf = rider.shoulderWidth / 2;
  const shoulderR = vecAdd(ShoulderCenter, { x: 0, y: 0, z: shoulderHalf });
  const shoulderL = vecAdd(ShoulderCenter, { x: 0, y: 0, z: -shoulderHalf });

  const halfW = setup.handleWidth / 2;
  const hoodR = vecAdd(bike.Hood, { x: 0, y: 0, z: halfW });
  const hoodL = vecAdd(bike.Hood, { x: 0, y: 0, z: -halfW });

  // 上ハンドルは手前の横バー中心付近を握る。左右の拳の中心間は250 mm。
  // 幅の狭いハンドルでは、拳が肩の曲がりにかからないよう内側に寄せる
  const flatHalfWidth = Math.min(125, halfW - 70);
  // フラットバーでは端のグリップを握る。曲がったグリップに合わせて、手も外へ向ける
  const barType = setup.barType ?? 0;
  const { grip: barGrip, handYaw: barYaw } = flatBarShape(setup);
  const topOffset = { x: -FLAT_BAR_AHEAD, y: 0, z: flatHalfWidth };
  const endOffset = { x: barGrip.x - FLAT_BAR_AHEAD * Math.cos(barYaw), y: barGrip.y, z: barGrip.z - FLAT_BAR_AHEAD * Math.sin(barYaw) };
  const flatR = vecAdd(bike.StemTip, vecAdd(vecScale(topOffset, 1 - barType), vecScale(endOffset, barType)));
  const flatL = { ...flatR, z: -flatR.z };

  // 下ハンドル握り位置（クランプ中心から前へ handleReach - 42、下へ handleDrop の点を handleAngle+6 で回転）
  // ドロップはメーカー表記と同じく、クランプ中心から下ハン中心までの垂直距離
  const barAngleRad = deg2rad((setup.handleAngle || 0) + 6);
  const dx = setup.handleReach - 42;
  const dy = -setup.handleDrop;
  const dropCenter = vecAdd(bike.StemTip, {
    x: dx * Math.cos(barAngleRad) - dy * Math.sin(barAngleRad),
    y: dx * Math.sin(barAngleRad) + dy * Math.cos(barAngleRad),
    z: 0,
  });
  const dropR = vecAdd(dropCenter, { x: 0, y: 0, z: halfW });
  const dropL = vecAdd(dropCenter, { x: 0, y: 0, z: -halfW });

  const aero = computeAeroBar(bike, rider);
  const mirror = ({ x, y, z }) => ({ x, y, z: -z });
  const aeroWeight = weights ? weights.aero ?? 0 : setup.gripMode === 'aero' && setup.aeroBar ? 1 : 0;
  // TTバーでは、肘がパッドに乗る向きへ曲げる
  const bendOf = (shoulder, elbow) => vecAdd(vecScale(ELBOW_BEND_DIR, 1 - aeroWeight), vecScale(vecNorm(vecSub(elbow, shoulder)), aeroWeight));
  const elbowBendR = bendOf(shoulderR, aero.elbow);
  const elbowBendL = bendOf(shoulderL, mirror(aero.elbow));

  const solveFor = (targetR, targetL) => {
    // forearmLength は肘〜握り。手首のオフセットは描画だけに使う。
    const ikR = solve2LinkIK3D(shoulderR, targetR, rider.upperArmLength, rider.forearmLength, elbowBendR);
    const ikL = solve2LinkIK3D(shoulderL, targetL, rider.upperArmLength, rider.forearmLength, elbowBendL);
    const overreach = ikR.overreach || ikL.overreach;
    const flexDeg = 180 - ikR.interiorAngleDeg;
    return { ikR, ikL, overreach, flexDeg, warning: overreach || flexDeg < 10 };
  };

  const gripMode = isFlatBar(setup) && setup.gripMode !== 'aero' ? 'flat' : setup.gripMode || 'hoods';
  let gripUsed = gripMode === 'flat' || isFlatBar(setup) ? 'flat' : 'hoods';
  let handR = gripUsed === 'flat' ? flatR : hoodR;
  let handL = gripUsed === 'flat' ? flatL : hoodL;
  let armRes = solveFor(handR, handL);

  const needDrops = armRes.flexDeg > 45;
  if (gripMode === 'drops' || (gripMode === 'auto' && needDrops)) {
    gripUsed = 'drops';
    handR = dropR;
    handL = dropL;
    armRes = solveFor(dropR, dropL);
  }
  if (gripMode === 'aero' && setup.aeroBar) {
    gripUsed = 'aero';
    handR = aero.hand;
    handL = mirror(aero.hand);
    armRes = solveFor(handR, handL);
  }
  const held = weights ?? gripWeights(gripUsed);
  if (weights) {
    const between = (targets, side) => {
      const point = ALL_GRIPS.reduce((sum, key) => vecAdd(sum, vecScale(targets[key], held[key] ?? 0)), { x: 0, y: 0, z: 0 });
      return GRIP_DETOURS.reduce((sum, [a, b, { x, y, z }]) =>
        vecAdd(sum, vecScale({ x, y, z: z * side }, 4 * (held[a] ?? 0) * (held[b] ?? 0))), point);
    };
    handR = between({ hoods: hoodR, flat: flatR, drops: dropR, aero: aero.hand }, 1);
    handL = between({ hoods: hoodL, flat: flatL, drops: dropL, aero: mirror(aero.hand) }, -1);
    armRes = solveFor(handR, handL);
  }

  // 届かないときは腕を引き伸ばさず、手を最大到達位置に描く。
  const reachableGrip = (shoulder, target) => {
    const delta = vecSub(target, shoulder);
    const reach = rider.upperArmLength + rider.forearmLength;
    return vecLen(delta) > reach ? vecAdd(shoulder, vecScale(vecNorm(delta), reach)) : target;
  };
  const gripR = reachableGrip(shoulderR, handR);
  const gripL = reachableGrip(shoulderL, handL);
  const wristOffset = ALL_GRIPS.reduce((sum, key) =>
    vecAdd(sum, vecScale({ ...GRIP_WRIST_OFFSETS[key], z: 0 }, held[key] ?? 0)), { x: 0, y: 0, z: 0 });
  const handYaw = barYaw * barType * (held.flat ?? 0);
  const turned = { x: wristOffset.x * Math.cos(handYaw), y: wristOffset.y, z: wristOffset.x * Math.sin(handYaw) };
  const wristR = vecAdd(gripR, turned);
  const wristL = vecAdd(gripL, { ...turned, z: -turned.z });
  const elbowIK_R = armRes.ikR;
  const elbowIK_L = armRes.ikL;
  const armOverreach = armRes.overreach;
  const elbowFlexionDeg = armRes.flexDeg;
  const armWarning = armRes.warning;

  return {
    torsoRad,
    HipCenter,
    WaistPos,
    ChestPos,
    ShoulderCenter,
    hipR,
    hipL,
    shoulderR,
    shoulderL,
    hoodR: handR,
    hoodL: handL,
    gripR,
    gripL,
    gripUsed,
    gripWeights: held,
    handYaw,
    wristR,
    wristL,
    elbowBendR,
    elbowBendL,
    elbowIK_R,
    elbowIK_L,
    armOverreach,
    elbowFlexionDeg,
    armWarning,
    pedalOffsetZ,
  };
}

/**
 * 肘の屈曲角が目標値になる前傾角 (deg, 0.1°刻み) を求める。
 * 起きた姿勢から倒していき、最初に目標へ達する角度を採用する。
 * 範囲内に解がなければ、目標に最も近い角度を返す。
 * TTバーでは、肘がちょうどパッドに乗る角度を求める。
 */
export const TARGET_ELBOW_FLEX_DEG = 25; // ASSUMPTION: 肘の緑判定 15〜35° の中央
export function solveTorsoAngle(bike, setup, rider, minDeg = 20, maxDeg = 85) {
  // 肘の角度を固定すると下ハンへの切替条件が成立しないため、グリップ「自動」はブラケット扱い
  const gripSetup = setup.gripMode === 'auto' ? { ...setup, gripMode: 'hoods' } : setup;
  const isAero = setup.gripMode === 'aero' && Boolean(setup.aeroBar);
  const { elbow } = computeAeroBar(bike, rider);
  const target = isAero ? 0 : TARGET_ELBOW_FLEX_DEG;
  const flexAt = (torsoAngle) => {
    const { shoulderR, elbowFlexionDeg } = computeRiderLandmarks(bike, gripSetup, { ...rider, torsoAngle });
    return isAero ? rider.upperArmLength - vecLen(vecSub(elbow, shoulderR)) : elbowFlexionDeg;
  };

  let best = maxDeg;
  let bestFlex = flexAt(maxDeg);
  if (bestFlex >= target) return maxDeg;
  for (let deg = maxDeg - 1; deg >= minDeg; deg -= 1) {
    const flex = flexAt(deg);
    if (flex >= target) {
      let lo = deg;
      let hi = deg + 1;
      for (let i = 0; i < 12; i++) {
        const mid = (lo + hi) / 2;
        if (flexAt(mid) >= target) lo = mid;
        else hi = mid;
      }
      return Math.round(lo * 10) / 10;
    }
    if (flex > bestFlex) {
      best = deg;
      bestFlex = flex;
    }
  }
  return best;
}

/**
 * クランク角度に応じた脚・足首・シューズの運動学計算
 */
export function computePedalingFrame(setup, rider, landmarks, crankAngleDeg) {
  const crankRad = deg2rad(crankAngleDeg);
  const { hipR, hipL, pedalOffsetZ, ShoulderCenter, HipCenter } = landmarks;

  const PedalR = {
    x: Math.cos(crankRad) * setup.crankLength,
    y: -Math.sin(crankRad) * setup.crankLength,
    z: pedalOffsetZ,
  };
  const PedalL = {
    x: Math.cos(crankRad + Math.PI) * setup.crankLength,
    y: -Math.sin(crankRad + Math.PI) * setup.crankLength,
    z: -pedalOffsetZ,
  };

  // 足長・クリート位置・クランク角に応じた動的足首角度から足首位置を算出
  // 足長は身長の約15%と仮定。保存値を増やさず、URLやメモリから復元した身長にも追従する。
  const footLength = rider.footLength ?? Math.round(rider.height * 0.15);
  const ankleToCleat = footLength * 0.45;
  const ankleHeight = 65; // ASSUMPTION: 足が水平なときの、ペダル軸から足首までの高さ (mm)
  const kneeBendDir = { x: 1, y: 0, z: 0 };
  const solveLeg = (hip, pedal, phase) => {
    const pitch = deg2rad(12 + 8 * Math.sin(phase));
    // 足を剛体としてペダル軸まわりに回す。足首〜ペダル軸の距離は常に一定。
    const target = vecAdd(pedal, {
      x: -Math.cos(pitch) * ankleToCleat + Math.sin(pitch) * ankleHeight,
      y: Math.sin(pitch) * ankleToCleat + Math.cos(pitch) * ankleHeight,
      z: 0,
    });
    // 伸び切る直前まで膝を曲げ、脚長を超えた分だけ靴全体を股関節側に戻す。
    const knee = solve2LinkIK3D(hip, target, rider.thighLength, rider.shinLength, kneeBendDir, 0);
    if (!knee.overreach) return { knee, ankle: target, shoeOrigin: pedal, pitch };

    const direction = vecNorm(vecSub(target, hip));
    const ankle = vecAdd(knee.C, vecScale(direction, rider.shinLength));
    const shoeOrigin = vecAdd(pedal, vecSub(ankle, target));
    return { knee, ankle, shoeOrigin, pitch };
  };
  const { knee: kneeIK_R, ankle: ankleR, shoeOrigin: shoeOriginR, pitch: footPitchR } = solveLeg(hipR, PedalR, crankRad);
  const { knee: kneeIK_L, ankle: ankleL, shoeOrigin: shoeOriginL, pitch: footPitchL } = solveLeg(hipL, PedalL, crankRad + Math.PI);

  const legOverreach = kneeIK_R.overreach || kneeIK_L.overreach;
  const kneeInteriorDeg = kneeIK_R.interiorAngleDeg;

  // 股関節角度・足首角度の算出
  const torsoVec = vecSub(ShoulderCenter, HipCenter);
  const thighVecR = vecSub(kneeIK_R.C, hipR);
  const hipAngleDeg = angleBetweenDeg(torsoVec, thighVecR);

  const shinVecR = vecSub(kneeIK_R.C, ankleR);
  const footVecR = vecSub(shoeOriginR, ankleR);
  const ankleAngleDeg = angleBetweenDeg(shinVecR, footVecR);

  return {
    PedalR,
    PedalL,
    shoeOriginR,
    shoeOriginL,
    footPitchR,
    footPitchL,
    footLength,
    ankleR,
    ankleL,
    kneeIK_R,
    kneeIK_L,
    legOverreach,
    kneeInteriorDeg,
    hipAngleDeg,
    ankleAngleDeg,
  };
}

/** 右膝が一番伸びる位置 (max) と一番曲がる位置 (min) の、クランク角と膝の角度 */
export function findKneeExtremes(setup, rider, landmarks) {
  const max = { crankAngle: 0, kneeDeg: 0 };
  const min = { crankAngle: 0, kneeDeg: 180 };
  for (let crankAngle = 0; crankAngle < 360; crankAngle += 1) {
    const kneeDeg = computePedalingFrame(setup, rider, landmarks, crankAngle).kneeIK_R.interiorAngleDeg;
    if (kneeDeg > max.kneeDeg) Object.assign(max, { crankAngle, kneeDeg });
    if (kneeDeg < min.kneeDeg) Object.assign(min, { crankAngle, kneeDeg });
  }
  return { max, min };
}

/**
 * 右クランクが前へ水平になったときの、膝とペダル軸の位置。offset は膝が前なら正、後ろなら負 (mm)。
 * 膝は関節の中心なので、膝の前側から糸を垂らす測り方とは基準が異なる
 */
export function kneeOverPedal(setup, rider, landmarks) {
  const crankAngle = 0;
  const { kneeIK_R, PedalR } = computePedalingFrame(setup, rider, landmarks, crankAngle);
  return { crankAngle, knee: kneeIK_R.C, pedal: PedalR, offset: kneeIK_R.C.x - PedalR.x };
}

/**
 * 肩の中心から見た頭の位置 (mm) と、うつむく角度 (度)。見た目だけに使う。
 * aero (0〜1): TTバーに伏せている割合。首をすくめて、頭を前へ低く出す
 */
export function headPose(torsoAngle, aero = 0) {
  const neck = deg2rad(Math.min(82, torsoAngle + 26));
  const mix = (upright, tucked) => upright + (tucked - upright) * aero;
  return {
    x: mix(30 + Math.cos(neck) * 80, 128),
    y: mix(79 + Math.sin(neck) * 80, 72),
    pitchDeg: mix(Math.max(5, 28 - torsoAngle * 0.35), 10), // 低くても、顔は前を向ける
  };
}

/** 膝が一番伸びたときの角度の境目。low〜high が緑、locked 以上が赤 */
export const KNEE_MAX_LIMITS = { low: 132, high: 155, locked: 168 };

/**
 * 膝が一番曲がったときの角度の境目。low 以上が緑、locked 以下が赤。
 * low は、Retül の目安とされる膝の屈曲 110°±3° (内角で 67〜73°) の下限。
 * ASSUMPTION: 出典は BikeRadar の2010年のレビュー記事で、計測位置の記載はない。値の大きさから最大屈曲とみなした。
 * 身長の1/10の長さのクランクでは、身長によらず約69°になる。locked は経験値
 */
export const KNEE_MIN_LIMITS = { locked: 55, low: 67 };

// 膝の伸びがこれより小さいときは、膝の曲がりすぎをクランクよりサドルの低さのせいと見る。
// ASSUMPTION: 身長から求めたサドル高では約142°になるので、それより少し低い値
const SADDLE_LOW_KNEE_DEG = 140;

/** 肘の曲げ角の境目。low〜high が緑、locked 以下が赤 */
export const ELBOW_LIMITS = { locked: 3, low: 15, high: 35 };
// TTバーでは肘を深く曲げて乗せる。ASSUMPTION: 見た目で決めた値
const AERO_ELBOW_LIMITS = { locked: 3, low: 40, high: 115 };
export const elbowLimits = (grip) => (grip === 'aero' ? AERO_ELBOW_LIMITS : ELBOW_LIMITS);
export function elbowStatus(flexDeg, overreach, grip) {
  const flex = Math.round(flexDeg);
  const { locked, low, high } = elbowLimits(grip);
  if (overreach || flex <= locked) return 'red';
  return flex < low || flex > high ? 'yellow' : 'green';
}

/**
 * ハンドルが動いた直後、上体を heldAngle のまま残したときの前傾角。
 * 腕が伸び切る手前 (minFlexDeg) で、手が離れないように上体がついていく。
 */
export function heldTorsoAngle(bike, setup, rider, heldAngle, minFlexDeg = 6) {
  const steps = 20;
  for (let i = 0; i < steps; i++) {
    const torsoAngle = heldAngle + (rider.torsoAngle - heldAngle) * (i / steps);
    if (computeRiderLandmarks(bike, setup, { ...rider, torsoAngle }).elbowFlexionDeg >= minFlexDeg) return torsoAngle;
  }
  return rider.torsoAngle;
}

/**
 * 関節角度のフィッティング判定
 * status: 'green'  = 自然に維持できる
 *         'yellow' = 乗れるが苦しい（長時間は走れない）
 *         'red'    = 物理的に無理がある（届かない・伸び切り・可動域の限界）
 */
export function evaluateJointFit(setup, rider, landmarks) {
  let kneeMaxDeg = 0;
  let kneeMinDeg = 180;
  let hipMinDeg = 180;
  let legOverreach = false;
  for (let deg = 0; deg < 360; deg += 1) {
    const res = computePedalingFrame(setup, rider, landmarks, deg);
    kneeMaxDeg = Math.max(kneeMaxDeg, res.kneeIK_R.interiorAngleDeg, res.kneeIK_L.interiorAngleDeg);
    kneeMinDeg = Math.min(kneeMinDeg, res.kneeIK_R.interiorAngleDeg, res.kneeIK_L.interiorAngleDeg);
    hipMinDeg = Math.min(hipMinDeg, res.hipAngleDeg);
    legOverreach = legOverreach || res.legOverreach;
  }

  const elbowFlexDeg = landmarks.elbowFlexionDeg;
  const armOverreach = landmarks.armOverreach;

  // 画面に出る整数の角度で判定し、同じ表示なのに色が違う状態を防ぐ
  const [kneeMax, kneeMin, hipMin, elbowFlex] =
    [kneeMaxDeg, kneeMinDeg, hipMinDeg, elbowFlexDeg].map(Math.round);

  // TTバーは短い時間だけ伏せる姿勢なので、股関節が詰まるのをある程度は認める。ASSUMPTION: 緩める幅は経験値
  const [hipLocked, hipLow] = landmarks.gripUsed === 'aero' ? [30, 38] : [35, 48];

  const kneeMinCause = kneeMax < SADDLE_LOW_KNEE_DEG ? 'saddle' : 'crank';

  const kneeMinFinding = kneeMin <= KNEE_MIN_LIMITS.locked ? '膝の屈曲可動域の限界に近い。' : '膝が深く曲がる。';

  const items = [
    {
      key: 'kneeMax',
      label: '膝 最大伸展 (下死点)',
      valueDeg: kneeMaxDeg,
      status: legOverreach || kneeMax >= KNEE_MAX_LIMITS.locked ? 'red'
        : kneeMax > KNEE_MAX_LIMITS.high || kneeMax < KNEE_MAX_LIMITS.low ? 'yellow'
          : 'green',
      reason: legOverreach ? 'ペダルに届かない'
        : kneeMax >= KNEE_MAX_LIMITS.locked ? '膝が伸び切り、骨盤が左右に揺れる'
          : kneeMax > KNEE_MAX_LIMITS.high ? 'サドルが高い。膝裏・ハムストリングに負担'
            : kneeMax < KNEE_MAX_LIMITS.low ? 'サドルが低い。膝前面に負担、パワーが出ない'
              : '',
    },
    {
      key: 'kneeMin',
      label: '膝 最大屈曲 (上死点)',
      valueDeg: kneeMinDeg,
      status: kneeMin <= KNEE_MIN_LIMITS.locked ? 'red'
        : kneeMin < KNEE_MIN_LIMITS.low ? 'yellow'
          : 'green',
      cause: kneeMinCause,
      finding: kneeMinFinding,
      reason: kneeMin >= KNEE_MIN_LIMITS.low ? ''
        : kneeMinFinding + (kneeMinCause === 'saddle' ? 'サドルを上げると楽になる' : '短いクランクのほうが楽な可能性'),
    },
    {
      key: 'hipMin',
      label: '股関節 最小角 (上死点)',
      valueDeg: hipMinDeg,
      status: hipMin <= hipLocked ? 'red'
        : hipMin < hipLow ? 'yellow'
          : 'green',
      reason: hipMin <= hipLocked ? '股関節が詰まり、脚が上がらない'
        : hipMin < hipLow ? '股関節が詰まり気味。呼吸・ペダリングに影響'
          : '',
    },
    {
      key: 'elbow',
      label: '肘 屈曲角',
      valueDeg: elbowFlexDeg,
      status: elbowStatus(elbowFlexDeg, armOverreach, landmarks.gripUsed),
      reason: armOverreach ? '手がブラケットに届かない'
        : elbowFlex <= ELBOW_LIMITS.locked ? '肘が伸び切り、衝撃が肩・首に抜ける'
          : elbowFlex < elbowLimits(landmarks.gripUsed).low ? '肘の余裕が少ない。上体を倒すか、ハンドルを近く・高く'
            : elbowFlex > elbowLimits(landmarks.gripUsed).high ? '肘が曲がり気味。上体を起こすか、ハンドルを遠く・低く'
              : '',
    },
  ];

  const worst = items.some((i) => i.status === 'red') ? 'red'
    : items.some((i) => i.status === 'yellow') ? 'yellow'
      : 'green';

  return { items, worst, kneeMaxDeg, kneeMinDeg, hipMinDeg, elbowFlexDeg, legOverreach, armOverreach };
}
