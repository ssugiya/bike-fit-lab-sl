import test from 'node:test';
import assert from 'node:assert/strict';
import { solve2LinkIK3D, saddleSetbackFromNose, findKneeExtremes, kneeOverPedal, slideSaddle, heldTorsoAngle, computeRiderLandmarks, gripWeights, GRIPS, gripsOf, computeAeroBar, headPose, TARGET_ELBOW_FLEX_DEG } from '../src/kinematics.js';
import { DEFAULT_FRAME, DEFAULT_SETUP, deriveFromHeight } from '../src/defaults.js';
import { simulate, simulateHeight, distance, assertClose } from './helpers.js';

const close = (...args) => assertClose(assert, ...args);
const BODIES = [
  [1500, '44'], [1650, '49'], [1780, '54'], [1850, '58'], [1950, '61'],
].map(([height, size]) => ({ name: `${height}mm / ${size}`, sim: simulateHeight(height, 'tarmac_sl8', size) }));

test('2リンクIK: 3-4-5の直角三角形を解ける', () => {
  const ik = solve2LinkIK3D({ x: 0, y: 0, z: 0 }, { x: 500, y: 0, z: 0 }, 300, 400, { x: 0, y: 1, z: 0 });
  close(ik.interiorAngleDeg, 90, 1e-6, '関節の内角');
  close(ik.C.x, 180, 1e-6, '関節のX');
  close(ik.C.y, 240, 1e-6, '関節のY');
});

test('2リンクIK: 届かない目標は到達不可になる', () => {
  const ik = solve2LinkIK3D({ x: 0, y: 0, z: 0 }, { x: 701, y: 0, z: 0 }, 300, 400, { x: 0, y: 1, z: 0 });
  assert.equal(ik.overreach, true);
});

test('骨と足の長さは1周を通して一定', () => {
  for (const { name, sim } of BODIES) {
    const { rider, landmarks } = sim;
    const foot = distance(sim.pedalAt(0).ankleR, sim.pedalAt(0).shoeOriginR);
    for (let deg = 0; deg < 360; deg += 5) {
      const p = sim.pedalAt(deg);
      for (const side of ['R', 'L']) {
        const at = `${name} クランク${deg}° ${side}`;
        const knee = p[`kneeIK_${side}`].C;
        close(distance(landmarks[`hip${side}`], knee), rider.thighLength, 0.01, `${at} 大腿`);
        close(distance(knee, p[`ankle${side}`]), rider.shinLength, 0.01, `${at} 下腿`);
        close(distance(p[`ankle${side}`], p[`shoeOrigin${side}`]), foot, 0.01, `${at} 足`);
      }
    }
    for (const side of ['R', 'L']) {
      const elbow = landmarks[`elbowIK_${side}`].C;
      close(distance(landmarks[`shoulder${side}`], elbow), rider.upperArmLength, 0.01, `${name} 上腕`);
      close(distance(elbow, landmarks[`grip${side}`]), rider.forearmLength, 0.01, `${name} 前腕`);
    }
  }
});

test('ペダルに届かなくても脚と足の長さは変わらない', () => {
  const sim = simulate({ setup: { saddleHeight: 820 } });
  assert.equal(sim.fit.legOverreach, true);
  assert.equal(sim.fit.items.find((i) => i.key === 'kneeMax').status, 'red');
  const foot = distance(sim.pedalAt(270).ankleR, sim.pedalAt(270).shoeOriginR);
  for (let deg = 0; deg < 360; deg += 5) {
    const p = sim.pedalAt(deg);
    close(distance(p.kneeIK_R.C, p.ankleR), sim.rider.shinLength, 0.01, `クランク${deg}° 下腿`);
    close(distance(p.ankleR, p.shoeOriginR), foot, 0.01, `クランク${deg}° 足`);
  }
});

