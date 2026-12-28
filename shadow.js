// ==========================================
// 自転車の下の薄い影。形どおりの影は落とさず、地面に接していることだけを伝える
// ==========================================
import * as THREE from 'three';

const DARKNESS = 0.42;
const HALF_DEPTH = 300; // 左右への広がり (mm)
const OVERHANG = 330;   // 前後の車輪の接地点から外へ
const LIFT = 4;         // 地面や白線とちらつかない高さ

const geometry = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
geometry.userData.shared = true;

const vertexShader = `
varying vec2 vAt;
varying float vWorldX;
void main() {
  vAt = position.xz;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorldX = world.x;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;
// 全体の淡い楕円に、2つの接地点の濃い影を重ねる
const fragmentShader = `
uniform float uOpacity;
uniform float uContact;
uniform vec2 uEdge;
varying vec2 vAt;
varying float vWorldX;
void main() {
  float body = 1.0 - smoothstep(0.0, 1.0, length(vAt));
  float tire = 1.0 - smoothstep(0.0, 1.0, length(vec2((abs(vAt.x) - uContact) / 0.24, vAt.y / 0.4)));
  float edge = 1.0 - smoothstep(uEdge.x, uEdge.y, abs(vWorldX));
  gl_FragColor = vec4(0.06, 0.08, 0.12, uOpacity * edge * ${DARKNESS} * min(1.0, body * 0.9 + tire * 0.7));
}`;

/** edge: 左右の端で消える範囲 [始まり, 終わり] (mm) */
export function createGroundShadow({ edge = [1e6, 2e6] } = {}) {
  const material = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: { uOpacity: { value: 1 }, uContact: { value: 0.6 }, uEdge: { value: new THREE.Vector2(...edge) } },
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
      mesh.scale.set(halfBase + OVERHANG, 1, HALF_DEPTH);
      mesh.position.set((rearX + frontX) / 2, groundY + LIFT, z);
      material.uniforms.uContact.value = halfBase / (halfBase + OVERHANG);
    },
    setEdge(from, to) { material.uniforms.uEdge.value.set(from, to); },
    setOpacity(opacity) { material.uniforms.uOpacity.value = opacity; },
  };
}
