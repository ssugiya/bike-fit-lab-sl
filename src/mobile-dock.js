// ==========================================
// 操作部。場所は2つ。道では走るだけ、ガレージでは調整だけをする
// ガレージでは対象を1つ選び、左右の矢印で値を送る
// 値そのものは持たず、表示する内容は getView() から受け取る
// ==========================================
import { fillSizeHint, getDockText, getHeightInFeet } from './i18n.js';
import { createColorEditor } from './color-editor.js';
import { createGarageStrip } from './garage-strip.js';
import { createActionPad } from './action-pad.js';
import { SLOT_KEYS, usedSlots } from './garage.js';
import { nextSwatch } from './palettes.js';
import { KNEE_MAX_LIMITS, elbowLimits } from './kinematics.js';

// 1つの対象に部品がいくつかあるときの内訳。3D表示の下端で切り替える
const PARTS = { rider: ['height', 'lean'], bike: ['model', 'size', 'wheel', 'stay'], saddle: ['saddleHeight', 'setback'], bar: ['stemLength', 'spacerHeight', 'handleWidth', 'aero'] };
const BAR_HINTS = { stemLength: ['closer', 'farther'], spacerHeight: ['lower', 'higher'], handleWidth: ['narrower', 'wider'] };
const REPEAT_DELAY_MS = 380;
const REPEAT_INTERVAL_MS = 130;
const TOAST_MS = 1800;
const HINT_MS = 4000;
const MAX_DOTS = 8; // これより多いと中段に収まらないので「3 / 12」と出す
const SORT_HINT_KEY = 'bikeFitSortHint_v1';
const SAME_WIDTH_MM = 10; // 肩幅との差がこれ以下なら、同じくらいとみなす
const DETAILS_STORAGE_KEY = 'bikeFitDetailsOpen_v1';
const CLOSE_UPS = ['saddle', 'setback', 'bar', 'pedal', 'handleWidth']; // カメラが寄る項目

/** 符号つきの数。マイナスは数字と幅のそろう記号を使う */
export const formatSigned = (value, digits = 0) =>
  `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value).toFixed(digits)}`;