test('左右の脚は半周ずれで対称に動く', () => {
  const sim = simulate();
  for (let deg = 0; deg < 360; deg += 15) {
    const a = sim.pedalAt(deg);
    const b = sim.pedalAt(deg + 180);
    close(a.kneeIK_R.interiorAngleDeg, b.kneeIK_L.interiorAngleDeg, 1e-6, `クランク${deg}° 膝角度`);
    close(a.kneeIK_R.C.x, b.kneeIK_L.C.x, 1e-6, `クランク${deg}° 膝X`);
    close(a.kneeIK_R.C.z, -b.kneeIK_L.C.z, 1e-6, `クランク${deg}° 膝Z`);
  }
});

test('サドル高はBBから座面中央までの直線距離と一致する', () => {
  for (const saddleSetback of [-30, 0, 50, 100]) {
    const { bike } = simulate({ setup: { saddleSetback } });
    close(distance(bike.BB, bike.Saddle), DEFAULT_SETUP.saddleHeight, 0.01, `後退量${saddleSetback}`);
  }
});

test('腕長より遠い握りは、どの手の位置でも到達不可になる', () => {
  for (const gripMode of GRIPS) {
    const base = simulate({ setup: { gripMode }, rider: { torsoMode: 'manual' } });
    const reach = distance(base.landmarks.shoulderR, base.landmarks.hoodR);
    for (const [margin, expected] of [[-5, true], [5, false]]) {
      const forearmLength = reach + margin - base.rider.upperArmLength;
      const { landmarks } = simulate({ setup: { gripMode }, rider: { torsoMode: 'manual', forearmLength } });
      assert.equal(landmarks.armOverreach, expected, `${gripMode} 余裕${margin}mm`);
    }
  }
});

test('自動の前傾角は肘を目標の角度に合わせる', () => {
  for (const { name, sim } of BODIES) {
    close(sim.fit.elbowFlexDeg, TARGET_ELBOW_FLEX_DEG, 1, name);
  }
  for (const gripMode of [...GRIPS, 'auto']) {
    close(simulate({ setup: { gripMode } }).fit.elbowFlexDeg, TARGET_ELBOW_FLEX_DEG, 1, gripMode);
  }
});

test('ハンドルが遠い・低いほど、自動の前傾が深くなる', () => {
  const angle = (setup) => simulate({ setup }).rider.torsoAngle;
  assert.ok(angle({ stemLength: 140 }) < angle({ stemLength: 100 }));
  assert.ok(angle({ stemLength: 100 }) < angle({ stemLength: 60 }));
  assert.ok(angle({ spacerHeight: 0 }) < angle({ spacerHeight: 50 }));
  assert.ok(angle({ gripMode: 'drops' }) < angle({ gripMode: 'hoods' }));
  assert.ok(angle({ gripMode: 'hoods' }) < angle({ gripMode: 'flat' }));
});

test('上ハンドルの握りは、幅の狭いハンドルでも肩の曲がりにかからない', () => {
  for (const handleWidth of [340, 400, 460]) {
    const { landmarks } = simulate({ setup: { gripMode: 'flat', handleWidth } });
    assert.ok(landmarks.gripR.z + 32 <= handleWidth / 2 - 38, `幅${handleWidth}`);
    assert.equal(landmarks.gripL.z, -landmarks.gripR.z);
  }
});

test('手の持ち替えは、両端で握り位置に一致し、途中で飛ばない', () => {
  for (const [from, to] of [['hoods', 'flat'], ['flat', 'drops'], ['drops', 'hoods']]) {
    const { bike, setup, rider } = simulate({ setup: { gripMode: to } });
    const at = (t) => {
      const [a, b] = [gripWeights(from), gripWeights(to)];
      const weights = Object.fromEntries(GRIPS.map((key) => [key, a[key] * (1 - t) + b[key] * t]));
      return computeRiderLandmarks(bike, setup, rider, weights);
    };
    for (const [t, gripMode] of [[0, from], [1, to]]) {
      const still = computeRiderLandmarks(bike, { ...setup, gripMode }, rider);
      for (const key of ['gripR', 'gripL', 'wristR', 'wristL']) close(distance(at(t)[key], still[key]), 0, 1e-6, `${from}→${to} ${key}`);
    }
    for (let i = 0; i < 50; i++) {
      assert.ok(distance(at(i / 50).gripR, at((i + 1) / 50).gripR) < 10, `${from}→${to} ${i}`);
    }
  }
});

