import test from 'node:test';
import assert from 'node:assert/strict';
import { chainLevel, makeLoop, makeTexture, roadLevel } from '../src/se-levels.js';
import { createSe, SOUNDS } from '../src/se.js';

test('チェーンの音は止まっていれば鳴らず、路面の音は道でだけ鳴り、速いほど大きい', () => {
  assert.equal(chainLevel(0), 0);
  assert.equal(chainLevel(9), 1);
  assert.equal(roadLevel(0, true), 0);
  assert.equal(roadLevel(12, false), 0);
  const levels = [2, 5, 9, 13, 17].map((speed) => roadLevel(speed, true));
  levels.forEach((level, i) => assert.ok(i === 0 || level > levels[i - 1]));
  assert.equal(roadLevel(30, true), 1);
});

test('ループは前後の無音を削り、終わりから頭へ途切れずつながる', () => {
  const rate = 48000;
  const wave = (i) => 0.5 * Math.sin((2 * Math.PI * 440 * i) / rate);
  const data = new Float32Array(rate); // 1秒のうち、頭と終わりは無音
  for (let i = 1200; i < rate - 2000; i++) data[i] = wave(i);
  const fade = 1440;
  const [loop] = makeLoop([data], fade);
  assert.ok(Math.abs(loop.length - (rate - 3200 - fade)) < 10);
  // つなぎ目の段差が、音の中のふつうの変化より大きくない
  const biggestStep = 0.5 * 2 * Math.PI * (440 / rate) * 1.5;
  assert.ok(Math.abs(loop[0] - loop.at(-1)) < biggestStep);
  const silent = [new Float32Array(100)];
  assert.equal(makeLoop(silent, 10), silent);
});

test('短い「ザー」という音は、短い周期で繰り返さず、音量のそろった長いループになる', () => {
  let seed = 5;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const rate = 8000;
  const data = new Float32Array(rate * 0.73);
  for (let i = 400; i < data.length - 300; i++) data[i] = random() - 0.5;
  const [made] = makeTexture([data], rate, random);
  assert.ok(made.length >= rate * 6);
  const rms = (from, count) => Math.sqrt(Array.from({ length: count }, (_, i) => made[(from + i) % made.length] ** 2).reduce((a, b) => a + b) / count);
  const usual = rms(0, made.length);
  // つなぎ目（終わりから頭）も含めて、どこも同じくらいの大きさ
  for (let at = 0; at < made.length; at += 400) assert.ok(Math.abs(rms(at, 400) / usual - 1) < 0.35, `${at}`);
  for (let lag = rate * 0.4; lag < rate * 1.2; lag += 1) {
    let same = 0;
    for (let i = 0; i < made.length; i += 3) same += made[i] * made[(i + lag) % made.length];
    assert.ok(Math.abs(same / ((made.length / 3) * usual ** 2)) < 0.5, `lag ${lag}`);
  }
  const silent = [new Float32Array(100)];
  assert.equal(makeTexture(silent, rate), silent);
  for (const length of [1, 5, 40, 1000]) assert.ok(makeTexture([new Float32Array(length).fill(0.1)], rate)[0].every(Number.isFinite));
});

/** 鳴らした音を記録するだけの AudioContext */
function setup({ missing = [] } = {}) {
  const played = [];
  const param = () => ({ value: 0, setTargetAtTime(value) { this.value = value; } });
  const context = {
    currentTime: 0, destination: {},
    createBuffer: (channels, length, sampleRate) => ({ numberOfChannels: channels, length, sampleRate, copyToChannel() { } }),
    createGain: () => ({ gain: param(), connect: (to) => to }),
    createBufferSource() {
      const source = { connect(gain) { source.volume = gain.gain; return gain; }, start() { played.push(source); }, stop() { source.isStopped = true; } };
      return source;
    },
  };
  const load = async (file) => {
    if (missing.includes(file)) throw new Error('HTTP 404');
    return { file, numberOfChannels: 1, length: 1000, sampleRate: 48000, getChannelData: () => new Float32Array(1000).fill(0.1) };
  };
  const se = createSe({ context, load });
  return { se, played, loops: () => played.filter(({ loop }) => loop), shots: () => played.filter(({ loop }) => !loop) };
}
const settle = () => new Promise((resolve) => { setTimeout(resolve, 5); });
const riding = { speed: 9, isPedaling: true, onRoad: true };

test('チェーンと路面はループし、ガレージでは路面の音だけ消える', async () => {
  const { se, loops } = setup();
  await settle();
  se.update(riding);
  const [chain, road] = loops();
  assert.equal(chain.volume.value, SOUNDS.chain.volume);
  assert.ok(road.volume.value > 0);
  se.update({ ...riding, onRoad: false });
  assert.equal(road.volume.value, 0);
  assert.equal(chain.volume.value, SOUNDS.chain.volume);
  se.update({ speed: 0, isPedaling: false, onRoad: false });
  assert.equal(chain.volume.value, 0);
});

test('足を止めるとチェーンの音は消え、路面の音は残る。漕ぎ直すと戻る', async () => {
  const { se, loops } = setup();
  await settle();
  se.update(riding);
  const [chain, road] = loops();
  const before = road.volume.value;
  se.update({ ...riding, isPedaling: false });
  assert.equal(chain.volume.value, 0);
  assert.equal(road.volume.value, before);
  se.update(riding);
  assert.equal(chain.volume.value, SOUNDS.chain.volume);
});

test('ラチェットは足を止めるたびに1回だけ鳴り、漕ぎ始めるか止まると消える', async () => {
  const { se, shots } = setup();
  await settle();
  se.update(riding);
  assert.equal(shots().length, 0);
  for (let i = 0; i < 5; i++) se.update({ ...riding, isPedaling: false });
  assert.equal(shots().length, 1);
  assert.ok(!shots()[0].isStopped);
  se.update(riding);
  assert.ok(shots()[0].isStopped);
  se.update({ ...riding, isPedaling: false });
  assert.equal(shots().length, 2);
  se.update({ speed: 0, isPedaling: false, onRoad: true });
  assert.ok(shots()[1].isStopped);
  // 止まったままでは鳴らない
  se.update({ speed: 0, isPedaling: true, onRoad: true });
  se.update({ speed: 0, isPedaling: false, onRoad: true });
  assert.equal(shots().length, 2);
});

test('相手が話し始めるたびに1回鳴り、続けて話したら頭から鳴らし直す', async () => {
  const { se, shots } = setup();
  await settle();
  se.update({ ...riding, hasSpoken: true });
  for (let i = 0; i < 5; i++) se.update(riding);
  assert.equal(shots().length, 1);
  assert.equal(shots()[0].buffer.file, SOUNDS.talk.file);
  assert.ok(!shots()[0].isStopped);
  // 足を止めても、ラチェットと重なって鳴り続ける
  se.update({ ...riding, isPedaling: false });
  assert.equal(shots().length, 2);
  assert.ok(!shots()[0].isStopped);
  se.update({ ...riding, isPedaling: false, hasSpoken: true });
  assert.ok(shots()[0].isStopped);
  assert.ok(!shots()[1].isStopped);
  assert.equal(shots().length, 3);
});

test('読み込めない音があっても、ほかの音は鳴る', async (t) => {
  t.mock.method(console, 'warn', () => { });
  const { se, loops, shots } = setup({ missing: [SOUNDS.ratchet.file, SOUNDS.road.file, SOUNDS.talk.file] });
  await settle();
  se.update(riding);
  se.update({ ...riding, isPedaling: false, hasSpoken: true });
  assert.equal(loops().length, 1);
  assert.equal(shots().length, 0);
});
