// ==========================================
// 走っている人の頭の上に出す、名前と体力
// ==========================================

import * as THREE from 'three';

const NAME_GAP_PX = 4;

function setStamina(el, value, isSpent = false) {
  const bar = el.querySelector('.stamina');
  bar.hidden = value === null;
  if (value === null) return;
  bar.firstElementChild.style.width = `${value * 100}%`;
  bar.dataset.level = isSpent || value < 0.2 ? 'low' : value < 0.5 ? 'mid' : 'high';
  bar.classList.toggle('spent', isSpent);
}

/** 2人が重なる間は、el の表示を other の上へよける */
function liftAbove(el, other) {
  const [a, b] = [other, el].map((each) => each.getBoundingClientRect());
  const gap = Math.max(a.left - b.right, b.left - a.right);
  const lift = Math.max(0, b.bottom - a.top + NAME_GAP_PX) * (1 - THREE.MathUtils.smoothstep(gap, 0, 40));
  el.style.transform += ` translateY(${-lift}px)`;
}

/** placeAt(el, point, isCentered): 3Dの点に文字を置く */
export function createHeadLabels({ meEl, rivalEls, placeAt }) {
  /** 表示の下端を point に合わせる。行数が増えてもヘルメットに被らない */
  function placeAbove(el, point) {
    placeAt(el, point, true);
    el.style.transform += ' translateY(-50%)';
  }

  function placeRival(el, label) {
    el.hidden = !label || label.opacity <= 0;
    if (el.hidden) return;
    el.firstElementChild.textContent = label.name;
    setStamina(el, label.stamina);
    el.classList.toggle('attacking', label.isAttacking);
    el.style.opacity = label.opacity;
    placeAbove(el, label.point);
  }

  function placeMe(me) {
    if (me && meEl.hidden) meEl.firstElementChild.textContent = me.getName(); // 勝負の間は変わらない
    meEl.hidden = !me;
    if (!me) return;
    setStamina(meEl, me.stamina, me.isSpent);
    placeAbove(meEl, me.point);
  }

  return {
    /** labels: 相手の札 (rivals.js) / me: { point, getName, stamina, isSpent }。出さないときは null */
    update(labels, me) {
      rivalEls.forEach((el, i) => placeRival(el, labels[i]));
      placeMe(me);
      // 重なる表示を上へよける。よけた先で重ならないよう、下のものから順に決める
      const shown = [meEl, ...rivalEls].filter((el) => !el.hidden);
      shown.forEach((el, i) => shown.slice(0, i).forEach((lower) => liftAbove(el, lower)));
    },
  };
}
