// ==========================================
// 「元に戻す」の履歴（DOM に依存しない）
// ==========================================

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function createHistory(limit = 50) {
  const entries = [];
  return {
    /** 変更する直前の設定を残す。前回から変わっていなければ残さない */
    record(snapshot) {
      if (entries.length && same(entries.at(-1), snapshot)) return;
      entries.push(structuredClone(snapshot));
      if (entries.length > limit) entries.shift();
    },
    /** current より前の設定を取り出す。なければ null */
    undo(current) {
      while (entries.length) {
        const entry = entries.pop();
        if (!same(entry, current)) return entry;
      }
      return null;
    },
    get isEmpty() { return entries.length === 0; },
  };
}
