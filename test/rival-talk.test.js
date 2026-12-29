import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SHOW_S, createLinePicker, createTalk, createWatcher, parseLines } from '../src/rival-talk.js';
import { createDuel } from '../src/duel.js';
import { DOCK_TEXT } from '../src/i18n.js';
import { PERSONAS } from '../src/persona.js';

const TRIGGERS = ['start', 'attack', 'rest', 'empty', 'recover', 'attacked', 'passed', 'contest', 'passing', 'stopped', 'lost', 'won'];
const seated = (cadence) => ({ stance: 'seated', cadence });
const attacking = (cadence) => ({ stance: 'attack', cadence });

test('台本を、トリガーと性格ごとに分ける。説明や空の行は読まない', () => {
  const lines = parseLines('# 台本\n- 説明\n\n## 1. 始まり `start`\n\n> 例: だめ\n\n### 共通\n\n- やあ\n- \n-\n\n## 2. 仕掛け `attack`\n### 逃げる型\n- 行く！\n### 知らない型\n- だめ\n');
  assert.deepEqual(lines, { start: { common: ['やあ'] }, attack: { escaper: ['行く！'] } });
});

test('訳した台本は、性格の見出しが記号でも読める', () => {
  assert.deepEqual(parseLines('## `won`\n### common\n- Bye\n### diesel\n- ...Bye\n'), { won: { common: ['Bye'], diesel: ['...Bye'] } });
});

test('どの言語の台本にも、すべてのトリガーに共通のセリフがあり、画面に収まる長さである', () => {
  for (const lang of Object.keys(DOCK_TEXT)) {
    const lines = parseLines(readFileSync(new URL(`../docs/rival-lines${lang === 'ja' ? '' : `.${lang}`}.md`, import.meta.url), 'utf8'));
    assert.deepEqual(Object.keys(lines).sort(), [...TRIGGERS].sort(), lang);
    for (const trigger of TRIGGERS) assert.ok(lines[trigger].common?.length, `${lang} ${trigger}`);
    const longest = ['ja', 'zh-CN', 'zh-TW', 'ko'].includes(lang) ? 20 : 32;
    for (const line of Object.values(lines).flatMap(Object.values).flat()) assert.ok(line.length <= longest, `${lang} ${line}`);
  }
});

test('使い切るまで、同じセリフは出さない', () => {
  const pick = createLinePicker();
  const lines = { start: { common: ['a', 'b', 'c'] } };
  assert.deepEqual([1, 2, 3].map(() => pick(lines, 'start', 'diesel')).sort(), ['a', 'b', 'c']);
  assert.ok(pick(lines, 'start', 'diesel'));
  assert.equal(pick(lines, 'attack', 'diesel'), null);
});

test('性格ごとのセリフは、その性格の相手だけが話す', () => {
  const pick = createLinePicker(() => 0);
  const lines = { attack: { common: ['共通'], sprinter: ['派手'] } };
  assert.equal(pick(lines, 'attack', 'sprinter'), '派手');
  assert.equal(pick(lines, 'attack', 'diesel'), '共通');
});

/** 勝負を進めて、起きたことを順に集める */
function watchDuel(options, meAt, seconds) {
  const persona = { ...PERSONAS.allrounder, follow: 0 };
  const duel = createDuel({ persona, random: () => 0.5, ...options });
  const watch = createWatcher(persona);
  const seen = [];
  for (let t = 0; t < seconds && !['won', 'dropped'].includes(duel.place); t += 1 / 60) {
    const me = meAt(duel, t);
    duel.step(1 / 60, me);
    seen.push(...watch(1 / 60, duel, me));
  }
  return seen;
}

test('勝負の変わり目に気づく', () => {
  assert.equal(watchDuel({ x: 1950 }, () => seated(80), 1)[0], 'start');
  assert.ok(watchDuel({ x: 1950, rivalStamina: 0.62, restAt: 0.6 }, () => seated(80), 20).includes('rest'));
  assert.ok(watchDuel({ x: 1950, rivalStamina: 1, restAt: 0 }, (_, t) => (t < 2 ? seated(80) : attacking(140)), 12).includes('passed'));
  const beaten = watchDuel({ x: -1950, rivalStamina: 0.2 }, () => attacking(140), 20);
  assert.ok(beaten.includes('empty') && beaten.includes('lost'));
  const dropped = watchDuel({ x: 1950 }, () => ({ ...seated(10), isCoasting: true }), 20);
  assert.equal(dropped.at(-1), 'won');
  const opened = watchDuel({ x: -1950, rivalStamina: 0.9 }, (_, t) => (t < 1 ? attacking(140) : { ...seated(70), isCoasting: true }), 6);
  assert.ok(opened.includes('attack') && opened.includes('stopped') && opened.includes('passing'));
});

test('疲れて下がった相手の前に出ても、抜かれたとは言わない', () => {
  const seen = watchDuel({ x: 1950, rivalStamina: 0.62, restAt: 0.6 }, () => seated(80), 12);
  assert.ok(seen.includes('rest') && !seen.includes('passed'));
});

test('話したら消え、続けては話さない。最後のひとことは打ち切ってでも話す', () => {
  const said = [];
  const talk = createTalk({ persona: PERSONAS.allrounder, say: (trigger) => { said.push(trigger); return trigger; }, random: () => 0 });
  const duel = { place: 'behind', x: 1950, velocity: 0, stamina: { me: 1, rival: 0.7 } };
  talk.update(0.1, duel, seated(80));
  assert.equal(talk.line, 'start');
  talk.update(0.5, duel, attacking(140)); // すぐには話さない
  assert.deepEqual(said, ['start']);
  talk.update(0.5, { ...duel, place: 'won' }, attacking(140));
  assert.equal(talk.line, 'lost');
  talk.update(SHOW_S, null, attacking(140));
  assert.equal(talk.line, null);
});
