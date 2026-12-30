// ==========================================
// 効果音。チェーンと路面の音は繰り返し、ラチェットは足を止めたとき、talk は相手が話し始めたときに1回だけ鳴らす
// 音を差し替えるときは、se/ の MP3 を同じ名前で置き換える
// ==========================================

import { chainLevel, makeLoop, makeTexture, roadLevel } from './se-levels.js';

/**
 * volume: 音ごとの大きさ。差し替えた MP3 に合わせて、ここで整える
 * isTexture: 「ザー」という音。短い素材でも繰り返しが目立たないよう、つなぎ直して長くする
 */
export const SOUNDS = {
  chain: { file: 'se/chain.mp3', loops: true, volume: 0.35 },
  road: { file: 'se/road.mp3', loops: true, isTexture: true, volume: 0.7 },
  ratchet: { file: 'se/ratchet.mp3', loops: false, volume: 0.5 },
  talk: { file: 'se/talk.mp3', loops: false, volume: 0.6 },
};

const LOOP_FADE_S = 0.03;   // ループのつなぎ目で重ねる長さ
const FOLLOW_S = 0.08;      // 音量が速さに追いつくまでの、おおよその長さ
const CUT_S = 0.06;         // 1回だけの音を、途中で消す長さ
const MOVING_SPEED = 0.3;   // これより遅ければ (m/s)、車輪は止まっているとみなす
const SMALLEST_CHANGE = 0.005;

/** load(file): AudioBuffer を返す Promise。読み込めなかった音は、鳴らないだけにする */
export function createSe({ context, output = context.destination, load, sounds = SOUNDS }) {
  const buffers = {};
  const loops = {}; // 鳴らし続けている音 { gain, level }
  const shots = {}; // 鳴っている途中の、1回だけの音
  let wasPedaling = false;

  function play(name, level) {
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffers[name];
    source.loop = sounds[name].loops;
    gain.gain.value = level;
    source.connect(gain).connect(output);
    source.start();
    return { source, gain, level };
  }

  function asLoop(buffer, isTexture) {
    const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
    const made = isTexture ? makeTexture(channels, buffer.sampleRate) : makeLoop(channels, Math.round(LOOP_FADE_S * buffer.sampleRate));
    const loop = context.createBuffer(made.length, made[0].length, buffer.sampleRate);
    made.forEach((data, i) => loop.copyToChannel(data, i));
    return loop;
  }

  for (const [name, { file, loops: isLoop, isTexture }] of Object.entries(sounds)) {
    load(file).then((buffer) => {
      buffers[name] = isLoop ? asLoop(buffer, isTexture) : buffer;
      if (isLoop) loops[name] = play(name, 0);
    }).catch((err) => console.warn(`効果音 ${file} を読み込めませんでした:`, err));
  }

  function setLevel(name, level) {
    const loop = loops[name];
    const next = level * sounds[name].volume;
    if (!loop || loop.level === next || (next > 0 && Math.abs(loop.level - next) < SMALLEST_CHANGE)) return;
    loop.level = next;
    loop.gain.gain.setTargetAtTime(next, context.currentTime, FOLLOW_S);
  }

  function stopShot(name) {
    const shot = shots[name];
    if (!shot) return;
    const now = context.currentTime;
    shot.gain.gain.setTargetAtTime(0, now, CUT_S / 3);
    shot.source.stop(now + CUT_S);
    shots[name] = null;
  }

  /** 1回だけ鳴らす。同じ音がまだ鳴っていれば、消して頭から鳴らす */
  function shoot(name) {
    if (!buffers[name]) return;
    stopShot(name);
    const shot = play(name, sounds[name].volume);
    shot.source.onended = () => { if (shots[name] === shot) shots[name] = null; };
    shots[name] = shot;
  }

  return {
    /**
     * 毎フレーム呼ぶ。speed: 車輪の外周の速さ (m/s) / isPedaling: 足を回しているか / onRoad: 道を走っているか
     * hasSpoken: このフレームで相手が話し始めたか
     */
    update({ speed, isPedaling, onRoad, hasSpoken = false }) {
      setLevel('chain', isPedaling ? chainLevel(speed) : 0); // 足を止めるとチェーンも止まり、ラチェットの音だけになる
      setLevel('road', roadLevel(speed, onRoad));
      const isMoving = speed > MOVING_SPEED;
      if (isPedaling || !isMoving) stopShot('ratchet');
      if (wasPedaling && !isPedaling && isMoving) shoot('ratchet');
      if (hasSpoken) shoot('talk');
      wasPedaling = isPedaling;
    },
  };
}
