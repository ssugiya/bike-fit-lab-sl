// 仮の素材。本物の曲ができるまで、つなぎ目と重なりを確かめるために計算で作る
// コードは1小節ずつ Am → F → C → G。どの組み合わせで重ねてもぶつからないよう、全部この進行に合わせる
const CHORDS = [[57, 60, 64], [53, 57, 60], [55, 60, 64], [55, 59, 62]];
const ROOTS = [45, 41, 48, 43];
const PENTA = [69, 72, 74, 76, 79, 81];
const hz = (note) => 440 * 2 ** ((note - 69) / 12);

export const TRACKS = [
  ...[0, 1, 2].flatMap((kind) => ['chords', 'bass', 'bell', 'drums', 'lead'].map((part) => ({ part, kind, name: `仮 ${part} ${kind + 1}` }))),
  ...[0, 1].map((kind) => ({ part: 'battle', kind, name: `仮 battle ${kind + 1}` })),
  { part: 'win', kind: 0, name: '仮 win 1' },
  { part: 'fill', kind: 0, name: '仮 fill 1' },
];

export function synthesize(context, { part, kind }) {
  const rate = context.sampleRate;
  const bpm = part === 'battle' || part === 'win' ? 160 : 80;
  const beat = 60 / bpm;
  const bars = part === 'fill' ? 1 : 4;
  const buffer = context.createBuffer(1, Math.ceil(rate * beat * 4 * (bars + 0.5)), rate); // 半小節は余韻
  const data = buffer.getChannelData(0);

  /** at: 頭からの拍数 / wave(位相, 秒) */
  const add = (at, seconds, level, voice) => {
    const from = Math.round(at * beat * rate);
    const count = Math.min(Math.round(seconds * rate), data.length - from);
    for (let i = 0; i < count; i++) data[from + i] += 0.8 * level * voice(i / rate) * Math.min(1, i / 60, (count - i) / 400);
  };
  const tone = (note, decay, harmonics) => (t) => harmonics.reduce((sum, level, n) => sum + level * Math.sin(2 * Math.PI * hz(note) * (n + 1) * t), 0) * Math.exp(-t * decay);
  const kick = (at) => add(at, 0.3, 0.55, (t) => Math.sin(2 * Math.PI * (45 * t + 6 * (1 - Math.exp(-t * 30)))) * Math.exp(-t * 11));
  const noise = (at, level, decay) => add(at, 0.25, level, (t) => (Math.random() * 2 - 1) * Math.exp(-t * decay));
  const eachBar = (draw) => { for (let bar = 0; bar < bars; bar++) draw(bar, bar * 4); };

  if (part === 'chords') eachBar((bar, at) => {
    const hits = [[0, 4], [0, 2, 2, 2], [0, 1.5, 1.5, 1.5, 3, 1]][kind];
    for (let i = 0; i < hits.length; i += 2) CHORDS[bar].forEach((note) => add(at + hits[i], hits[i + 1] * beat + 0.4, 0.07, tone(note, 0.9, [1, 0.4, 0.2])));
  });
  if (part === 'bass') eachBar((bar, at) => {
    [[0, 2], [0, 1.5, 2, 3.5], [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5]][kind].forEach((step) => add(at + step, 0.6, 0.2, tone(ROOTS[bar], 3, [1, 0.5, 0.25])));
  });
  if (part === 'bell') eachBar((bar, at) => {
    [[0, 1, 2, 3], [0.5, 1.5, 2.5], [0, 0.5, 1, 3]][kind].forEach((step, i) => add(at + step, 1.6, 0.06, tone(CHORDS[bar][(i + kind) % 3] + 24, 3, [1, 0, 0.3])));
  });
  if (part === 'drums') eachBar((bar, at) => {
    [[0, 2], [0, 1.5, 2], [0, 1, 2, 3]][kind].forEach((step) => kick(at + step));
    [1, 3].forEach((step) => noise(at + step, 0.16, 18));
    for (let step = 0; step < 4; step += 0.5) noise(at + step, 0.04, 60);
  });
  if (part === 'lead') eachBar((bar, at) => {
    [[0, 1.5, 3], [0.5, 1, 2, 2.5], [2, 2.5, 3, 3.5]][kind].forEach((step, i) => add(at + step, 0.7, 0.08, tone(PENTA[(bar * 2 + i * (kind + 1)) % PENTA.length], 3.5, [1, 0.6, 0.4, 0.2])));
  });
  if (part === 'battle') eachBar((bar, at) => {
    for (let step = 0; step < 4; step++) { kick(at + step); noise(at + step + 0.5, 0.08, 45); }
    [1, 3].forEach((step) => noise(at + step, 0.18, 20));
    for (let step = 0; step < 4; step += 0.5) add(at + step, 0.2, 0.18, tone(ROOTS[bar] + (kind && step % 1 ? 12 : 0), 7, [1, 0.6, 0.4, 0.2]));
    (kind ? [0, 0.5, 1.5, 2.5, 3] : [0, 1.5, 3]).forEach((step, i) => add(at + step, 0.35, 0.09, tone(CHORDS[bar][i % 3] + 12, 5, [1, 0.6, 0.5, 0.3])));
  });
  if (part === 'win') {
    [[0, 72], [0.5, 72], [1, 72], [1.5, 76], [3, 79], [4, 84]].forEach(([at, note]) => [0, -5, -12].forEach((shift) => add(at, at === 4 ? 5 : 0.4, 0.09, tone(note + shift, at === 4 ? 0.5 : 4, [1, 0.6, 0.4]))));
    [0, 1, 3, 4, 8, 12].forEach(kick);
    noise(4, 0.2, 6);
    for (let step = 6; step < 16; step++) noise(step, 0.05, 40);
  }
  if (part === 'fill') for (let step = 0; step < 4; step += step < 2 ? 0.5 : 0.25) noise(step, 0.06 + step * 0.05, 22);
  return buffer;
}
