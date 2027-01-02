// ==========================================
// 共有URLのパラメータと state の相互変換（DOM に依存しない）
// ==========================================

import { deriveFromHeight } from './defaults.js';

const URL_SETUP_KEYS = {
  sh: 'saddleHeight',
  sb: 'saddleSetback',
  sln: 'saddleLength',
  sp: 'spacerHeight',
  sl: 'stemLength',
  sa: 'stemAngle',
  hw: 'handleWidth',
  hr: 'handleReach',
  hd: 'handleDrop',
  ha: 'handleAngle',
  cl: 'crankLength',
  rh: 'rimHeight',
  rd: 'rearDisc',
  ab: 'aeroBar',
  ss: 'seatstayJoinPct',
  bt: 'barType',
  br: 'barRise',
  bw: 'barSweep',
  wo: 'wheelOuterRadius',
  wr: 'rimOuterRadius',
};
const URL_RIDER_KEYS = {
  bm: 'body',
  h: 'height',
  in: 'inseam',
  th: 'thighLength',
  sn: 'shinLength',
  al: 'armLength',
  ua: 'upperArmLength',
  fa: 'forearmLength',
  tl: 'torsoLength',
  sw: 'shoulderWidth',
  hh: 'hipHeight',
  hb: 'hipSetback',
  ta: 'torsoAngle',
};
const URL_FRAME_KEYS = {
  st: 'stack',
  rc: 'reach',
  hta: 'headTubeAngle',
  htl: 'headTubeLength',
  sta: 'seatTubeAngle',
  stl: 'seatTubeLength',
  tf: 'topTubeFrontDrop',
  tr: 'topTubeRearDrop',
  bbd: 'bbDrop',
  cs: 'chainstayLength',
  fo: 'forkOffset',
};
const URL_COLOR_KEYS = {
  c: 'frameColor',
  c2: 'frameColor2',
  c3: 'frameColor3',
  c4: 'frameColor4',
  lc: 'logoColor',
  bc: 'barTapeColor',
  tc: 'tireColor',
  hc: 'helmetColor',
  jc: 'jerseyColor',
  slc: 'sleeveColor',
  pc: 'shortsColor',
  kc: 'sockColor',
  oc: 'shoeColor',
};

// 前傾角のモードと股関節の位置を保存していなかった頃の値。以前のURLとメモリーの姿勢を保つために使う
export const LEGACY_RIDER = { body: 0, torsoMode: 'manual', hipHeight: 60, hipSetback: 0 };

const writeNumbers = (params, keys, source) => {
  Object.entries(keys).forEach(([shortKey, key]) => {
    if (source[key] !== undefined) params.set(shortKey, String(source[key]));
  });
};

const readNumbers = (params, keys, target) => {
  Object.entries(keys).forEach(([shortKey, key]) => {
    const val = parseFloat(params.get(shortKey));
    if (!Number.isNaN(val)) target[key] = val;
  });
};

export function encodeShareParams(state, { modelId, sizeKey } = {}) {
  const params = new URLSearchParams();
  if (modelId) params.set('m', modelId);
  if (sizeKey) params.set('sz', sizeKey);
  Object.entries(URL_COLOR_KEYS).forEach(([shortKey, key]) => {
    params.set(shortKey, state[key].replace('#', ''));
  });
  params.set('cm', state.frameColorMode);
  params.set('gm', state.setup.gripMode || 'hoods');
  params.set('tm', state.rider.torsoMode);
  if (sizeKey === 'custom') writeNumbers(params, URL_FRAME_KEYS, state.frame);
  writeNumbers(params, URL_SETUP_KEYS, state.setup);
  writeNumbers(params, URL_RIDER_KEYS, state.rider);
  return params;
}

/**
 * パラメータにある値だけを state に書き込む。モデルとサイズの選択は呼び出し側で先に行う。
 */
export function applyShareParams(params, state) {
  Object.entries(URL_COLOR_KEYS).forEach(([shortKey, key]) => {
    const val = params.get(shortKey);
    if (val) state[key] = val.startsWith('#') ? val : `#${val}`;
  });
  if (params.get('cm')) state.frameColorMode = params.get('cm');
  if (['hoods', 'flat', 'drops', 'auto', 'aero'].includes(params.get('gm'))) state.setup.gripMode = params.get('gm');
  if (params.get('sz') === 'custom') readNumbers(params, URL_FRAME_KEYS, state.frame);
  readNumbers(params, URL_SETUP_KEYS, state.setup);
  state.setup.barType = state.setup.barType === 1 ? 1 : 0;
  // 股関節の位置がない以前の共有URLは、当時の固定値で開く
  if (params.has('sb') && !params.has('hb')) {
    state.rider.hipHeight = LEGACY_RIDER.hipHeight;
    state.rider.hipSetback = LEGACY_RIDER.hipSetback;
  }
  readNumbers(params, URL_RIDER_KEYS, state.rider);
  state.rider.body = state.rider.body === 1 ? 1 : 0;
  // 肩幅がない以前の共有URLは、身長から求める
  if (params.has('h') && !params.has('sw')) {
    state.rider.shoulderWidth = deriveFromHeight(state.rider.height, state.setup.crankLength, state.rider.body).rider.shoulderWidth;
  }
  // tm がない以前の共有URLは、共有時の前傾角を維持する
  if (params.has('ta')) state.rider.torsoMode = params.get('tm') === 'auto' ? 'auto' : 'manual';
}
