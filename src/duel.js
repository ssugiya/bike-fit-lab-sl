// ==========================================
// 敵に食いついてからの進み方（DOM・Three.js に依存しない）
// ルールは1つ。速く漕ぐと前へ出て、緩めると後ろで休む。相手の体力を先に使い切らせたら勝ち
// ==========================================
import { isClimbing, isFast } from './pace.js';
import { STANDARD } from './persona.js';

const HOLD_CADENCE = 80;    // 後ろは風よけになるので、これだけ回せば離されない。下回ると、その分だけ少しずつ離れる
const SLIP_PER_RPM = 15;    // 1rpm 足りないごとに離れる速さ (mm/s)
const SLIP_MAX = 700;
const FLEE_CADENCE = 40;    // これを下回ると、相手は待たずに逃げていく。遅いほど速い
const FLEE_MAX = 4500;      // 足を止めたとき (mm/s)
const FLEE_EASE_S = 1.5;    // 一瞬で消えないよう、加速が見える長さ
const SWAP_CADENCE = 70;    // これだけ回していれば、前を引くのに疲れた相手は自分の後ろへ下がる。遅ければ、そのまま離れていく
const SURGE_FROM = 0.4;     // 逃げようとするのは、体力がこれより残っているとき
const PASS_S = 4;           // 相手が仕掛けて、後ろから前へ出るまでのおよその長さ
const SNAP_S = 1;           // 追いついた直後は、速く漕いでいても、まず後ろに付く
/** 体力が尽きた後、足を止めて惰性で走る秒数 */
export const COAST_S = 3;
const RIVAL_COAST_S = 4;
const DROP_X = 3000;        // これだけ離れたら、置いていかれる。それまでに回し直せば追いつける
const CATCH_RANGE = [-2300, 2600]; // 相手がこの範囲 (mm) にいる間に速く漕ぐと、食いつく

/** 前後に並んだときの、BBどうしの間隔 (mm)。自転車の長さに、車輪のすき間を足した長さ */
export const FOLLOW_GAP = 1950;
export const CLOSE_GAP = 1750; // これだけ離れたら、前後に並んだとみなす
const AHEAD_X = -400;       // 相手がこれより後ろなら、抜かれる前に加速したとみなす
const PASS_SIDE = -800;     // 追い越す間は、これだけ奥へよける
const CATCH_SPEED = 1100;   // 食いつくまで (mm/s)
const FALL_SPEED = 650;     // 緩めて抜き返される間
const EASE_S = 0.6;         // 速さが変わるのにかかる時間

// 体力は 0〜1、増減は1秒あたり。減りは緩やかに、休めばすぐ戻る
const COAST_REST = 0.1;
// 緩めて漕ぐ間は、steady の回転数で体力を維持する。上なら減り、下なら 1rpm あたり gain ずつ戻る
// 前で風を受けるより、後ろの方が高い回転数まで休める
const EASY = {
  windy: { steady: 90, gain: 0.002, loss: 0.001 },      // loss は、120rpm で effortCost につながる値
  sheltered: { steady: 110, gain: 0.004, loss: 0.0012 },
};
const REST_FROM = 80;       // これより緩めても、戻りは早くならない
const SHELTER = 0.4;        // 後ろでは、同じ漕ぎ方でもこの割合しか減らない
const PULL_COST = 0.025;    // 相手が前で風を受けている間
const PULL_FLOOR = 0.3;     // 前を引くだけでは、相手はここまでしか減らない
const CHASE_REST = 0.04;    // 相手が、速い自分の後ろで休む分
const CLIMB_CHASE = 0.5;    // 上りで自分が立っていれば、相手は後ろでもこの割合しか休めない。遅いので、風よけが効きにくい
                            // 立つだけでもアタックだけと同じくらい勝て、立って前へ出てからアタックすると一番強い値
const RIVAL_REST = 0.06;    // 相手が、緩めた自分の後ろで休む分
// 相手のアタック。抜いた後、速く漕いで食らいつかないと引き離される
// 体力の使い方と引き離し方は、性格で変わる (persona.js)
const RIVAL_ATTACK = { passSpeed: 900, maxS: 9 };
const CONTEST = 2;           // 相手のアタックに、強く漕いで競り合う効き目。アタックの180rpmで並んだまま止まり、上回れば押し返す
const GIVE_UP = 0.12;        // 抜けないまま体力がここまで減ったら、相手は仕掛けるのをやめる
const COAST_BACK = 500;      // 並んでいる間に足を止めると、この速さで後ろへ下がる (mm/s)
const CHASE_SHARE = 1.4;    // 相手が付いてくるために使う体力。自分の減りに対する割合。
                            // 休んでから仕掛ければ勝て、いきなり全開では足りないところに合わせた
