// ==========================================
// 配色セットと「おまかせ」の配色（DOM に依存しない）
// ==========================================
import { DEFAULT_COLORS } from './defaults.js';

/** 側面が茶色いタイヤ（タンウォール） */
const TAN = '#b8864b';

const palette = (name, frameColorMode, colors) => {
  const base = { ...DEFAULT_COLORS, ...colors };
  const c1 = base.frameColor;
  const c2 = base.frameColor2 ?? c1;
  const quad = frameColorMode === 'vertical'
    ? { frameColor: c1, frameColor2: c1, frameColor3: c2, frameColor4: c2 }
    : frameColorMode === 'horizontal'
      ? { frameColor: c1, frameColor2: c2, frameColor3: c1, frameColor4: c2 }
      : { frameColor: c1, frameColor2: c1, frameColor3: c1, frameColor4: c1 };
  return { name, frameColorMode, colors: { ...base, ...quad } };
};

/** 最初の2つは、起動時に出るニュートラルバイクの色 */
export const PALETTES = [
  palette('Neutral Yellow', 'solid', {}),
  palette('Neutral Blue', 'solid', { frameColor: '#0085ca', logoColor: '#ffffff' }),
  palette('Stealth', 'solid', {
    frameColor: '#25272b', logoColor: '#8d939c', barTapeColor: '#1b1c1f', helmetColor: '#2b2d31',
    jerseyColor: '#3a3d43', sleeveColor: '#25272b', shortsColor: '#1f2125', sockColor: '#2b2d31', shoeColor: '#1b1c1f',
  }),
  palette('Snow', 'solid', {
    frameColor: '#f4f5f6', logoColor: '#1f2937', barTapeColor: '#f4f5f6', helmetColor: '#f4f5f6',
    jerseyColor: '#dfe5ea', sleeveColor: '#ffffff', shortsColor: '#27303d', sockColor: '#ffffff', shoeColor: '#f4f5f6',
  }),
  palette('Cherry', 'solid', {
    frameColor: '#c8102e', logoColor: '#ffffff', barTapeColor: '#f4f5f6', helmetColor: '#c8102e',
    jerseyColor: '#f1ede6', sleeveColor: '#c8102e', shortsColor: '#1f2125', sockColor: '#c8102e', shoeColor: '#f4f5f6',
  }),
  palette('Celeste', 'solid', {
    tireColor: TAN,
    frameColor: '#7fd1c1', logoColor: '#17313a', barTapeColor: '#1f2328', helmetColor: '#f4f5f6',
    jerseyColor: '#17455c', sleeveColor: '#7fd1c1', shortsColor: '#1c2a35', sockColor: '#7fd1c1', shoeColor: '#f4f5f6',
  }),
  // ここから Seventies までは、名車や往年のチームを思わせる色。商標を避けるため、社名やチーム名は付けない
  palette('Copper', 'solid', {
    tireColor: TAN,
    frameColor: '#b5633a', logoColor: '#f7ead7', barTapeColor: '#5a3422', helmetColor: '#f7ead7',
    jerseyColor: '#7c2f2a', sleeveColor: '#f7ead7', shortsColor: '#2a2220', sockColor: '#f7ead7', shoeColor: '#5a3422',
  }),
  palette('Vintage Orange', 'solid', {
    tireColor: TAN,
    frameColor: '#f26a1b', logoColor: '#17243f', barTapeColor: '#1b1c1f', helmetColor: '#f4f5f6',
    jerseyColor: '#f26a1b', sleeveColor: '#17243f', shortsColor: '#1b1c1f', sockColor: '#ffffff', shoeColor: '#1b1c1f',
  }),
  palette('Azzurro', 'solid', {
    frameColor: '#1550c0', logoColor: '#ffffff', barTapeColor: '#f4f5f6', helmetColor: '#f4f5f6',
    jerseyColor: '#1550c0', sleeveColor: '#ffffff', shortsColor: '#1b1f2a', sockColor: '#ffffff', shoeColor: '#1b1c1f',
  }),
  palette('Rubino', 'solid', {
    frameColor: '#8e1023', logoColor: '#e2bd6a', barTapeColor: '#1b1c1f', helmetColor: '#f4f5f6',
    jerseyColor: '#8e1023', sleeveColor: '#e2bd6a', shortsColor: '#1f1a1c', sockColor: '#e2bd6a', shoeColor: '#f4f5f6',
  }),
  palette('Rosso Nero', 'horizontal', {
    frameColor: '#d3121f', frameColor2: '#17181b', logoColor: '#ffffff', barTapeColor: '#17181b', helmetColor: '#17181b',
    jerseyColor: '#d3121f', sleeveColor: '#17181b', shortsColor: '#17181b', sockColor: '#f4f5f6', shoeColor: '#d3121f',
  }),
  palette('Magenta', 'horizontal', {
    frameColor: '#e20074', frameColor2: '#f4f5f6', logoColor: '#ffffff', barTapeColor: '#f4f5f6', helmetColor: '#f4f5f6',
    jerseyColor: '#e20074', sleeveColor: '#f4f5f6', shortsColor: '#1f2125', sockColor: '#ffffff', shoeColor: '#f4f5f6',
  }),
  palette('Lime', 'solid', {
    frameColor: '#5fc21e', logoColor: '#14301a', barTapeColor: '#f4f5f6', helmetColor: '#5fc21e',
    jerseyColor: '#f4f5f6', sleeveColor: '#5fc21e', shortsColor: '#17452a', sockColor: '#5fc21e', shoeColor: '#f4f5f6',
  }),
  palette('Bumblebee', 'vertical', {
    frameColor: '#1c1d20', frameColor2: '#ffc915', logoColor: '#ffc915', barTapeColor: '#1c1d20', helmetColor: '#ffc915',
    jerseyColor: '#ffc915', sleeveColor: '#1c1d20', shortsColor: '#1c1d20', sockColor: '#1c1d20', shoeColor: '#1c1d20',
  }),
  palette('Seventies', 'vertical', {
    tireColor: TAN,
    frameColor: '#c3141d', frameColor2: '#17181b', logoColor: '#ffd02e', barTapeColor: '#17181b', helmetColor: '#f4f5f6',
    jerseyColor: '#ffd02e', sleeveColor: '#c3141d', shortsColor: '#17181b', sockColor: '#ffffff', shoeColor: '#17181b',
  }),
  palette('Sunset', 'horizontal', {
    frameColor: '#ff6b35', frameColor2: '#6a2c70', logoColor: '#2b1230', barTapeColor: '#6a2c70', helmetColor: '#ff6b35',
    jerseyColor: '#b83b5e', sleeveColor: '#f9b572', shortsColor: '#33203b', sockColor: '#f9b572', shoeColor: '#33203b',
  }),
  palette('Forest', 'vertical', {
    tireColor: TAN,
    frameColor: '#2f5d43', frameColor2: '#c9b48a', logoColor: '#c9b48a', barTapeColor: '#7a4b2a', helmetColor: '#efe8d8',
    jerseyColor: '#8a9a5b', sleeveColor: '#efe8d8', shortsColor: '#2d352f', sockColor: '#efe8d8', shoeColor: '#7a4b2a',
  }),
  palette('Sakura', 'horizontal', {
    frameColor: '#f3a6bd', frameColor2: '#ffffff', logoColor: '#7a2f49', barTapeColor: '#ffffff', helmetColor: '#ffffff',
    jerseyColor: '#d96c8f', sleeveColor: '#ffffff', shortsColor: '#3a3342', sockColor: '#f3a6bd', shoeColor: '#ffffff',
  }),
  palette('Midnight', 'vertical', {
    frameColor: '#1d2b64', frameColor2: '#4fc3f7', logoColor: '#4fc3f7', barTapeColor: '#16181d', helmetColor: '#1d2b64',
    jerseyColor: '#2d6cdf', sleeveColor: '#4fc3f7', shortsColor: '#141a33', sockColor: '#4fc3f7', shoeColor: '#f4f5f6',
  }),
  palette('Neon', 'solid', {
    frameColor: '#23262b', logoColor: '#d7ff3e', barTapeColor: '#d7ff3e', helmetColor: '#d7ff3e',
    jerseyColor: '#ff3d81', sleeveColor: '#d7ff3e', shortsColor: '#1b1d21', sockColor: '#d7ff3e', shoeColor: '#23262b',
  }),
  palette('Grape', 'vertical', {
    frameColor: '#6b3fa0', frameColor2: '#2a1a40', logoColor: '#ffffff', barTapeColor: '#2a1a40', helmetColor: '#f4f5f6',
    jerseyColor: '#e0b3ff', sleeveColor: '#2a1a40', shortsColor: '#2a1a40', sockColor: '#6b3fa0', shoeColor: '#f4f5f6',
  }),
];

