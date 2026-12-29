// ==========================================
// 膝がペダル軸の前後どこにあるかを示す縦線。数字は操作部に出す
// 良し悪しの基準はないので、色で判定しない
// ==========================================
import * as THREE from 'three';
import { overlayMat } from './joint-fan.js';

const SCALE_DROP = 75; // 前後の差を示す横線を、ペダル軸からどれだけ下げるか
const LINE = 0xffffff;
const EDGE = 0x111827;
const ACCENT = 0x3b82f6;

export function createPlumbLine() {
  const group = new THREE.Group();
  group.visible = false;
  const guide = new THREE.Group();
  group.add(guide);

  // 1mm四方の板を伸ばして線にする。暗い縁を敷いて、車体の色に紛れないようにする
  const createLine = (parent, color, width) => {
    const layers = [[EDGE, 7, 11], [color, 0, 12]].map(([c, edge, order]) => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), overlayMat(c, 1));
      mesh.renderOrder = order;
      parent.add(mesh);
      return { mesh, edge };
    });
    return (x1, y1, x2, y2, z) => layers.forEach(({ mesh, edge }) => {
      mesh.position.set((x1 + x2) / 2, (y1 + y2) / 2, z);
      mesh.scale.set(Math.abs(x2 - x1) + width + edge, Math.abs(y2 - y1) + width + edge, 1);
    });
  };
  const setPlumb = createLine(guide, LINE, 8);
  const setPedalTick = createLine(group, LINE, 8);
  const setGap = createLine(group, ACCENT, 12);

  return {
    group,
    update(knee, pedal) {
      const { z } = pedal;
      const scaleY = pedal.y - SCALE_DROP;
      setPlumb(knee.x, knee.y, knee.x, scaleY, z);
      setPedalTick(pedal.x, pedal.y, pedal.x, scaleY - 18, z);
      setGap(pedal.x, scaleY, knee.x, scaleY, z);
    },
    setGuide(strength) {
      guide.visible = strength > 0;
      guide.traverse(({ material }) => { if (material) material.opacity = strength; });
    },
  };
}
