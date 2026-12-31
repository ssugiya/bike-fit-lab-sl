// ==========================================
// 道の左右の端で、地面と相手を霞ませる。相手は画面の外から現れるので、道より手前で消してよい
// ==========================================
import * as THREE from 'three';

export const EDGE = [3500, 4200]; // 相手はこの範囲で消える (mm)。カメラが引いたら広げる
export const ROAD_EDGE = { value: new THREE.Vector2(7000, 14000) }; // 道はもっと先まで見通せる
export const uEdge = { value: new THREE.Vector2(...EDGE) };
/** 走る人の後ろだけ、これだけ遠くまで見せる (mm)。斜め前から振り返る間に延ばす */
export const uBehind = { value: 0 };
/** 位置 x で消える範囲 */
export const edgeAt = (x) => (x < 0 ? [uEdge.value.x + uBehind.value * 0.4, uEdge.value.y + uBehind.value] : uEdge.value.toArray());
export const LINES_BACK = [3000, 4200];   // 地面の線が奥で消える範囲
export const GROUND_BACK = [3600, 7500];  // 地面は、相手の走る列の奥からビルの足元にかけて霞む。地平線が見えると、街ががらんとして見える

/** material は transparent にしておく。uFade: 全体の濃さ / back: 奥で消える範囲。省けば消さない / hazyFoot: 高さ1の箱の根元を霞ませるか。消しきらずに薄く残す / edge: 消える範囲。省けば相手と共有 */
export function fadeAtEdge(material, { uFade = { value: 1 }, back = null, hazyFoot = false, edge = uEdge } = {}) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uFade, uEdge: edge, uBehind });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vRoadAt;\nvarying float vHeight;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHeight = position.y + 0.5;\nvRoadAt = (modelMatrix * vec4(position, 1.0)).xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uFade;\nuniform vec2 uEdge;\nuniform float uBehind;\nvarying vec2 vRoadAt;\nvarying float vHeight;')
      .replace('#include <color_fragment>', `#include <color_fragment>
float behind = vRoadAt.x < 0.0 ? uBehind : 0.0;
diffuseColor.a *= uFade * (1.0 - smoothstep(uEdge.x + behind * 0.4, uEdge.y + behind, abs(vRoadAt.x)))${back ? ` * (1.0 - smoothstep(${back[0]}.0, ${back[1]}.0, -vRoadAt.y))` : ''}${hazyFoot ? ' * mix(0.12, 1.0, smoothstep(0.0, 0.5, vHeight))' : ''};`);
  };
  material.customProgramCacheKey = () => `edge-fade-${back}-${hazyFoot}`;
  return material;
}
