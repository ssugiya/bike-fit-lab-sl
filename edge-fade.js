// ==========================================
// 道の左右の端で、地面と相手を同じように霞ませる。範囲は共有し、カメラが引いたら広げる
// ==========================================
import * as THREE from 'three';

export const EDGE = [2200, 2900]; // この範囲で消える (mm)
export const uEdge = { value: new THREE.Vector2(...EDGE) };
/** 走る人の後ろだけ、これだけ遠くまで見せる (mm)。斜め前から振り返る間に延ばす */
export const uBehind = { value: 0 };
/** 位置 x で消える範囲 */
export const edgeAt = (x) => (x < 0 ? [uEdge.value.x + uBehind.value * 0.4, uEdge.value.y + uBehind.value] : uEdge.value.toArray());
const BACK = [3000, 4200];        // 地面は奥でも消える

/** material は transparent にしておく。uFade: 全体の濃さ / fadesBack: 奥でも消すか / fadesFoot: 高さ1の箱の根元を消すか / edge: 消える範囲。省けば道と共有 */
export function fadeAtEdge(material, { uFade = { value: 1 }, fadesBack = false, fadesFoot = false, edge = uEdge } = {}) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uFade, uEdge: edge, uBehind });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vRoadAt;\nvarying float vHeight;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHeight = position.y + 0.5;\nvRoadAt = (modelMatrix * vec4(position, 1.0)).xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uFade;\nuniform vec2 uEdge;\nuniform float uBehind;\nvarying vec2 vRoadAt;\nvarying float vHeight;')
      .replace('#include <color_fragment>', `#include <color_fragment>
float behind = vRoadAt.x < 0.0 ? uBehind : 0.0;
diffuseColor.a *= uFade * (1.0 - smoothstep(uEdge.x + behind * 0.4, uEdge.y + behind, abs(vRoadAt.x)))${fadesBack ? ` * (1.0 - smoothstep(${BACK[0]}.0, ${BACK[1]}.0, -vRoadAt.y))` : ''}${fadesFoot ? ' * smoothstep(0.0, 0.45, vHeight)' : ''};`);
  };
  material.customProgramCacheKey = () => `edge-fade-${fadesBack}-${fadesFoot}`;
  return material;
}
