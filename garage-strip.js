// ==========================================
// 愛車ボタンの下に縦に並ぶカード。「新しい1台」の後に、保存した自転車が続く
// 保存した1台に手を加えたときだけ、先頭に「新しく保存」と「上書き」を出す（ふだんの保存は右上のボタン）
// ==========================================
import { SLOT_KEYS, usedSlots } from './garage.js';
import { createGarageSort } from './garage-sort.js';

export function createGarageStrip(root, { save, load, create, remove, move, onPickingChange, onSortEnd }) {
  let shown = '';
  let startOverwrite = () => {};
  let picking = false; // 上書きするカードを選んでいる途中か
  let keepScroll = false; // 並べ替えた直後は、列を動かさない

  const sort = createGarageSort(root, {
    canSort: () => !picking && root.querySelectorAll('.garage-card').length > 1,
    onMove(slot, index) {
      keepScroll = true;
      move(slot, index);
    },
    onEnd: onSortEnd,
  });

  const button = (className, label, onClick) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = className;
    btn.setAttribute('aria-label', label);
    btn.addEventListener('click', onClick);
    return btn;
  };

  function setPicking(next) {
    if (picking === next) return;
    picking = next;
    onPickingChange();
  }

  function overwrite(slot, name, text) {
    if (window.confirm(text.overwriteConfirm.replace('{name}', name))) save(slot);
    setPicking(false);
  }

  function createCard(slot, saved, { isCurrent, isEdited, name, text }) {
    const card = document.createElement('div');
    card.className = 'garage-card';
    card.dataset.slot = slot;
    const open = button('garage-open', name, () => (picking ? overwrite(slot, name, text) : load(slot)));
    open.setAttribute('aria-pressed', String(isCurrent));
    open.classList.toggle('edited', isEdited);
    open.classList.toggle('pickable', picking);
    if (saved.thumb) {
      const img = document.createElement('img');
      img.src = saved.thumb;
      img.alt = '';
      open.append(img);
    } else {
      open.textContent = `M${slot}`; // 画像がない以前の保存データ。一度開くと画像が付く
    }
    if (saved.name) {
      const caption = document.createElement('span');
      caption.className = 'garage-name';
      caption.textContent = saved.name;
      open.append(caption);
    }
    card.append(open);
    if (isCurrent) {
      const removeBtn = button('garage-remove', `${text.remove}: ${name}`, () => {
        if (window.confirm(text.removeConfirm.replace('{name}', name))) remove(slot);
      });
      removeBtn.textContent = '✕';
      card.append(removeBtn);
    }
    return card;
  }

  return {
    get picking() { return picking; },
    cancelPicking() { picking = false; },
    startOverwrite: () => startOverwrite(),
    /** opened は最後に出した（保存した）1台。current が null なら、そこから手を加えた状態 */
    refresh({ slots, current, opened, revision, nameOf }, text) {
      if (sort.active) return; // 動かしている間は作り直さない。終わったら onSortEnd で呼ばれる
      if (current) picking = false;
      // 隠れている間は列を送れないので、開いたときにも作り直す
      const key = [root.hidden, revision, current, opened, picking, text.overwrite, text.saveNew, text.newBike].join();
      if (key === shown) return;
      shown = key;
      const used = usedSlots(slots);
      const isFull = used.length === SLOT_KEYS.length;
      const buttons = [];
      if (!current && opened && !isFull) {
        const saveBtn = button('garage-save', text.saveNew, () => save());
        saveBtn.textContent = text.saveNew;
        saveBtn.dataset.icon = '↓';
        buttons.push(saveBtn);
      }
      startOverwrite = () => {
        if (picking) setPicking(false);
        else if (opened) overwrite(opened, nameOf(slots[opened]), text);
        else setPicking(true);
      };
      if (!current && used.length && (opened || isFull || picking)) {
        const overwriteBtn = button('garage-save', text.overwrite, startOverwrite);
        overwriteBtn.textContent = picking ? text.cancel : text.overwrite;
        overwriteBtn.dataset.icon = picking ? '✕' : '↻';
        buttons.push(overwriteBtn);
      }
      const actions = document.createElement('div');
      actions.className = 'garage-actions';
      actions.append(...buttons);
      const newBtn = button('garage-save', text.newBike, create);
      newBtn.textContent = text.newBike;
      newBtn.dataset.icon = '＋';
      root.replaceChildren(...(buttons.length ? [actions] : []), newBtn, ...used.map((slot) => createCard(slot, slots[slot], {
        isCurrent: slot === current,
        isEdited: !current && slot === opened,
        name: nameOf(slots[slot]),
        text,
      })));
      if (!keepScroll) root.querySelector('[aria-pressed="true"], .edited')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      keepScroll = false;
    },
  };
}
