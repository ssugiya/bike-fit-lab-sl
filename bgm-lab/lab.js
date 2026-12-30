// BGM の試作ページ。src/bgm.js を、アプリの外で動かして聞き比べる
import { SONGS, createBgm } from '../src/bgm.js';
import { barSeconds } from '../src/bgm-schedule.js';
import { findTracks } from '../src/bgm-files.js';
import { TRACKS, synthesize } from './synth.js';

const byId = (id) => document.getElementById(id);
const SONG_NAMES = { cruise: 'ガレージ・走行', battle: 'バトル', win: '勝利' };
const PARTS = [...Object.entries(SONGS).flatMap(([song, { parts }]) => Object.keys(parts).map((part) => ({ song, part }))), { song: 'fill', part: 'fill' }];
const volumes = Object.fromEntries(PARTS.map(({ part }) => [part, 1]));

let context = null;
let bgm = null;
let scene = null;
let own = []; // 選んだファイル { part, name, file }
let placed = []; // bgm/ に置いてある曲

function setup() {
  context ??= new AudioContext();
  context.resume();
  if (bgm) return;
  const limiter = context.createDynamicsCompressor(); // 層が重なっても音が割れないようにする
  limiter.connect(context.destination);
  const chosen = new Set(own.map(({ part }) => part));
  const real = [...own, ...placed.filter(({ part }) => !chosen.has(part))];
  const replaced = new Set(real.map(({ part }) => part));
  bgm = createBgm({
    context,
    output: limiter,
    volumes,
    tracks: [...TRACKS.filter(({ part }) => !replaced.has(part)), ...real],
    async load(track) {
      if (!track.file) return synthesize(context, track);
      const source = typeof track.file === 'string' ? await fetch(track.file) : track.file;
      return context.decodeAudioData(await source.arrayBuffer());
    },
  });
}

function setScene(next, options) {
  if (next) setup();
  scene = next;
  bgm?.setScene(next, options);
  document.querySelectorAll('[data-scene]').forEach((btn) => btn.setAttribute('aria-pressed', String(btn.dataset.scene === scene)));
  byId('win').disabled = byId('lose').disabled = scene !== 'battle';
  byId('stop').disabled = !scene;
}

document.querySelectorAll('[data-scene]').forEach((btn) => btn.addEventListener('click', () => setScene(btn.dataset.scene)));
byId('win').addEventListener('click', () => setScene('ride', { hasWon: true }));
byId('lose').addEventListener('click', () => setScene('ride'));
byId('stop').addEventListener('click', () => setScene(null));

const rows = Object.fromEntries(PARTS.map(({ song, part }) => {
  const row = document.createElement('div');
  row.className = 'part';
  const name = document.createElement('b');
  name.textContent = part;
  const track = document.createElement('span');
  const volume = Object.assign(document.createElement('input'), { type: 'range', min: 0, max: 1.5, step: 0.05, value: 1, ariaLabel: `${part} の音量` });
  volume.addEventListener('input', () => {
    volumes[part] = Number(volume.value);
    bgm?.refresh();
  });
  row.append(name, track, volume);
  byId('parts').append(row);
  return [part, { row, track, song }];
}));

byId('files').addEventListener('change', ({ target }) => {
  const files = [...target.files].map((file) => ({ file, name: file.name, part: file.name.split(/[-_. ]/)[0].toLowerCase() }));
  own = files.filter(({ part }) => part in rows);
  const skipped = files.filter((each) => !own.includes(each)).map(({ name }) => name);
  byId('picked').textContent = `${own.length}個を使います。${skipped.length ? `層の名前が分からないもの: ${skipped.join('、')}` : ''}`;
  setScene(null);
  bgm = null; // 次に場面を押したとき、新しい素材で作り直す
});

findTracks({ base: '../' }).then((tracks) => {
  placed = tracks;
  if (tracks.length) byId('picked').textContent = `bgm/ に置いてある${tracks.length}個を使います。空の層は仮の素材です。`;
  setScene(null);
  bgm = null;
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) context?.suspend();
  else if (scene) context?.resume();
});

function show() {
  requestAnimationFrame(show);
  const { current, pending, bytes = 0 } = bgm?.status ?? {};
  Object.entries(rows).forEach(([part, { row, track, song }]) => {
    const playing = current?.song === song ? current.layers[part] : null;
    row.classList.toggle('on', Boolean(playing) && bgm.isAudible(song, part));
    track.textContent = playing?.name ?? '';
  });
  if (!current) {
    byId('now').textContent = scene ? '準備中' : '止まっています';
    byId('bars').replaceChildren();
    return;
  }
  const { bpm, bars } = SONGS[current.song];
  const bar = Math.floor((context.currentTime - current.start) / barSeconds(bpm));
  const next = pending?.cuts ? ` → ${(pending.start - context.currentTime).toFixed(1)}秒後に${SONG_NAMES[pending.song]}` : '';
  byId('now').textContent = `${SONG_NAMES[current.song]}  BPM ${bpm}${next}（波形 ${(bytes / 1e6).toFixed(0)}MB）`;
  if (byId('bars').children.length !== bars) byId('bars').replaceChildren(...Array.from({ length: bars }, () => document.createElement('i')));
  [...byId('bars').children].forEach((el, i) => el.classList.toggle('on', i <= bar));
}
show();
