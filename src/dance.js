// ==========================================
// ダンシング（立ち漕ぎ）の姿勢と動き（DOM・Three.js に依存しない）
// 見た目だけに使う。関節の角度の判定は、座って漕ぐ姿勢で行う
//
// 自転車は踏み込む足と反対側へ傾き、体は起きたまま残る。座標は自転車に固定し
// （BB が原点、+X が前、+Z が右）、自転車から見た体の傾きとして計算する
// ==========================================
import { computePedalingFrame } from './kinematics.js';

const deg2rad = (deg) => (deg * Math.PI) / 180;

// どれも見た目で決めた値
const BODY_FOLLOW = 0.25;    // 体が自転車の傾きにつられる割合
const KNEE_MAX_DEG = 160;    // 踏み切ったときの膝の角度

/**
 * leanDeg: 自転車の傾き（片側） / bobMm: 腰の上下（片側） / hipX: 腰の前後（0 が BB の真上）
 * elbowFlexDeg: 自転車がまっすぐなときの肘の曲がり。深いほど上体が伏せる / elbowOut: 肘を外へ張る強さ
 */
export const DANCE_STYLES = {
  standing: { leanDeg: 8, bobMm: 12, hipX: -20, elbowFlexDeg: 35, elbowOut: 0 },
  attack: { leanDeg: 12, bobMm: 14, hipX: -50, elbowFlexDeg: 80, elbowOut: 0.6 },
};

const lerp = (a, b, t) => a + (b - a) * t;

/** 2つの形の中間。t が 0 なら a、1 なら b */
export const mixStyles = (a, b, t) =>
  Object.fromEntries(Object.keys(a).map((key) => [key, lerp(a[key], b[key], t)]));

export const mixPoses = (a, b, t) => ({
  hip: { x: lerp(a.hip.x, b.hip.x, t), y: lerp(a.hip.y, b.hip.y, t) },
  torsoAngle: lerp(a.torsoAngle, b.torsoAngle, t),
});

/** angle は右ペダルの向き（0 = 真ん前、ラジアン）。lean は右へ倒れるのが正 */
export function danceMotion(angle, { leanDeg, bobMm }) {
  const lean = -deg2rad(leanDeg) * Math.cos(angle);
  return { lean, bodyRoll: -lean * (1 - BODY_FOLLOW), bob: -bobMm * Math.cos(2 * angle) };
}

/** 地面の線 (y = groundY) を軸に、右へ roll だけ倒す */
export const rollAbout = (point, roll, groundY) => {
  const y = point.y - groundY;
  return {
    x: point.x,
    y: groundY + y * Math.cos(roll) - point.z * Math.sin(roll),
    z: y * Math.sin(roll) + point.z * Math.cos(roll),
  };
};

/** 2辺と、その間の角度から、向かいの辺の長さ */
const oppositeSide = (a, b, deg) => Math.sqrt(a * a + b * b - 2 * a * b * Math.cos(deg2rad(deg)));

const MAX_STANDING_TORSO_DEG = 78; // ハンドルが近い自転車でも、上体を後ろへ反らさず、肘を曲げて立つ

/** 立った姿勢の腰の位置と、上体の角度 (度)。体格と自転車が変わったときに1回だけ求める */
export function standingPose(setup, rider, landmarks, groundY, style) {
  const { hipX, elbowFlexDeg } = style;
  // 1回転のどこでも、膝が伸びきらない一番高い腰の位置
  const legLimit = oppositeSide(rider.thighLength, rider.shinLength, KNEE_MAX_DEG);
  const steps = Array.from({ length: 36 }, (_, i) => {
    const { ankleR, PedalR } = computePedalingFrame(setup, rider, landmarks, i * 10);
    return { ankle: ankleR, ...danceMotion(Math.atan2(PedalR.y, PedalR.x), style) };
  });
  const reaches = (y) => steps.every(({ ankle, bodyRoll, bob }) => {
    const hip = rollAbout({ x: hipX, y: y + bob, z: landmarks.hipR.z }, bodyRoll, groundY);
    return Math.hypot(hip.x - ankle.x, hip.y - ankle.y, hip.z - ankle.z) <= legLimit;
  });
  let [low, high] = [0, legLimit];
  for (let i = 0; i < 20; i++) {
    const middle = (low + high) / 2;
    if (reaches(middle)) low = middle;
    else high = middle;
  }
  const hip = { x: hipX, y: low };

  // 肘が軽く曲がる距離に肩が来るよう、腰を中心に上体を起こす
  const grip = landmarks.gripR;
  const across = grip.z - landmarks.shoulderR.z;
  const arm = Math.sqrt(oppositeSide(rider.upperArmLength, rider.forearmLength, 180 - elbowFlexDeg) ** 2 - across ** 2);
  const toGrip = Math.hypot(grip.x - hip.x, grip.y - hip.y);
  const torso = rider.torsoLength;
  const cos = (torso ** 2 + toGrip ** 2 - arm ** 2) / (2 * torso * toGrip);
  const torsoAngle = Math.atan2(grip.y - hip.y, grip.x - hip.x) + Math.acos(Math.min(1, Math.max(-1, cos)));
  return { hip, torsoAngle: Math.min(MAX_STANDING_TORSO_DEG, (torsoAngle * 180) / Math.PI) };
}
