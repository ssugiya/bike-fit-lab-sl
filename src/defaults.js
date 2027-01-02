// ==========================================
// 初期値と、身長から求める体型の初期値 (単位: mm, deg)
// 画面とテストの両方から使うため、DOM や Three.js に依存しない
// ==========================================

export const DEFAULT_FRAME = {
  name: 'Specialized Tarmac SL8 (54)',
  stack: 544,
  reach: 384,
  headTubeAngle: 73.0,
  headTubeLength: 137,
  seatTubeAngle: 74.0,
  seatTubeLength: 473,
  bbDrop: 72,
  chainstayLength: 410,
  forkOffset: 44,
};

/** トップチューブの前後のつなぎ目を、いつもの位置から下げる量。完成車のデータにはなく、詳細設定だけで変える */
export const STANDARD_TOP_TUBE = { topTubeFrontDrop: 0, topTubeRearDrop: 0 };

export const DEFAULT_SETUP = {
  wheelOuterRadius: 339, // 700x28C (タイヤ幅28mm)
  rimOuterRadius: 311,   // 700C標準。外周との差がタイヤの太さになる
  rimHeight: 50,
  rearDisc: 0, // 1 なら後輪だけディスク。変形の途中は 0〜1 の間になる
  crankLength: 172.5, // DEFAULT_FRAME (サイズ54) の完成車の標準値
  saddleHeight: 710, // BBから座面中央までの直線距離
  saddleSetback: 20, // シートチューブ延長線から座面中央まで、後方への水平距離。画面では先端の後退量に換算する
  saddleLength: 270,
  spacerHeight: 20,
  stemLength: 100,
  stemAngle: -6,
  handleReach: 80,
  handleAngle: 0,
  gripMode: 'hoods', // flat / hoods / drops / auto / aero (TTバーがあるとき)
  aeroBar: 0, // 1 なら TTバーを付ける。付け外しの途中は 0〜1 の間になる
  seatstayJoinPct: 85,
  handleDrop: 125,
  handleWidth: 400,
  barType: 0, // 1 ならフラットバー。替える途中は 0〜1 の間になる
  barRise: 20, // フラットバーの握る部分の、クランプからの高さ
  barSweep: 8, // フラットバーの握る部分の、手前への曲がり (deg)
  qFactor: 150,
};

export const DROP_BAR_MAX = 520; // ドロップハンドルとして選べる幅の上限
const FLAT_BAR_WIDTH = 600;

/** ハンドルの形を替えたときの設定。幅は、その形らしくない値のときだけ直す */
export function barSetup(barType, { handleWidth, gripMode, aeroBar }) {
  const isAero = gripMode === 'aero' && aeroBar === 1;
  return {
    barType,
    gripMode: isAero ? 'aero' : barType ? 'flat' : 'hoods',
    handleWidth: barType ? Math.max(handleWidth, FLAT_BAR_WIDTH) : handleWidth > DROP_BAR_MAX ? DEFAULT_SETUP.handleWidth : handleWidth,
  };
}

const ROAD_TIRE_MAX = 32; // これより太いと、ロードのフォークに入らないことが多い

/** 完成車を選んだとき、ロードに付かない部品を標準に戻す。スマホの操作部だけでは戻せないため */
export const roadParts = (setup) => ({ ...wheelsForRoad(setup), ...(setup.barType ? barSetup(0, setup) : {}) });

/** ロードに入らない車輪だけを標準に戻し、少し太い・細いタイヤは残す */
export function wheelsForRoad({ wheelOuterRadius, rimOuterRadius }) {
  const fits = rimOuterRadius === DEFAULT_SETUP.rimOuterRadius && wheelOuterRadius - rimOuterRadius <= ROAD_TIRE_MAX;
  const { wheelOuterRadius: outer, rimOuterRadius: rim } = DEFAULT_SETUP;
  return fits ? { wheelOuterRadius, rimOuterRadius } : { wheelOuterRadius: outer, rimOuterRadius: rim };
}

/** 色の初期値。共有URLとメモリーに含める項目もこの一覧に従う */
export const DEFAULT_COLORS = {
  frameColor: '#ffea00',
  frameColor2: '#ffea00',
  frameColor3: '#ffea00',
  frameColor4: '#ffea00',
  logoColor: '#111111',
  barTapeColor: '#222630',
  tireColor: '#1d1d1f', // タイヤの側面。路面に触れる部分はいつも黒
  helmetColor: '#f1f2f3',
  jerseyColor: '#4d7c7a',
  sleeveColor: '#4d7c7a',
  shortsColor: '#2f3947',
  sockColor: '#eef0f2',
  shoeColor: '#3a424e',
};