const RIVAL_RECOVERED = 0.25; // 惰性の間にちぎれなかった相手が、また漕ぎ出すときの体力

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const SKILL_FROM = 2;       // ここまでは、いちばん易しい相手
const SKILL_STEP = 0.05;    // その後、1台ちぎるごとに上がる分
const SKILL_MAX = 0.7;      // これ以上だと、どう仕掛けても勝てなくなる

/** ちぎった台数に応じた、相手が後ろでうまく休む度合い */
export const rivalSkill = (wins) => clamp((wins - SKILL_FROM) * SKILL_STEP, 0, SKILL_MAX);

export const canCatch = (x) => x >= CATCH_RANGE[0] && x <= CATCH_RANGE[1];

/** 同じ列での奥行き。前後に離れていれば真後ろ、重なる間は横へよける */
export function passingZ(x) {
  const t = clamp((Math.abs(x) - 1650) / 250, 0, 1);
  return PASS_SIDE * (1 - t * t * (3 - 2 * t));
}

/** 追い越す速さ (mm/s)。じわじわ抜き、速く回すほど早く抜ける */
export const passSpeed = ({ stance, cadence }) => 450 + Math.max(0, cadence - 120) * 5 + (stance === 'attack' ? 150 : 0);

/** 風を受けて漕ぐときに、1秒で減る体力。休める漕ぎ方なら 0 */
export const effortCost = (me) => (isFast(me) ? 0.03 + Math.max(0, me.cadence - 120) * 0.0006 + (me.stance === 'attack' ? 0.03 : 0) : 0);

// 回しすぎると脚が先に終わる。風とは関係ないので、後ろにいても、姿勢を変えても減り方は同じ
const SPIN_FROM = 160;
const SPIN_COST = 0.12;     // 200rpm で、1秒に余計に減る体力
/** 回しすぎで、1秒に余計に減る体力。相手は付いてくるだけなので、相手の減りには入れない */
export const spinCost = ({ cadence }) => SPIN_COST * (Math.max(0, cadence - SPIN_FROM) / 40) ** 2;

// 上体の角度 (度)。低いと風を受けにくいが、息が詰まって休みにくい。起こすとその逆
const NEUTRAL_LEAN = 45;
const LEAN_RANGE = [25, 65];
const DRAG_PER_DEG = 0.005; // これより強いと、低くして全開にするだけで勝ててしまう
const REST_PER_DEG = 0.015;
const STANDING_LEAN = 60;   // 立ち漕ぎは体が起きる
const leanOf = ({ stance, torsoAngle = NEUTRAL_LEAN }) =>
  (stance === 'attack' ? NEUTRAL_LEAN : stance === 'standing' ? STANDING_LEAN : clamp(torsoAngle, ...LEAN_RANGE)) - NEUTRAL_LEAN;
/** 受ける風の強さ。上体 45° とアタックが 1 */
export const dragOf = (me) => 1 + leanOf(me) * DRAG_PER_DEG;
/** 休んだときの戻りやすさ。上体 45° が 1 */
const restOf = (me) => 1 + leanOf(me) * REST_PER_DEG;

/**
 * x: 始めたときの相手の位置。まだ後ろにいれば、自分が前のまま始める / rivalStamina: 相手の残り体力
 * restAt: 前を引く相手の体力がここまで減ったら、自分の後ろへ下がって休む
 * persona: 相手の性格 (persona.js) / random: 前へ出るか、いつ逃げるかを決める乱数
 * skill: 相手が後ろでうまく休む度合い。1 で、自分が後ろにいるときと同じ減り方になる
 */