test('手動の前傾角は計算で上書きされない', () => {
  assert.equal(simulate({ rider: { torsoMode: 'manual', torsoAngle: 38 } }).rider.torsoAngle, 38);
});

// モデルの係数を意図して変えたときは、差を確認してからこの期待値を更新する
test('初期設定の関節角度が変わっていない', () => {
  const { fit, rider } = simulate();
  close(rider.torsoAngle, 44.5, 0.2, '前傾角');
  close(fit.kneeMaxDeg, 142.1, 0.2, '膝最大');
  close(fit.kneeMinDeg, 70.4, 0.2, '膝最小');
  close(fit.hipMinDeg, 61.2, 0.2, '股関節最小');
  assert.equal(fit.worst, 'green');
});

test('身長に合わせた初期設定では、膝最大が身長によって偏らない', () => {
  const knees = BODIES.map(({ sim }) => sim.fit.kneeMaxDeg);
  const spread = Math.max(...knees) - Math.min(...knees);
  assert.ok(spread < 3, `膝最大の差 ${spread.toFixed(1)}°: ${knees.map((k) => k.toFixed(1)).join(', ')}`);
});

test('サドル高をそのままに短いクランクへ替えると、膝の曲がりも伸びも小さくなる', () => {
  const fits = [150, 160, 170, 180].map((crankLength) => simulate({ setup: { ...DEFAULT_SETUP, crankLength } }).fit);
  fits.slice(1).forEach((longer, i) => {
    assert.ok(longer.kneeMaxDeg > fits[i].kneeMaxDeg);
    assert.ok(longer.kneeMinDeg < fits[i].kneeMinDeg);
  });
});

test('同じ整数で表示される角度は、同じ色で判定される', () => {
  const statusByAngle = new Map();
  for (let saddleHeight = 640; saddleHeight <= 790; saddleHeight += 0.5) {
    for (const torsoAngle of [30, 38, 45]) {
      const { fit } = simulate({ setup: { saddleHeight }, rider: { torsoMode: 'manual', torsoAngle } });
      if (fit.legOverreach || fit.armOverreach) continue; // 到達不可は角度によらず赤
      for (const { key, valueDeg, status } of fit.items) {
        const shown = `${key} ${Math.round(valueDeg)}°`;
        assert.equal(status, statusByAngle.get(shown) ?? status, shown);
        statusByAngle.set(shown, status);
      }
    }
  }
  assert.equal(statusByAngle.get('kneeMin 67°'), 'green');
  assert.equal(statusByAngle.get('kneeMin 66°'), 'yellow');
  assert.equal(statusByAngle.get('kneeMax 155°'), 'green');
  assert.equal(statusByAngle.get('kneeMax 156°'), 'yellow');
});

test('ハンドルのリーチとドロップは、クランプ中心からの距離と一致する', () => {
  for (const [handleReach, handleDrop] of [[70, 115], [80, 125], [100, 150]]) {
    // handleAngle -6 で組み込みの傾き6°を打ち消し、ハンドル自身の向きで測る
    const setup = { handleReach, handleDrop, handleAngle: -6 };
    const { bike } = simulate({ setup });
    close(bike.Hood.x - bike.StemTip.x, handleReach, 0.01, 'リーチ');
    const { landmarks } = simulate({ setup: { ...setup, gripMode: 'drops' } });
    close(bike.StemTip.y - landmarks.hoodR.y, handleDrop, 0.01, 'ドロップ');
  }
});

test('リーチが長いほどブラケットで、ドロップが深いほど下ハンで前傾が深くなる', () => {
  const angle = (setup) => simulate({ setup }).rider.torsoAngle;
  assert.ok(angle({ handleReach: 100 }) < angle({ handleReach: 70 }));
  assert.ok(angle({ gripMode: 'drops', handleDrop: 145 }) < angle({ gripMode: 'drops', handleDrop: 110 }));
  assert.equal(angle({ handleDrop: 145 }), angle({ handleDrop: 110 }));
});

