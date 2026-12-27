// ==========================================
// 膝が深く曲がるときの助言。クランクを替える前に、体に合うサイズで解決しないかを確かめる
// ==========================================
import { changeCrankLength } from './defaults.js';
import { computeBikeGeometry, computeRiderLandmarks, findKneeExtremes, KNEE_MIN_LIMITS } from './kinematics.js';
import { orderedSizeKeys } from './selection.js';

/**
 * 完成車のクランクが今より短く、膝の曲がりが緑になる、一番近い小さいサイズ。なければ null。
 * 一覧にないサイズ（カスタム）や、クランク長が公表されていないサイズからは勧めない
 */
export function findSmallerSize(model, sizeKey, { frame, setup, rider }) {
  if (!model) return null;
  const keys = orderedSizeKeys(model);
  for (const key of keys.slice(0, Math.max(0, keys.indexOf(sizeKey))).reverse()) {
    const { crankLength, ...geometry } = model.sizes[key];
    if (!(crankLength < setup.crankLength)) continue;
    const nextSetup = { ...setup, ...changeCrankLength(setup, crankLength) };
    const bike = computeBikeGeometry({ ...frame, ...geometry }, nextSetup);
    const { kneeDeg } = findKneeExtremes(nextSetup, rider, computeRiderLandmarks(bike, nextSetup, rider)).min;
    if (Math.round(kneeDeg) >= KNEE_MIN_LIMITS.low) return { sizeKey: key, crankLength };
  }
  return null;
}
