// ==========================================
// フレーム外観の断面と配置（描画専用・単位 mm）
// 寸法計算には影響しない。DOM や Three.js に依存せず、タイヤとの隙間をテストできる
// ==========================================

const add = (a, b, s = 1) => ({ x: a.x + b.x * s, y: a.y + b.y * s, z: (a.z ?? 0) + (b.z ?? 0) * s });
const sub = (a, b) => add(a, b, -1);
const lerp = (a, b, t) => a + (b - a) * t;
const lerpPoint = (a, b, t) => add(a, sub(b, a), t);
const cross = (a, b) => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
const normalize = (v) => {
  const l = Math.hypot(v.x, v.y, v.z);
  return { x: v.x / l, y: v.y / l, z: v.z / l };
};
const Z_AXIS = { x: 0, y: 0, z: 1 };

/** 進行方向 dir の断面に張る軸。fore は dir の右手側（ダウンチューブなら前輪側）、side は +Z 側 */
export function sectionAxes(dir) {
  const fore = normalize(cross(dir, Z_AXIS));
  return { fore, side: normalize(cross(fore, dir)) };
}

/**
 * 角を落とした八角形の断面。前縁は細く、後縁は平らな面を広く残す
 * depth: 側面から見た厚み / width: 左右幅
 */
export function octagonRing({ point, fore, side, depth, width }) {
  const d = depth / 2;
  const w = width / 2;
  return [
    [d * 0.5, w], [d, w * 0.4], [d, -w * 0.4], [d * 0.5, -w],
    [-d * 0.65, -w], [-d, -w * 0.6], [-d, w * 0.6], [-d * 0.65, w],
  ].map(([f, s]) => add(add(point, fore, f), side, s));
}

/** 頂点数が同じ断面の列を、両端にふたをした立体にする */
export function loftData(rings) {
  const sides = rings[0].length;
  const positions = rings.flat().flatMap((p) => [p.x, p.y, p.z]);
  const indices = [];
  for (let s = 0; s < rings.length - 1; s++) {
    for (let i = 0; i < sides; i++) {
      const a = s * sides + i;
      const b = s * sides + ((i + 1) % sides);
      indices.push(a, b, a + sides, b, b + sides, a + sides);
    }
  }
  const top = (rings.length - 1) * sides;
  for (let i = 1; i < sides - 1; i++) {
    indices.push(0, i + 1, i, top, top + i, top + i + 1);
  }
  return { positions, indices };
}

/** 始点と終点を結ぶチューブ。profile: [位置 0〜1, 厚み, 左右幅, fore 方向へのずらし量] */
function tube(name, start, end, profile) {
  const { fore, side } = sectionAxes(normalize(sub(end, start)));
  const sections = profile.map(([t, depth, width, shift = 0]) => ({
    t, depth, width, fore, side, point: add(lerpPoint(start, end, t), fore, shift),
  }));
  return { name, start, end, fore, side, sections };
}

/** チューブの途中の断面 */
export function tubeSectionAt(tube_, t) {
  const { sections } = tube_;
  const i = Math.max(1, sections.findIndex((s) => s.t >= t));
  const a = sections[i - 1];
  const b = sections[i];
  const k = (t - a.t) / (b.t - a.t);
  return {
    ...a,
    t,
    point: lerpPoint(a.point, b.point, k),
    depth: lerp(a.depth, b.depth, k),
    width: lerp(a.width, b.width, k),
  };
}

// ヘッドの幅は上下で変えず、トップチューブとダウンチューブの前端も同じ幅にする。側面が1つの平面になり、継ぎ目が目立たない
const HEAD_WIDTH = 46;
const HEAD_BOTTOM = { depth: 58, width: HEAD_WIDTH };
const HUB_HALF_WIDTH = 65;
const BB_HALF_WIDTH = 36;

const ROAD_WHEEL = { wheelOuterRadius: 339, rimOuterRadius: 311 };
const tireHalfWidth = ({ wheelOuterRadius, rimOuterRadius }) => (wheelOuterRadius - rimOuterRadius) / 2;

/**
 * 後輪を左右から挟むステーの、前端の左右位置。太いタイヤでは、タイヤの外周の位置で触れないところまで広げる
 * max: 前端がフレームから離れてしまわない限度
 */
