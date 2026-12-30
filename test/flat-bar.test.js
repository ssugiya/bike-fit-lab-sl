import test from 'node:test';
import assert from 'node:assert/strict';
import { flatBarShape } from '../src/flat-bar.js';
import { gripsOf, TARGET_ELBOW_FLEX_DEG } from '../src/kinematics.js';
import { barSetup, roadParts, DEFAULT_SETUP } from '../src/defaults.js';
import { standingPose, DANCE_STYLES } from '../src/dance.js';
import { assertClose, simulate } from './helpers.js';

const shapeOf = (setup) => flatBarShape({ handleWidth: 700, barRise: 20, barSweep: 8, ...setup });

test('フラットバーの端は、幅と高さの設定どおりに置かれる', () => {
  for (const handleWidth of [340, 600, 800]) {
    for (const barSweep of [0, 30, 75]) {
      const { gripEnd, points } = shapeOf({ handleWidth, barSweep, barRise: 60 });
      assertClose(assert, gripEnd.z, handleWidth / 2, 0.01, `幅${handleWidth} 曲がり${barSweep}`);
      assertClose(assert, gripEnd.y, 60, 0.01, '高さ');
      // 中央から端まで、外へ進み続ける（折り返して重ならない）
      points.forEach((p, i) => assert.ok(i === 0 || p.z > points[i - 1].z, `幅${handleWidth} 曲がり${barSweep} 点${i}`));
    }
  }
});

test('手前への曲がりが大きいほど、握る所が手前に来る', () => {
  const xs = [0, 8, 30, 60, 75].map((barSweep) => shapeOf({ barSweep }).grip.x);
  xs.forEach((x, i) => assert.ok(i === 0 || x < xs[i - 1]));
});

test('フラットバーでは、設定に残った握り方によらず端のグリップを握る', () => {
  for (const gripMode of ['hoods', 'drops', 'auto', 'flat']) {
    const { landmarks, bike, setup } = simulate({ setup: { barType: 1, handleWidth: 620, gripMode } });
    assert.equal(landmarks.gripUsed, 'flat', gripMode);
    const { grip } = flatBarShape(setup);
    const toGrip = Math.hypot(landmarks.gripR.x - bike.StemTip.x - grip.x, landmarks.gripR.z - grip.z);
    assertClose(assert, toGrip, 18, 0.1, '手のひらから棒の中心まで');
    assert.equal(landmarks.gripL.z, -landmarks.gripR.z);
    assertClose(assert, landmarks.elbowFlexionDeg, TARGET_ELBOW_FLEX_DEG, 0.5, '自動の前傾で、肘が目標の角度になる');
  }
  assert.deepEqual(gripsOf({ barType: 1, aeroBar: 0 }), ['flat']);
  assert.deepEqual(gripsOf({ barType: 1, aeroBar: 1 }), ['flat', 'aero']);
});

test('ドロップハンドルの上を握る位置は、フラットバーの設定に左右されない', () => {
  const at = (setup) => simulate({ setup: { gripMode: 'flat', ...setup } }).landmarks.gripR;
  assert.deepEqual(at({ barRise: 100, barSweep: 60 }), at({}));
});

test('ハンドルの形を替えると幅と握り方が合い、完成車を選ぶとドロップに戻る', () => {
  const flat = { ...DEFAULT_SETUP, ...barSetup(1, DEFAULT_SETUP) };
  assert.deepEqual([flat.barType, flat.gripMode, flat.handleWidth], [1, 'flat', 600]);
  const road = { ...flat, ...roadParts(flat) };
  assert.deepEqual([road.barType, road.gripMode, road.handleWidth], [0, 'hoods', 400]);
  // もともとドロップなら、幅も握り方も変えない
  assert.deepEqual({ ...DEFAULT_SETUP, ...roadParts({ ...DEFAULT_SETUP, gripMode: 'drops' }) }, DEFAULT_SETUP);
});

test('ハンドルが近く高い自転車で立っても、上体が後ろへ反らない', () => {
  const frame = { stack: 560, reach: 330, headTubeAngle: 69, headTubeLength: 190, seatTubeAngle: 69, bbDrop: 50, chainstayLength: 470, forkOffset: 55 };
  const { setup, rider, landmarks } = simulate({ frame, setup: { barType: 1, handleWidth: 560, barRise: 70, barSweep: 60, spacerHeight: 130, stemLength: 50, stemAngle: 15 } });
  for (const style of Object.values(DANCE_STYLES)) assert.ok(standingPose(setup, rider, landmarks, -289, style).torsoAngle < 80);
});
