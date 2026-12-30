// ==========================================
// BGM の MP3 を探す。置き場所は bgm/README.md
// 静的な公開ページではフォルダーの中身を一覧できないので、01.mp3 から順に、あるかを確かめる
// ==========================================

import { SONGS } from './bgm.js';

/** 層ごとの置き場所 */
export const FOLDERS = {
  chords: 'bgm/cruise/chords',
  bass: 'bgm/cruise/bass',
  bell: 'bgm/cruise/bell',
  drums: 'bgm/cruise/drums',
  lead: 'bgm/cruise/lead',
  battle: 'bgm/battle',
  win: 'bgm/win',
  fill: 'bgm/fill',
};
const MAX_FILES = 30;

async function isAudio(url) {
  try {
    const res = await fetch(url, { method: 'HEAD' });
    // ない場所に、エラーの代わりにページを返すサーバーもある
    return res.ok && !(res.headers.get('content-type') ?? '').startsWith('text/');
  } catch {
    return false;
  }
}

/** 置いてある MP3 の一覧 [{ part, file, name }]。base: ページから見たリポジトリの場所 */
export async function findTracks({ exists = isAudio, base = '' } = {}) {
  const found = await Promise.all(Object.entries(FOLDERS).map(async ([part, folder]) => {
    const tracks = [];
    for (let i = 1; i <= MAX_FILES; i++) {
      const name = `${String(i).padStart(2, '0')}.mp3`;
      const file = `${base}${folder}/${name}`;
      if (!await exists(file)) break;
      tracks.push({ part, file, name });
    }
    return tracks;
  }));
  return found.flat();
}

/** 曲がない場面は、ある曲で代える。どれもなければ null（鳴らさない） */
export function playableScene(scene, tracks) {
  const has = (song) => tracks.some(({ part }) => part in SONGS[song].parts);
  if (scene === 'battle' && has('battle')) return 'battle';
  if (!has('cruise')) return null;
  return scene === 'battle' ? 'ride' : scene;
}
