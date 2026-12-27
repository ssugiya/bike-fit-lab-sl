// ==========================================
// ケイデンス（1分間にクランクを回す数）。見た目の速さだけを変え、関節の角度には影響しない
// ==========================================

export const CADENCE_RANGE = { min: 60, max: 120, step: 5 };
export const DEFAULT_CADENCE = 80;

/** 端末に残した値。範囲の外や、読めない値なら初期値 */
export function parseCadence(saved) {
  const cadence = Number(saved);
  return cadence >= CADENCE_RANGE.min && cadence <= CADENCE_RANGE.max ? cadence : DEFAULT_CADENCE;
}

/** 1秒に回る角度 (度) */
export const degPerSecond = (cadence) => cadence * 6;
