import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CADENCE, degPerSecond, parseCadence } from '../src/cadence.js';

test('80rpm は1秒に480度回る', () => {
  assert.equal(degPerSecond(80), 480);
});

test('残した値がない、壊れている、範囲の外なら初期値に戻す', () => {
  assert.equal(parseCadence('95'), 95);
  assert.equal(parseCadence('220'), 220);
  for (const bad of [null, '', 'abc', '0', '500']) assert.equal(parseCadence(bad), DEFAULT_CADENCE);
});