/** いまの色と同じ配色セットの番号。なければ -1。単色のときは、見えない2色目の違いを無視する */
export function findPalette({ frameColorMode, ...colors }) {
  return PALETTES.findIndex((p) => p.frameColorMode === frameColorMode
    && Object.keys(DEFAULT_COLORS).every((key) =>
      colors[key].toLowerCase() === p.colors[key] || (key === 'frameColor2' && frameColorMode === 'solid')));
}

/** 見えている色の項目。単色のフレームでは2色目を除く */
export const visibleColorKeys = () => Object.keys(DEFAULT_COLORS);

// これだけ同じ色が残っていれば、そのセットを手直ししたものとみなす
const MIN_SHARED_COLORS = 9;

/**
 * いまの色の元になった配色セット。手直しした後も「Sakura +」のように元が分かるようにする
 * @returns {{ index: number, edited: boolean }} 元が分からなければ index は -1
 */
export function describePalette(colors) {
  const exact = findPalette(colors);
  if (exact >= 0) return { index: exact, edited: false };
  const keys = visibleColorKeys(colors);
  const shared = PALETTES.map((p) => keys.filter((key) => (colors[key] || '').toLowerCase() === (p.colors[key] ?? (key === 'sleeveColor' ? p.colors.jerseyColor : p.colors.frameColor ?? '')).toLowerCase()).length
    + (p.frameColorMode === colors.frameColorMode ? 0.5 : 0));
  const best = Math.max(...shared);
  return { index: best >= MIN_SHARED_COLORS ? shared.indexOf(best) : -1, edited: true };
}

