// ==========================================
// 乗り手の体型。モデルA = 0、モデルB = 1。切り替えの途中は間の値になる
// 見た目だけの形で、関節の位置と長さは変えない。どれも見た目で決めた値
// ==========================================
import { loftGeometry } from './meshes.js';

const lerp = (a, b, t) => a + (b - a) * t;

// [股関節からの割合, 前後の半径, 左右の半径, 胸側のふくらみ]。肩に近い段の左右は、肩幅の半分に対する割合
const HIP_ROWS = {
  a: [[0, 72, 108, 0], [0.16, 76, 107, 0], [0.35, 82, 106, 0], [0.48, 89, 114, 0]],
  b: [[0, 74, 116, 0], [0.16, 77, 113, 0], [0.35, 72, 95, 0], [0.48, 71, 90, 0]],
};
const CHEST_ROWS = {
  a: [[0.6, 96, 0.67, 0], [0.72, 100, 0.76, 0], [0.86, 94, 0.88, 0], [0.98, 74, 0.94, 0], [1.08, 46, 0.4, 0]],
  b: [[0.6, 76, 0.56, 8], [0.72, 82, 0.66, 26], [0.86, 80, 0.81, 12], [0.98, 64, 0.92, 0], [1.08, 40, 0.38, 0]],
};
const mixRows = ({ a, b }, body) => a.map((row, i) => row.map((value, j) => lerp(value, b[i][j], body)));

/** 胴の断面の列 [股関節からの割合, 前後の半径, 左右の半径, 胸側のふくらみ] */
export const torsoProfile = (shoulderHalf, body = 0) => [
  ...mixRows(HIP_ROWS, body),
  ...mixRows(CHEST_ROWS, body).map(([t, rx, share, front]) => [t, rx, share * shoulderHalf, front]),
];

/** モデルBの太さ。モデルAを1とする */
const GIRTH_B = { thigh: 0.96, shin: 0.92, arm: 0.86, neck: 0.86, head: 0.95, pelvis: 1.06 };
export const girthOf = (part, body = 0) => lerp(1, GIRTH_B[part], body);

export const HAIR_COLOR = '#3b2b24';
// ヘルメットの後ろの縁の下から、後ろへ流れる束ねた髪 [x, y, 半径]。原点は頭の中心
const HAIR = [[-66, -14, 20], [-98, -22, 17], [-130, -44, 28], [-160, -86, 26], [-174, -134, 8]];

export function createHairGeometry() {
  const rings = HAIR.map(([x, y, radius], i) => {
    const [px, py] = HAIR[Math.max(0, i - 1)];
    const [nx, ny] = HAIR[Math.min(HAIR.length - 1, i + 1)];
    const length = Math.hypot(nx - px, ny - py);
    const [dx, dy] = [(nx - px) / length, (ny - py) / length];
    return Array.from({ length: 6 }, (_, k) => {
      const a = (k / 6) * Math.PI * 2;
      const f = Math.sin(a) * radius;
      return { x: x + dy * f, y: y - dx * f, z: Math.cos(a) * radius * 0.9 };
    });
  });
  return loftGeometry([rings]);
}
