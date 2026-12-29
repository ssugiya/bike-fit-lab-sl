import test from 'node:test';
import assert from 'node:assert/strict';
import { createHistory } from '../src/history.js';

test('変更した順の逆に戻り、なくなれば null を返す', () => {
  const history = createHistory();
  history.record({ height: 1780 });
  history.record({ height: 1790 });
  assert.deepEqual(history.undo({ height: 1800 }), { height: 1790 });
  assert.deepEqual(history.undo({ height: 1790 }), { height: 1780 });
  assert.equal(history.undo({ height: 1780 }), null);
  assert.ok(history.isEmpty);
});

test('いまと同じ設定は飛ばし、押しても何も起きないことがない', () => {
  const history = createHistory();
  history.record({ height: 1780 });
  history.record({ height: 1790 });
  history.record({ height: 1790 });
  assert.deepEqual(history.undo({ height: 1790 }), { height: 1780 });
});

test('残した後に元の設定を書き換えても、履歴は変わらない', () => {
  const history = createHistory();
  const state = { setup: { stemLength: 100 } };
  history.record(state);
  state.setup.stemLength = 110;
  assert.equal(history.undo(state).setup.stemLength, 100);
});

test('上限を超えると古いものから捨てる', () => {
  const history = createHistory(2);
  [1, 2, 3].forEach((height) => history.record({ height }));
  assert.deepEqual([history.undo({}), history.undo({}), history.undo({})], [{ height: 3 }, { height: 2 }, null]);
});
