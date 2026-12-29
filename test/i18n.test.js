import test from 'node:test';
import assert from 'node:assert/strict';
import { DOCK_TEXT, detectLanguage, formatFeet } from '../src/i18n.js';

test('身長をフィートとインチにする。12インチは繰り上げる', () => {
  assert.equal(formatFeet(1500), '4′11″');
  assert.equal(formatFeet(1780), '5′10″');
  assert.equal(formatFeet(1800), '5′11″');
  assert.equal(formatFeet(1820), '6′0″'); // 71.65インチ。5′12″ にしない
  assert.equal(formatFeet(1950), '6′5″');
});

test('端末の言語から、対応している最初の言語を選ぶ', () => {
  assert.equal(detectLanguage(['ja-JP', 'en-US']), 'ja');
  assert.equal(detectLanguage(['en-GB', 'ja']), 'en');
  assert.equal(detectLanguage(['pt-BR', 'es-419', 'en']), 'es'); // 未対応の言語は飛ばす
  assert.equal(detectLanguage(['pt-BR']), 'en');
  assert.equal(detectLanguage([]), 'en');
});

test('中国語は、地域と文字から簡体字と繁体字を分ける', () => {
  for (const tag of ['zh', 'zh-CN', 'zh-SG', 'zh-Hans-CN', 'zh-Hans-HK']) assert.equal(detectLanguage([tag]), 'zh-CN', tag);
  for (const tag of ['zh-TW', 'zh-HK', 'zh-Hant', 'zh-Hant-HK', 'zh-MO']) assert.equal(detectLanguage([tag]), 'zh-TW', tag);
});

test('操作部の言葉は、どの言語にも同じ項目がそろっている', () => {
  const keys = Object.keys(DOCK_TEXT.ja).sort();
  for (const [lang, text] of Object.entries(DOCK_TEXT)) assert.deepEqual(Object.keys(text).sort(), keys, lang);
});
