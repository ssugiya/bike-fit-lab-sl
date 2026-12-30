// ==========================================
// 効果音の音量と、ループのつなぎ目の計算（ブラウザの機能に依存しない）
// ==========================================

const clamp01 = (value) => Math.min(1, Math.max(0, value));

const CHAIN_FULL_SPEED = 1.5; // チェーンの音が聞こえきる速さ (m/s)。止まり際だけ小さくなる
const ROAD_FULL_SPEED = 17;   // ロードノイズが最大になる速さ (m/s)。全力のアタックで時速約61km
const ROAD_CURVE = 1.5;       // 大きいほど、遅いときに静かで、速いときに急に大きくなる

/** 車輪が回っている間のチェーンの音 (0〜1) */
export const chainLevel = (speed) => clamp01(speed / CHAIN_FULL_SPEED);

/** 路面の音 (0〜1)。道を走っている間だけ、速いほど大きい */
export const roadLevel = (speed, onRoad) => (onRoad ? clamp01(speed / ROAD_FULL_SPEED) ** ROAD_CURVE : 0);

const SILENCE = 0.002; // これより小さい音は無音とみなす

/**
 * 繰り返しても切れ目が聞こえない波形にする。MP3 の前後に付く無音を削り、終わりの fade 個を頭に重ねる
 * channels: チャンネルごとの波形 (Float32Array)
 */
export function makeLoop(channels, fade) {
  const isLoud = (i) => channels.some((data) => Math.abs(data[i]) > SILENCE);
  let from = 0;
  let to = channels[0].length;
  while (from < to && !isLoud(from)) from++;
  while (to > from && !isLoud(to - 1)) to--;
  if (from === to) return channels; // 全部が無音
  const overlap = Math.min(fade, Math.floor((to - from) / 4));
  const length = to - from - overlap;
  return channels.map((data) => {
    const loop = data.slice(from, from + length);
    for (let i = 0; i < overlap; i++) {
      const t = (i + 0.5) / overlap;
      // 重なる所で小さく聞こえないよう、2つの音量は2乗の和を1にする
      loop[i] = data[from + i] * Math.sin((t * Math.PI) / 2) + data[from + length + i] * Math.cos((t * Math.PI) / 2);
    }
    return loop;
  });
}
