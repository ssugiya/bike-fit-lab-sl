// ==========================================
// ガレージのカードの並べ替え。タッチは長押ししてから、マウスはそのままつかんで動かす
// （すぐ横に動かした指は、列のスクロールに使う）
// ==========================================

const LONG_PRESS_MS = 350;
const TOUCH_SLOP_PX = 10; // 長押しの間に、指がこれより動いたらスクロールとみなす
const MOUSE_SLOP_PX = 5;
const SETTLE_MS = 160;    // style.css の .garage-strip.sorting の動きと合わせる
const EDGE_PX = 44;       // 列の端にこれより近づいたら、列を送る
const EDGE_SPEED = 0.5;   // px / ms

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/** onMove(slot, index) は、離した後に順番が変わったときだけ呼ぶ。onEnd は並べ替えが終わるたびに呼ぶ */
export function createGarageSort(root, { canSort, onMove, onEnd }) {
  let press = null; // 押してから離すまで。lifted になるとカードが浮く
  let swallowClick = false;

  function lift() {
    clearTimeout(press.timer);
    const cards = [...root.querySelectorAll('.garage-card')];
    const from = cards.indexOf(press.card);
    if (from < 0) { // 押している間にカードが作り直された
      press = null;
      return;
    }
    Object.assign(press, {
      lifted: true, cards, from, to: from,
      lefts: cards.map((card) => card.offsetLeft),
      startX: press.x,
      startScroll: root.scrollLeft,
      time: performance.now(),
    });
    swallowClick = true;
    root.setPointerCapture(press.id);
    root.classList.add('sorting');
    press.card.classList.add('lifted');
    navigator.vibrate?.(10);
    press.frame = requestAnimationFrame(tick);
  }

  function place() {
    const { card, cards, lefts, from } = press;
    const step = lefts[1] - lefts[0];
    const offset = press.x - press.startX + root.scrollLeft - press.startScroll;
    const left = clamp(lefts[from] + offset, lefts[0], lefts.at(-1));
    const to = Math.round((left - lefts[0]) / step);
    press.to = to;
    cards.forEach((other, i) => {
      if (other === card) return;
      const shift = i > from && i <= to ? -step : i < from && i >= to ? step : 0;
      other.style.transform = shift ? `translateX(${shift}px)` : '';
    });
    card.style.transform = `translateX(${left - lefts[from]}px) scale(1.08)`;
  }

  /** 端に近づけている間は、指が止まっていても列を送る */
  function tick(now) {
    if (!press?.lifted || press.settling) return;
    const elapsed = Math.min(now - press.time, 50);
    press.time = now;
    const { left, right } = root.getBoundingClientRect();
    const start = root.querySelector('.garage-actions')?.getBoundingClientRect().right ?? left;
    const direction = press.x < start + EDGE_PX ? -1 : press.x > right - EDGE_PX ? 1 : 0;
    if (direction) root.scrollLeft += direction * Math.max(1, elapsed * EDGE_SPEED);
    place();
    press.frame = requestAnimationFrame(tick);
  }

  function finish(keep) {
    if (!press || press.settling) return;
    clearTimeout(press.timer);
    if (!press.lifted) {
      press = null;
      return;
    }
    if (keep) place();
    else {
      press.to = press.from;
      press.cards.forEach((card) => { card.style.transform = ''; });
    }
    press.settling = true;
    cancelAnimationFrame(press.frame);
    const { card, cards, lefts, from, to } = press;
    card.classList.add('settling');
    card.style.transform = `translateX(${lefts[to] - lefts[from]}px)`;
    setTimeout(() => {
      press = null;
      swallowClick = false;
      root.classList.remove('sorting');
      card.classList.remove('lifted', 'settling');
      cards.forEach((each) => { each.style.transform = ''; });
      if (to !== from) onMove(card.dataset.slot, to);
      onEnd();
    }, SETTLE_MS);
  }

  root.addEventListener('pointerdown', (e) => {
    const card = e.target.closest('.garage-open')?.parentElement;
    if (press || !card || !e.isPrimary || e.button !== 0 || !canSort()) return;
    const isMouse = e.pointerType === 'mouse';
    press = { id: e.pointerId, card, isMouse, downX: e.clientX, downY: e.clientY, x: e.clientX };
    if (!isMouse) press.timer = setTimeout(lift, LONG_PRESS_MS);
  });

  // 列の外で離しても気づけるように、画面全体で受け取る
  window.addEventListener('pointermove', (e) => {
    if (e.pointerId !== press?.id || press.settling) return;
    if (press.lifted) {
      press.x = e.clientX;
      return;
    }
    const moved = Math.hypot(e.clientX - press.downX, e.clientY - press.downY);
    if (press.isMouse && moved > MOUSE_SLOP_PX) {
      lift(); // つかんだ場所を基準にする
      if (press) press.x = e.clientX;
    } else if (!press.isMouse && moved > TOUCH_SLOP_PX) finish(false);
  });
  window.addEventListener('pointerup', (e) => { if (e.pointerId === press?.id) finish(true); });
  window.addEventListener('pointercancel', (e) => { if (e.pointerId === press?.id) finish(false); });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') finish(false); });

  // 浮いている間は列をスクロールさせない。後から登録すると間に合わないので、常に受け取っておく
  root.addEventListener('touchmove', (e) => { if (press?.lifted && e.cancelable) e.preventDefault(); }, { passive: false });
  root.addEventListener('contextmenu', (e) => { if (press && !press.isMouse) e.preventDefault(); });
  root.addEventListener('dragstart', (e) => e.preventDefault());
  // 並べ替えた後に、その自転車へ切り替わらないようにする
  root.addEventListener('click', (e) => {
    if (!swallowClick) return;
    e.preventDefault();
    e.stopPropagation();
  }, true);

  return { get active() { return Boolean(press?.lifted); } };
}
