// ==========================================
// サイクルコンピューターに出すパワー・心拍数・速さ（DOM・Three.js に依存しない）
// 漕ぎ方から求めた、見せるためだけの数字。体力には影響しない
// パワーはすぐに、速さは少し遅れて、心拍数はもっと遅れて変わる
// ==========================================

import { slopeAngle, slopePull } from './slope.js';

export const RESTING_BPM = 90;  // 自転車にまたがって、足を止めているとき
const MAX_BPM = 192;
// [ケイデンス, 心拍数]。間は直線でつなぐ。ASSUMPTION: それらしく見える値
const CURVE = [[0, RESTING_BPM], [60, 118], [80, 132], [120, 160], [160, 175], [220, 186]];
const STANCE_BPM = { seated: 0, standing: 6, attack: 18 };
const SHELTER_BPM = -8;         // 相手の後ろで風をよけている間
const RISE_S = 6;               // 上がるのにかかる時間。10秒で8割ほど近づく
const FALL_S = 14;              // 下がるのは、もっと遅い

/** 折れ線 [[x, y], …] の、x での高さ */
function along(curve, x) {
  const i = Math.min(curve.length - 1, Math.max(1, curve.findIndex(([at]) => at >= x)));
  const [[from, low], [to, high]] = [curve[i - 1], curve[i]];
  return low + ((high - low) * (x - from)) / (to - from);
}

// [ケイデンス, W]。80rpm は時速33kmで走る力の目安。その上は、実際より控えめにする。ASSUMPTION: それらしく見える値
const POWER_CURVE = [[0, 0], [60, 105], [80, 180], [120, 330], [160, 520], [220, 800]];
// アタックは重いギアで踏むので、同じ回転数でもずっと強い。80rpm で時速45kmになる力
const ATTACK_CURVE = [[0, 0], [60, 300], [80, 457], [120, 640], [160, 850], [220, 1200]];
const STANDING_POWER = 1.1;
const CLIMB_POWER = 0.2;         // 上りで立つと、体重を乗せて踏める分。CLIMB_FULL の坂で全部効く
const CLIMB_FULL = slopeAngle(10);
const standingPower = (slope) => STANDING_POWER + CLIMB_POWER * Math.min(1, Math.max(0, slope / CLIMB_FULL));
const SHELTER_POWER = 0.7;
const POWER_S = 0.35;
const WOBBLE = 0.04;            // 本物のように、一定に漕いでいても数字が少し揺れる

/** drag: 上体の低さで決まる、受ける風の強さ。1 が基準 / slope: 坂の角度 (ラジアン) */
export const steadyPower = ({ stance, cadence, isSheltered = false, drag = 1, slope = 0 }) =>
  along(stance === 'attack' ? ATTACK_CURVE : POWER_CURVE, cadence) * (stance === 'standing' ? standingPower(slope) : 1) * (isSheltered ? SHELTER_POWER : drag);

export const stepPower = (watts, dt, me) => {
  const goal = steadyPower(me);
  return goal + (watts - goal) * Math.exp(-dt / POWER_S);
};

const BASE_SPEED = 33 / 3.6;    // 80rpm で座って漕いだときの速さ (m/s)
const SPEED_UP_S = 1.5;         // 踏んでから伸びるまで。重さがあるので、すぐには変わらない
const SPEED_DOWN_S = 2.5;

const MASS = 80;                // 体と自転車 (kg)
const AIR = steadyPower({ stance: 'seated', cadence: 80 }) / BASE_SPEED ** 3; // 空気抵抗に使うパワーは、これに速さの3乗をかけたもの

