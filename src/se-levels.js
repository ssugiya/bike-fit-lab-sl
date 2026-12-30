// ==========================================
// 効果音の音量と、ループのつなぎ目の計算（ブラウザの機能に依存しない）
// ==========================================

const clamp01 = (value) => Math.min(1, Math.max(0, value));

const CHAIN_FULL_SPEED = 1.5; // チェーンの音が聞こえきる速さ (m/s)。止まり際だけ小さくなる
const ROAD_FULL_SPEED = 17;   // ロードノイズが最大になる速さ (m/s)。全力のアタックで時速約61km
const ROAD_CURVE = 1.5;       // 大きいほど、遅いときに静かで、速いときに急に大きくなる

/** 漕いでいる間のチェーンの音 (0〜1) */
export const chainLevel = (speed) => clamp01(speed / CHAIN_FULL_SPEED);

/** 路面の音 (0〜1)。道を走っている間だけ、速いほど大きい */
export const roadLevel = (speed, onRoad) => (onRoad ? clamp01(speed / ROAD_FULL_SPEED) ** ROAD_CURVE : 0);

const SILENCE = 0.002; // これより小さい音は無音とみなす

/** 前後の無音を除いた範囲 [from, to)。全部が無音なら from === to */
function soundRange(channels) {
  const isLoud = (i) => channels.some((data) => Math.abs(data[i]) > SILENCE);
  let from = 0;
  let to = channels[0].length;
  while (from < to && !isLoud(from)) from++;
  while (to > from && !isLoud(to - 1)) to--;
  return [from, to];
}

/**
 * 繰り返しても切れ目が聞こえない波形にする。MP3 の前後に付く無音を削り、終わりの fade 個を頭に重ねる
 * channels: チャンネルごとの波形 (Float32Array)
 */
export function makeLoop(channels, fade) {
  const [from, to] = soundRange(channels);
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

const TEXTURE_S = 6;   // 作るループの長さ
const PIECE_S = 0.3;   // 切り出す1つの長さ
const EDGE_S = 0.03;   // 素材の始まりと終わりは音が小さくなりがちなので、使わない長さ

/**
 * 「ザー」という短い音から、長いループを作る。短いまま繰り返すと、同じ揺れが規則正しく来て「プツ、プツ」と聞こえる
 * ばらばらの位置から切り出し、重ねながら輪になるようにつなぐ。拍や音程のある音には向かない
 */
export function makeTexture(channels, rate, random = Math.random) {
  const [start, end] = soundRange(channels);
  if (start === end) return channels;
  const edge = Math.min(Math.round(EDGE_S * rate), Math.floor((end - start) / 8));
  const from = start + edge;
  const usable = end - edge - from;
  const fade = Math.floor(Math.min(PIECE_S * rate, usable / 2) / 3);
  if (fade < 1) return channels;
  const piece = fade * 3;
  const hop = piece - fade;
  const count = Math.ceil((TEXTURE_S * rate) / hop);
  const made = channels.map(() => new Float32Array(count * hop));
  const room = usable - piece;
  let at = random() * room;
  for (let n = 0; n < count; n++) {
    // 前と近い所を選ぶと、同じ音が続いて聞こえるので、4分の1以上ずらす
    at = (at + room * (0.25 + random() * 0.5)) % room;
    const pos = from + Math.floor(at);
    for (let i = 0; i < piece; i++) {
      const t = Math.min(1, (i + 0.5) / fade, (piece - i - 0.5) / fade);
      const level = Math.sin((t * Math.PI) / 2);
      const to = (n * hop + i) % made[0].length;
      channels.forEach((data, c) => { made[c][to] += data[pos + i] * level; });
    }
  }
  return made;
}