export function createDuel({ x = 0, rivalStamina = 1, restAt = 0.6, skill = 0, persona = { ...STANDARD, follow: 0 }, random = Math.random } = {}) {
  const chaseShare = CHASE_SHARE + (SHELTER - CHASE_SHARE) * skill;
  const chaseRest = CHASE_REST * (1 - skill);
  // 'behind' = 自分が後ろ, 'front' = 自分が前, 'dropped' = 置いていかれた, 'won' = ちぎった
  let place = x < AHEAD_X ? 'front' : 'behind';
  let isCaught = place === 'front';
  let held = 0;      // 後ろに付いてからの秒数
  const nextSurge = () => (persona.surgeEvery ? persona.surgeEvery * (0.6 + 0.8 * random()) : Infinity);
  let surgeIn = nextSurge(); // 次に逃げようとするまでの秒数
  const coast = { me: 0, rival: 0 }; // 惰性で走る残りの秒数
  let isBroken = false; // 尽きて抜かれ、まだ後ろに付き直していない
  let velocity = 0;
  let isRivalResting = false;
  let attack = null; // 相手のアタック中の { total: 始めてからの秒数, ahead: 前に出てからの秒数 }
  const stamina = { me: 1, rival: rivalStamina };
  // 後ろから抜いて引き離すまでに使う体力。足りないのに誘いに乗ると、途中で尽きて自滅する
  const attackNeed = (persona.attack.cost / persona.tank) * (PASS_S + persona.attack.holdS) + 0.15;

  function updateStamina(dt, me) {
    const cost = effortCost(me);
    // 並びかけている間は、まだ風よけの中にいない
    const isSheltered = place === 'behind' && x >= CLOSE_GAP;
    const drag = dragOf(me);
    let mine;
    if (coast.me) mine = COAST_REST;
    // 後ろでは風が弱いので、姿勢の差も小さくなる
    else if (cost) mine = -cost * (isSheltered ? SHELTER * (1 + (drag - 1) * SHELTER) : drag);
    else {
      const { steady, gain, loss } = isSheltered ? EASY.sheltered : EASY.windy;
      const room = steady - Math.max(REST_FROM, me.cadence);
      mine = room > 0 ? room * gain * restOf(me) : room * loss * drag;
    }
    if (!coast.me) mine -= spinCost(me);
    stamina.me = clamp(stamina.me + mine * dt, 0, 1);
    if (!coast.rival) {
      let change = 0;
      if (attack) change = -persona.attack.cost;
      else if (place === 'front') change = cost ? chaseRest * (isClimbing(me) ? CLIMB_CHASE : 1) - cost * chaseShare : x <= -CLOSE_GAP || me.isCoasting ? RIVAL_REST : 0; // 下がっている途中では休めない。自分も足を止めれば、相手も休む
      else if (stamina.rival > PULL_FLOOR) change = -PULL_COST;
      stamina.rival = clamp(stamina.rival + ((change > 0 ? change * persona.recover : change) / persona.tank) * dt, 0, 1);
    }
  }

  /** 尽きたら足を止める。しばらくすると、また漕げる */
  function updateCoast(dt) {
    coast.me = Math.max(0, coast.me - dt);
    if (coast.rival) {
      coast.rival = Math.max(0, coast.rival - dt);
      if (!coast.rival) stamina.rival = RIVAL_RECOVERED;
    }
    if (stamina.me === 0 && !coast.me) coast.me = COAST_S;
    if (stamina.rival === 0 && !coast.rival) coast.rival = RIVAL_COAST_S;
  }

  function updatePlace(dt, me) {
    if (coast.rival) {
      attack = null;
      isRivalResting = false;
      // 相手は下がるだけ。抜き切ってから決着する
      if (x <= -CLOSE_GAP) place = 'won';
      return;
    }
    if (place === 'front') {
      if (isRivalResting && stamina.rival >= persona.ready) {
        isRivalResting = false;
        attack = { total: 0, ahead: 0 };
        place = 'behind';
        held = 0;
        return;
      }
      // 前で足を止めれば、風を受けている自分が先に遅くなり、相手が抜きにくる。極端に緩めたときも同じ
      // 余力があればアタックしてくるので、一瞬だけ緩めて前へ出させ、後ろで休む手は通じない
      const isOpen = !coast.me && (me.isCoasting || me.cadence < FLEE_CADENCE);
      if (isOpen && x <= -CLOSE_GAP) {
        isRivalResting = false;
        if (stamina.rival >= attackNeed) attack = { total: 0, ahead: 0 };
        place = 'behind';
        held = 0;
        return;
      }
      // 下がってくる途中の相手は、足を止めている間だけ前へ戻っていく。前へ出切ったら、下がるのをやめる
      if (isRivalResting && me.isCoasting && !coast.me) {
        if (x >= CLOSE_GAP) {
          isRivalResting = false;
          place = 'behind';
          held = 0;
        }
        return;
      }
      // 緩めただけでは、相手は前へ出てくれるとは限らない。後ろに付いたまま休み、回復したら仕掛ける
      const isTempted = !isFast(me) && !isRivalResting && x <= -CLOSE_GAP;
      if (isTempted && random() < persona.follow) isRivalResting = true;
      if (coast.me || me.cadence < FLEE_CADENCE) isRivalResting = false;
      if (coast.me || (!isFast(me) && !isRivalResting)) {
        place = 'behind';
        held = 0;
      }
      return;
    }
    if (x >= DROP_X) {
      place = 'dropped';
      return;
    }
    if (attack) {
      attack.total += dt;
      if (x >= CLOSE_GAP) attack.ahead += dt;
      const isHeldOff = x < CLOSE_GAP && isFast(me) && (x <= -FOLLOW_GAP || stamina.rival <= GIVE_UP);
      if (isHeldOff || attack.ahead >= persona.attack.holdS || attack.total >= RIVAL_ATTACK.maxS) attack = null;
      return;
    }
    // 前を引くのに疲れた相手は、自分の後ろへ下がる
    if (isCaught && !coast.me && me.cadence >= SWAP_CADENCE && x >= CLOSE_GAP && stamina.rival <= restAt - persona.grit) {
      isRivalResting = true;
      place = 'front';
      return;
    }
    if (isCaught && !coast.me && x >= CLOSE_GAP && stamina.rival > SURGE_FROM) {
      surgeIn -= dt;
      if (surgeIn <= 0) {
        surgeIn = nextSurge();
        attack = { total: 0, ahead: 0 };
        return;
      }
    }
    // 抜かれている途中なら、すぐに押し返せる。前へ出切られたか、自分が尽きて抜かれたら、まず後ろに付く
    if (coast.me) isBroken = true;
    if (isCaught && !isBroken && x < CLOSE_GAP && isFast(me)) {
      place = 'front';
      return;
    }
    if (coast.me) held = 0;
    else if (x >= CLOSE_GAP) held += dt;
    if (held >= SNAP_S) {
      isCaught = true;
      isBroken = false;
    }
    if (held >= SNAP_S && isFast(me)) place = 'front';
  }

  // 体力が尽きた間は、立て直せるように待つ
  const isFleeing = (me) => place === 'behind' && !coast.me && !coast.rival && me.cadence < FLEE_CADENCE;
  const fleeSpeed = (me) => SLIP_MAX + (FLEE_MAX - SLIP_MAX) * (1 - me.cadence / FLEE_CADENCE);
  const slipSpeed = (me) => Math.min(SLIP_MAX, Math.max(0, HOLD_CADENCE - me.cadence) * SLIP_PER_RPM);

  /** 相手が動く速さ (mm/s) の目標。前へ動くのが正 */
  function targetVelocity(me) {
    if (coast.me && coast.rival) return 0;
    if (coast.me) return FALL_SPEED;
    if (coast.rival) return me.cadence < HOLD_CADENCE ? 0 : -Math.max(FALL_SPEED, isFast(me) ? passSpeed(me) : 0);
    if (isFleeing(me)) return fleeSpeed(me);
    if (attack) {
      if (x < CLOSE_GAP) return RIVAL_ATTACK.passSpeed - (isFast(me) ? (passSpeed(me) - 450) * CONTEST : 0);
      return isFast(me) ? clamp((FOLLOW_GAP - x) * 1.5, -FALL_SPEED, FALL_SPEED) : Math.max(persona.attack.pullAway, slipSpeed(me));
    }
    if (place === 'behind' && x >= CLOSE_GAP && me.cadence < HOLD_CADENCE) return slipSpeed(me);
    if (me.isCoasting && place === 'front') return COAST_BACK;
    const limit = place === 'front' && isFast(me) ? passSpeed(me) : isCaught ? FALL_SPEED : CATCH_SPEED;
    const goal = place === 'front' ? -FOLLOW_GAP : FOLLOW_GAP;
    return clamp((goal - x) * 1.5, -limit, limit);
  }

  return {
    stamina,
    get place() { return place; },
    get isRivalAttacking() { return attack !== null; },
    get isRivalResting() { return isRivalResting; },
    get isCoasting() { return coast.me > 0; },
    get isRivalCoasting() { return coast.rival > 0; },
    /** 相手の BB の位置 (mm)。自分の BB が 0 で、前が正 */
    get x() { return x; },
    get velocity() { return velocity; },
    step(dt, me) {
      updateStamina(dt, me);
      updateCoast(dt);
      updatePlace(dt, me);
      if (place === 'dropped' || place === 'won') return;
      velocity += (targetVelocity(me) - velocity) * Math.min(1, dt / (isFleeing(me) ? FLEE_EASE_S : EASE_S));
      x += velocity * dt;
    },
  };
}

/** 紙吹雪を派手にする、節目の台数か */
export const isMilestone = (wins) => wins > 0 && wins % 10 === 0;

/** 端末に残した、ちぎった台数を読む。壊れた値は 0 とみなす */
export function parseWins(stored) {
  const wins = Number(stored);
  return Number.isSafeInteger(wins) && wins > 0 ? wins : 0;
}