test('実車で測ったサドル高と先端の後退量が、そのまま再現される', () => {
  for (const seatTubeAngle of [72, 74, 76]) {
    for (const [saddleHeight, saddleLength, nose] of [[650, 240, 20], [710, 270, 75], [800, 280, 120], [700, 250, -20]]) {
      const frame = { ...DEFAULT_FRAME, seatTubeAngle };
      const setup = { ...DEFAULT_SETUP, saddleHeight, saddleLength };
      setup.saddleSetback = saddleSetbackFromNose(frame, setup, nose);
      const { bike } = simulate({ frame, setup });
      close(bike.metrics.noseSetback, nose, 0.01, '先端の後退量');
      close(-(bike.Saddle.x + saddleLength / 2), nose, 0.01, '座標上の先端');
      close(distance(bike.BB, bike.Saddle), saddleHeight, 0.01, 'サドル高');
    }
  }
});

test('股関節は、座る位置と高さの設定どおりに置かれる', () => {
  const { bike, landmarks } = simulate({ rider: { hipHeight: 80, hipSetback: 45 } });
  close(bike.Saddle.x - landmarks.HipCenter.x, 45, 0.01, '後ろ');
  close(landmarks.HipCenter.y - bike.Saddle.y, 80, 0.01, '高さ');
});

test('サドル先端〜ブラケット距離は、先端の後退量とハンドル位置の合計と一致する', () => {
  for (const saddleLength of [240, 270]) {
    const { bike } = simulate({ setup: { saddleLength } });
    close(bike.metrics.noseToHoodX, bike.metrics.noseSetback + bike.Hood.x, 0.01, `サドル長${saddleLength}`);
  }
});

test('膝の扇が示す角度は、判定に使う最大膝角度と一致し、サドルを上げると大きくなる', () => {
  let previous = 0;
  for (const saddleHeight of [680, 700, 720, 740]) {
    const { setup, rider, landmarks, fit, pedalAt } = simulate({ setup: { saddleHeight } });
    const { max: { crankAngle, kneeDeg }, min } = findKneeExtremes(setup, rider, landmarks);
    close(min.kneeDeg, fit.kneeMinDeg, 0.01, '最小');
    close(kneeDeg, fit.kneeMaxDeg, 0.01, `サドル高${saddleHeight}mm`);
    close(pedalAt(crankAngle).kneeIK_R.interiorAngleDeg, kneeDeg, 0.01, 'クランク角');
    assert.ok(kneeDeg > previous);
    previous = kneeDeg;
  }
});

test('ハンドルを遠ざけた直後は肘が伸び、上体が合わせると元の肘の角度に戻る', () => {
  const flexAt = ({ bike, setup, rider }, torsoAngle) =>
    computeRiderLandmarks(bike, setup, { ...rider, torsoAngle }).elbowFlexionDeg;
  const base = simulate();
  for (const change of [{ stemLength: 110 }, { spacerHeight: 15 }, { stemLength: 140, spacerHeight: 0 }]) {
    const sim = simulate({ setup: change });
    const held = heldTorsoAngle(sim.bike, sim.setup, sim.rider, base.rider.torsoAngle);
    const flex = flexAt(sim, held);
    assert.ok(flex < base.fit.elbowFlexDeg - 2, `${JSON.stringify(change)}: 肘 ${flex}°`);
    assert.ok(flex >= 6, '途中でも手がハンドルから離れない');
    close(sim.fit.elbowFlexDeg, TARGET_ELBOW_FLEX_DEG, 1, '最後の肘');
  }
});

test('膝の曲がりすぎは、サドルが低いときはサドル、そうでなければクランクのせいとする', () => {
  const kneeMin = (sim) => sim.fit.items.find((i) => i.key === 'kneeMin');
  const lowSaddle = kneeMin(simulate({ setup: { saddleHeight: 675 } }));
  assert.equal(lowSaddle.status, 'yellow');
  assert.equal(lowSaddle.cause, 'saddle');
  assert.match(lowSaddle.reason, /サドル/);
  const shortRider = kneeMin(simulateHeight(1650, 'tarmac_sl8', '54'));
  assert.equal(shortRider.status, 'yellow');
  assert.equal(shortRider.cause, 'crank');
  assert.match(shortRider.reason, /クランク/);
});

