// ==========================================
// BGM。短いフレーズを何層か重ね、ガレージ・走行・バトルを途切れさせずにつなぐ
// ガレージと走行は同じ曲の編成違い。全部の層を同時に鳴らし、場面に合う層だけを聞かせる
// バトルは小節の頭で、別のテンポの曲へ移る。時刻はすべて AudioContext の時計で決める
// ==========================================

import { barSeconds, beatSeconds, createBag, nextBoundary, pickLayers } from './bgm-schedule.js';

/** 曲の種類。scenes: その層を聞かせる場面（書かなければいつも） / chance: 鳴らす割合 */
export const SONGS = {
  cruise: {
    bpm: 80, bars: 4,
    parts: {
      chords: {},
      bass: {},
      bell: { scenes: ['garage'], chance: 0.8 },
      drums: { scenes: ['ride'] },
      lead: { scenes: ['ride'], chance: 0.75 },
    },
  },
  battle: { bpm: 160, bars: 8, parts: { battle: {} } },
  win: { bpm: 160, bars: 4, parts: { win: {} } },
};
const FILL = 'fill'; // バトルの直前に重ねる、BPM 80 の1小節

const TIMER_MS = 100;
const LOOKAHEAD_S = 1.5;    // 次のフレーズを予約する早さ
const FIRST_WAIT_S = 3;     // 鳴らし始めるとき、読み込みを待つ長さ
const MARGIN_S = 0.1;       // 区切りがこれより近ければ、その次で切り替える
const SCENE_FADE_S = 1.2;   // ガレージと走行で、層を入れ替える長さ
const SWITCH_FADE_S = 0.08; // 途中で切り替えるとき、前の曲を消す長さ
const STOP_FADE_S = 1;
const TAIL_BARS = 1;        // 次に重ねてよい余韻の長さ

const songOf = (scene) => (scene === 'battle' ? 'battle' : 'cruise');

/**
 * tracks: [{ part, offset, ... }] / load(track): AudioBuffer を返す Promise
 * volumes: 層ごとの音量。途中で変えたら refresh() を呼ぶ
 */
