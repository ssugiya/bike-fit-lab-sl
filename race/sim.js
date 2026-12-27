// ==========================================
// レースの試作: ルールと相手の動き（DOM・Three.js に依存しない）
// 単位は m, 秒, W/kg。数値はどれも、遊んで調整するための仮の値
// ==========================================

export const COURSE = [
  { name: '上り', length: 200, grade: 0.07 },
  { name: '下り', length: 300, grade: -0.055 },
  { name: '平坦', length: 620, grade: 0 },
];
export const GOAL = COURSE.reduce((sum, part) => sum + part.length, 0);
const BLEND = 18; // 坂の変わり目をなめらかにする距離

/** スタートからの距離 s にある区間 */
export function partAt(s) {
  let end = 0;
  for (const part of COURSE) {
    end += part.length;
    if (s < end) return part;
  }
  return COURSE.at(-1);
}

export function gradeAt(s) {
  let start = 0;
  let grade = COURSE[0].grade;
  for (const part of COURSE.slice(0, -1)) {
    start += part.length;
    const next = COURSE[COURSE.indexOf(part) + 1].grade;
    const t = Math.min(1, Math.max(0, (s - start + BLEND) / (2 * BLEND)));
    grade += (next - part.grade) * t * t * (3 - 2 * t);
  }
  return grade;
}

/** 自分のパワー。踏み続けられる力の何倍か。「踏む」は坂と平坦で変わる (FRONT_*) */
export const LEVELS = { save: 0.7, steady: 1 };
/** 姿勢。上体を下げると風を受けにくいが、体力を使い、上りでは踏みにくい */
const HIGH_AERO = 1.08;
const LOW_AERO = 0.72;
const RIVAL_LOW = 0.76;
const LOW_TIRE = 1.2;        // 下げている間に1秒で減る体力
const LOW_CLIMB = 0.92;

const G = 9.81;
const ROLLING = 0.005 * G;
// 空気抵抗と踏む力は、ツール・ド・フランスのゴール前の速さ（集団 約55km/h、スプリント 65〜73km/h）に合わせた
const AIR = 0.00165;
const BASE_CP = 4.8;        // 体力が減りも増えもしない力
const WHEEL_GAP = 2.2;      // 後ろに付くときの、前の人との距離
const ATTACK_POWER = 3.5;    // 踏み続けられる力の何倍か
const CLIMB_ATTACK = 1.8;    // 上りは風が弱く、同じ力だと差が付きすぎるので抑える
const BURST = 1.8;           // 踏み出しの1秒ほどは、さらに何倍か。押した手ごたえを出す
const ATTACK_COST = 5;       // 踏み出すたびに減る精神力。細かい連打を得にしない
export const CALM = 25;       // 精神力を使い切ると、ここまで戻るまでアタックできない
export const RECOVERED = 15;  // 使い切ると、ここまで戻るまで踏めない
const ATTACK_DRAIN = 9.5;    // アタック中に1秒で減る精神力
const ATTACK_TIRE = 5;     // アタック中に1秒で減る体力
const CLOSE = 10;            // 先頭からこの距離 (m) までは、気持ちが落ち着いている
const WORRY = 0.08;          // それより1m離されるごとに、1秒で減る精神力
const WORRY_MAX = 3.5;
const CALM_DOWN = 0.7;       // 先頭の近くで、1秒に戻る精神力
const FRONT_FLAT = 2.2;      // 前へ出る力。速い所では風に負けるので、上りより強く踏む
const FRONT_CLIMB = 1.25;
const FRONT_DRAIN = 4.5;       // 前へ出ている間に1秒で減る体力
const DRAIN = 11;            // 1倍ぶん余計に踏むと、1秒に減る体力。少し余計に踏むだけでも、割高に減る
const RECOVER = 2.6;
export const ROAD_HALF = 2.6;
const LANES = [-1.1, 0, 1.1]; // 集団は3列になって走る

/** 精神力が下がると、体力の上限も下がる */
export const staminaLimit = (rider) => 60 + 0.4 * rider.morale;

