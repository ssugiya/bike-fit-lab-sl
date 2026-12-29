// ==========================================
// 走る速さと、ガレージの1台との追い越し方（DOM・Three.js に依存しない）
// ==========================================

const KMH_PER_RPM = 33 / 80; // 80rpm で時速33km
const FAST_CADENCE = 120;

const lerp = (a, b, t) => a + (b - a) * Math.min(1, Math.max(0, t));

/** ケイデンスに見合う、走る速さ (m/s) */
export const roadSpeed = (cadence) => (cadence * KMH_PER_RPM) / 3.6;

const ROLL_DRAG = 0.25;  // 転がり抵抗で落ちる速さ (m/s²)。遅くても効くので、いつかは止まる
const AIR_DRAG = 0.006;  // 空気抵抗。速いほど強く落ちる。実際より強くして、時速33km から約25秒で止める
/** 足を止めて惰性で進むときの、dt 秒後の速さ (m/s)。drag は風の受けやすさで、伏せているほど小さい */
export const coastSpeed = (speed, dt, drag = 1) => Math.max(0, speed - (ROLL_DRAG + AIR_DRAG * drag * speed * speed) * dt);

/** 惰性の速さを保つのに要る回転数。休んでいるのと同じなので、80rpm より上にはしない */
export const coastCadence = (speed) => Math.min(80, speed / roadSpeed(1));

/** 後ろの端 (-half) から出たものを、前の端へ回した位置 */
export const loopX = (x, half) => ((((x + half) % (half * 2)) + half * 2) % (half * 2)) - half;

/** 相手を抜く側か。アタックしているか、速く回していれば抜く */
export const isFast = ({ stance, cadence }) => cadence > 0 && (stance === 'attack' || cadence >= FAST_CADENCE);

/**
 * 相手が自分に対して進む速さ (m/s)。正なら相手が前へ抜いていき、負なら自分が抜く。
 * 実際の速度差にすると一瞬で通り過ぎるので、どのバイクか分かる速さに抑える
 */
export const relativeSpeed = (me) => (isFast(me)
  ? -lerp(0.5, 0.9, (me.cadence - 80) / 140)
  : lerp(0.85, 0.5, me.cadence / FAST_CADENCE));

/** 相手の漕ぎ方。自分を抜く相手は必ずアタック、自分が抜く相手はいろいろ */
export const pickRivalStance = (me, random = Math.random) =>
  (isFast(me) ? ['seated', 'standing', 'attack'][Math.floor(random() * 3)] : 'attack');

export const RIVAL_CADENCE = { seated: 75, standing: 80, attack: 125 };

/** 次に現れる1台。今の1台 (current) は除き、続けて同じ1台 (last) は、ほかにいれば避ける。いなければ null */
export function pickRival(slots, { current, last }, random = Math.random) {
  const others = slots.filter((slot) => slot !== current);
  const fresh = others.filter((slot) => slot !== last);
  const choices = fresh.length ? fresh : others;
  return choices[Math.floor(random() * choices.length)] ?? null;
}

/** たまに2台で来る割合。自分が速いときは、まとめて抜けるよう多めに出す */
export const pairChance = (me) => (isFast(me) ? 0.5 : 0.3);

/** 次に現れる相手を count 台まで選ぶ。同じ1台は2度入れない */
export function pickRivals(slots, { current, last, count }, random = Math.random) {
  const chosen = [];
  while (chosen.length < count) {
    const slot = pickRival(slots.filter((each) => !chosen.includes(each)), { current, last }, random);
    if (!slot) break;
    chosen.push(slot);
  }
  return chosen;
}
