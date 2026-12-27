// ==========================================
// 狭い画面の操作部。対象を1つ選び、左右の矢印で値を送る
// 値そのものは持たず、表示する内容は getView() から受け取る
// ==========================================
import { getDockText } from './i18n.js';

const REPEAT_DELAY_MS = 380;
const REPEAT_INTERVAL_MS = 130;

export function createMobileDock({ getView, step, selectModel, resetView, getShareUrl }) {
  const byId = (id) => document.getElementById(id);
  const dockEl = byId('mobile-dock');
  const arrows = [...dockEl.querySelectorAll('.dock-arrow')];
  const targets = [...dockEl.querySelectorAll('[data-target]')];
  const brandSelect = byId('dock-brand');
  const shareBtn = byId('stage-share');
  const detailsBtn = byId('stage-details');
  let target = 'height';
  let listedModels = null;

  function describe(view, text) {
    const { height, heightRange, model, modelIndex, models, sizeKey, sizeKeys } = view;
    if (target === 'height') {
      return { value: `${height / 10} cm`, atStart: height <= heightRange.min, atEnd: height >= heightRange.max };
    }
    if (!model) return { value: '…', atStart: true, atEnd: true };
    if (target === 'model') {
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

  function listBrands(models) {
    if (listedModels === models) return;
    listedModels = models;
    const brands = [...new Set(models.map((m) => m.brand))];
    brandSelect.replaceChildren(...brands.map((brand) => new Option(brand, brand)));
  }

  function refresh() {
    const view = getView();
    const text = getDockText();
    const { value, note = '', dots = [], atStart = false, atEnd = false } = describe(view, text);

    byId('dock-value').textContent = value;
    byId('dock-note').textContent = note;
    byId('dock-dots').replaceChildren(...dots.map((current) => {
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

    listBrands(view.models);
    brandSelect.hidden = target !== 'model';
    brandSelect.value = view.model?.brand ?? '';
    brandSelect.setAttribute('aria-label', text.chooseBrand);

    byId('stage-drop-label').textContent = text.drop;
    byId('stage-drop').textContent = `${view.drop} mm`;
    byId('stage-torso-label').textContent = text.torso;
    byId('stage-torso').textContent = `${view.torsoAngle}°`;
    shareBtn.textContent = text.share;
    byId('stage-reset').setAttribute('aria-label', text.resetView);
    detailsBtn.setAttribute('aria-label', isDetailsOpen() ? text.close : text.details);
  }

  // 押した瞬間に1回、押し続けると連続で送る
  arrows.forEach((arrow) => {
    const direction = Number(arrow.dataset.direction);
    let timer = 0;
    const stop = () => clearTimeout(timer);
    const repeat = () => {
      step[target](direction);
      timer = setTimeout(repeat, REPEAT_INTERVAL_MS);
    };
    arrow.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      stop();
      step[target](direction);
      timer = setTimeout(repeat, REPEAT_DELAY_MS);
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((type) => arrow.addEventListener(type, stop));
    window.addEventListener('blur', stop);
    arrow.addEventListener('contextmenu', (e) => e.preventDefault());
    // キーボードや読み上げ機能からの操作。指やマウスの分は pointerdown で済んでいる
    arrow.addEventListener('click', (e) => {
      if (e.detail === 0) step[target](direction);
    });
  });

  targets.forEach((btn) => btn.addEventListener('click', () => {
    target = btn.dataset.target;
    refresh();
  }));

  brandSelect.addEventListener('change', () => {
    const first = getView().models.find((m) => m.brand === brandSelect.value);
    if (first) selectModel(first.id);
  });

  const isDetailsOpen = () => document.body.classList.contains('details-open');
  detailsBtn.addEventListener('click', () => {
    const open = document.body.classList.toggle('details-open');
    detailsBtn.textContent = open ? '✕' : '⋯';
    detailsBtn.setAttribute('aria-expanded', String(open));
    refresh();
  });

  byId('stage-reset').addEventListener('click', resetView);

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

  return { refresh };
}