/** 1か所ずつ変えるときの色見本。無彩色のあと、虹の順に並べる */
export const SWATCHES = [
  '#f4f5f6', '#b4bac2', '#6b7280', '#1b1c1f', '#c8102e', '#f26a1b', '#ffc915', '#d7ff3e',
  '#5fc21e', '#2f5d43', '#7fd1c1', '#4fc3f7', '#1550c0', '#1d2b64', '#6b3fa0', '#e20074',
  '#f3a6bd', '#c9b48a', TAN, '#7a4b2a',
];

/** 隣の色見本。端では反対側へ回り、見本にない色からは端に移る */
export function nextSwatch(color, direction) {
  const index = SWATCHES.indexOf(color.toLowerCase());
  if (index < 0) return SWATCHES[direction > 0 ? 0 : SWATCHES.length - 1];
  return SWATCHES[(index + direction + SWATCHES.length) % SWATCHES.length];
}

function hslToHex(h, s, l) {
  const a = s * Math.min(l, 1 - l);
  const channel = (n) => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0');
  };
  return `#${channel(0)}${channel(8)}${channel(4)}`;
}

/** WCAG の相対輝度 (0〜1) */
export function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * まとまりのある配色を作る。主役の色と差し色の2色に絞り、残りは白か黒に近い色にする
 */
export function randomColors(random = Math.random) {
  const pick = (items) => items[Math.floor(random() * items.length)];
  const hue = random() * 360;
  const accentHue = (hue + pick([0, 30, 150, 180, 210])) % 360;
  const main = hslToHex(hue, 0.5 + random() * 0.3, 0.38 + random() * 0.24);
  const accent = hslToHex(accentHue, 0.35 + random() * 0.3, 0.45 + random() * 0.25);
  const dark = hslToHex(hue, 0.18, 0.14);
  const white = '#f4f5f6';

  const frameColor = pick([main, main, main, dark, white]);
  const second = pick([accent, dark, white].filter((c) => c !== frameColor));
  const frameColorMode = pick(['solid', 'vertical', 'horizontal', 'quad']);
  const [c1, c2, c3, c4] = frameColorMode === 'solid'
    ? [frameColor, frameColor, frameColor, frameColor]
    : frameColorMode === 'vertical'
      ? [frameColor, frameColor, second, second]
      : frameColorMode === 'horizontal'
        ? [second, frameColor, second, frameColor]
        : pick([
            [frameColor, frameColor, second, pick([accent, dark, white])],
            [frameColor, second, frameColor, pick([accent, dark, white])],
            [frameColor, second, pick([accent, dark, white]), frameColor],
            [second, frameColor, pick([accent, dark, white]), frameColor],
          ]);
  return {
    frameColorMode,
    colors: {
      frameColor: c1,
      frameColor2: c2,
      frameColor3: c3,
      frameColor4: c4,
      logoColor: luminance(c1) > 0.3 ? dark : white,
      barTapeColor: pick([dark, dark, white, accent]),
      tireColor: pick([DEFAULT_COLORS.tireColor, DEFAULT_COLORS.tireColor, DEFAULT_COLORS.tireColor, TAN]),
      helmetColor: pick([white, dark, main, accent]),
      jerseyColor: frameColor === main ? pick([accent, white, main]) : main,
      sleeveColor: pick([main, accent, white, dark]),
      shortsColor: dark,
      sockColor: pick([white, accent, main]),
      shoeColor: pick([white, dark]),
    },
  };
}
