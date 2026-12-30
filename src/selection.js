// ==========================================
// 矢印で選ぶときの「次の値」を決める計算（DOM に依存しない）
// ==========================================

/** サイズ名を小さい順に並べる。frames.json には L, M, S, XL のように大きさ順でないモデルもある */
export function orderedSizeKeys(model) {
  const { sizes } = model;
  return Object.keys(sizes).sort((a, b) =>
    sizes[a].stack - sizes[b].stack || sizes[a].reach - sizes[b].reach);
}

/** スタックとリーチが target に一番近いサイズ */
export function nearestSizeKey(model, target) {
  const distance = (key) =>
    Math.hypot(model.sizes[key].stack - target.stack, model.sizes[key].reach - target.reach);
  return orderedSizeKeys(model).reduce((best, key) => (distance(key) < distance(best) ? key : best));
}

/** 隣のサイズ。端ではその場にとどまる。一覧にないサイズ（カスタム）からは、一番近いサイズに移る */
export function neighborSizeKey(model, sizeKey, direction, frame) {
  const keys = orderedSizeKeys(model);
  const index = keys.indexOf(sizeKey);
  if (index < 0) return nearestSizeKey(model, frame);
  return keys[Math.min(keys.length - 1, Math.max(0, index + direction))];
}

/**
 * 前傾角を1段変える。ハンドルに合わせた角度 (autoAngle) に届くか、またぐときは、そこで止めて自動に戻す。
 * 自動のときの autoAngle は今の角度なので、そこからは手動で離れていく。
 */
export function stepLean({ angle, isAuto, autoAngle }, direction, range) {
  const next = stepValue(angle, direction, range);
  const reachesAuto = !isAuto && (autoAngle - angle) * direction > 0 && (next - autoAngle) * direction >= 0;
  return reachesAuto ? { angle: autoAngle, isAuto: true } : { angle: next, isAuto: false };
}

/**
 * スマホの操作部で動かせる範囲。迷わず選べるよう、よくあるロードバイクの寸法に絞る
 * 詳細設定ではもっと細かく、広く動かせる（index.html のスライダー）
 */
export const PHONE_RANGES = {
  height: { step: 10, min: 1500, max: 1950 },
  saddleHeight: { step: 5, min: 560, max: 880 },
  noseSetback: { step: 5, min: -60, max: 180 },
  crankLength: { step: 2.5, min: 150, max: 180 },
  torsoAngle: { step: 1, min: 20, max: 65 },
  seatstayJoinPct: { step: 5, min: 50, max: 100 },
  stemLength: { step: 10, min: 60, max: 140 },
  spacerHeight: { step: 5, min: 0, max: 50 },
  handleWidth: { step: 20, min: 340, max: 460 },
};

/** 範囲の中に収める。詳細設定で範囲の外にした値は勝手に戻さず、範囲へ近づく向きにだけ動かす */
const keepNear = (value, next, { min, max }) =>
  (next > value ? Math.max(value, Math.min(max, next)) : Math.min(value, Math.max(min, next)));

/** step の倍数にそろえながら1段階進める。1785 から +10 なら 1790 */
export function stepValue(value, direction, range) {
  const { step } = range;
  const next = direction > 0
    ? (Math.floor(value / step) + 1) * step
    : (Math.ceil(value / step) - 1) * step;
  return keepNear(value, next, range);
}

/** そろえずに、いつも同じ幅だけ動かす。前後と高さが連動するサドルのように、値が半端になるもの向け */
export function shiftValue(value, direction, range) {
  return keepNear(value, Math.round((value + direction * range.step) * 10) / 10, range);
}

/** ホイールの段階。1段ごとに見た目の違いがはっきり分かる間隔にする。最後は後輪だけディスク */
export const WHEELS = [
  ...[18, 25, 35, 50, 65, 80].map((rimHeight) => ({ rimHeight, rearDisc: 0 })),
  { rimHeight: 80, rearDisc: 1 },
];

/** いまのホイールの段階。段階にない深さなら -1 */
export const wheelIndex = ({ rimHeight, rearDisc }) =>
  WHEELS.findIndex((w) => (w.rearDisc === rearDisc) && (rearDisc === 1 || w.rimHeight === rimHeight));

/** 次に深い（浅い）段階。段階にない深さからは、その向きで一番近い段階に移る。端なら null */
export function nextWheel(current, direction) {
  const depth = ({ rimHeight, rearDisc }) => (rearDisc ? Infinity : rimHeight);
  const next = direction > 0
    ? WHEELS.find((w) => depth(w) > depth(current))
    : WHEELS.findLast((w) => depth(w) < depth(current));
  return next ?? null;
}

/** 2つの姿の中間。数値だけを補間し、それ以外は行き先の値にする */
export function lerpPose(from, to, t) {
  return Object.fromEntries(Object.entries(to).map(([group, values]) => [
    group,
    Object.fromEntries(Object.entries(values).map(([key, value]) => {
      const start = from[group][key];
      return [key, Number.isFinite(value) && Number.isFinite(start) ? start + (value - start) * t : value];
    })),
  ]));
}
