// ==========================================
// サイクルコンピューターの表示。走行距離と、ちぎった台数も持つ
// 数字の計算は head-unit.js。パワーと心拍数は見せるだけで、体力には影響しない
// ==========================================

import { parseWins } from './duel.js';
import { RESTING_BPM, formatDistance, pulseScale, shownPower, stepBpm, stepPower } from './head-unit.js';

const WINS_STORAGE_KEY = 'bikeFitWins_v1';
const POWER_REFRESH_S = 0.5; // 数字が読めるよう、間を置いて書き換える
const HOLD_MS = 700;
const HOLD_SLIP_PX = 10; // 指がこれより動いたら、長押しとみなさない

/** askReset(): 長押しされたとき、0に戻してよいかを確かめる */
export function createBikeComputer(root, { reducedMotion, askReset }) {
  const byId = (id) => root.querySelector(`#${id}`);
  const powerEl = byId('road-power-value');
  const distanceEl = byId('road-distance-value');
  const heartEl = byId('road-heart-value');
  const heartIcon = byId('road-heart-icon');
  const crankIcon = byId('road-crank-icon');
  const crownEl = byId('crown');
  let rideKm = 0; // 開いてから道を走った距離。ガレージのローラーの分は数えない
  let watts = 0;
  let bpm = RESTING_BPM;
  let heartBeat = 0;
  let seconds = 0;
  let powerShownAt = -Infinity;
  let wins = 0; // ちぎった台数。この端末での通算
  try { wins = parseWins(localStorage.getItem(WINS_STORAGE_KEY)); } catch { }

  const show = (el, text) => { if (el.textContent !== text) el.textContent = text; };
  function showWins() {
    crownEl.hidden = wins === 0;
    crownEl.querySelector('b').textContent = wins;
  }
  showWins();

  function reset() {
    if (!askReset()) return;
    rideKm = 0;
    wins = 0;
    try { localStorage.removeItem(WINS_STORAGE_KEY); } catch { }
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
    /** effort: 漕ぎ方 (head-unit.js) / speed: 速さ (m/s) / isShown: 道を走っているか */
    update(dt, { effort, speed, crankAngle, isShown }) {
      bpm = stepBpm(bpm, dt, effort);
      watts = stepPower(watts, dt, effort);
      seconds += dt;
      if (!isShown) return;
      rideKm += (speed * dt) / 1000;
      show(distanceEl, formatDistance(rideKm));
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
