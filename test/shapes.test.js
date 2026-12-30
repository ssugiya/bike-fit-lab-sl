import test from 'node:test';
import assert from 'node:assert/strict';
import { frameTubes, frameDrums, forkSolids, logoQuads, stemRings, tubeSectionAt, octagonRing, loftData } from '../src/shapes.js';
import { DEFAULT_FRAME, DEFAULT_SETUP, wheelsForRoad } from '../src/defaults.js';
import { allSizes, simulate } from './helpers.js';

const TIRE_HALF_WIDTH = 14;
const TIRE_RADIUS = DEFAULT_SETUP.wheelOuterRadius;

const buildTubes = (geometry, seatstayJoinPct = 85) => {
  const { crankLength, ...frame } = geometry;
  const { bike } = simulate({ frame, rider: { torsoMode: 'manual' } });
  return { bike, tubes: frameTubes(bike, { ...frame, seatstayJoinPct }) };
};

/** タイヤの幅の中に入る断面の縁と、タイヤ外周との最小の隙間 */
function ringGap(ring, hub, radius = TIRE_RADIUS, half = TIRE_HALF_WIDTH) {
  let min = Infinity;
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length];
    for (let k = 0; k < 1; k += 0.25) {
      const p = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k };
      if (Math.abs(p.z) < half) min = Math.min(min, Math.hypot(p.x - hub.x, p.y - hub.y) - radius);
    }
  });
  return min;
}

function tireGap(tubes, hub, ...tire) {
  let min = Infinity;
  for (const tube of tubes) {
    for (let t = 0; t <= 1.0001; t += 0.02) {
      min = Math.min(min, ringGap(octagonRing(tubeSectionAt(tube, Math.min(t, 1))), hub, ...tire));
    }
  }
  return min;
}

test('全サイズで、フレームのチューブがタイヤに重ならない', () => {
  const problems = [];
  for (const { id, size, geometry } of allSizes) {
    const { bike, tubes } = buildTubes(geometry);
    for (const [wheel, hub] of [['前輪', bike.FrontHub], ['後輪', bike.RearHub]]) {
      const gap = tireGap(tubes, hub);
      if (gap < 1) problems.push(`${id} ${size} ${wheel} ${gap.toFixed(1)}mm`);
    }
  }
  assert.deepEqual(problems, []);
});

test('全サイズで、フォークが前輪に重ならない', () => {
  const problems = [];
  for (const { id, size, geometry } of allSizes) {
    const { bike } = buildTubes(geometry);
    const [crown, bladeR, bladeL] = forkSolids(bike);
    const gap = Math.min(...crown.map((ring) => ringGap(ring, bike.FrontHub)));
    const bladeZ = Math.min(...[...bladeR, ...bladeL].flat().map((p) => Math.abs(p.z)));
    if (gap < 1 || bladeZ < TIRE_HALF_WIDTH + 1) problems.push(`${id} ${size} クラウン${gap.toFixed(1)}mm ブレード${bladeZ.toFixed(1)}mm`);
  }
  assert.deepEqual(problems, []);
});

test('シートステーの接合位置を変えても、後輪に重ならない', () => {
  for (const pct of [50, 70, 100]) {
    const { bike, tubes } = buildTubes(DEFAULT_FRAME, pct);
    assert.ok(tireGap(tubes, bike.RearHub) >= 1, `接合位置${pct}%`);
  }
});

test('断面をつないだ立体は、すべての面が外を向く', () => {
  const { bike, tubes } = buildTubes(DEFAULT_FRAME);
  const mtb = simulate({ ...MTB, rider: { torsoMode: 'manual' } });
  const mtbTubes = frameTubes(mtb.bike, MTB.frame, mtb.setup);
  assert.ok(mtbTubes.some((t) => t.name === 'yoke'));
  const solids = [...[...tubes, ...mtbTubes].map((t) => t.sections.map(octagonRing)), ...frameDrums(bike), ...forkSolids(bike), ...forkSolids(mtb.bike, mtb.setup)];
  solids.forEach((rings, n) => {
    const { positions: p, indices } = loftData(rings);
    let volume = 0;
    for (let i = 0; i < indices.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => p.slice(indices[i + k] * 3, indices[i + k] * 3 + 3));
      volume += (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
    }
    assert.ok(volume > 0, `立体${n} 体積 ${volume.toFixed(0)}`);
  });
});

test('フォークはヘッドチューブの下端から同じ断面で始まり、下へ伸びる', () => {
  const { bike, tubes } = buildTubes(DEFAULT_FRAME);
  const [crown, ...blades] = forkSolids(bike);
  const headBottom = octagonRing(tubes.find((t) => t.name === 'head').sections[0]);
  crown.at(-1).forEach((p, i) => {
    assert.ok(Math.hypot(p.x - headBottom[i].x, p.y - headBottom[i].y, p.z - headBottom[i].z) < 0.01);
  });
  const meanY = (ring) => ring.reduce((sum, p) => sum + p.y, 0) / ring.length;
  assert.ok(meanY(crown[0]) < bike.HT_bottom.y - 15);
  // ブレードの断面がねじれていない（前縁の頂点は、どの断面でも前側にある）
  blades.slice(0, 2).flat().forEach((ring) => assert.ok(ring[1].x > ring[5].x));
});

test('ロゴは左右それぞれ外側を向く', () => {
  const { tubes } = buildTubes(DEFAULT_FRAME);
  const quads = logoQuads(tubes.find((t) => t.name === 'down'));
  assert.equal(quads.length, 12);
  for (const [a, b, c] of quads) {
    const normalZ = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    assert.ok(normalZ * a.z > 0);
  }
});

