// ==========================================
// ケイデンス（1分間にクランクを回す数）。見た目の速さだけを変え、関節の角度には影響しない
// ==========================================

// 上限は、サイクリストが出せる最大の回転数 (215.5±8.8rpm) に合わせる。
// 世界レベルの選手の200mスプリントは140〜155rpm
export const CADENCE_RANGE = { min: 0, max: 220, step: 10 };
export const DEFAULT_CADENCE = 0;
/** 0 のまま漕ぎ始めたときの速さ */
export const STARTING_CADENCE = 80;

/** 端末に残した値。範囲の外や、読めない値なら初期値 */
export function parseCadence(saved) {
  const cadence = Number(saved);
  return cadence >= CADENCE_RANGE.min && cadence <= CADENCE_RANGE.max ? cadence : DEFAULT_CADENCE;
}

/** 1秒に回る角度 (度) */
export const degPerSecond = (cadence) => cadence * 6;
