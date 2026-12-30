// ==========================================
// 音のオンとオフ。オンにするまでは、何も読み込まず、何も鳴らさない
// ==========================================

import { createSe } from './se.js';

const STORAGE_KEY = 'bikeFitSound_v1';
// ブラウザが、音を出してよい操作とみなすもの
const GESTURES = ['pointerup', 'touchend', 'click', 'keydown'];

/** onChange: オンとオフが変わったときに呼ぶ */
export function createSound({ onChange }) {
  let isOn = false;
  try { isOn = localStorage.getItem(STORAGE_KEY) === 'true'; } catch { } // 急に鳴ると困る人がいるので、初めはオフ
  let context = null;
  let se = null;

  async function load(file) {
    const res = await fetch(file);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return context.decodeAudioData(await res.arrayBuffer());
  }

  /** 鳴らしてよい状態にする。オンを覚えている人も、最初に何かを押すまでは鳴らせない */
  function wake() {
    if (!isOn || document.hidden) return;
    if (!context) {
      context = new AudioContext();
      const limiter = context.createDynamicsCompressor(); // 音が重なっても割れないようにする
      limiter.connect(context.destination);
      se = createSe({ context, output: limiter, load });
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
    /** 毎フレーム呼ぶ。引数は se.js の update と同じ */
    update(ride) { se?.update(ride); },
  };
}
