// ==========================================
// 勝負中の相手のひとこと（DOM・Three.js に依存しない）
// セリフは docs/rival-lines.md（ほかの言語は rival-lines.en.md など）。いつ話すかは、勝負 (duel.js) の様子の変わり目で決める
// ==========================================

import { CLOSE_GAP } from './duel.js';
import { isFast } from './pace.js';

const COMMON = '共通';
const KINDS = { [COMMON]: 'common', 万能型: 'allrounder', 付いてくる型: 'follower', 逃げる型: 'escaper', ディーゼル型: 'diesel', スプリンター型: 'sprinter' };

export const SHOW_S = 2.4;
const REST_S = 4.5;         // 話し始めてから、次に話すまで。続けて話すとうるさい
const OWN_SHARE = 0.6;      // 性格ごとのセリフがあれば、この割合でそちらを使う
const CONTEST_X = 900;      // これより近く、
const CONTEST_SPEED = 400;  // 差がこれより縮まらず (mm/s)、
const CONTEST_S = 0.8;      // これだけ続いたら、競り合っているとみなす
const RECOVER_BEFORE = 0.12; // 仕掛ける体力に戻る、これだけ手前で予告する

/** after: 前のひとことから空ける秒数 / keep: すぐ話せないとき、待つ秒数 / chance: 話す割合 */
const minor = { after: REST_S, keep: 0, chance: 0.7 };
const signal = { after: 1.4, keep: 1.4, chance: 1 }; // 攻めどきや、仕掛けの合図
const climax = { after: 0.8, keep: 1.5, chance: 1 };    // 前のセリフを打ち切ってでも話す
const RULES = {
  won: climax, lost: climax, empty: climax,
  start: signal, attack: signal, rest: signal,
  passed: minor, passing: minor, stopped: minor, contest: minor, attacked: minor, recover: minor,
};
const ORDER = Object.keys(RULES); // 同時に起きたら、先のものを話す

/** 台本を { トリガー: { common: [], follower: [], … } } にする */
export function parseLines(markdown) {
  const lines = {};
  let trigger = null;
  let who = null;
  for (const row of markdown.split(/\r?\n/)) {
    const [, level, title] = row.match(/^(#{1,3})\s+(.*?)\s*$/) ?? [];
    if (level === '###') who = KINDS[title] ?? (Object.values(KINDS).includes(title) ? title : null); // 訳したものは、見出しが記号のまま
    else if (level) {
      trigger = title.match(/`(\w+)`$/)?.[1] ?? null;
      who = null;
    } else if (trigger && who) {
      const line = row.match(/^\s*-\s+(.*\S)/)?.[1];
      if (line) ((lines[trigger] ??= {})[who] ??= []).push(line);
    }
  }
  return lines;
}

/** セリフを選ぶ。同じ欄のものを使い切るまで、同じセリフは出さない */
export function createLinePicker(random = Math.random) {
  const used = new Set();
  return (lines, trigger, kind) => {
    const { common = [], [kind]: own = [] } = lines[trigger] ?? {};
    const pool = own.length && (!common.length || random() < OWN_SHARE) ? own : common;
    if (!pool.length) return null;
    let left = pool.filter((line) => !used.has(line));
    if (!left.length) {
      pool.forEach((line) => used.delete(line));
      left = pool;
    }
    const line = left[Math.floor(random() * left.length)];
    used.add(line);
    return line;
  };
}

/** 勝負の様子を見張り、起きたことを返す。persona: 相手の性格 */
export function createWatcher(persona) {
  let last = null;
  let level = 0; // 並んで競り合っている秒数
  return (dt, duel, me) => {
    const now = {
      attack: duel.isRivalAttacking,
      rest: duel.isRivalResting,
      empty: duel.isRivalCoasting,
      attacked: isFast(me),
      stopped: duel.isCoasting || Boolean(me.isCoasting),
      lost: duel.place === 'won',
      won: duel.place === 'dropped',
      recover: duel.isRivalResting && duel.stamina.rival >= persona.ready - RECOVER_BEFORE,
      isAhead: duel.x >= CLOSE_GAP,
      isBehind: duel.x <= -CLOSE_GAP,
    };
    level = isFast(me) && !now.empty && Math.abs(duel.x) < CONTEST_X && Math.abs(duel.velocity) < CONTEST_SPEED ? level + dt : 0;
    now.contest = level >= CONTEST_S;
    const before = last;
    last = now;
    if (!before) return ['start'];
    const events = ORDER.filter((name) => now[name] && !before[name]);
    // 疲れて下がった相手や、尽きた相手の前に出ても、抜いたことにはしない
    if (now.isBehind && !before.isBehind && !now.rest && !now.empty) events.push('passed');
    if (now.isAhead && !before.isAhead) events.push('passing');
    return events;
  };
}

/** 1人の相手の話しぶり。say(trigger): セリフを返す。なければ null */
export function createTalk({ persona, say, random = Math.random }) {
  const watch = createWatcher(persona);
  let line = null;
  let since = Infinity; // 話し始めてからの秒数
  let waiting = null;   // すぐ話せず、待っているもの { trigger, left }
  return {
    get line() { return line; },
    /** duel: 勝負が終わった後は null */
    update(dt, duel, me) {
      since += dt;
      if (since >= SHOW_S) line = null;
      if (waiting && (waiting.left -= dt) < 0) waiting = null;
      const events = duel ? watch(dt, duel, me) : [];
      const next = ORDER.find((name) => events.includes(name) && random() < RULES[name].chance);
      if (next && (!waiting || ORDER.indexOf(next) < ORDER.indexOf(waiting.trigger))) waiting = { trigger: next, left: RULES[next].keep };
      if (!waiting || since < RULES[waiting.trigger].after) return;
      const said = say(waiting.trigger);
      waiting = null;
      if (!said) return;
      line = said;
      since = 0;
    },
  };
}
