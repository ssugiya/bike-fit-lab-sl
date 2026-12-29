// ==========================================
// 敵の性格（DOM・Three.js に依存しない）。現れるたびに決まり、勝負の進め方 (duel.js) を変える
// ==========================================

/**
 * tank: 体力の量。多いほど減りにくい / recover: 休んだときの戻りの早さ
 * follow: 前の自分が緩めても、前へ出ずに後ろに付き続ける割合
 * ready: 後ろで休み、体力がここまで戻ったら仕掛ける
 * grit: 前を引くのに疲れても、体力がこれだけ余計に減るまで後ろへ下がらない
 * surgeEvery: 前を走りながら、逃げようとする間隔（秒）。0 なら逃げない
 * attack: 仕掛けたときの、体力の使い方・引き離す速さ (mm/s)・粘る秒数
 */
export const STANDARD = {
  tank: 1, recover: 1, follow: 0.5, ready: 0.85, grit: 0, surgeEvery: 0,
  attack: { cost: 0.06, pullAway: 400, holdS: 3.5 },
};

export const PERSONAS = {
  allrounder: STANDARD,
  // ずっと後ろに付いてきて、十分に休んでから仕掛ける
  follower: { ...STANDARD, follow: 1, ready: 0.95, recover: 0.9 },
  // 前に出ると、何度も逃げようとする
  escaper: { ...STANDARD, tank: 1.1, follow: 0.2, ready: 0.75, grit: 0.2, surgeEvery: 5, attack: { cost: 0.05, pullAway: 340, holdS: 4 } },
  // 体力は多いが、戻りが遅く、仕掛けは緩い
  diesel: { ...STANDARD, tank: 1.12, recover: 0.7, follow: 0.35, attack: { cost: 0.05, pullAway: 300, holdS: 5 } },
  // 体力は少ないが、すぐ戻り、鋭く短く仕掛ける
  sprinter: { ...STANDARD, tank: 0.75, recover: 1.4, follow: 0.7, ready: 0.8, attack: { cost: 0.07, pullAway: 650, holdS: 2.4 } },
};

export const SPREAD = 0.08; // 同じ性格でも、体力と戻りの早さはこれだけばらつく

/** 性格を1つ選ぶ */
export function pickPersona(random = Math.random) {
  const kinds = Object.keys(PERSONAS);
  const kind = kinds[Math.floor(random() * kinds.length)];
  const vary = (value) => value * (1 + SPREAD * (random() * 2 - 1));
  const persona = PERSONAS[kind];
  return { ...persona, kind, tank: vary(persona.tank), recover: vary(persona.recover) };
}
