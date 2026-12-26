import { readFileSync } from 'node:fs';
import {
  computeBikeGeometry,
  computeRiderLandmarks,
  solveTorsoAngle,
  computePedalingFrame,
  evaluateJointFit,
} from '../kinematics.js';
import {
  DEFAULT_FRAME,
  DEFAULT_SETUP,
  DEFAULT_RIDER,
  HIP_SADDLE_OFFSET_Y,
  deriveFromHeight,
} from '../defaults.js';

export const models = JSON.parse(readFileSync(new URL('../frames.json', import.meta.url), 'utf8')).models;
export const allSizes = models.flatMap((m) =>
  Object.entries(m.sizes).map(([size, geometry]) => ({ id: m.id, size, geometry })));

export function frameOf(id, size) {
  return allSizes.find((s) => s.id === id && s.size === size).geometry;
}

/** 画面と同じ順序で計算する。上書きしたい値だけを渡す */
export function simulate({ frame = {}, setup = {}, rider = {} } = {}) {
  const f = { ...DEFAULT_FRAME, ...frame };
  const s = { ...DEFAULT_SETUP, ...setup };
  const r = { ...DEFAULT_RIDER, ...rider };
  const bike = computeBikeGeometry(f, s);
  if (r.torsoMode === 'auto') r.torsoAngle = solveTorsoAngle(bike, s, r, HIP_SADDLE_OFFSET_Y);
  const landmarks = computeRiderLandmarks(bike, s, r, HIP_SADDLE_OFFSET_Y);
  return {
    bike,
    landmarks,
    setup: s,
    rider: r,
    fit: evaluateJointFit(s, r, landmarks),
    pedalAt: (deg) => computePedalingFrame(s, r, landmarks, deg),
  };
}

/** 身長スライダーを動かして、フレームを選んだ状態 */
export function simulateHeight(height, id, size) {
  const { crankLength = DEFAULT_SETUP.crankLength, ...frame } = frameOf(id, size);
  const derived = deriveFromHeight(height, crankLength);
  return simulate({ frame, setup: { ...derived.setup, crankLength }, rider: derived.rider });
}

export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

export function assertClose(assert, actual, expected, tolerance, message) {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${message}: 期待値 ${expected} ± ${tolerance}, 実際 ${actual}`,
  );
}
