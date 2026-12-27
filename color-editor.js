// ==========================================
// 色を1か所ずつ変える操作部。下段の丸で場所を選び、上段の色見本で色を選ぶ
// 値そのものは持たず、いまの色は refresh() で受け取る
// ==========================================
import { SWATCHES, visibleColorKeys } from './palettes.js';

export function createColorEditor(root, { setColor, shuffleColors, onChoose, onRepeat }) {
  let chosen = null;
  let shownKey = null;

  const button = (className, onClick) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = className;
    btn.addEventListener('click', onClick);
    return btn;
  };
  const row = (className, ...children) => {
    const div = document.createElement('div');
    div.className = className;
    div.append(...children);
    return div;
  };

  const shuffleBtn = button('color-shuffle', shuffleColors);
  const swatchBtns = SWATCHES.map((color) => {
    const btn = button('color-dot', () => {
      onRepeat(false);
      setColor(chosen, color);
    });
    btn.style.setProperty('--dot', color);
    btn.dataset.color = color;
    btn.setAttribute('aria-label', color);
    return btn;
  });

  // 端末の色選びの画面。選んでいる間の変化は、まとめて1回の変更にする
  const picker = document.createElement('input');
  picker.type = 'color';
  picker.addEventListener('input', () => {
    setColor(chosen, picker.value);
    onRepeat(true);
  });
  ['change', 'blur'].forEach((type) => picker.addEventListener(type, () => onRepeat(false)));
  const pickerLabel = document.createElement('label');
  pickerLabel.className = 'color-picker';
  pickerLabel.append(picker);

  const swatchRow = row('color-swatches', ...swatchBtns);
  const swatchLine = row('color-line', swatchRow, pickerLabel);
  const partRow = row('color-line color-parts');
  root.append(shuffleBtn, swatchLine, partRow);

  function choose(key) {
    onRepeat(false);
    chosen = key;
    onChoose(key);
  }

  return {
    /** 選んでいる場所。全体をまとめて変えるときは null */
    get chosen() { return chosen; },
    clear() { chosen = null; },
    refresh(colors, text) {
      const keys = visibleColorKeys(colors);
      if (!keys.includes(chosen)) chosen = null;
      if (partRow.dataset.keys !== keys.join()) {
        partRow.dataset.keys = keys.join();
        partRow.replaceChildren(...keys.map((key) => {
          const btn = button('color-dot', () => choose(chosen === key ? null : key));
          btn.dataset.key = key;
          return btn;
        }));
      }
      [...partRow.children].forEach((btn) => {
        const { key } = btn.dataset;
        btn.style.setProperty('--dot', colors[key]);
        btn.setAttribute('aria-label', text.labels[key]);
        btn.setAttribute('aria-pressed', String(key === chosen));
      });
      shuffleBtn.textContent = text.shuffle;
      shuffleBtn.hidden = chosen !== null;
      swatchLine.hidden = chosen === null;
      picker.setAttribute('aria-label', text.anyColor);
      if (chosen) {
        const current = colors[chosen].toLowerCase();
        picker.value = current;
        swatchBtns.forEach((btn) => {
          const isCurrent = btn.dataset.color === current;
          // 矢印で送ったときも、選んでいる色を列の外に隠さない
          const isNew = isCurrent && (shownKey !== chosen || btn.getAttribute('aria-pressed') !== 'true');
          btn.setAttribute('aria-pressed', String(isCurrent));
          if (isNew) btn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        });
      }
      shownKey = chosen;
    },
  };
}
