// ==========================================
// サイクルコンピューターに出すパワーと心拍数（DOM・Three.js に依存しない）
// 漕ぎ方から求めた、見せるためだけの数字。体力には影響しない
// パワーはすぐに変わり、心拍数は遅れてついてくる
// ==========================================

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
const STANCE_POWER = { seated: 1, standing: 1.1, attack: 1.5 };
const SHELTER_POWER = 0.7;
const POWER_S = 0.35;
const WOBBLE = 0.04;            // 本物のように、一定に漕いでいても数字が少し揺れる

/** drag: 上体の低さで決まる、受ける風の強さ。1 が基準 */
export const steadyPower = ({ stance, cadence, isSheltered = false, drag = 1 }) =>
  along(POWER_CURVE, cadence) * STANCE_POWER[stance] * (isSheltered ? SHELTER_POWER : drag);

export const stepPower = (watts, dt, me) => {
  const goal = steadyPower(me);
  return goal + (watts - goal) * Math.exp(-dt / POWER_S);
};

/** 表示するパワー。seconds は走り始めてからの秒数 */
export const shownPower = (watts, seconds) => (watts < 8 ? 0 : Math.round(watts * (1 + WOBBLE * (Math.sin(seconds * 2.1) + Math.sin(seconds * 5.3)) / 2)));

/** 走った距離 (km)。1km に2分近くかかるので、桁が増えても、進んでいると分かるよう小数を1桁残す。1000km からは画面に収まらないので整数 */
export const formatDistance = (km) => km.toFixed(km < 10 ? 2 : km < 1000 ? 1 : 0);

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
