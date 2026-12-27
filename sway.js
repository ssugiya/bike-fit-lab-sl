// ==========================================
// 漕ぐ動きに合わせた上半身の揺れ（DOM・Three.js に依存しない）
// 見た目だけに使い、関節の角度などの計測は揺れない姿勢で行う
// ==========================================

// 上体の傾きはクランク1回転に1往復、左右の踏み込みごとの動きは1回転に2往復
// （走行中の計測: Multibody Syst Dyn 25:225-244）。大きさは見た目で決めた値で、
// 大きくするとサドルが高すぎて腰が揺れている人に見える
const LATERAL_MM = 6;
// 肩が腕の向きに動くと、伸びぎみの肘は2〜3倍に大きく動く。上下と傾きは控えめにし、主に左右へ動かす
const BOB_MM = 0.5;

/** 左右の動きのうち、肩の線ごと傾ける割合。残りは肩を水平に保ったままずらす */
export const ROLL_SHARE = 0.3;

/** 頭が肩につられて動く割合。向きは変えない。小さいと、頭だけがその場に残って鶏のように見える */
export const HEAD_FOLLOW = 0.7;

const FADE_MS = 400;

/** 肩のずれ (mm)。pedalAngle は右ペダルの向き（0 = 真ん前、ラジアン）。lateral は右が正で、踏み込む側へ寄る */
export const shoulderSway = (pedalAngle) => ({
  lateral: LATERAL_MM * Math.cos(pedalAngle),
  bob: BOB_MM * Math.cos(2 * pedalAngle),
});

/** 揺れの強さ (0〜1) を、急に始まったり止まったりしないように進める */
export function fadeSway(amount, isOn, elapsedMs) {
  const step = elapsedMs / FADE_MS;
  return isOn ? Math.min(1, amount + step) : Math.max(0, amount - step);
}