const TYPES = {
  climber: { label: '登り屋', cp: 1.035, attack: 0.94, chase: 0.45 },
  breaker: { label: '逃げ屋', cp: 1.02, attack: 0.97, chase: 0.35 },
  sprinter: { label: 'スプリンター', cp: 0.985, attack: 1.09, chase: 0.25 },
};
const NAMES = ['アオキ', 'ベルナ', 'クロダ', 'ディアス', 'エンドウ', 'フェリ', 'ゴトウ', 'ハーン', 'イノウエ', 'ジャン'];

export function createRace({ random = Math.random } = {}) {
  const between = (a, b) => a + (b - a) * random();
  const shuffled = (list) => list.map((v) => [random(), v]).sort((a, b) => a[0] - b[0]).map(([, v]) => v);
  // 3種類は必ずいて、残りの顔ぶれは毎回変わる
  const kinds = shuffled(['climber', 'climber', 'breaker', 'breaker', 'sprinter', 'sprinter',
    ...Array.from({ length: 4 }, () => shuffled(Object.keys(TYPES))[0])]);

  const make = (over) => ({
    v: 6.2, z: 0, stamina: 100, morale: 100, power: BASE_CP, mode: 'follow', aero: 1, tuck: 0, attack: 1, attackTime: 0,
    finishedAt: null, ...over,
  });
  const slots = shuffled(Array.from({ length: 11 }, (_, i) => i).filter((i) => i !== 7));
  const place = (slot) => ({ s: 12 - Math.floor(slot / 3) * 2.3 - (slot % 3) * 0.6, z: LANES[slot % 3], lane: LANES[slot % 3] });
  const player = make({ id: 0, isPlayer: true, name: 'あなた', cp: BASE_CP, mode: 'steady', tuck: 0, ...place(7) });
  const rivals = kinds.map((type, i) => {
    const t = TYPES[type];
    const breakPoints = [between(160, 205), between(430, 500), between(520, 640)];
    return make({
      id: i + 1, name: NAMES[i], type, label: t.label,
      cp: BASE_CP * t.cp * between(0.965, 1.015), attack: t.attack * between(0.97, 1.03), chaseWill: t.chase,
      attackAt: type === 'climber' ? between(70, 165) : type === 'breaker' ? breakPoints[Math.floor(random() * 3)] : Infinity,
      sprintAt: GOAL - (type === 'sprinter' ? between(120, 185) : between(100, 210)),
      ...place(slots[i]),
    });
  });
  const riders = [player, ...rivals];
  const race = { time: 0, riders, player, events: [], over: false };
  let pullerId = rivals[0].id;
  let pullUntil = 0;

  const say = (kind, rider) => race.events.push({ kind, rider, time: race.time });

  function startAttack(rider, seconds) {
    rider.mode = 'attack';
    rider.attackTime = seconds;
    rider.attackedAt = race.time;
    rider.morale = Math.max(1, rider.morale - ATTACK_COST);
    rider.attackId = `${rider.id}-${race.time.toFixed(2)}`;
    say('attack', rider);
    // 近くにいる相手は、追うか見送るかを決める
    let chasers = 0;
    rivals.forEach((other) => {
      if (other === rider || other.finishedAt || ['attack', 'chase'].includes(other.mode)) return;
      const behind = rider.s - other.s;
      if (behind < -6 || behind > 14 || other.stamina < 48 || other.morale < 35) return;
      if (random() > other.chaseWill / (1 + chasers)) return;
      chasers++;
      Object.assign(other, { mode: 'chase', target: rider, reactIn: between(0.4, 1.3), attackTime: between(5, 9) });
    });
  }

  /** 前にいる一番近い人と、風よけの効き具合 */
  function lookAhead(rider) {
    let wheel = null;
    let gap = Infinity;
    let ahead = 0;
    let mate = null; // 同じ列の前の人
    let laneGap = Infinity;
    for (const other of riders) {
      const d = other.s - rider.s;
      if (other === rider || d <= 0.6) continue;
      if (d < 15) ahead++;
      if (other.mode === 'drift' && d < 6) continue;
      if (d < gap) [wheel, gap] = [other, d];
      if (d < laneGap && d < 7 && Math.abs(other.z - rider.z) < 0.7) [mate, laneGap] = [other, d];
    }
    let shelter = 0;
    for (const other of riders) {
      const d = other.s - rider.s;
      if (other === rider || d < 1 || d > 14 || Math.abs(other.z - rider.z) > 1.6) continue;
      shelter = Math.max(shelter, 0.45 * Math.exp(-Math.max(0, d - WHEEL_GAP) / 5));
    }
    // 同じ列に前の人がいなければ、隣の列の人と半分ずれて並ぶ
    const [leader, room] = mate ? [mate, laneGap] : [wheel, gap + WHEEL_GAP - 1];
    return { wheel, gap, leader, room, mate, laneGap, draft: 1 - shelter - (shelter > 0.2 && ahead >= 3 ? 0.08 : 0) };
  }

  const resistance = (v, s, k) => G * gradeAt(s) + ROLLING + k * v * v;

  function followPower(rider, wheel, gap, k, limit) {
    const goal = wheel.v + Math.max(-2, Math.min(2.5, (gap - WHEEL_GAP) * 0.6));
    const need = rider.v * (resistance(rider.v, rider.s, k) + (goal - rider.v) * 1.5);
    return { power: Math.max(0, Math.min(limit, need)), brake: need < 0 ? Math.min(2.5, -need / rider.v) : 0 };
  }

  function decide(rider, input, dt) {
    if (rider.isPlayer) {
      rider.tuck += ((input.low ? 1 : 0) - rider.tuck) * Math.min(1, dt * 5);
      rider.aero = HIGH_AERO + (LOW_AERO - HIGH_AERO) * rider.tuck;
      // 使い切ったあとは、押したままでは再開しない。一度離して、使いどころを選び直す
      if (rider.broken || rider.spent) rider.mustRelease = true;
      else if (!input.attack) rider.mustRelease = false;
      const wants = input.attack && !rider.mustRelease && !rider.spent && !rider.broken && rider.morale > (rider.mode === 'attack' ? 0 : 8);
      if (wants && rider.mode !== 'attack') startAttack(rider, Infinity);
      else if (!wants) {
        const mode = input.power === 'push' ? 'front' : input.power ?? 'steady';
        if (mode === 'front' && rider.mode !== 'front' && rider.mode !== 'attack') rider.frontAt = race.time;
        rider.mode = mode;
      }
      return;
    }
    if (rider.s >= rider.sprintAt && !rider.sprinting) {
      rider.sprinting = true;
      startAttack(rider, Infinity);
    } else if (rider.s >= rider.attackAt && rider.mode !== 'attack') {
      rider.attackAt = Infinity;
      if (rider.stamina > 55) {
        startAttack(rider, between(3, 5));
        rider.solo = true;
      }
    }
    if (rider.mode === 'attack' || rider.mode === 'chase') {
      rider.attackTime -= dt;
      if (rider.attackTime <= 0 || (!rider.sprinting && (rider.stamina < 28 || rider.morale < 55)) || rider.broken) rider.mode = rider.solo ? 'solo' : 'follow';
    }
  }

  /** 集団の先頭を交代で引く。逃げができると、差に応じて速める */
  function organize() {
    const pack = rivals.filter((r) => !r.finishedAt && ['follow', 'pull', 'drift'].includes(r.mode));
    if (!pack.length) return;
    const front = pack.reduce((a, b) => (a.s > b.s ? a : b));
    const near = pack.filter((r) => front.s - r.s < 14);
    let puller = pack.find((r) => r.id === pullerId && r.mode === 'pull');
    if (!puller || race.time > pullUntil || front.s - puller.s > 9) {
      if (puller) puller.mode = 'drift';
      const fresh = near.filter((r) => r !== puller).sort((a, b) => b.stamina + b.s * 3 - a.stamina - a.s * 3)[0] ?? front;
      pullerId = fresh.id;
      pullUntil = race.time + between(6, 11);
      fresh.mode = 'pull';
    }
    pack.forEach((r) => { if (r.mode === 'drift' && front.s - r.s > 9) r.mode = 'follow'; });
    const lead = Math.max(...riders.filter((r) => !r.finishedAt).map((r) => r.s)) - front.s;
    race.lead = lead;
    const finale = Math.min(1, Math.max(0, (front.s - (GOAL - 420)) / 150)) * 0.3; // ゴールが近づくと、集団全体が速くなる
    // 上りでは無理に追わずにまとまり、下りと平坦で追い上げる
    race.pace = 1 + Math.min(gradeAt(front.s) > 0.03 ? 0.03 : 0.4, Math.max(finale, Math.max(0, lead - 4) * 0.014));
  }

  function step(dt, input = {}) {

    race.time += dt;
    organize();
    const leaderS = Math.max(...riders.map((r) => Math.min(r.s, GOAL)));
    riders.forEach((rider) => {
      if (rider.finishedAt) {
        rider.v += (8 - rider.v) * dt * 0.5;
        rider.s += rider.v * dt;
        return;
      }
      decide(rider, input, dt);
      if (!rider.isPlayer) { // 敵も、下りと、平坦で風を受けて踏むときは上体を下げる
        const exposed = ['attack', 'chase', 'solo', 'pull'].includes(rider.mode);
        const wantsLow = gradeAt(rider.s) < -0.03 || (exposed && gradeAt(rider.s) < 0.03);
        rider.tuck += ((wantsLow ? 1 : 0) - rider.tuck) * Math.min(1, dt * 4);
        rider.aero = 1 + (RIVAL_LOW - 1) * rider.tuck;
      }
      const { wheel, gap, leader, room, mate, laneGap, draft } = lookAhead(rider);
      rider.draft = draft;
      rider.gap = wheel ? gap : null; // 前の人との距離。先頭なら null
      // 追う集団は、先頭でも人数の力で風に強い
      const k = AIR * rider.aero * draft * (rider.mode === 'pull' && race.lead > 6 ? 0.7 : 1);
      if (rider.stamina <= 0.5) rider.spent = true;
      else if (rider.stamina > RECOVERED) rider.spent = false;
      if (rider.morale <= 0.5) rider.broken = true;
      else if (rider.morale > CALM) rider.broken = false;
      const empty = rider.spent;
      rider.shield = draft < 0.8 && laneGap < 6 ? mate : null; // 風よけになっている、すぐ前の人
      const limit = rider.cp * (empty ? 0.76 : 1.45);
      let power = rider.cp * 0.8;
      let brake = 0;
      if (rider.mode === 'attack') power = empty || rider.broken ? rider.cp * 0.76 : rider.cp * (gradeAt(rider.s) > 0.03 ? CLIMB_ATTACK : ATTACK_POWER) * rider.attack * (1 + (BURST - 1) * Math.exp(-(race.time - rider.attackedAt) / 0.7));
      else if (rider.mode === 'chase' && (rider.reactIn -= dt) <= 0) {
        const d = rider.target.s - rider.s;
        ({ power, brake } = d > 0.6
          ? followPower(rider, rider.target, d, k, rider.cp * (empty ? 0.76 : 2.1))
          : { power: rider.cp, brake: 0 });
      } else if (rider.mode === 'front' || rider.mode === 'solo') {
        const push = !rider.isPlayer ? 1.06 : gradeAt(rider.s) > 0.03 ? FRONT_CLIMB : FRONT_FLAT;
        const kick = rider.isPlayer ? 1 + 0.9 * Math.exp(-(race.time - (rider.frontAt ?? -9)) / 0.8) : 1; // 踏み出しの手ごたえ
        power = empty ? limit : rider.cp * push * kick;
      }
      else if (rider.isPlayer) {
        // 選んだ力で走る。前が詰まったら、ぶつからないように力を抜く（そのぶん休める）
        power = rider.cp * LEVELS[rider.mode];
        if (mate && laneGap < 3.2) ({ power, brake } = followPower(rider, mate, laneGap, k, power));
      } else if (rider.mode === 'pull') power = Math.min(limit, rider.cp * race.pace);
      else if (rider.mode === 'drift') power = rider.cp * 0.6;
      else if (wheel && gap < 60) ({ power, brake } = followPower(rider, leader, room, k, limit));
      if (empty) power = Math.min(power, rider.cp * 0.76);
      // 速い下りでは、踏んでもほとんど速くならない。足を止めて休む
      if (!rider.isPlayer && gradeAt(rider.s) < -0.03 && !['attack', 'chase', 'front'].includes(rider.mode)) power = Math.min(power, rider.cp * (gap > 5 && gap < 60 ? 0.95 : 0.5));

      if (rider.isPlayer && gradeAt(rider.s) > 0.03) power *= 1 + (LOW_CLIMB - 1) * rider.tuck;
      rider.power = power;
      const effort = power / rider.cp - 1;
      const share = rider.mode === 'pull' ? 0.5 : 1; // 集団は交代で引くので、1人あたりの負担が軽い
      if (rider.mode === 'attack' && !empty && !rider.broken) {
        rider.morale -= ATTACK_DRAIN * dt;
        rider.stamina -= ATTACK_TIRE * dt;
      } else if (rider.isPlayer && rider.mode === 'front' && !empty) rider.stamina -= FRONT_DRAIN * (race.time - rider.frontAt < 1 ? 2 : 1) * dt; // 細かい切り替えを得にしない
      else rider.stamina += (effort > 0 ? -DRAIN * share * effort ** 0.7 : -RECOVER * (rider.isPlayer ? 1.6 : 1) * effort) * dt;
      if (rider.isPlayer) rider.stamina -= LOW_TIRE * rider.tuck * dt;
      rider.v = Math.max(2, rider.v + (power / Math.max(rider.v, 3) - resistance(rider.v, rider.s, k) - brake) * dt);

      // 先頭から離されるほど、精神力がじりじり減る。近くにいれば戻る
      rider.behind = leaderS - rider.s;
      if (rider.behind > CLOSE) rider.morale -= Math.min(WORRY_MAX, (rider.behind - CLOSE) * WORRY) * dt;
      else if (rider.mode !== 'attack') rider.morale += CALM_DOWN * dt;
      rider.morale = Math.min(100, Math.max(0, rider.morale));
      rider.stamina = Math.min(staminaLimit(rider), Math.max(0, rider.stamina));
    });

    steer(dt);
    riders.forEach((rider) => {
      const before = rider.s;
      if (rider.finishedAt) return;
      rider.s += rider.v * dt;
      if (rider.s >= GOAL) {
        rider.finishedAt = race.time - (rider.s - GOAL) / Math.max(rider.v, 1);
        if (before < GOAL) say('finish', rider);
      }
    });
    if (player.finishedAt) race.over = true;
  }

  /** 横の位置。前が近いときは横へ出て抜き、並んだら離れる */
  function steer(dt) {
    riders.forEach((rider) => {
      let push = (rider.lane - rider.z) * 0.5;
      riders.forEach((other) => {
        if (other === rider) return;
        const ds = other.s - rider.s;
        const dz = rider.z - other.z;
        const side = dz === 0 ? (rider.id > other.id ? 1 : -1) : Math.sign(dz);
        const passing = ds > 0 && ds < 4.5 && rider.v > other.v + 0.25;
        if (Math.abs(ds) < 1.9 && Math.abs(dz) < 0.75) push += side * (0.75 - Math.abs(dz)) * 7;
        else if (passing && Math.abs(dz) < 0.75) push += side * 2.2;
      });
      rider.z = Math.min(ROAD_HALF, Math.max(-ROAD_HALF, rider.z + Math.max(-2, Math.min(2, push)) * dt));
    });
  }

  race.step = step;
  race.standings = () => [...riders].sort((a, b) =>
    (a.finishedAt ?? Infinity) - (b.finishedAt ?? Infinity) || b.s - a.s);
  return race;
}