/**
 * 最初に表示するバイク。レースのニュートラルサポートで走っていたバイクを意識した遊び
 * （黄色はMavicのCanyon、青はShimanoのPardus。フレームは現行の近いモデルで、色は見た目で決めた値）
 */
export const NEUTRAL_BIKES = [
  { modelId: 'canyon_ultimate_cfr', size: 'M', colors: { frameColor: '#ffea00', logoColor: '#111111' } },
  { modelId: 'pardus_robin_evo', size: 'M', colors: { frameColor: '#0085ca', frameColor2: '#0085ca', frameColor3: '#0085ca', frameColor4: '#0085ca', logoColor: '#ffffff' } },
];

/** exceptId: いま出ているモデル。続けて押しても、別のバイクが出るようにする */
export function pickNeutralBike(random = Math.random, exceptId = null) {
  const bikes = NEUTRAL_BIKES.filter((bike) => bike.modelId !== exceptId);
  return bikes[Math.floor(random() * bikes.length)];
}

export const DEFAULT_RIDER = {
  body: 0, // 体型。モデルA = 0、モデルB = 1
  height: 1780,
  inseam: 810,
  thighLength: 437,
  shinLength: 437,
  armLength: 644,
  upperArmLength: 331,
  forearmLength: 313,
  torsoLength: 534,
  hipHeight: 60, // ASSUMPTION: 座面中央から股関節中心までの高さ。実測して調整
  hipSetback: 30, // ASSUMPTION: 座面中央から股関節中心まで、後方への距離。実測して調整
  torsoAngle: 45,
  torsoMode: 'auto', // 'auto' = 肘の角度から前傾角を逆算 / 'manual' = スライダーの値
  shoulderWidth: 400,
  crankAngle: 90,
  autoRotate: false,
};

// 身長に対する腕の長さの比率。前腕は「肘〜手首」+「手首〜握り」で、入力定義の「肘〜握り」に合わせる。
const UPPER_ARM_RATIO = 0.186;
const ELBOW_TO_WRIST_RATIO = 0.146;
const WRIST_TO_GRIP_RATIO = 0.030; // ASSUMPTION: 身長1780mmで約54mm (WRIST_OFFSET の長さ)。実測して調整
const FOREARM_RATIO = ELBOW_TO_WRIST_RATIO + WRIST_TO_GRIP_RATIO;
export const UPPER_ARM_SHARE = UPPER_ARM_RATIO / (UPPER_ARM_RATIO + FOREARM_RATIO);

// 身長に対する左右の肩の間隔の比率。身長178cmで400mm。
// ANSUR II (米陸軍の実測 6,068人) の肩峰幅は、身長の平均23.3% (男性23.7%、女性22.4%、個人差の標準偏差は約1%)。
// ここでの肩は腕の付け根の関節なので、骨の端で測る肩峰幅より少し狭い値でよい
const SHOULDER_RATIO = 400 / 1780;
const SHOULDER_RATIO_B = SHOULDER_RATIO - 0.013; // モデルB。上の実測の男女差に合わせる

// ペダル軸 (クランク最下点) からサドルまでの距離の、股下に対する比率。
// 股下の109%とする Hamley 法の値。膝の角度が身長によって偏らないことを計算で確認
const SADDLE_TO_PEDAL_RATIO = 1.09;

export const saddleHeightFor = (inseam, crankLength) => Math.round(inseam * SADDLE_TO_PEDAL_RATIO - crankLength);

/**
 * 身長から体型とサドル高の初期値を求める。
 * 体型 (body) で変わるのは肩幅だけ。
 * クランク長は身長で変えない。フレームサイズの標準値か、利用者が選んだ値を受け取る。
 */
export function deriveFromHeight(height, crankLength, body = 0) {
  const inseam = Math.round(height * 0.455);
  const upperArmLength = Math.round(height * UPPER_ARM_RATIO);
  const forearmLength = Math.round(height * FOREARM_RATIO);
  return {
    rider: {
      height,
      inseam,
      thighLength: Math.round(inseam * 0.54),
      shinLength: Math.round(inseam * 0.54),
      armLength: upperArmLength + forearmLength,
      upperArmLength,
      forearmLength,
      torsoLength: Math.round(height * 0.30),
      shoulderWidth: Math.round(height * (body === 1 ? SHOULDER_RATIO_B : SHOULDER_RATIO)),
    },
    setup: { saddleHeight: saddleHeightFor(inseam, crankLength) },
  };
}
