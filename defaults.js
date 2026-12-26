// ==========================================
// 初期値と、身長から求める体型の初期値 (単位: mm, deg)
// 画面とテストの両方から使うため、DOM や Three.js に依存しない
// ==========================================

export const DEFAULT_FRAME = {
  name: 'Specialized Tarmac SL8 (54)',
  stack: 544,
  reach: 384,
  headTubeAngle: 73.0,
  headTubeLength: 137,
  seatTubeAngle: 74.0,
  seatTubeLength: 473,
  bbDrop: 72,
  chainstayLength: 410,
  forkOffset: 44,
};

export const DEFAULT_SETUP = {
  wheelOuterRadius: 339, // 700x28C (タイヤ幅28mm)
  rimOuterRadius: 311,   // 700C標準
  rimHeight: 50,
  crankLength: 170,
  saddleHeight: 720,
  saddleSetback: 50, // シートチューブ延長線から後方へのオフセット (mm)
  spacerHeight: 20,
  stemLength: 100,
  stemAngle: -6,
  handleReach: 80,
  handleAngle: 0,
  gripMode: 'hoods',
  seatstayJoinPct: 85,
  handleDrop: 125,
  handleWidth: 400,
  qFactor: 150,
};

export const DEFAULT_RIDER = {
  height: 1780,
  inseam: 810,
  thighLength: 437,
  shinLength: 437,
  armLength: 644,
  upperArmLength: 331,
  forearmLength: 313,
  torsoLength: 534,
  torsoAngle: 45,
  torsoMode: 'auto', // 'auto' = 肘の角度から前傾角を逆算 / 'manual' = スライダーの値
  shoulderWidth: 400,
  crankAngle: 90,
  autoRotate: false,
};

// 解剖学的オフセット定数（調整可能）
export const HIP_SADDLE_OFFSET_Y = 60;

// 身長に対する腕の長さの比率。前腕は「肘〜手首」+「手首〜握り」で、入力定義の「肘〜握り」に合わせる。
const UPPER_ARM_RATIO = 0.186;
const ELBOW_TO_WRIST_RATIO = 0.146;
const WRIST_TO_GRIP_RATIO = 0.030; // ASSUMPTION: 身長1780mmで約54mm (WRIST_OFFSET の長さ)。実測して調整
const FOREARM_RATIO = ELBOW_TO_WRIST_RATIO + WRIST_TO_GRIP_RATIO;
export const UPPER_ARM_SHARE = UPPER_ARM_RATIO / (UPPER_ARM_RATIO + FOREARM_RATIO);

/**
 * 身長から体型とサドル高の初期値を求める
 */
export function deriveFromHeight(height) {
  const inseam = Math.round(height * 0.455);
  const upperArmLength = Math.round(height * UPPER_ARM_RATIO);
  const forearmLength = Math.round(height * FOREARM_RATIO);
  return {
    rider: {
      height,
      inseam,
      thighLength: Math.round(inseam * 0.54),
      shinLength: Math.round(inseam * 0.54),
      armLength: upperArmLength + forearmLength,
      upperArmLength,
      forearmLength,
      torsoLength: Math.round(height * 0.30),
    },
    setup: { saddleHeight: Math.round(inseam * 0.885) },
  };
}
