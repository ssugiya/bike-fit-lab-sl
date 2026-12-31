// ==========================================
// サイクルコンピューターの表示。走行距離と、ちぎった台数も持つ
// 数字の計算は head-unit.js。パワーと心拍数は見せるだけで、体力には影響しない
// ==========================================

import { parseWins } from './duel.js';
import { RESTING_BPM, formatDistance, formatSlope, parseDistance, pulseScale, shownPower, stepBpm, stepPower } from './head-unit.js';

const WINS_STORAGE_KEY = 'bikeFitWins_v1';
const DISTANCE_STORAGE_KEY = 'bikeFitDistance_v1';
const DISTANCE_SAVE_S = 5;
const POWER_REFRESH_S = 0.5; // 数字が読めるよう、間を置いて書き換える
const HOLD_MS = 700;
const HOLD_SLIP_PX = 10; // 指がこれより動いたら、長押しとみなさない

/** askReset(): 長押しされたとき、0に戻してよいかを確かめる */
export function createBikeComputer(root, { reducedMotion, askReset }) {
  const byId = (id) => root.querySelector(`#${id}`);
  const speedEl = byId('road-speed-value');
  const powerEl = byId('road-power-value');
  const distanceEl = byId('road-distance-value');
  const heartEl = byId('road-heart-value');
  const heartIcon = byId('road-heart-icon');
  const crankIcon = byId('road-crank-icon');
  const slopeEl = byId('road-slope-value');
  const slopeIcon = byId('road-slope-icon');
  const crownEl = byId('crown');
  let totalKm = 0;   // 道を走った距離。この端末での通算。ガレージのローラーの分は数えない
  let unsavedKm = 0; // そのうち、まだ端末に残していない分
  let savedAt = 0;
  let watts = 0;
  let bpm = RESTING_BPM;
  let heartBeat = 0;
  let seconds = 0;
  let powerShownAt = -Infinity;
  let wins = 0; // ちぎった台数。この端末での通算
  try { wins = parseWins(localStorage.getItem(WINS_STORAGE_KEY)); } catch { }
  try { totalKm = parseDistance(localStorage.getItem(DISTANCE_STORAGE_KEY)); } catch { }

  const show = (el, text) => { if (el.textContent !== text) el.textContent = text; };
  function showWins() {
    crownEl.hidden = wins === 0;
    crownEl.querySelector('b').textContent = wins;
  }
  showWins();

  /** 増えた分だけを足して残す。別のタブで走った分や、リセットした結果を上書きしないため */
  function saveDistance() {
    savedAt = seconds;
    if (!unsavedKm) return;
    try {
      totalKm = parseDistance(localStorage.getItem(DISTANCE_STORAGE_KEY)) + unsavedKm;
      localStorage.setItem(DISTANCE_STORAGE_KEY, totalKm.toFixed(4));
      unsavedKm = 0;
    } catch { }
  }
  // スマホではページを閉じた合図が届かないことがあるので、隠れたときにも残す
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveDistance(); });
  window.addEventListener('pagehide', saveDistance);

  function reset() {
    if (!askReset()) return;
    totalKm = 0;
    unsavedKm = 0;
    wins = 0;
    try { localStorage.removeItem(WINS_STORAGE_KEY); } catch { }
    try { localStorage.removeItem(DISTANCE_STORAGE_KEY); } catch { }
    showWins();
  }

  // 実物のように、長押しすると距離と勝ち数を0に戻す
  let holdTimer = 0;
  let holdFrom = null;
  const cancelHold = () => clearTimeout(holdTimer);
  root.addEventListener('pointerdown', (event) => {
    cancelHold();
    if (!event.isPrimary || event.button !== 0) return;
    holdFrom = event;
    holdTimer = setTimeout(reset, HOLD_MS);
  });
  root.addEventListener('pointermove', ({ clientX, clientY }) => {
    if (holdFrom && Math.hypot(clientX - holdFrom.clientX, clientY - holdFrom.clientY) > HOLD_SLIP_PX) cancelHold();
  });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) root.addEventListener(type, cancelHold);
  root.addEventListener('contextmenu', (event) => event.preventDefault()); // Android の長押しメニューを出さない

  return {
    get wins() { return wins; },
    addWin() {
      wins++;
      try { localStorage.setItem(WINS_STORAGE_KEY, String(wins)); } catch { }
      showWins();
      crownEl.classList.remove('won');
      void crownEl.offsetWidth; // 続けて勝っても、毎回動かし直す
      crownEl.classList.add('won');
    },
    /** effort: 漕ぎ方 (head-unit.js) / speed: 速さ (m/s) / slope: 坂の角度 (ラジアン) / isShown: 道を走っているか */
    update(dt, { effort, speed, crankAngle, slope, isShown }) {
      bpm = stepBpm(bpm, dt, effort);
      watts = stepPower(watts, dt, effort);
      seconds += dt;
      if (!isShown) return;
      const km = (speed * dt) / 1000;
      totalKm += km;
      unsavedKm += km;
      if (seconds - savedAt >= DISTANCE_SAVE_S) saveDistance();
      show(distanceEl, formatDistance(totalKm));
      show(slopeEl, formatSlope(slope));
      slopeIcon.style.transform = slope < 0 ? 'scaleX(-1)' : ''; // 下りでは、右へ下がる坂にする
      show(speedEl, String(Math.round(speed * 3.6)));
      if (seconds - powerShownAt >= POWER_REFRESH_S) {
        powerShownAt = seconds;
        powerEl.textContent = shownPower(watts, seconds);
      }
      crankIcon.style.transform = `rotate(${Math.round(crankAngle)}deg)`; // 実際の足に合わせて回る
      heartBeat += (bpm / 60) * dt;
      show(heartEl, String(Math.round(bpm)));
      if (!reducedMotion.matches) heartIcon.style.transform = `scale(${pulseScale(heartBeat).toFixed(3)})`;
    },
  };
}
