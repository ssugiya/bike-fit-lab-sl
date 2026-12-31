// ==========================================
// 道の起伏（DOM・Three.js に依存しない）。平地から始まり、進むにつれて上り・下り・平地へ滑らかに変わる
// 走る速さに効く。勝負では、上りで立って漕ぐと前へ出られる (pace.js)。高さの帳尻は合わせないので、ずっと上り続けることもある
//
// 道と自転車は平らなまま、カメラを傾けて坂に見せる。座標は道に固定なので、
// 本当の真上は、上りでは前 (+X) へ、坂の角度だけ傾いている
// ==========================================

export const MAX_PERCENT = 15;
const MIN_PERCENT = 3;       // これより緩いと、坂に見えない
const FLAT_SHARE = 0.25;     // 平地になる割合。残りは上りと下りが半々
const START_M = 80;          // 走り始めの平地
const HOLD_M = [120, 300];   // 同じ勾配が続く長さ。時速33kmで13〜33秒
const EASE_M = 40;           // 勾配が変わりきるまでの長さ。差が大きいほど、
const EASE_M_PER_PERCENT = 3; // これだけ延ばして、急に傾かないようにする

/** 勾配 (%) から角度 (ラジアン) */
export const slopeAngle = (percent) => Math.atan(percent / 100);

const GRAVITY = 9.8;
const PULL_SHARE = 0.4; // 坂の重力は実際の4割にする。そのままだと、上りで景色が止まって見える
/** 坂が後ろへ引く加速度 (m/s²)。下りでは前へ引くので負 */
export const slopePull = (angle) => GRAVITY * PULL_SHARE * Math.sin(angle);

function pickPercent(random) {
  if (random() < FLAT_SHARE) return 0;
  const steepness = MIN_PERCENT + (MAX_PERCENT - MIN_PERCENT) * random();
  return random() < 0.5 ? steepness : -steepness;
}

/** fixed: この勾配 (%) のまま変えない。null なら変わっていく */
export function createTerrain({ fixed = null, random = Math.random } = {}) {
  const limited = fixed === null ? 0 : Math.max(-MAX_PERCENT, Math.min(MAX_PERCENT, fixed));
  let from, to, ease, hold, at;

  /** 平地の走り始めに戻す */
  function reset() {
    from = to = limited;
    ease = 0;
    hold = START_M;
    at = 0;
  }
  reset();

  const percent = () => {
    const t = ease ? Math.min(1, at / ease) : 1;
    return from + (to - from) * t * t * (3 - 2 * t);
  };

  return {
    reset,
    /** 坂の角度 (ラジアン)。上りが正 */
    get angle() { return slopeAngle(percent()); },
    /** 走った距離 (m) だけ進める */
    advance(meters) {
      if (fixed !== null) return;
      at += meters;
      if (at < ease + hold) return;
      at -= ease + hold;
      from = to;
      to = pickPercent(random);
      ease = EASE_M + Math.abs(to - from) * EASE_M_PER_PERCENT;
      hold = HOLD_M[0] + (HOLD_M[1] - HOLD_M[0]) * random();
    },
  };
}

/** お試し用。URL の ?slope=5 で 5% の上り、-5 で下り、0 で平地に固定する。なければ null */
export function fixedSlope(search) {
  const value = new URLSearchParams(search).get('slope');
  return value && Number.isFinite(Number(value)) ? Number(value) : null;
}
