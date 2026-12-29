// ==========================================
// BGM の時間と選曲の計算（ブラウザの機能に依存しない）
// ==========================================

const BEATS_PER_BAR = 4;

export const beatSeconds = (bpm) => 60 / bpm;
export const barSeconds = (bpm) => beatSeconds(bpm) * BEATS_PER_BAR;

/** start から unit 秒ごとの区切りのうち、now から margin 秒より先で、いちばん近いもの */
export function nextBoundary({ start, unit, now, margin = 0 }) {
  const count = Math.ceil((now + margin - start) / unit - 1e-6);
  return start + Math.max(0, count) * unit;
}

/** シャッフルして順に出す。使い切ったら混ぜ直し、同じものは続けない（1つしかなければ繰り返す） */
export function createBag(items, random = Math.random) {
  let rest = [];
  let last = null;
  return () => {
    if (!items.length) return null;
    if (!rest.length) {
      rest = [...items];
      for (let i = rest.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [rest[i], rest[j]] = [rest[j], rest[i]];
      }
      if (rest.length > 1 && rest.at(-1) === last) rest.unshift(rest.pop());
    }
    last = rest.pop();
    return last;
  };
}

/**
 * 次のフレーズで重ねるものを選ぶ。一度に全部を替えると別の曲に聞こえるので、替えるのは changes 層までにする
 * parts: { 層の名前: { chance: 鳴らす割合 } } / current: いまの { 層の名前: 素材 }。休んでいる層は null
 */
export function pickLayers({ parts, bags, current, changes = 2, random = Math.random }) {
  const names = Object.keys(parts);
  const draw = (name) => (random() < (parts[name].chance ?? 1) ? bags[name]() : null);
  if (!current) return Object.fromEntries(names.map((name) => [name, draw(name)]));
  const changing = createBag(names, random);
  const next = { ...current };
  for (let i = 0; i < Math.min(changes, names.length); i++) {
    const name = changing();
    next[name] = draw(name);
  }
  return next;
}
