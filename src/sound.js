// ==========================================
// 音のオンとオフ。オンにするまでは、何も読み込まず、何も鳴らさない
// ==========================================

import { createBgm } from './bgm.js';
import { findTracks, playableScene } from './bgm-files.js';
import { createSe } from './se.js';

const BGM_VOLUME = 0.8;
/** 層ごとの大きさ。書かなければ 1。例: { drums: 0.8 } */
const BGM_PARTS_VOLUME = {};

const STORAGE_KEY = 'bikeFitSound_v1';
// ブラウザが、音を出してよい操作とみなすもの
const GESTURES = ['pointerup', 'touchend', 'click', 'keydown'];

/** onChange: オンとオフが変わったときに呼ぶ */
export function createSound({ onChange }) {
  let isOn = false;
  try { isOn = localStorage.getItem(STORAGE_KEY) === 'true'; } catch { } // 急に鳴ると困る人がいるので、初めはオフ
  let context = null;
  let se = null;
  let bgm = null;
  let tracks = [];

  async function load(file) {
    const res = await fetch(file);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return context.decodeAudioData(await res.arrayBuffer());
  }

  async function startBgm(limiter) {
    tracks = await findTracks();
    if (!tracks.length) return;
    const output = context.createGain();
    output.gain.value = BGM_VOLUME;
    output.connect(limiter);
    bgm = createBgm({ context, output, tracks, load: ({ file }) => load(file), volumes: BGM_PARTS_VOLUME });
  }

  /** 鳴らしてよい状態にする。オンを覚えている人も、最初に何かを押すまでは鳴らせない */
  function wake() {
    if (!isOn || document.hidden) return;
    if (!context) {
      context = new AudioContext();
      const limiter = context.createDynamicsCompressor(); // 音が重なっても割れないようにする
      limiter.connect(context.destination);
      se = createSe({ context, output: limiter, load });
      startBgm(limiter);
    }
    if (context.state !== 'running') context.resume().catch(() => { });
  }
  GESTURES.forEach((type) => window.addEventListener(type, wake, { passive: true }));
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && context) wake();
    else context?.suspend();
  });

  return {
    get isOn() { return isOn; },
    toggle() {
      isOn = !isOn;
      try { localStorage.setItem(STORAGE_KEY, String(isOn)); } catch { }
      if (isOn) wake();
      else context?.suspend();
      onChange();
    },
    /**
     * 毎フレーム呼ぶ。ride: se.js の update の引数
     * scene: 'garage' | 'ride' | 'battle' / hasWon: このフレームで相手をちぎったか
     */
    update(ride, { scene, hasWon }) {
      se?.update(ride);
      bgm?.setScene(playableScene(scene, tracks), { hasWon });
    },
  };
}
