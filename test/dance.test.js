import test from 'node:test';
import assert from 'node:assert/strict';
import { frameOf } from './helpers.js';
import { DEFAULT_RIDER, DEFAULT_SETUP, deriveFromHeight } from '../src/defaults.js';
import {
  ELBOW_BEND_DIR, computeBikeGeometry, computePedalingFrame, computeRiderLandmarks, solve2LinkIK3D, solveTorsoAngle,
} from '../src/kinematics.js';
import { DANCE_STYLES, danceMotion, rollAbout, standingPoses } from '../src/dance.js';

const RIDERS = [['44', 1500], ['54', 1780], ['61', 1950]];

/** 1回転の間の、膝の角度と肘の曲がり */
function ride(size, height, style, slope = 0) {
  const frame = frameOf('tarmac_sl8', size);
  const derived = deriveFromHeight(height, 170);
  const rider = { ...DEFAULT_RIDER, ...derived.rider, height };
  const setup = { ...DEFAULT_SETUP, ...derived.setup };
  const bike = computeBikeGeometry(frame, setup);
  rider.torsoAngle = solveTorsoAngle(bike, setup, rider);
  const seated = computeRiderLandmarks(bike, setup, rider);
  const groundY = frame.bbDrop - setup.wheelOuterRadius;
  const pose = standingPoses(setup, rider, seated, groundY, style)(slope);
  const torso = (pose.torsoAngle * Math.PI) / 180;
  const steps = Array.from({ length: 72 }, (_, i) => {
    const { PedalR } = computePedalingFrame(setup, rider, seated, i * 5);
    const { bodyRoll, bob } = danceMotion(Math.atan2(PedalR.y, PedalR.x), style);
    const hipR = rollAbout({ x: pose.hip.x, y: pose.hip.y + bob, z: seated.hipR.z }, bodyRoll, groundY);
    const shoulder = rollAbout({
      x: pose.hip.x + Math.cos(torso) * rider.torsoLength,
      y: pose.hip.y + Math.sin(torso) * rider.torsoLength + bob,
      z: seated.shoulderR.z,
    }, bodyRoll, groundY);
    const arm = solve2LinkIK3D(shoulder, seated.gripR, rider.upperArmLength, rider.forearmLength, ELBOW_BEND_DIR);
    const leg = computePedalingFrame(setup, rider, { ...seated, hipR }, i * 5).kneeIK_R;
    return { knee: leg.interiorAngleDeg, legOk: !leg.overreach, armOk: !arm.overreach && !arm.tooClose };
  });
  return { pose, seated, steps };
}

test('体格や姿勢が違っても、手はハンドルに、足はペダルに届き続ける', () => {
  for (const [name, style] of Object.entries(DANCE_STYLES)) {
    for (const [size, height] of RIDERS) {
      const { steps } = ride(size, height, style);
      assert.ok(steps.every((s) => s.legOk && s.armOk), `${name} ${height}`);
      assert.ok(Math.max(...steps.map((s) => s.knee)) < 163, `${name} ${height}`);
    }
  }
});

test('腰はサドルより前に出て、アタックでは上体がより伏せる', () => {
  for (const [size, height] of RIDERS) {
    const standing = ride(size, height, DANCE_STYLES.standing);
    const attack = ride(size, height, DANCE_STYLES.attack);
    assert.ok(standing.pose.hip.x > standing.seated.HipCenter.x + 100);
    assert.ok(attack.pose.torsoAngle < standing.pose.torsoAngle - 10);
  }
});

test('自転車は踏み込む足と反対へ傾き、体はその逆に起き上がる', () => {
  const rightDown = danceMotion(0, DANCE_STYLES.standing);
  const leftDown = danceMotion(Math.PI, DANCE_STYLES.standing);
  assert.ok(rightDown.lean < 0 && leftDown.lean > 0);
  assert.ok(rightDown.bodyRoll > 0);
  assert.ok(Math.abs(rightDown.lean + leftDown.lean) < 1e-9);
});

test('坂では、水平な地面に対してまっすぐ立つよう、上りは腰を前へ、下りは後ろへ動かす', () => {
  for (const [name, style] of Object.entries(DANCE_STYLES)) {
    for (const [size, height] of RIDERS) {
      const flat = ride(size, height, style).pose.hip;
      for (const slope of [0.03, 0.07, 0.11, 0.148, -0.03, -0.07, -0.11, -0.148]) {
        const { pose: { hip }, steps } = ride(size, height, style, slope);
        assert.ok((hip.x - flat.x) * Math.sign(slope) > flat.y * Math.abs(slope) * 0.8, `${name} ${height} ${slope}`);
        assert.ok(steps.every((s) => s.legOk && s.armOk), `${name} ${height} ${slope}`);
      }
    }
  }
});
