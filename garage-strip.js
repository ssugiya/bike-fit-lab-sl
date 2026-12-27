// ==========================================
// ガレージのカードの列。先頭が「いまの1台を保存」、その後に保存した自転車が並ぶ
// ==========================================
import { SLOT_KEYS, usedSlots } from './garage.js';

export function createGarageStrip(root, { save, load, remove }) {
  let shown = '';

  const button = (className, label, onClick) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = className;
    btn.setAttribute('aria-label', label);
    btn.addEventListener('click', onClick);
    return btn;
  };

  function createCard(slot, saved, isCurrent, name, text) {
    const card = document.createElement('div');
    card.className = 'garage-card';
    const open = button('garage-open', name, () => load(slot));
    open.setAttribute('aria-pressed', String(isCurrent));
    if (saved.thumb) {
      const img = document.createElement('img');
      img.src = saved.thumb;
      img.alt = '';
      open.append(img);
    } else {
      open.textContent = `M${slot}`; // 画像がない以前の保存データ。一度開くと画像が付く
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
    refresh({ slots, current, revision, nameOf }, text) {
      const key = [revision, current, text.garage].join();
      if (key === shown) return;
      shown = key;
      const used = usedSlots(slots);
      const isFull = used.length === SLOT_KEYS.length;
      const label = current ? text.saved : isFull ? text.garageFull.replace('{n}', SLOT_KEYS.length) : text.save;
      const saveBtn = button('garage-save', label, save);
      saveBtn.textContent = label;
      saveBtn.dataset.icon = current ? '♥' : '♡';
      saveBtn.disabled = Boolean(current) || isFull;
      root.replaceChildren(saveBtn, ...used.map((slot) =>
        createCard(slot, slots[slot], slot === current, nameOf(slots[slot]), text)));
      root.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    },
  };
}
