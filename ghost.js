// ==========================================
// 変更する直前の姿の影。いまの姿の後ろに一色で敷き、違うところだけがはみ出して見える
// ==========================================
import * as THREE from 'three';

const LONG = { hold: 1000, fade: 600 };
/** モデルを次々に見ていくとき用。前の1台が残り続けると、今の1台が見づらい */
export const BRIEF_GHOST = { hold: 150, fade: 250 };
const OPACITY = 0.8;

export function createGhost() {
  const group = new THREE.Group();
  let shownAt = 0;
  let timing = LONG;

  // 不透明な物より先に描き、奥行きは書かない。後から描く今の姿が、重なる部分を覆う。
  // ステンシルで1画素1回だけ塗り、部品どうしの重なりが濃くならないようにする。
  const material = new THREE.MeshBasicMaterial({
    color: 0x1d4ed8,
    opacity: OPACITY,
    side: THREE.DoubleSide,
    depthTest: false,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.SrcAlphaFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    stencilWrite: true,
    stencilRef: 1,
    stencilFunc: THREE.NotEqualStencilFunc,
    stencilZPass: THREE.ReplaceStencilOp,
  });

  function clear() {
    group.children.forEach(({ geometry }) => {
      if (!geometry.userData.shared) geometry.dispose();
    });
    group.clear();
  }

  return {
    group,
    clear,
    get isVisible() { return group.children.length > 0; },
    /** いまの groups の形を影として写し取る。形のデータは、影が消えるまで借りる */
    capture(groups) {
      clear();
      groups.forEach((source) => {
        source.updateMatrixWorld(true);
        source.traverse((obj) => {
          if (!obj.isMesh || obj.userData.noGhost) return;
          const copy = new THREE.Mesh(obj.geometry, material);
          copy.matrixAutoUpdate = false;
          copy.matrix.copy(obj.matrixWorld);
          copy.renderOrder = -1;
          group.add(copy);
        });
      });
    },
    /** 消えるまでの時間を数え直す */
    restart(now, nextTiming = LONG) {
      shownAt = now;
      timing = nextTiming;
    },
    /** 濃さを進める。描き直しが必要なら true */
    update(now) {
      if (!group.children.length) return false;
      const elapsed = now - shownAt;
      const { hold, fade } = timing;
      if (elapsed >= hold + fade) {
        clear();
        return true;
      }
      const opacity = OPACITY * (1 - THREE.MathUtils.smoothstep(elapsed, hold, hold + fade));
      const changed = opacity !== material.opacity;
      material.opacity = opacity;
      return changed;
    },
  };
}
