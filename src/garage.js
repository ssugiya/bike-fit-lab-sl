// ==========================================
// ガレージ（保存した設定）の並びと見分け方の計算（DOM に依存しない）
// slots は { '1': 設定, ... }
// ==========================================

// 横に送って探せる台数にとどめる。1台は約23KBで、ブラウザの保存容量には約230台まで入る
const MAX_BIKES = 30;
export const SLOT_KEYS = Array.from({ length: MAX_BIKES }, (_, i) => String(i + 1));

// 設定ではないもの。同じ設定かどうかを比べるときに無視する
const IGNORED = new Set(['name', 'label', 'thumb', 'sizeAnchor', 'crankAngle', 'autoRotate', 'frameModel', 'frameSize', 'torsoAngle']);

/** 同じ設定か。片方にしかない項目（以前の保存データにない項目など）は比べない */
export function isSameSetup(a, b) {
  return Object.keys(a).every((key) => {
    if (IGNORED.has(key) || !(key in b)) return true;
    const [x, y] = [a[key], b[key]];
    if (x && y && typeof x === 'object' && typeof y === 'object') return isSameSetup(x, y);
    if (typeof x === 'number' && typeof y === 'number') return Math.abs(x - y) < 0.05;
    return x === y;
  });
}

const MAX_NAME_LENGTH = 24;

/** 入力された名前を整える。空なら null（モデル名の表示に戻す） */
export const cleanName = (input) =>
  [...input.replace(/\s+/g, ' ').trim()].slice(0, MAX_NAME_LENGTH).join('').trim() || null;

export const usedSlots = (slots) => SLOT_KEYS.filter((slot) => slots[slot]);

/** 空いている最初の場所。いっぱいなら null */
export const freeSlot = (slots) => SLOT_KEYS.find((slot) => !slots[slot]) ?? null;

/** いまの設定と同じものを保存した場所。なければ null */
export const findSlot = (slots, snapshot) =>
  usedSlots(slots).find((slot) => isSameSetup(slots[slot], snapshot)) ?? null;

/**
 * slot の1台を左から index 番目（0 から）へ移した並び。次に保存する1台が右端に入るよう、空きは詰める。
 * slotOf は移す前の場所から、移した後の場所を引く表
 */
export function moveSlot(slots, slot, index) {
  const order = usedSlots(slots).filter((key) => key !== slot);
  if (slots[slot]) order.splice(index, 0, slot);
  return {
    slots: Object.fromEntries(order.map((key, i) => [SLOT_KEYS[i], slots[key]])),
    slotOf: Object.fromEntries(order.map((key, i) => [key, SLOT_KEYS[i]])),
  };
}

/** 隣の1台。端では反対側へ回り、保存していない姿からは端に移る。1台もなければ null */
export function nextSlot(slots, current, direction) {
  const used = usedSlots(slots);
  if (!used.length) return null;
  const index = used.indexOf(current);
  if (index < 0) return direction > 0 ? used[0] : used.at(-1);
  return used[(index + direction + used.length) % used.length];
}
