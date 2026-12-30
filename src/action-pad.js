// ==========================================
// 操作盤。道を走っている間、乗っている人の動きを変える
// ガレージでは、漕ぐ・止めるだけを残す
// 左の十字: 上下 = 前傾、左 = 姿勢、右 = 手の位置。中央: 漕ぐ・止める、右の丸ボタン2つ: ケイデンス
// 値は持たず、表示する内容は refresh() で受け取る
// ==========================================

const REPEAT_DELAY_MS = 380;
const REPEAT_INTERVAL_MS = 130;
const CAPTION_MS = 1400;

const svg = (body) => `<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const PLAY = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
const PAUSE = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M7 6h3.5v12H7zM13.5 6H17v12h-3.5z"/></svg>';
const LEGS = '<path d="M13 14.5 10.5 21"/>';
const bar = (x, y) => svg(`<path d="M3 7h11l4-2.5M14 7c6 0 6 11-1 11H8" opacity=".6"/><circle cx="${x}" cy="${y}" r="3" fill="currentColor" stroke="none"/>`);
const ICONS = {
  seated: svg(`<circle cx="15.5" cy="4.5" r="2" fill="currentColor"/><path d="M18.5 13 13 8.5 6.5 13 13 14.5"/>${LEGS}<path d="M3 15.5h5"/>`),
  standing: svg(`<circle cx="15" cy="3.5" r="2" fill="currentColor"/><path d="M18.5 12.5 14 7 9.5 10.5 13 14.5"/>${LEGS}<path d="M3 15.5h5"/>`),
  attack: svg(`<circle cx="18.5" cy="6" r="2" fill="currentColor"/><path d="M19.5 13.5 16 12.5 15.5 8.5 9 9 13 14.5"/>${LEGS}<path d="M2 6h4M1.5 10h4"/>`),
  flat: bar(5, 7),
  hoods: bar(17, 5),
  drops: bar(10, 18),
  // ハンドルの上に、肘のパッドと前へ伸びる棒を足す
  aero: svg('<path d="M3 12h9c6 0 6 9-1 9H8" opacity=".6"/><path d="M4 6h5M6.5 6v6M6.5 8.5H15l3.5-2.5"/><circle cx="19" cy="5.5" r="3" fill="currentColor" stroke="none"/>'),
};

// キーボード。十字は WASD、ケイデンスは矢印の上下
const KEYS = { KeyW: 'leanUp', KeyS: 'leanDown', KeyA: 'stance', KeyD: 'hands', ArrowUp: 'faster', ArrowDown: 'slower' };
const REPEATS = ['leanUp', 'leanDown', 'faster', 'slower'];

/** actions: ボタン (data-act) ごとの処理。onRepeat: 長押しの間は true。「元に戻す」1回分にまとめるため */
export function createActionPad(root, { actions, onRepeat }) {
  const buttons = Object.fromEntries([...root.querySelectorAll('[data-act]')].map((btn) => [btn.dataset.act, btn]));
  const caption = root.querySelector('.pad-caption');
  let names = {};
  let captionTimer = 0;

  const canPress = (act) => buttons[act].getAttribute('aria-disabled') !== 'true' && buttons[act].offsetParent !== null;

  function press(act) {
    if (!canPress(act)) return;
    actions[act]();
    // 絵だけでは名前が分からないので、切り替えた直後に出す
    if (!names[act]) return;
    caption.textContent = names[act];
    caption.classList.add('shown');
    clearTimeout(captionTimer);
    captionTimer = setTimeout(() => caption.classList.remove('shown'), CAPTION_MS);
  }

  Object.entries(buttons).forEach(([act, btn]) => {
    let timer = 0;
    const stop = () => {
      if (!timer) return;
      clearTimeout(timer);
      timer = 0;
      onRepeat(false);
    };
    const repeat = () => {
      onRepeat(true);
      press(act);
      timer = setTimeout(repeat, REPEAT_INTERVAL_MS);
    };
    btn.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      stop();
      press(act);
      if (REPEATS.includes(act)) timer = setTimeout(repeat, REPEAT_DELAY_MS);
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((type) => btn.addEventListener(type, stop));
    window.addEventListener('blur', stop);
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
    // キーボードや読み上げ機能からの操作。指やマウスの分は pointerdown で済んでいる
    btn.addEventListener('click', (e) => {
      if (e.detail === 0) press(act);
    });
  });

  window.addEventListener('keydown', (e) => {
    const act = KEYS[e.code];
    if (!act || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName) || !canPress(act)) return;
    e.preventDefault();
    if (e.repeat && !REPEATS.includes(act)) return;
    onRepeat(e.repeat);
    press(act);
  });
  window.addEventListener('keyup', (e) => {
    if (KEYS[e.code]) onRepeat(false);
  });

  return {
    /** mode: 'full' = すべて, 'pedal' = 漕ぐ・止めるだけ, 'none' = 出さない */
    refresh({ lean, leanRange, stance, grip, canSwitchGrip, cadence, cadenceRange, isPedaling }, text, mode) {
      root.dataset.mode = mode;
      names = { stance: text[stance], hands: text[grip] };
      buttons.stance.innerHTML = ICONS[stance];
      buttons.hands.innerHTML = ICONS[grip];
      buttons.leanAuto.innerHTML = `<b>${Math.round(lean.angle)}°</b><small>${lean.isAuto ? 'AUTO' : '↺'}</small>`;
      // 道では、足を止めても惰性で進む。漕いでいるかは足を見れば分かるので、昔のゲーム機のような無地の黒いボタンにする
      const isRoad = mode === 'full';
      buttons.pedal.innerHTML = isRoad ? '<i></i>' : isPedaling ? PAUSE : PLAY;

      // 立っている間の上体は姿勢で決まるので、前傾は変えられない
      // TTバーでは、肘をパッドに乗せた角度に決まる
      const isStanding = stance !== 'seated' || grip === 'aero';
      const disabled = {
        leanUp: isStanding || lean.angle >= leanRange.max,
        leanDown: isStanding || lean.angle <= leanRange.min,
        leanAuto: isStanding || lean.isAuto,
        hands: !canSwitchGrip,
        faster: cadence >= cadenceRange.max,
        slower: cadence <= cadenceRange.min,
      };
      const labels = {
        leanUp: `${text.lean}: ${text.leanUp}`,
        leanDown: `${text.lean}: ${text.leanDown}`,
        leanAuto: `${text.lean} ${Math.round(lean.angle)}°: ${text.leanAuto}`,
        stance: `${text.stance}: ${text[stance]}`,
        hands: `${text.hands}: ${text[grip]}`,
        faster: `${text.cadence}: ${text.faster}`,
        slower: `${text.cadence}: ${text.slower}`,
        pedal: `${text.cadence} ${cadence} rpm: ${isPedaling ? (isRoad ? text.coast : text.stop) : text.play}`,
      };
      Object.entries(buttons).forEach(([act, btn]) => {
        btn.setAttribute('aria-disabled', String(Boolean(disabled[act])));
        btn.setAttribute('aria-label', labels[act]);
        btn.title = labels[act];
      });
    },
  };
}