export function createBgm({ context, output = context.destination, tracks, load, volumes = {}, random = Math.random }) {
  const master = context.createGain();
  master.connect(output);
  const broken = new Set(); // 読み込めなかった素材。止めるまでは選ばない
  function bagOf(part) {
    const all = tracks.filter((track) => track.part === part);
    const draw = createBag(all, random);
    return () => {
      for (let i = 0; i < all.length * 2; i++) {
        const track = draw();
        if (!broken.has(track)) return track;
      }
      return null;
    };
  }
  const bags = Object.fromEntries([...Object.values(SONGS).flatMap(({ parts }) => Object.keys(parts)), FILL].map((part) => [part, bagOf(part)]));

  const buffers = new Map(); // デコードした波形。大きいので、すぐ使う分だけ持つ
  const plans = {};          // 曲の種類ごとの、次に鳴らす層
  let scene = null;
  let current = null;        // 鳴っているフレーズ
  let pending = null;        // 予約したフレーズ
  let leaving = [];          // 余韻が残っているフレーズ
  let fill = null;           // { track, voice }
  let timer = 0;
  let calledAt = 0;          // 鳴らし始めるよう言われた時刻

  // ---------- 読み込み ----------
  function prepare() {
    for (const song of Object.keys(SONGS)) {
      if (pending?.song === song) continue; // 続きは、予約した分が鳴り始めてから決める
      plans[song] ??= pickLayers({ parts: SONGS[song].parts, bags, current: current?.song === song ? current.picks : null, random });
    }
    fill ??= { track: bags[FILL](), voice: null };
    const playing = [current, pending, ...leaving].filter(Boolean).flatMap(({ layers }) => Object.values(layers));
    const needed = new Set([...playing, ...Object.values(plans).flatMap((plan) => Object.values(plan ?? {})), fill.track].filter(Boolean));
    for (const track of buffers.keys()) if (!needed.has(track)) buffers.delete(track);
    for (const track of needed) {
      if (buffers.has(track)) continue;
      buffers.set(track, null);
      load(track).then((buffer) => { if (buffers.has(track)) buffers.set(track, buffer); }, () => giveUp(track));
    }
  }
  /** 読み込めなかった素材は、別のものに替える。替えがなければ、その層は休む */
  function giveUp(track) {
    broken.add(track);
    buffers.delete(track);
    for (const [song, plan] of Object.entries(plans)) {
      for (const part of Object.keys(plan ?? {})) if (plan[part] === track) plans[song][part] = bags[part]();
    }
    if (fill?.track === track) fill.track = bags[FILL]();
  }
  const isComplete = (song) => Object.values(plans[song] ?? {}).every((track) => !track || buffers.get(track));
  const isReady = (song) => Object.values(plans[song] ?? {}).some((track) => track && buffers.get(track));

  // ---------- 再生 ----------
  const levelOf = (song, part) => {
    const { scenes } = SONGS[song].parts[part];
    return !scenes || scenes.includes(scene) ? volumes[part] ?? 1 : 0;
  };

  function play(track, level, at, offset = 0) {
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffers.get(track);
    gain.gain.value = level;
    source.connect(gain).connect(master);
    source.start(at, (track.offset ?? 0) + offset);
    return { source, gain };
  }

  function startPhrase(song, start) {
    const { bpm, bars, parts } = SONGS[song];
    // 読み込みが間に合わない層は、いまのものを続ける
    const layers = Object.fromEntries(Object.keys(parts).map((part) => {
      const track = plans[song][part];
      const kept = current?.song === song ? current.layers[part] : null;
      return [part, !track || buffers.get(track) ? track : buffers.get(kept) ? kept : null];
    }));
    const voices = Object.entries(layers).filter(([, track]) => track)
      .map(([part, track]) => ({ part, ...play(track, levelOf(song, part), start) }));
    const picks = plans[song]; // 間に合わなかった層も、次のフレーズでは鳴らせるよう、選んだものを覚えておく
    plans[song] = null;
    const end = start + barSeconds(bpm) * bars;
    return { song, layers, picks, voices, start, end, stopAt: end + barSeconds(bpm) * TAIL_BARS };
  }

  function silence({ voices }) {
    voices.forEach(({ source, gain }) => { source.stop(); gain.disconnect(); });
  }

  function fadeAt(phrase, at, seconds) {
    phrase.voices.forEach(({ gain }) => {
      gain.gain.setValueAtTime(gain.gain.value, at);
      gain.gain.linearRampToValueAtTime(0, at + seconds);
    });
  }

  function applyLevels(seconds) {
    const now = context.currentTime;
    for (const { song, voices } of [current, pending].filter(Boolean)) {
      voices.forEach(({ part, gain }) => {
        gain.gain.cancelScheduledValues(now);
        gain.gain.setValueAtTime(gain.gain.value, now);
        gain.gain.linearRampToValueAtTime(levelOf(song, part), now + seconds);
      });
    }
  }

  /** 予約を取り消す。鳴っているフレーズは、そのまま続ける */
  function cancelPending() {
    if (!pending) return;
    silence(pending);
    if (fill?.voice) silence({ voices: [fill.voice] });
    fill = null;
    if (pending.cuts) current.stopAt = current.end + barSeconds(SONGS[current.song].bpm) * TAIL_BARS;
    pending = null;
    applyLevels(0.02);
  }

  /** いまの曲を区切りで切り、song へ移る */
  function switchTo(song, unit) {
    if (!isReady(song)) return; // 次の見回りで、もう一度試す
    cancelPending();
    const now = context.currentTime;
    const at = nextBoundary({ start: current.start, unit, now, margin: MARGIN_S });
    pending = { ...startPhrase(song, at), cuts: true };
    fadeAt(current, at, SWITCH_FADE_S);
    current.stopAt = at + SWITCH_FADE_S;
    if (song === 'battle' && fill?.track && buffers.get(fill.track)) {
      // 小節の途中から、拍に合う位置で重ねる
      const rest = Math.min(at - now, barSeconds(SONGS.cruise.bpm));
      fill.voice = play(fill.track, volumes[FILL] ?? 1, at - rest, barSeconds(SONGS.cruise.bpm) - rest);
    }
    prepare();
  }

  /** 場面に合う曲へ向かっているか確かめ、違えば移る */
  function follow() {
    const wanted = songOf(scene);
    if (current.song === wanted && pending?.cuts) return cancelPending();
    if (current.song === wanted || (pending ?? current).song === wanted) return;
    if (current.song === 'win' && wanted === 'cruise') return; // 勝った曲は最後まで聞かせる
    if (pending?.song === 'win' && wanted === 'cruise') return;
    switchTo(wanted, barSeconds(SONGS[current.song].bpm));
  }

  function tick() {
    const now = context.currentTime;
    if (!current) {
      // 最初は全部の層がそろうのを待つ。遅い層があっても、待ちすぎない
      const song = songOf(scene);
      if (isReady(song) && (isComplete(song) || now - calledAt > FIRST_WAIT_S)) current = startPhrase(song, now + MARGIN_S);
      // 鳴る割合に外れて全部の層が休みになったら、選び直す
      else if (!Object.values(plans[song] ?? {}).some(Boolean)) plans[song] = null;
      prepare();
      return;
    }
    if (pending && now >= pending.start) {
      leaving.push(current);
      current = pending;
      pending = null;
      fill = null;
    }
    leaving = leaving.filter((phrase) => {
      if (now < phrase.stopAt) return true;
      silence(phrase);
      return false;
    });
    follow();
    if (!pending && now > current.end - LOOKAHEAD_S) {
      let song = songOf(scene);
      if (!isReady(song) && current.song !== 'win') song = current.song; // 用意が間に合わなければ、いまの曲を続ける
      if (!isReady(song) && current.song === song) plans[song] = { ...current.picks };
      plans[song] ??= {};
      pending = startPhrase(song, Math.max(current.end, now + MARGIN_S));
    }
    prepare();
  }

  function stop() {
    const phrases = [current, pending, ...leaving, fill?.voice && { voices: [fill.voice] }].filter(Boolean);
    const now = context.currentTime;
    phrases.forEach((phrase) => fadeAt(phrase, now, STOP_FADE_S));
    phrases.forEach(({ voices }) => voices.forEach(({ source }) => source.stop(now + STOP_FADE_S)));
    current = pending = fill = null;
    leaving = [];
    broken.clear();
    clearInterval(timer);
    timer = 0;
  }

  return {
    /** next: 'garage' | 'ride' | 'battle'。null で止める。hasWon: 勝ってバトルを抜けた。毎フレーム呼んでよい */
    setScene(next, { hasWon = false } = {}) {
      if (next === scene) return;
      scene = next;
      if (!scene) return stop();
      if (!timer) {
        timer = setInterval(tick, TIMER_MS);
        calledAt = context.currentTime;
      }
      if (!current) return tick();
      if (hasWon && current.song === 'battle') switchTo('win', beatSeconds(SONGS.battle.bpm)); // 勝った瞬間を逃さないよう、次の拍で入る
      else follow();
      if (!pending?.cuts) applyLevels(SCENE_FADE_S);
    },
    refresh: () => applyLevels(0.05),
    /** 画面に出すための、いまの様子 */
    get status() {
      const sizeOf = (buffer) => (buffer ? buffer.length * buffer.numberOfChannels * 4 : 0);
      return { scene, current, pending, bytes: [...buffers.values()].reduce((sum, buffer) => sum + sizeOf(buffer), 0) };
    },
    isAudible: (song, part) => levelOf(song, part) > 0,
  };
}
