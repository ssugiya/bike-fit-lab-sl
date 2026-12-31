// ==========================================
// 自転車の下の薄い影。形どおりの影は落とさず、地面に接していることと、光の来る向きだけを伝える
// ==========================================
import * as THREE from 'three';

const HALF_DEPTH = 300; // 左右への広がり (mm)
const OVERHANG = 330;   // 前後の車輪の接地点から外へ
/** 真昼の太陽の影。右前の高い太陽 (app.js の LIGHT_OUTDOOR) と反対側へ、短く濃く落ちる */
export const SUN_SHADOW = { cast: [-240, -310], darkness: 0.62, crispness: 0.45 };
const LIFT = 4;         // 地面や白線とちらつかない高さ

const geometry = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
geometry.userData.shared = true;

const vertexShader = `
varying vec2 vAt;
varying float vWorldX;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vAt = world.xz - modelMatrix[3].xz;
  vWorldX = world.x;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;
// 全体の淡い楕円に、2つの接地点の濃い影を重ねる。uCast があれば、楕円をその向きへ薄れながら伸ばす
const fragmentShader = `
uniform float uOpacity;
uniform float uDarkness;
uniform float uCrispness;
uniform float uContact;
uniform vec2 uEdge;
uniform vec2 uHalf;
uniform vec2 uCast;
varying vec2 vAt;
varying float vWorldX;
void main() {
  float along = clamp(dot(vAt, uCast) / max(dot(uCast, uCast), 1.0), 0.0, 1.0);
  float body = (1.0 - smoothstep(uCrispness, 1.0, length((vAt - uCast * along) / uHalf))) * (1.0 - 0.4 * along);
  vec2 at = vAt / uHalf;
  float tire = 1.0 - smoothstep(0.0, 1.0, length(vec2((abs(at.x) - uContact) / 0.24, at.y / 0.4)));
  float edge = 1.0 - smoothstep(uEdge.x, uEdge.y, abs(vWorldX));
  gl_FragColor = vec4(0.06, 0.08, 0.12, uOpacity * edge * uDarkness * min(1.0, body * 0.9 + tire * 0.7));
}`;

/** edge: 左右の端で消える範囲 [始まり, 終わり] (mm) / cast: 影が伸びる向きと長さ [x, z] (mm) / darkness: 濃さ / crispness: 縁のくっきりさ 0〜1 */
export function createGroundShadow({ edge = [1e6, 2e6], cast = [0, 0], darkness = 0.42, crispness = 0 } = {}) {
  const material = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: { uOpacity: { value: 1 }, uDarkness: { value: darkness }, uCrispness: { value: crispness }, uContact: { value: 0.6 }, uEdge: { value: new THREE.Vector2(...edge) }, uHalf: { value: new THREE.Vector2(1, 1) }, uCast: { value: new THREE.Vector2(...cast) } },
    transparent: true,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = 1; // 白線の上に重ねる

  return {
    mesh,
    /** 前後の車輪の接地点 x と、地面の高さに合わせる */
    place(rearX, frontX, groundY, z = 0) {
      const halfBase = (frontX - rearX) / 2;
      material.uniforms.uHalf.value.set(halfBase + OVERHANG, HALF_DEPTH);
      mesh.scale.set(halfBase + OVERHANG + Math.abs(cast[0]), 1, HALF_DEPTH + Math.abs(cast[1]));
      mesh.position.set((rearX + frontX) / 2, groundY + LIFT, z);
      material.uniforms.uContact.value = halfBase / (halfBase + OVERHANG);
    },
    setEdge(from, to) { material.uniforms.uEdge.value.set(from, to); },
    setOpacity(opacity) { material.uniforms.uOpacity.value = opacity; },
  };
}