test('スペーサーとステムは、設定できる範囲の両端でも曲がりの内側が崩れて見えない', () => {
  for (const spacerHeight of [0, 20, 50]) {
    for (const stemLength of [60, 100, 140]) {
      for (const stemAngle of [-17, -6, 6]) {
        const { bike } = simulate({ setup: { spacerHeight, stemLength, stemAngle } });
        const rings = stemRings(bike);
        const { StemBase, StemTip, HT_top } = bike;
        // 点 p が、スペーサーとステムの内側の角より外へ出ているか（太さの半分は最大23mm）
        const inFront = (p, from, to) =>
          ((p.x - StemBase.x) * (to.y - from.y) - (p.y - StemBase.y) * (to.x - from.x)) / Math.hypot(to.x - from.x, to.y - from.y);
        const isVisible = (p) => Math.min(inFront(p, HT_top, StemBase), inFront(p, StemBase, StemTip)) > 23;
        const label = `スペーサー${spacerHeight} ステム${stemLength}mm ${stemAngle}°`;
        const center = (ring) => ring.reduce((c, p) => ({ x: c.x + p.x / 8, y: c.y + p.y / 8 }), { x: 0, y: 0 });
        for (let i = 1; i < rings.length; i++) {
          const a = center(rings[i - 1]);
          const b = center(rings[i]);
          rings[i].forEach((p, k) => {
            const q = rings[i - 1][k];
            // 角を立てると内側の断面は交差する。部品の中に隠れていれば問題ない
            const crosses = (p.x - q.x) * (b.x - a.x) + (p.y - q.y) * (b.y - a.y) <= 0;
            assert.ok(!crosses || (!isVisible(p) && !isVisible(q)), `${label} 断面${i}`);
          });
        }
      }
    }
  }
});

const MTB = {
  frame: { stack: 620, reach: 450, headTubeAngle: 65.5, headTubeLength: 110, seatTubeAngle: 75.5, seatTubeLength: 420, bbDrop: 38, chainstayLength: 435, forkOffset: 44 },
  setup: { rimOuterRadius: 311, wheelOuterRadius: 371 }, // 60-622
};

test('MTBの寸法では、太いタイヤでもフレームとフォークに重ならない', () => {
  const { bike, setup } = simulate({ ...MTB, rider: { torsoMode: 'manual' } });
  const tire = [setup.wheelOuterRadius, 30];
  const tubes = frameTubes(bike, MTB.frame, setup);
  assert.ok(tireGap(tubes, bike.RearHub, ...tire) >= 1, '後輪');
  assert.ok(tireGap(tubes, bike.FrontHub, ...tire) >= 1, '前輪');
  const [crown, bladeR, bladeL] = forkSolids(bike, setup);
  assert.ok(Math.min(...crown.map((ring) => ringGap(ring, bike.FrontHub, ...tire))) >= 1, 'クラウン');
  assert.ok([...bladeR, ...bladeL].flat().every((p) => Math.abs(p.z) > 31), 'ブレード');
});

test('トップチューブは前後を別々に下げられ、下げすぎてもつなぎ目はチューブの上に残る', () => {
  const { bike } = buildTubes(DEFAULT_FRAME);
  const top = (drops) => frameTubes(bike, { ...DEFAULT_FRAME, ...drops }).find((t) => t.name === 'top');
  const base = top({});
  const lowRear = top({ topTubeRearDrop: 200 });
  assert.deepEqual(lowRear.start, base.start);
  assert.ok(Math.abs(Math.hypot(lowRear.end.x - base.end.x, lowRear.end.y - base.end.y) - 200) < 0.01);
  const lowest = top({ topTubeFrontDrop: 999, topTubeRearDrop: 999 });
  assert.ok(lowest.start.y > bike.HT_bottom.y);
  assert.ok(lowest.end.y > 40);
});

test('完成車を選ぶと、ロードに入らない車輪だけが標準に戻る', () => {
  const standard = { wheelOuterRadius: 339, rimOuterRadius: 311 };
  assert.deepEqual(wheelsForRoad({ wheelOuterRadius: 371, rimOuterRadius: 311 }), standard);
  assert.deepEqual(wheelsForRoad({ wheelOuterRadius: 330, rimOuterRadius: 295 }), standard);
  const slim = { wheelOuterRadius: 336, rimOuterRadius: 311 };
  assert.deepEqual(wheelsForRoad(slim), slim);
});

test('32インチのロードも、それに合わせた寸法なら車輪に重ならない', () => {
  const frame = { ...DEFAULT_FRAME, stack: 600, headTubeLength: 100, headTubeAngle: 72, bbDrop: 85, chainstayLength: 445, forkOffset: 50 };
  const { bike, setup } = simulate({ frame, setup: { rimOuterRadius: 343, wheelOuterRadius: 373 }, rider: { torsoMode: 'manual' } }); // 30-686
  const tire = [setup.wheelOuterRadius, 15];
  const tubes = frameTubes(bike, frame, setup);
  assert.ok(tireGap(tubes, bike.RearHub, ...tire) >= 1, '後輪');
  assert.ok(tireGap(tubes, bike.FrontHub, ...tire) >= 1, '前輪');
  assert.ok(Math.min(...forkSolids(bike, setup)[0].map((ring) => ringGap(ring, bike.FrontHub, ...tire))) >= 1, 'クラウン');
});