function stayStartZ(length, endZ, tubeWidth, { min, max }, wheel) {
  const t = Math.max(0, Math.min(0.9, (length - wheel.wheelOuterRadius) / length));
  const needed = tireHalfWidth(wheel) + 1 + tubeWidth / 2;
  return Math.max(min, Math.min(max, (needed - endZ * t) / (1 - t)));
}

/**
 * 一般的なカーボンロードを想定したフレームのチューブ。太さは試作値で、特定の車種の実寸ではない
 */
export function frameTubes(bike, { headTubeLength, seatTubeLength, seatstayJoinPct = 85, topTubeFrontDrop = 0, topTubeRearDrop = 0 }, wheel = ROAD_WHEEL) {
  const { BB, HT_top, HT_bottom, dirHT, ST_top, dirST, RearHub } = bike;

  // 実車と同じく、ダウンチューブはヘッド下端より上につなぐ。下端に合わせると前輪に重なる
  const downTubeUp = Math.min(40, headTubeLength * 0.5);
  const downTubeEnd = add(HT_bottom, dirHT, -downTubeUp);
  // 接合部の広がり。前輪側は広げず、三角の内側にだけ足す
  const gusset = Math.max(0, Math.min(24, (headTubeLength - 64) * 0.4));

  const stayJoin = add(BB, dirST, seatTubeLength * (seatstayJoinPct / 100));
  const both = (make) => [1, -1].map((s) => make(s));
  const atZ = (p, z) => ({ ...p, z });
  const lengthTo = (p) => Math.hypot(p.x - RearHub.x, p.y - RearHub.y);
  const chainstayZ = stayStartZ(lengthTo(BB), HUB_HALF_WIDTH, 20, { min: 26, max: 38 }, wheel);
  const seatstayZ = stayStartZ(lengthTo(stayJoin), HUB_HALF_WIDTH - 2, 12, { min: 18, max: 40 }, wheel);
  // 太いタイヤのために上端を広げると、シートチューブから離れる。その間を左右の短い部材でつなぐ
  const yokeEnd = lerpPoint(atZ(stayJoin, seatstayZ), atZ(RearHub, HUB_HALF_WIDTH - 2), 0.08);
  const yokes = seatstayZ <= 23 ? [] : both((s) => tube('yoke', atZ(stayJoin, 0), atZ(yokeEnd, s * yokeEnd.z), [[0, 17, 14], [1, 15, 12]]));
  // 下げすぎても、つなぎ目がチューブの外へ出ないようにする
  const topFront = Math.min(20 + topTubeFrontDrop, headTubeLength - 20);
  const topRear = Math.min(13 + topTubeRearDrop, seatTubeLength - 60);

  return [
    tube('head', HT_bottom, HT_top, [[0, HEAD_BOTTOM.depth, HEAD_BOTTOM.width], [1, 48, HEAD_WIDTH]]),
    tube('down', BB, downTubeEnd, [
      [0, 64, 54],
      [0.5, 52, 40],
      [0.84, 53, 40],
      [1, 55 + gusset, HEAD_WIDTH, -gusset / 2],
    ]),
    tube('top', add(HT_top, dirHT, topFront), add(ST_top, dirST, -topRear), [
      [0, 36 + gusset / 2, HEAD_WIDTH, -gusset / 4],
      [0.2, 33, 38],
      [1, 23, 29],
    ]),
    // 後輪との隙間を取るため、断面を少し前へ寄せる
    tube('seat', BB, ST_top, [[0, 48, 40, 5], [0.45, 38, 34, 4], [1, 35, 32, 0]]),
    ...both((s) => tube('chainstay', atZ(BB, s * chainstayZ), atZ(RearHub, s * HUB_HALF_WIDTH), [
      [0, 32, 20], [0.4, 26, 16], [1, 18, 13],
    ])),
    ...both((s) => tube('seatstay', atZ(stayJoin, s * seatstayZ), atZ(RearHub, s * (HUB_HALF_WIDTH - 2)), [
      [0, 17, 12], [1, 13, 10],
    ])),
    ...yokes,
  ];
}

/** Z 軸方向に伸びる八角柱の断面列（BBシェルと後端に使う） */
function drumRings(center, radius, zFrom, zTo) {
  const ring = (z) => Array.from({ length: 8 }, (_, i) => {
    const a = ((i + 0.5) / 8) * Math.PI * 2;
    return { x: center.x + Math.cos(a) * radius, y: center.y + Math.sin(a) * radius, z };
  });
  return [ring(zFrom), ring(zTo)];
}