/** watts で走り続けたときの速さ (m/s)。空気抵抗 (速さの3乗) と坂の重力 (速さに比例) に、パワーを使い切る */
function speedAt(watts, drag, slope) {
  const air = AIR * drag;
  const pull = MASS * slopePull(slope);
  // 答えより必ず速い所から始めるので、行き過ぎずに近づく
  let speed = Math.cbrt(watts / air) + Math.sqrt(Math.max(0, -pull) / air);
  if (!pull || !speed) return speed;
  for (let i = 0; i < 12; i++) speed -= (air * speed ** 3 + pull * speed - watts) / (3 * air * speed ** 2 + pull);
  return speed;
}

/**
 * その漕ぎ方を続けたときの速さ (m/s)。slope は坂の角度 (ラジアン)
 * 相手の後ろではパワーが下がるが、受ける風も減るので、速さは変わらない
 */
export const steadySpeed = ({ stance, cadence, drag = 1, slope = 0 }) => speedAt(steadyPower({ stance, cadence, slope }), drag, slope);

/** 平地で 1 とした、その坂で出る速さの割合 */
export const slopePace = (slope) => steadySpeed({ stance: 'seated', cadence: 80, slope }) / BASE_SPEED;

const ROLL_DRAG = 0.25;  // 転がり抵抗で落ちる速さ (m/s²)。遅くても効くので、いつかは止まる
const AIR_DRAG = 0.006;  // 空気抵抗。速いほど強く落ちる。実際より強くして、時速33km から約25秒で止める
/**
 * 足を止めて惰性で進むときの、dt 秒後の速さ (m/s)。drag は風の受けやすさで、伏せているほど小さい
 * 下りでは、漕がずに出る速さの近くで転がり続ける
 */
export const coastSpeed = (speed, dt, drag = 1, slope = 0) => {
  const pull = slopePull(slope);
  const push = pull < 0 ? Math.min(ROLL_DRAG, -pull) + AIR_DRAG * drag * speedAt(0, drag, slope) ** 2 : -pull;
  return Math.max(0, speed + (push - ROLL_DRAG - AIR_DRAG * drag * speed * speed) * dt);
};

export const stepSpeed = (speed, dt, me) => {
  const goal = steadySpeed(me);
  return goal + (speed - goal) * Math.exp(-dt / (goal > speed ? SPEED_UP_S : SPEED_DOWN_S));
};

/** 表示するパワー。seconds は走り始めてからの秒数 */
export const shownPower = (watts, seconds) => (watts < 8 ? 0 : Math.round(watts * (1 + WOBBLE * (Math.sin(seconds * 2.1) + Math.sin(seconds * 5.3)) / 2)));

/** 走った距離 (km)。1km に2分近くかかるので、桁が増えても、進んでいると分かるよう小数を1桁残す。1000km からは画面に収まらないので整数 */
export const formatDistance = (km) => km.toFixed(km < 10 ? 2 : km < 999.95 ? 1 : 0);

/** 坂の角度 (ラジアン) を、表示する斜度にする。下りは負 */
export const formatSlope = (angle) => `${Math.round(Math.tan(angle) * 100) || 0}%`;

/** 端末に残した距離 (km) を読む。壊れた値は 0 とみなす */
export function parseDistance(stored) {
  const km = Number(stored);
  return Number.isFinite(km) && km > 0 ? km : 0;
}

/** その漕ぎ方を続けたときに落ち着く心拍数 */
export function steadyBpm({ stance, cadence, isSheltered = false }) {
  if (cadence <= 0) return RESTING_BPM;
  return Math.min(MAX_BPM, along(CURVE, cadence) + STANCE_BPM[stance] + (isSheltered ? SHELTER_BPM : 0));
}

/** 1こま進めた心拍数 */
export function stepBpm(bpm, dt, me) {
  const goal = steadyBpm(me);
  return goal + (bpm - goal) * Math.exp(-dt / (goal > bpm ? RISE_S : FALL_S));
}

/** 脈打つ大きさ。beat は拍の数で、整数になった瞬間がいちばん大きい */
export const pulseScale = (beat) => 1 + 0.28 * Math.exp(-5 * (beat % 1));
