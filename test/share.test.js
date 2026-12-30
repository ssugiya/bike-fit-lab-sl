import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeShareParams, applyShareParams, LEGACY_RIDER } from '../src/share.js';
import { STANDARD_TOP_TUBE, DEFAULT_FRAME, DEFAULT_SETUP, DEFAULT_RIDER, DEFAULT_COLORS } from '../src/defaults.js';

const newState = () => ({
  ...DEFAULT_COLORS,
  frameColorMode: 'solid',
  frame: { ...DEFAULT_FRAME },
  setup: { ...DEFAULT_SETUP },
  rider: { ...DEFAULT_RIDER },
});

const editedState = () => {
  const s = newState();
  s.frameColorMode = 'vertical';
  // 項目ごとに違う色にして、取り違えも見つける
  Object.keys(DEFAULT_COLORS).forEach((key, i) => { s[key] = `#${String(i + 1).repeat(6)}`; });
  Object.assign(s.setup, {
    saddleHeight: 701, saddleSetback: -5, saddleLength: 245, spacerHeight: 0, stemLength: 120, stemAngle: -17, handleWidth: 380,
    handleReach: 72, handleDrop: 118, handleAngle: 3, crankLength: 167.5, rimHeight: 35, rearDisc: 1, aeroBar: 1, seatstayJoinPct: 70, gripMode: 'drops',
    wheelOuterRadius: 335, rimOuterRadius: 292, barType: 1, barRise: 45, barSweep: 30,
  });
  Object.assign(s.rider, {
    body: 1, height: 1700, inseam: 780, thighLength: 420, shinLength: 415, armLength: 610, upperArmLength: 315,
    forearmLength: 295, torsoLength: 505, shoulderWidth: 415, hipHeight: 72, hipSetback: 15, torsoAngle: 41.3, torsoMode: 'manual',
  });
  return s;
};

const roundTrip = (state, selection) => {
  const restored = newState();
  applyShareParams(new URLSearchParams(encodeShareParams(state, selection).toString()), restored);
  return restored;
};

test('共有URLで設定・体型・色がすべて復元される', () => {
  const source = editedState();
  assert.deepEqual(roundTrip(source, { modelId: 'tarmac_sl8', sizeKey: '54' }), source);
});

test('前傾角の自動モードが復元される', () => {
  const source = editedState();
  source.rider.torsoMode = 'auto';
  assert.equal(roundTrip(source, {}).rider.torsoMode, 'auto');
});

test('カスタム寸法のときだけフレームの値をURLに含める', () => {
  const source = editedState();
  Object.assign(source.frame, {
    stack: 560.5, reach: 390, headTubeAngle: 72.25, headTubeLength: 150,
    seatTubeAngle: 73.5, seatTubeLength: 430, topTubeFrontDrop: 60, topTubeRearDrop: 210, bbDrop: 70, chainstayLength: 415, forkOffset: 47,
  });
  assert.deepEqual(roundTrip(source, { sizeKey: 'custom' }).frame, source.frame);
  assert.deepEqual(roundTrip(source, { modelId: 'tarmac_sl8', sizeKey: '54' }).frame, DEFAULT_FRAME);
});

test('モードがない以前のURLは、手動として前傾角を維持する', () => {
  const state = newState();
  applyShareParams(new URLSearchParams('ta=38&sh=717'), state);
  assert.equal(state.rider.torsoMode, 'manual');
  assert.equal(state.rider.torsoAngle, 38);
  assert.equal(state.setup.saddleHeight, 717);
  // リーチとドロップがない以前のURLは初期値のまま
  assert.equal(state.setup.handleReach, DEFAULT_SETUP.handleReach);
  assert.equal(state.setup.handleDrop, DEFAULT_SETUP.handleDrop);
});

test('股関節の位置がない以前のURLは、当時の固定値で開く', () => {
  const state = newState();
  applyShareParams(new URLSearchParams('sh=719&sb=50'), state);
  assert.equal(state.setup.saddleSetback, 50);
  assert.equal(state.rider.hipSetback, LEGACY_RIDER.hipSetback);
  assert.equal(state.rider.hipHeight, LEGACY_RIDER.hipHeight);
});

test('不正な値と未指定の項目は無視する', () => {
  const state = newState();
  applyShareParams(new URLSearchParams('sh=abc&gm=unknown&sl='), state);
  assert.deepEqual(state, newState());
});

test('衣装の色がない以前のURLは、その項目を初期の色のまま開く', () => {
  const state = newState();
  applyShareParams(new URLSearchParams('c=ff0000&bc=ffffff'), state);
  assert.equal(state.frameColor, '#ff0000');
  assert.equal(state.jerseyColor, DEFAULT_COLORS.jerseyColor);
  assert.equal(state.helmetColor, DEFAULT_COLORS.helmetColor);
});

test('肩幅がない以前の共有URLは、身長から求めた肩幅で開く', () => {
  const state = newState();
  applyShareParams(new URLSearchParams('h=1500&hw=400'), state);
  assert.equal(state.rider.shoulderWidth, 337);
});

test('体型がない以前のURLと、不正な値は、モデルAで開く', () => {
  for (const query of ['h=1700&sw=380', 'bm=0.5', 'bm=9', 'bm=abc']) {
    const state = newState();
    applyShareParams(new URLSearchParams(query), state);
    assert.equal(state.rider.body, 0, query);
  }
});

test('設定の項目は、1つ残らず共有URLに入る', () => {
  // 漕ぐ動きは設定ではない。qFactor は画面から変えられない
  const notShared = ['qFactor', 'crankAngle', 'autoRotate', 'name'];
  const source = newState();
  Object.assign(source.frame, STANDARD_TOP_TUBE);
  const groups = ['frame', 'setup', 'rider'];
  groups.forEach((group) => Object.entries(source[group]).forEach(([key, value]) => {
    if (typeof value !== 'number' || notShared.includes(key)) return;
    source[group][key] = ['body', 'rearDisc', 'aeroBar', 'barType'].includes(key) ? 1 : value + 1;
  }));
  Object.assign(source.setup, { gripMode: 'aero' });
  Object.assign(source.rider, { torsoMode: 'manual' });
  const restored = roundTrip(source, { sizeKey: 'custom' });
  groups.forEach((group) => assert.deepEqual(restored[group], source[group], group));
});