export function frameDrums(bike) {
  return [
    drumRings(bike.BB, 31, -BB_HALF_WIDTH, BB_HALF_WIDTH),
    ...[1, -1].map((s) =>
      drumRings(bike.RearHub, 17, s * HUB_HALF_WIDTH - 5, s * HUB_HALF_WIDTH + 5)),
  ];
}

/** フォーク。クラウンからブレードまで、肩が張り出さない幅でつなぐ */
export function forkSolids({ HT_bottom, dirHT, FrontHub }, wheel = ROAD_WHEEL) {
  const crownHeight = 22;
  const bladeZ = Math.max(28, tireHalfWidth(wheel) + 14); // ブレード上端の中心。タイヤとの隙間を残す
  const { fore, side } = sectionAxes({ x: -dirHT.x, y: -dirHT.y, z: 0 }); // dirHT は下向き。ヘッドチューブの断面と向きを揃える
  const crownEnd = add(HT_bottom, dirHT, crownHeight);
  const crown = [
    { point: crownEnd, fore, side, depth: 60, width: (bladeZ + 11) * 2 },
    { point: add(HT_bottom, dirHT, 8), fore, side, depth: 60, width: 62 },
    { point: HT_bottom, fore, side, ...HEAD_BOTTOM },
  ];
  // ブレード上端はクラウン底面と同じ面に置き、段差をなくす
  const blades = [1, -1].map((s) => {
    const top = { ...crownEnd, z: s * bladeZ };
    const { sections } = tube('blade', { ...FrontHub, z: s * 53 }, top, [[0, 26, 11], [0.6, 42, 17], [1, 60, 22]]);
    return [...sections.slice(0, -1), { point: top, fore, side, depth: 60, width: 22 }];
  });
  const dropouts = [1, -1].map((s) => drumRings(FrontHub, 15, s * 53 - 6, s * 53 + 6));
  return [...[crown, ...blades].map((sections) => sections.map(octagonRing)), ...dropouts];
}

/**
 * コラムスペーサーからステムまでを1本でつなぐ断面の列。角は曲線で曲げる
 * スペーサーが短いときは、曲がり始めをヘッドチューブの中に隠す
 */
export function stemRings({ HT_top, dirHT, StemBase, StemTip }) {
  const up = { x: -dirHT.x, y: -dirHT.y, z: 0 };
  const stem = sub(StemTip, StemBase);
  const length = Math.hypot(stem.x, stem.y);
  const forward = normalize(stem);
  const bend = Math.min(10, length * 0.7);
  const start = add(StemBase, up, -bend);
  const end = add(StemBase, forward, bend);

  const sections = [];
  const spacer = sub(start, HT_top);
  if (spacer.x * up.x + spacer.y * up.y > 1) sections.push({ point: HT_top, dir: up, depth: 46, width: 42 });
  const STEPS = 6;
  for (let i = 0; i <= STEPS; i++) {
    const t = i / STEPS;
    sections.push({
      point: lerpPoint(lerpPoint(start, StemBase, t), lerpPoint(StemBase, end, t), t),
      dir: normalize(lerpPoint(up, forward, t)),
      depth: lerp(43, 36, t),
      width: lerp(41, 38, t),
    });
  }
  sections.push({ point: StemTip, dir: forward, depth: 30, width: 36 });
  return sections.map(({ dir, ...section }) => octagonRing({ ...section, ...sectionAxes(dir) }));
}

/** ダウンチューブの側面に沿うロゴ。四角ごとの4頂点を左右の面に並べる */
export function logoQuads(downTube, { count = 6, from = 0.42, to = 0.76, length = 26, height = 22 } = {}) {
  const span = sub(downTube.end, downTube.start);
  const half = length / 2 / Math.hypot(span.x, span.y);
  const quads = [];
  for (let i = 0; i < count; i++) {
    const t = from + ((to - from) * i) / (count - 1);
    [1, -1].forEach((s) => {
      const corner = (dt, h) => {
        const { point, fore, side, width } = tubeSectionAt(downTube, t + dt);
        return add(add(point, fore, h), side, s * (width / 2 + 0.8));
      };
      const quad = [corner(-half, -height / 2), corner(-half, height / 2), corner(half, height / 2), corner(half, -height / 2)];
      quads.push(s > 0 ? quad : quad.reverse());
    });
  }
  return quads;
}
