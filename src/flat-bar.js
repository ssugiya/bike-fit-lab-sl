// ==========================================
// フラットバーの形と握る位置（DOM や Three.js に依存しない・単位 mm）
// 曲がりが小さければMTB、大きければ手前へ引いた街乗りのハンドルになる
// ==========================================

const GRIP_LENGTH = 135;
const CENTER_HALF = 42; // ステムに挟まれる、まっすぐな部分の半分
const MIDDLE_SHARE = 0.35; // 中央からグリップまでは、握る部分よりゆるく曲がる
const HAND_SHARE = 0.6; // 大きく曲がったグリップには、手を斜めに置く

const rad = (deg) => (deg * Math.PI) / 180;

/**
 * 右半分の形。座標はクランプの中心から、x = 前, y = 上, z = 外側
 * points: 中央から端まで / grip: 握る所の中心 / handYaw: 手を外へ向ける角度 (rad)
 */
export function flatBarShape({ handleWidth, barRise = 0, barSweep = 0, handleAngle = 0 }) {
  const half = handleWidth / 2;
  const sweep = rad(barSweep);
  const length = Math.min(GRIP_LENGTH, half - CENTER_HALF - 25);
  const startZ = half - length * Math.cos(sweep);
  const startX = -(startZ - CENTER_HALF) * Math.tan(sweep * MIDDLE_SHARE);
  const [cos, sin] = [Math.cos(rad(handleAngle)), Math.sin(rad(handleAngle))];
  const place = (x, y, z) => ({ x: x * cos - y * sin, y: x * sin + y * cos, z });
  const along = (d) => place(startX - Math.sin(sweep) * d, barRise, startZ + Math.cos(sweep) * d);
  const riseTo = CENTER_HALF + (startZ - CENTER_HALF) * 0.6;
  return {
    points: [place(0, 0, 0), place(0, 0, CENTER_HALF), place(-(riseTo - CENTER_HALF) * Math.tan(sweep * MIDDLE_SHARE), barRise * 0.85, riseTo), along(0), along(length * 0.5), along(length)],
    gripStart: along(0),
    gripEnd: along(length),
    grip: along(length * 0.52),
    handYaw: sweep * HAND_SHARE,
  };
}