test('サドルを後ろへ動かすと、膝もペダル軸に対して後ろへ動き、クランクは前へ水平', () => {
  let previous = Infinity;
  for (const saddleSetback of [0, 10, 20, 30]) {
    const { setup, rider, landmarks } = simulate({ setup: { saddleSetback } });
    const { offset, pedal } = kneeOverPedal(setup, rider, landmarks);
    close(pedal.x, setup.crankLength, 0.01, 'ペダルは一番前');
    close(pedal.y, 0, 0.01, 'ペダルはBBと同じ高さ');
    assert.ok(offset < previous - 5, `後退量${saddleSetback}mm: ${offset}`);
    previous = offset;
  }
});

test('サドルを前後にずらしても座面の高さは変わらず、後ろほど膝が伸び、戻すと元の値になる', () => {
  const base = simulate();
  const startNose = Math.round(base.bike.metrics.noseSetback);
  let setup = base.setup;
  let previousKnee = 0;
  for (const nose of [startNose - 20, startNose, startNose + 20]) {
    const sim = simulate({ setup: { ...base.setup, ...slideSaddle(DEFAULT_FRAME, base.setup, nose) } });
    close(sim.bike.Saddle.y, base.bike.Saddle.y, 0.15, '座面の高さ');
    close(sim.bike.metrics.noseSetback, nose, 0.15, '先端の位置');
    assert.ok(sim.fit.kneeMaxDeg > previousKnee + 1);
    previousKnee = sim.fit.kneeMaxDeg;
  }
  const noses = Array.from({ length: 12 }, (_, i) => startNose + 5 * (i < 6 ? i + 1 : 11 - i));
  for (const nose of noses) setup = { ...setup, ...slideSaddle(DEFAULT_FRAME, setup, nose) };
  close(setup.saddleHeight, base.setup.saddleHeight, 0.3, '往復後のサドル高');
});

test('身長の1/10の長さのクランクでは、膝の曲がりに警告を出さない', () => {
  for (let height = 1500; height <= 1900; height += 50) {
    const crankLength = height / 10;
    const derived = deriveFromHeight(height, crankLength);
    const { fit } = simulate({ setup: { ...derived.setup, crankLength }, rider: derived.rider });
    assert.equal(fit.items.find((i) => i.key === 'kneeMin').status, 'green', `${height}mm: ${fit.kneeMinDeg}`);
  }
});

test('TTバーでは肘がパッドに乗り、上体が一番低くなる', () => {
  for (const height of [1600, 1780, 1900]) {
    const { rider: fitted, setup: fittedSetup } = deriveFromHeight(height, 172.5);
    const at = (gripMode) => simulate({ setup: { ...fittedSetup, aeroBar: 1, gripMode }, rider: fitted });
    const { bike, landmarks, rider } = at('aero');
    const { elbow } = computeAeroBar(bike, rider);
    const { C } = landmarks.elbowIK_R;
    assert.ok(Math.hypot(C.x - elbow.x, C.y - elbow.y, C.z - elbow.z) < 8, `${height}: ${JSON.stringify(C)} ${JSON.stringify(elbow)}`);
    assert.equal(landmarks.armOverreach, false);
    assert.ok(rider.torsoAngle < at('drops').rider.torsoAngle, `${height}: ${rider.torsoAngle}`);
  }
});

test('TTバーを外すと、握る位置の設定が残っていてもブラケットになる', () => {
  assert.equal(simulate({ setup: { gripMode: 'aero', aeroBar: 0 } }).landmarks.gripUsed, 'hoods');
  assert.deepEqual(gripsOf({ aeroBar: 0 }), GRIPS);
  assert.ok(gripsOf({ aeroBar: 1 }).includes('aero'));
});

test('TTバーに伏せると、頭が前へ低くなる。途中はその間を通る', () => {
  const [up, half, tucked] = [0, 0.5, 1].map((aero) => headPose(28, aero));
  assert.ok(tucked.y < half.y && half.y < up.y);
  assert.ok(tucked.x > half.x && half.x > up.x);
});
