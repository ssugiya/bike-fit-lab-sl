import test from 'node:test';
import assert from 'node:assert/strict';
import { barSeconds, createBag, nextBoundary, pickLayers } from '../src/bgm-schedule.js';
import { SONGS, createBgm } from '../src/bgm.js';

const seeded = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`);

test('BPM 80 の1小節は3秒、160 は1.5秒', () => {
  assert.equal(barSeconds(80), 3);
  assert.equal(barSeconds(160), 1.5);
});

test('次の区切りは、近すぎれば1つ先にする', () => {
  const at = (now) => nextBoundary({ start: 10, unit: 3, now, margin: 0.1 });
  assert.equal(at(10.5), 13);
  assert.equal(at(12.85), 13);
  assert.equal(at(12.95), 16);
  assert.equal(at(5), 10);
});

test('全部を1回ずつ出してから混ぜ直し、同じものは続かない', () => {
  const draw = createBag(['a', 'b', 'c'], seeded(3));
  let last = null;
  for (let round = 0; round < 50; round++) {
    const picks = [draw(), draw(), draw()];
    assert.deepEqual([...picks].sort(), ['a', 'b', 'c']);
    assert.notEqual(picks[0], last);
    last = picks[2];
  }
  const only = createBag(['a']);
  assert.deepEqual([only(), only()], ['a', 'a']);
  assert.equal(createBag([])(), null);
});

test('次のフレーズで替わるのは2層まで', () => {
  const parts = { a: {}, b: {}, c: {}, d: {} };
  const random = seeded(7);
  const bags = Object.fromEntries(Object.keys(parts).map((part) => [part, createBag([1, 2, 3].map((n) => part + n), random)]));
  let current = pickLayers({ parts, bags, current: null, random });
  for (let i = 0; i < 50; i++) {
    const next = pickLayers({ parts, bags, current, random });
    assert.ok(Object.keys(parts).filter((part) => next[part] !== current[part]).length <= 2);
    current = next;
  }
});

/** 時計を手で進められる、音の出ない AudioContext */
async function setup(t, { fails = () => false, isSlow = () => false } = {}) {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const starts = [];
  const release = []; // 遅い読み込みを終わらせる
  const node = () => ({ connect: (next) => next, disconnect() {} });
  const context = {
    currentTime: 0,
    destination: node(),
    createGain() {
      const gain = { value: 1, goal: null, setValueAtTime() {}, cancelScheduledValues() { this.goal = null; }, linearRampToValueAtTime(value, at) { this.goal = { value, at }; } };
      return { ...node(), gain };
    },
    createBufferSource() {
      const source = { ...node(), start(at, offset) { starts.push({ track: source.buffer.track, at, offset, source }); }, stop(at = context.currentTime) { source.stoppedAt = at; } };
      return source;
    },
  };
  const tracks = [...Object.values(SONGS).flatMap(({ parts }) => Object.keys(parts)), 'fill'].flatMap((part) => [1, 2, 3].map((n) => ({ part, name: part + n })));
  const bgm = createBgm({ context, tracks, random: seeded(11), load: async (track) => { if (isSlow(track)) await new Promise((done) => { release.push(done); }); if (fails(track)) throw new Error('404'); return { track, length: 1, numberOfChannels: 1 }; } });
  const run = async (seconds) => {
    for (let i = 0; i < Math.round(seconds * 10); i++) {
      context.currentTime += 0.1;
      t.mock.timers.tick(100);
      await null; await null; await null;
    }
  };
  const songAt = () => bgm.status.current?.song;
  return { bgm, context, starts, release, run, songAt };
}

test('4小節ごとに、すき間も重なりもなく次が始まる', async (t) => {
  const { bgm, starts, run } = await setup(t);
  bgm.setScene('garage');
  await run(100);
  const heads = [...new Set(starts.map(({ at }) => at))];
  assert.ok(heads.length >= 4);
  heads.slice(1).forEach((at, i) => near(at - heads[i], 12));
});

test('ガレージから走り出しても、曲は始め直さず、層の音量だけが変わる', async (t) => {
  const { bgm, starts, run } = await setup(t);
  bgm.setScene('garage');
  await run(5);
  const before = starts.length;
  bgm.setScene('ride');
  assert.equal(starts.length, before);
  for (const { part, gain } of bgm.status.current.voices) {
    assert.equal(gain.gain.goal.value, part === 'bell' ? 0 : 1, part);
  }
});

test('バトルは次の小節の頭で始まり、前の曲を切る。フィルも同じ所で終わる', async (t) => {
  const { bgm, context, starts, run, songAt } = await setup(t);
  bgm.setScene('ride');
  await run(5);
  const { start } = bgm.status.current;
  const now = context.currentTime;
  bgm.setScene('battle');
  const battle = starts.find(({ track }) => track.part === 'battle');
  near((battle.at - start) % 3, 0);
  assert.ok(battle.at > now && battle.at <= now + 3.1);
  const fill = starts.find(({ track }) => track.part === 'fill');
  near(fill.at + (3 - fill.offset), battle.at);
  await run(4);
  assert.equal(songAt(), 'battle');
});

test('小節の頭より前にバトルが終われば、元の曲を続ける', async (t) => {
  const { bgm, starts, run, songAt } = await setup(t);
  bgm.setScene('ride');
  await run(3.5);
  const { current } = bgm.status;
  bgm.setScene('battle');
  await run(0.5);
  bgm.setScene('ride');
  await run(4);
  assert.equal(bgm.status.current, current);
  assert.equal(songAt(), 'cruise');
  assert.ok(starts.filter(({ track }) => ['battle', 'fill'].includes(track.part)).every(({ source }) => source.stoppedAt !== undefined));
  assert.ok(current.voices.every(({ source }) => source.stoppedAt === undefined));
});

test('勝つと次の拍で勝利の曲が入り、最後まで鳴ってから走行の曲へ戻る', async (t) => {
  const { bgm, context, starts, run, songAt } = await setup(t);
  bgm.setScene('battle');
  await run(5);
  const now = context.currentTime;
  bgm.setScene('ride', { hasWon: true });
  const win = starts.find(({ track }) => track.part === 'win');
  assert.ok(win.at - now <= 0.375 + 0.1 + 1e-6);
  await run(3);
  assert.equal(songAt(), 'win');
  await run(4);
  assert.equal(songAt(), 'cruise');
  near(bgm.status.current.start - win.at, 6);
});

test('負けたら、次の小節の頭で走行の曲へ戻る', async (t) => {
  const { bgm, starts, run, songAt } = await setup(t);
  bgm.setScene('battle');
  await run(5);
  bgm.setScene('ride');
  await run(2);
  assert.equal(songAt(), 'cruise');
  assert.ok(!starts.some(({ track }) => track.part === 'win'));
});

test('読み込めない層があっても、残りの層で続ける', async (t) => {
  const { bgm, starts, run, songAt } = await setup(t, { fails: ({ part }) => part === 'lead' || part === 'battle' });
  bgm.setScene('ride');
  await run(30);
  bgm.setScene('battle');
  await run(30);
  assert.equal(songAt(), 'cruise');
  assert.ok(!starts.some(({ track }) => track.part === 'lead'));
  bgm.setScene(null);
  assert.equal(bgm.status.current, null);
});

test('同時に持つ波形は、いまと次の分だけ', async (t) => {
  const { bgm, run } = await setup(t);
  bgm.setScene('ride');
  let most = 0;
  for (let i = 0; i < 40; i++) { await run(5); most = Math.max(most, bgm.status.bytes / 4); }
  assert.ok(most <= 13, `${most}`);
});

test('一部のバトル曲が読み込めなくても、別のバトル曲で始まる', async (t) => {
  const { bgm, starts, run, songAt } = await setup(t, { fails: ({ name }) => ['battle1', 'battle2'].includes(name) });
  bgm.setScene('ride');
  await run(5);
  bgm.setScene('battle');
  await run(4);
  assert.equal(songAt(), 'battle');
  assert.ok(starts.some(({ track }) => track.name === 'battle3'));
});

test('読み込みが遅れた層は、休んだままにならず、次のフレーズから入る', async (t) => {
  const { bgm, starts, release, run } = await setup(t, { isSlow: ({ part }) => part === 'drums' });
  bgm.setScene('ride');
  await run(5);
  assert.ok(starts.length > 0); // 待ちすぎずに、ほかの層で始まる
  assert.equal(bgm.status.current.layers.drums, null);
  for (let i = 0; i < 4; i++) { release.splice(0).forEach((done) => done()); await run(6); }
  assert.ok(bgm.status.current.layers.drums);
});

test('最初は、少し待てばそろう層も一緒に始める', async (t) => {
  const { bgm, release, run } = await setup(t, { isSlow: ({ part }) => part === 'drums' });
  bgm.setScene('ride');
  await run(1);
  assert.equal(bgm.status.current, null);
  release.splice(0).forEach((done) => done());
  await run(0.5);
  assert.ok(bgm.status.current.layers.drums);
});
