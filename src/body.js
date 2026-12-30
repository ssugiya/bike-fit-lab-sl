// ==========================================
// 乗り手の体型。モデルA = 0、モデルB = 1。切り替えの途中は間の値になる
// 見た目だけの形で、関節の位置と長さは変えない。どれも見た目で決めた値
// ==========================================
import { loftGeometry } from './meshes.js';

const lerp = (a, b, t) => a + (b - a) * t;

// [股関節からの割合, 前後の半径, 左右の半径, 胸側のふくらみ, 胸と背中の面の幅]
// 肩に近い段の左右は、肩幅の半分に対する割合。面の幅は左右の半径に対する割合で、0.5 が正六角形。肩では広げて、脇が尖らないようにする
// 下の2段はお尻。股関節を中心にした丸みで、太ももの後端 (SHORTS_ROWS) より少し大きくし、脚がどの角度でも突き抜けないようにする
const HIP_ROWS = {
  a: [[-0.13, 44, 72, 0], [-0.05, 88, 108, -14], [0.16, 82, 107, -6], [0.35, 82, 106, 0], [0.48, 89, 114, 0]],
  b: [[-0.13, 46, 78, 0], [-0.05, 90, 116, -14], [0.16, 83, 113, -6], [0.35, 72, 95, 0], [0.48, 71, 90, 0]],
};
const CHEST_ROWS = {
  a: [[0.6, 96, 0.67, 0, 0.52], [0.72, 100, 0.76, 0, 0.58], [0.86, 90, 0.88, 0, 0.68], [0.98, 62, 1.1, 0, 0.8], [1.08, 40, 0.62, 0, 0.72]],
  b: [[0.6, 76, 0.56, 8, 0.52], [0.72, 82, 0.66, 26, 0.58], [0.86, 77, 0.81, 12, 0.68], [0.98, 53, 1.08, 0, 0.8], [1.08, 35, 0.6, 0, 0.72]],
};
const mixRows = ({ a, b }, body) => a.map((row, i) => row.map((value, j) => lerp(value, b[i][j], body)));

/** 胴の断面の列 [股関節からの割合, 前後の半径, 左右の半径, 胸側のふくらみ, 胸と背中の面の幅] */
export const torsoProfile = (shoulderHalf, body = 0) => [
  ...mixRows(HIP_ROWS, body),
  ...mixRows(CHEST_ROWS, body).map(([t, rx, share, front, flat]) => [t, rx, share * shoulderHalf, front, flat]),
];

/** 胴の断面の6つの角 { f: 腹側が正の前後, z: 左右 } */
export const torsoOutline = (rx, rz, front = 0, flat = 0.5) => Array.from({ length: 6 }, (_, i) => {
  const a = (i / 6) * Math.PI * 2;
  const side = i % 3 === 0 ? 1 : flat;
  return { f: Math.sin(a) * (Math.sin(a) > 0 ? rx + front : rx), z: Math.sign(Math.cos(a)) * side * rz };
});

/** 袖の断面 [肩からの割合, 前後の半径, 左右の半径]。付け根は三角筋の丸み */
export const SLEEVE_ROWS = [[-0.11, 30, 25], [0, 52, 45], [0.26, 47, 43], [0.62, 37, 35]];

/** 太ももの、ショーツの断面 [股関節からの割合, 前後の半径, 左右の半径]。後端は股関節を中心にした丸み */
export const SHORTS_ROWS = [[-0.16, 28, 27], [-0.09, 65, 60], [0.12, 81, 75], [0.74, 59, 56]];

/** モデルBの太さ。モデルAを1とする */
const GIRTH_B = { thigh: 0.96, shin: 0.92, arm: 0.86, neck: 0.86, head: 0.95 };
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