export function createMobileDock({ getView, step, selectModel, setBody, onFocus, onRepeat, shuffleColors, setColor, flashPart, garage, actions, returnView, isNarrow, getShareUrl }) {
  const byId = (id) => document.getElementById(id);
  const dockEl = byId('mobile-dock');
  const arrows = [...dockEl.querySelectorAll('.dock-arrow')];
  const targets = [...dockEl.querySelectorAll('[data-target]')];
  const brandSelect = byId('dock-brand');
  const shareBtn = byId('stage-share');
  const detailsBtn = byId('stage-details');
  const partsEl = byId('stage-parts');
  let isOnRoad = false;
  let heightTouched = ['m', 'sz', 'c', 'sh'].some((key) => new URLSearchParams(window.location.search).has(key));
  let target = 'rider'; // ガレージで選んでいる対象。道に出ている間も覚えておく
  const chosenPart = { rider: 'height', bike: 'model', saddle: 'saddleHeight', bar: 'stemLength' };
  const activeStep = () => chosenPart[target] ?? target;
  const focusKey = () => (isOnRoad ? 'road' : ['setback', 'handleWidth'].includes(activeStep()) ? activeStep() : target);
  let listedModels = null;
  let targetBeforeGarage = target;
  const placeBtn = byId('stage-place');
  const garageBtn = byId('stage-garage'); // 愛車（保存した自転車の一覧）
  const garageCount = byId('stage-garage-count');
  const saveBtn = byId('stage-save');
  const toastEl = byId('stage-toast');
  let toastTimer = 0;
  const renameBtn = byId('dock-rename');
  const garageStripEl = byId('garage-strip');
  const garageStrip = createGarageStrip(garageStripEl, { ...garage, create: startNewBike, onPickingChange: () => refresh(), onSortEnd: () => refresh() });
  const actionPad = createActionPad(byId('action-pad'), { actions, onRepeat });
  const bodyBtns = [...byId('dock-bodies').children];
  bodyBtns.forEach((btn, i) => btn.addEventListener('click', () => setBody(i)));
  const colorEditorEl = byId('color-editor');
  const colorEditor = createColorEditor(colorEditorEl, {
    setColor,
    shuffleColors,
    onRepeat,
    onChoose(key) {
      if (key) flashPart(key);
      refresh();
    },
  });

  function describe(view, text) {
    const { height, heightRange, model, modelIndex, models, sizeKey, sizeKeys } = view;
    if (activeStep() === 'height') {
      const feet = getHeightInFeet(height);
      return { value: `${height / 10} cm${feet ? ` (${feet})` : ''}`, atStart: height <= heightRange.min, atEnd: height >= heightRange.max };
    }
    if (activeStep() === 'lean') {
      const { lean, leanRange } = view;
      return {
        value: `${Math.round(lean.angle)}°`,
        note: lean.isAuto ? text.leanAuto : `${text.leanAuto} ${Math.round(lean.autoAngle)}°`,
        hints: [text.leanDown, text.leanUp],
        atStart: lean.angle <= leanRange.min,
        atEnd: lean.angle >= leanRange.max,
      };
    }
    if (activeStep() === 'setback') {
      const { noseSetback, setbackRange, kneeOffset, kneeOffsetChange } = view;
      const place = kneeOffset < 0 ? text.kneeBehind : kneeOffset > 0 ? text.kneeAhead : text.kneeOver;
      const suffix = kneeOffsetChange ? ` (${formatSigned(kneeOffsetChange)})` : '';
      return {
        value: `${noseSetback} mm`,
        note: place.replace('{n}', Math.abs(kneeOffset)) + suffix,
        hints: [text.backward, text.forward],
        atStart: noseSetback >= setbackRange.max,
        atEnd: noseSetback <= setbackRange.min,
      };
    }
    if (target === 'saddle') {
      const { saddleHeight, saddleRange, kneeDeg, kneeStatus } = view;
      const message = kneeStatus === 'green' ? text.kneeGood
        : kneeDeg < KNEE_MAX_LIMITS.low ? text.kneeLow : text.kneeHigh;
      return {
        value: `${saddleHeight} mm`,
        note: message,
        status: kneeStatus,
        hints: [text.lower, text.higher],
        atStart: saddleHeight <= saddleRange.min,
        atEnd: saddleHeight >= saddleRange.max,
      };
    }
    if (target === 'garage') {
      const { slots, current, nameOf, modelNameOf } = view.garage;
      const used = usedSlots(slots);
      if (!current) {
        return {
          value: garageStrip.picking ? text.overwrite : used.length ? text.unsaved : text.garage,
          note: garageStrip.picking ? text.pickCard : used.length < SLOT_KEYS.length ? (used.length ? '' : text.garageEmpty) : text.garageFull.replace('{n}', SLOT_KEYS.length),
          dots: used.length > MAX_DOTS ? [] : used.map(() => false),
          atStart: !used.length,
          atEnd: !used.length,
        };
      }
      const { rider, setup } = slots[current];
      const height = `${rider.height / 10} cm`;
      return {
        value: `✎ ${nameOf(slots[current])}`,
        // 名前を付けた1台は、代わりにモデルを添える
        note: slots[current].name
          ? `${modelNameOf(slots[current])} · ${height}`
          : `${height} · ${text.saddle} ${setup.saddleHeight} mm`,
        ...(used.length > MAX_DOTS
          ? { position: `${used.indexOf(current) + 1} / ${used.length}` }
          : { dots: used.map((slot) => slot === current) }),
      };
    }
    if (target === 'color') {
      const { index, edited } = view.palette;
      const name = index < 0 ? text.custom : `${view.palettes[index].name}${edited ? ' +' : ''}`;
      const part = colorEditor.chosen;
      return part ? { value: text.labels[part], note: name } : { value: name, note: text.colorHint };
    }
    if (target === 'pedal') {
      const { setup: { crankLength }, crankRange, kneeMin, kneeDeg, kneeStatus } = view;
      // クランクだけを変えると膝の伸びも変わる。曲がりに問題がなければ、サドルの見直しを伝える
      const saddleOff = kneeMin.status === 'green' && kneeStatus !== 'green';
      const message = saddleOff ? (kneeDeg < KNEE_MAX_LIMITS.low ? text.raiseSaddle : text.lowerSaddle)
        : kneeMin.status === 'green' ? text.bendGood
        : kneeMin.cause === 'saddle' ? text.saddleLow
          : kneeMin.smallerSize ? fillSizeHint(text.sizeHint, kneeMin.smallerSize) : text.bendDeep;
      return {
        value: `${crankLength} mm`,
        note: message,
        status: saddleOff ? kneeStatus : kneeMin.status,
        hints: [text.shorter, text.longer],
        atStart: crankLength <= crankRange.min,
        atEnd: crankLength >= crankRange.max,
      };
    }
    if (activeStep() === 'aero') {
      const isOn = view.setup.aeroBar === 1;
      return { value: isOn ? text.with : text.without, ...describeReach(view, text), hints: [text.without, text.with], atStart: !isOn, atEnd: isOn };
    }
    if (target === 'bar') {
      const part = chosenPart.bar;
      const value = view.setup[part];
      const range = view.barRanges[part];
      return {
        value: `${value} mm`,
        ...describeReach(view, text),
        hints: BAR_HINTS[part].map((key) => text[key]),
        atStart: value <= range.min,
        atEnd: value >= range.max,
      };
    }
    if (!model) return { value: '…', atStart: true, atEnd: true };
    if (activeStep() === 'wheel') {
      const { rimHeight, wheels, wheelIndex, canWheel } = view;
      const isDisc = view.setup.rearDisc === 1;
      return {
        value: isDisc ? text.disc : `${rimHeight} mm`,
        note: isDisc ? text.discFront.replace('{n}', rimHeight) : text[`rim${rimHeight}`] ?? '',
        hints: [text.shallower, text.deeper],
        dots: wheels.map((_, i) => i === wheelIndex),
        atStart: !canWheel[0],
        atEnd: !canWheel[1],
      };
    }
    if (activeStep() === 'stay') {
      const { seatstayJoinPct, stayRange } = view;
      return {
        value: `${seatstayJoinPct}%`,
        note: text.stayNote,
        hints: [text.lower, text.higher],
        atStart: seatstayJoinPct <= stayRange.min,
        atEnd: seatstayJoinPct >= stayRange.max,
      };
    }
    if (activeStep() === 'model') {
      return { value: model.name, note: `${model.brand} ▾  ${modelIndex + 1} / ${models.length}` };
    }
    const index = sizeKeys.indexOf(sizeKey);
    return {
      value: index < 0 ? text.custom : sizeKey,
      dots: sizeKeys.map((key) => key === sizeKey),
      atStart: index === 0,
      atEnd: index === sizeKeys.length - 1,
    };
  }

  /** 肘に余裕があれば背中の変化の向きを、なければ肘の状態を伝える */
  function describeReach({ torso, grip, elbowFlex, elbowStatus, setup, shoulderWidth }, text) {
    if (elbowStatus !== 'green') {
      return { note: elbowFlex > elbowLimits(grip).high ? text.elbowBent : text.elbowStraight, status: elbowStatus };
    }
    // 幅では前傾がほとんど変わらないので、代わりに肩幅と比べる。狭い幅を選ぶ人も多いので、良し悪しの色は付けない
    if (activeStep() === 'handleWidth') {
      const difference = Math.round(setup.handleWidth - shoulderWidth);
      const note = Math.abs(difference) <= SAME_WIDTH_MM ? text.asShoulders
        : difference > 0 ? text.widerThanShoulders : text.narrowerThanShoulders;
      return { note: note.replace('{n}', Math.abs(difference)) };
    }
    // 角度と差は背中の扇に出るので、ここでは向きだけを言葉で伝える
    const change = Math.round(torso.change * 10) / 10;
    return { note: change === 0 ? '' : `→ ${change < 0 ? text.racy : text.relaxed}` };
  }

  function listBrands(models) {
    if (listedModels === models) return;
    listedModels = models;
    const brands = [...new Set(models.map((m) => m.brand))];
    brandSelect.replaceChildren(...brands.map((brand) => new Option(brand, brand)));
  }

  /** 計測値と、直前からの差 */
  function showStat(id, text, change) {
    const small = document.createElement('small');
    small.textContent = change ? formatSigned(change) : '';
    byId(id).replaceChildren(text, small);
  }

  function refresh() {
    const view = getView();
    const text = getDockText();
    document.body.classList.toggle('on-road', isOnRoad);
    placeBtn.textContent = isOnRoad ? text.toGarage : text.toRoad;
    garageStripEl.hidden = isOnRoad || target !== 'garage';
    garageStrip.refresh(view.garage, text);
    renameBtn.hidden = target !== 'garage' || !view.garage.current;
    renameBtn.setAttribute('aria-label', text.rename);
    const count = usedSlots(view.garage.slots).length;
    if (!heightTouched && count > 0) heightTouched = true;
    document.body.classList.toggle('awaiting-height', !isOnRoad && !heightTouched);
    document.body.classList.toggle('no-saved-bike', !isOnRoad && count === 0);
    byId('stage-garage-label').textContent = text.garage;
    garageCount.textContent = count;
    garageCount.hidden = count === 0;
    const isSaved = Boolean(view.garage.current);
    byId('stage-save-label').textContent = isSaved ? text.saved : text.save;
    saveBtn.classList.toggle('saved', isSaved);
    saveBtn.setAttribute('aria-label', isSaved ? text.saved : text.save);
    garageBtn.setAttribute('aria-pressed', String(target === 'garage'));
    colorEditorEl.hidden = isOnRoad || target !== 'color';
    colorEditor.refresh(view.colors, text);
    const { value, note = '', status = '', hints = ['', ''], dots = [], position = '', atStart = false, atEnd = false } = describe(view, text);

    // スライダーの数値は動かすたびに書き直されるので、属性に持たせて CSS で添える
    byId('val-height').dataset.feet = getHeightInFeet(view.height);

    byId('dock-value').textContent = value;
    byId('dock-note').textContent = note;
    byId('dock-note').dataset.status = status;
    byId('dock-note').classList.toggle('one-line', target === 'garage');
    arrows.forEach((arrow, i) => { arrow.querySelector('small').textContent = hints[i]; });
    byId('dock-dots').replaceChildren(...(position ? [position] : []), ...dots.map((current) => {
      const dot = document.createElement('i');
      dot.classList.toggle('current', current);
      return dot;
    }));
    [[arrows[0], text.previous, atStart], [arrows[1], text.next, atEnd]].forEach(([arrow, label, disabled]) => {
      arrow.setAttribute('aria-label', `${text[target]}: ${label}`);
      arrow.setAttribute('aria-disabled', String(disabled));
    });
    targets.forEach((btn) => {
      btn.textContent = text[btn.dataset.target];
      btn.setAttribute('aria-pressed', String(btn.dataset.target === target));
    });

    const parts = PARTS[target] ?? [];
    partsEl.hidden = isOnRoad || parts.length === 0;
    if (partsEl.dataset.target !== target) {
      partsEl.dataset.target = target;
      partsEl.replaceChildren(...parts.map((part) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.dataset.part = part;
        return btn;
      }));
    }
    [...partsEl.children].forEach((btn) => {
      btn.textContent = text[btn.dataset.part];
      btn.setAttribute('aria-pressed', String(btn.dataset.part === chosenPart[target]));
    });
    // 狭い画面では入りきらず横に送るので、選んだものを見える所へ
    if (partsEl.scrollWidth > partsEl.clientWidth) {
      partsEl.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }

    // 名前は体型だけを指すよう、性別の言葉を使わない
    byId('dock-bodies').hidden = activeStep() !== 'height';
    bodyBtns.forEach((btn, i) => {
      btn.textContent = `${text.model} ${'AB'[i]}`;
      btn.setAttribute('aria-pressed', String(view.body === i));
    });
    byId('road-rpm-value').textContent = view.isPedaling && !view.isCoasting ? view.cadence : 0;
    actionPad.refresh(view, text, isOnRoad ? 'full' : target === 'rider' || CLOSE_UPS.includes(focusKey()) ? 'pedal' : 'none');

    listBrands(view.models);
    brandSelect.hidden = activeStep() !== 'model';
    brandSelect.value = view.model?.brand ?? '';
    brandSelect.setAttribute('aria-label', text.chooseBrand);

    byId('stage-drop-label').textContent = text.drop;
    showStat('stage-drop', `${view.drop} mm`, view.drop - (view.previous?.drop ?? view.drop));
    byId('stage-torso').parentElement.hidden = view.torso.onFan || target === 'bike'; // 扇に出ている間は、二重に出さない
    // 自転車を選ぶ間は、寸法表に載っていないシートポストの出しろを見せる
    byId('stage-post').parentElement.hidden = target !== 'bike';
    byId('stage-post-label').textContent = text.post;
    showStat('stage-post', `${view.post} mm`, view.post - (view.previous?.post ?? view.post));
    byId('stage-torso-label').textContent = text.torso;
    showStat('stage-torso', `${view.torsoAngle}°`, view.torsoAngle - (view.previous?.torsoAngle ?? view.torsoAngle));
    shareBtn.textContent = text.share;
    // 狭い画面の保存済みは ✓ だけなので、マウスを乗せると説明を出す
    saveBtn.title = saveBtn.getAttribute('aria-label');
    byId('stage-reset-label').textContent = CLOSE_UPS.includes(focusKey()) ? text.viewClose : text.viewSide;
    detailsBtn.setAttribute('aria-label', isDetailsOpen() ? text.close : text.details);
  }

  // 押した瞬間に1回、押し続けると連続で送る
  arrows.forEach((arrow) => {
    const direction = Number(arrow.dataset.direction);
    let timer = 0;
    const stop = () => {
      clearTimeout(timer);
      onRepeat(false);
    };
    const send = () => {
      garageStrip.cancelPicking();
      const key = target === 'color' ? colorEditor.chosen : null;
      if (key) setColor(key, nextSwatch(getView().colors[key], direction));
      else {
        if (!heightTouched && activeStep() === 'height') heightTouched = true;
        step[activeStep()](direction);
      }
    };
    const repeat = () => {
      onRepeat(true);
      send();
      timer = setTimeout(repeat, REPEAT_INTERVAL_MS);
    };
    arrow.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      stop();
      send();
      timer = setTimeout(repeat, REPEAT_DELAY_MS);
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((type) => arrow.addEventListener(type, stop));
    window.addEventListener('blur', stop);
    arrow.addEventListener('contextmenu', (e) => e.preventDefault());
    // キーボードや読み上げ機能からの操作。指やマウスの分は pointerdown で済んでいる
    arrow.addEventListener('click', (e) => {
      if (e.detail === 0) send();
    });
  });

  targets.forEach((btn) => btn.addEventListener('click', () => {
    if (btn.dataset.target === target) returnView(); // 選択中の項目をもう一度押すと、視点を戻す
    target = btn.dataset.target;
    garageStrip.cancelPicking();
    colorEditor.clear();
    onFocus(focusKey());
    refresh();
    btn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }));

  /** 新しい1台を出し、そのままモデル選びへ進む */
  function startNewBike() {
    garage.create();
    chosenPart.bike = 'model';
    target = 'bike';
    garageStrip.cancelPicking();
    onFocus(focusKey());
    refresh();
  }

  function setPlace(onRoad) {
    isOnRoad = onRoad;
    toastEl.hidden = true;
    garageStrip.cancelPicking();
    colorEditor.clear();
    onFocus(focusKey());
    refresh();
  }
  placeBtn.addEventListener('click', () => setPlace(!isOnRoad));

  // もう一度押すと、愛車を開く前に選んでいた項目へ戻る
  function toggleGarage() {
    garageStrip.cancelPicking();
    if (target === 'garage') target = targetBeforeGarage;
    else {
      targetBeforeGarage = target;
      target = 'garage';
    }
    colorEditor.clear();
    onFocus(focusKey());
    refresh();
  }
  garageBtn.addEventListener('click', () => {
    toggleGarage();
    if (target === 'garage') hintSorting();
  });

  /** 長押しは見ただけでは気づけないので、2台以上あるガレージを初めて開いたときに一度だけ知らせる */
  function hintSorting() {
    if (usedSlots(getView().garage.slots).length < 2) return;
    try {
      if (localStorage.getItem(SORT_HINT_KEY)) return;
      localStorage.setItem(SORT_HINT_KEY, '1');
    } catch {
      return; // 覚えておけない環境では、毎回出るのを避けて出さない
    }
    const text = getDockText();
    showToast(window.matchMedia('(pointer: coarse)').matches ? text.holdToSort : text.dragToSort, HINT_MS);
  }

  function showToast(message, duration = TOAST_MS) {
    toastEl.textContent = message;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, duration);
  }

  // 迷わず保存できるときは1回で済ませる。上書きか追加かを選ぶ必要があれば、ガレージを開いて選んでもらう
  saveBtn.addEventListener('click', () => {
    const { slots, current, opened } = getView().garage;
    const text = getDockText();
    if (current) {
      showToast(text.saved);
      return;
    }
    const isFull = usedSlots(slots).length === SLOT_KEYS.length;
    if (!isFull && !opened) {
      if (!garage.save()) return;
      showToast(text.savedToGarage);
      garageCount.classList.remove('bump');
      void garageCount.offsetWidth; // 続けて保存しても、毎回動かし直す
      garageCount.classList.add('bump');
      return;
    }
    if (target !== 'garage') toggleGarage();
    else garageStrip.startOverwrite();
  });

  partsEl.addEventListener('click', (e) => {
    const { part } = e.target.dataset;
    if (!part) return;
    chosenPart[target] = part;
    onFocus(focusKey());
    refresh();
  });

  renameBtn.addEventListener('click', () => {
    const { slots, current, nameOf } = getView().garage;
    if (!current) return;
    const input = window.prompt(getDockText().renamePrompt, nameOf(slots[current]));
    if (input !== null && input !== nameOf(slots[current])) garage.rename(current, input);
  });

  brandSelect.addEventListener('change', () => {
    const first = getView().models.find((m) => m.brand === brandSelect.value);
    if (first) selectModel(first.id);
  });

  const isDetailsOpen = () => document.body.classList.contains('details-open');
  function setDetailsOpen(open) {
    document.body.classList.toggle('details-open', open);
    detailsBtn.textContent = open ? '✕' : '⋯';
    detailsBtn.setAttribute('aria-expanded', String(open));
  }
  // 狭い画面では、詳細設定を開くと操作部が隠れるので、注目もやめる
  function applyLayout() {
    onFocus(isNarrow() && isDetailsOpen() ? null : focusKey());
    refresh();
  }
  detailsBtn.addEventListener('click', () => {
    setDetailsOpen(!isDetailsOpen());
    if (!isNarrow()) {
      try { localStorage.setItem(DETAILS_STORAGE_KEY, String(isDetailsOpen())); } catch { }
    }
    applyLayout();
  });
  // 広い画面では、前に開いたままにしていれば、開いて始める
  try {
    if (!isNarrow() && localStorage.getItem(DETAILS_STORAGE_KEY) === 'true') setDetailsOpen(true);
  } catch { }

  byId('stage-reset').addEventListener('click', returnView);

  shareBtn.addEventListener('click', async () => {
    const url = getShareUrl();
    if (navigator.share) {
      // 共有画面を閉じただけのときもエラーになるので、何もしない
      await navigator.share({ url }).catch(() => {});
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      shareBtn.textContent = getDockText().copied;
      setTimeout(refresh, 1600);
    } catch {
      window.prompt('URL', url);
    }
  });

  return { refresh, applyLayout, showGarage: () => { if (target !== 'garage') toggleGarage(); }, showStoreError: () => showToast(getDockText().storeFailed, HINT_MS) };
}
