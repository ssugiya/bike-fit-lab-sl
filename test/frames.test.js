import test from 'node:test';
import assert from 'node:assert/strict';
import { models, allSizes, frameOf } from './helpers.js';
import { DEFAULT_FRAME } from '../src/defaults.js';

// 明らかな桁違い・単位違い・列ずれを見つけるための範囲。メーカーの規格値ではない
const RANGES = {
  stack: [450, 700],
  reach: [330, 450],
  headTubeAngle: [68, 75],
  headTubeLength: [50, 260],
  seatTubeAngle: [70, 77],
  seatTubeLength: [340, 640],
  bbDrop: [45, 90],
  chainstayLength: [385, 450],
  forkOffset: [35, 65],
};

test('モデルIDが重複していない', () => {
  assert.equal(new Set(models.map((m) => m.id)).size, models.length);
});

test('すべてのサイズに必要な寸法があり、妥当な範囲に収まる', () => {
  const problems = [];
  for (const { id, size, geometry } of allSizes) {
    for (const [key, [min, max]] of Object.entries(RANGES)) {
      const v = geometry[key];
      if (!Number.isFinite(v) || v < min || v > max) problems.push(`${id} ${size} ${key}=${v}`);
    }
  }
  assert.deepEqual(problems, []);
});

test('アプリの初期フレームが frames.json と一致する', () => {
  const { name, ...expected } = DEFAULT_FRAME;
  const { crankLength, ...actual } = frameOf('tarmac_sl8', '54');
  assert.deepEqual(actual, expected);
});

/** 他の寸法から逆算したフォーク長 (下側ヘッドセットの厚みを含む) */
function forkLength(g) {
  const a = (g.headTubeAngle * Math.PI) / 180;
  const along = (g.stack - g.bbDrop) / Math.sin(a) - g.headTubeLength + g.forkOffset / Math.tan(a);
  return Math.hypot(along, g.forkOffset);
}

// 同じモデルならフォーク長はほぼ共通なので、大きな差は転記ミスや列ずれを示す
const FORK_SPREAD_LIMIT_MM = 12;
const KNOWN_FORK_SPREAD = {
  specialized_diverge_expert: 'ヘッドチューブ長の列ずれの疑い。公式表と照合するまで保留 (docs/accuracy-issues.md)',
};

test('モデル内でフォーク長の逆算値がそろっている', () => {
  const suspicious = models
    .map((m) => {
      const lengths = Object.values(m.sizes).map(forkLength);
      return { id: m.id, spread: Math.max(...lengths) - Math.min(...lengths) };
    })
    .filter(({ spread }) => spread > FORK_SPREAD_LIMIT_MM);
  // 既知の例外が直ったときも失敗させ、一覧から消し忘れないようにする
  assert.deepEqual(
    suspicious.map((s) => s.id).sort(),
    Object.keys(KNOWN_FORK_SPREAD).sort(),
    suspicious.map((s) => `${s.id}: ${s.spread.toFixed(1)}mm`).join(', '),
  );
});
