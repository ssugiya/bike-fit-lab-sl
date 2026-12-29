// ==========================================
// 3Dギズモ (Unity/Blender風・右上)
// カメラの向きに連動してXYZ軸が回転する。
// 軸の丸をクリックでその方向からの視点にスナップ、
// ドラッグでカメラをオービット回転できる。
// 軸の対応: X=赤(前方) / Y=緑(上) / Z=青(横) ※Three.js座標系
// ==========================================

import * as THREE from 'three';

const GIZMO_SIZE = 112;

// 表示はBlender式 Z-up: X=横(赤) / Y=前方(緑) / Z=上(青)
// 内部座標はThree.js標準のY-upのまま、ラベルだけ対応付けている
const GIZMO_AXES = [
  { label: 'X', dir: new THREE.Vector3(0, 0, 1), color: '#f87171' }, // 横
  { label: 'Y', dir: new THREE.Vector3(1, 0, 0), color: '#4ade80' }, // 前方
  { label: 'Z', dir: new THREE.Vector3(0, 1, 0), color: '#60a5fa' }, // 上
];

/** canvas に軸を描く。視点が変わったら update() を呼ぶ */
export function createViewGizmo({ canvas, camera, controls, invalidate }) {
  const gizmoCtx = canvas.getContext('2d');
  const gizmoDpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = GIZMO_SIZE * gizmoDpr;
  canvas.height = GIZMO_SIZE * gizmoDpr;

  let gizmoBalls = []; // {x, y, r, dir, label} クリック判定用
  let gizmoHover = null;

  function update() {
    const ctx = gizmoCtx;
    ctx.setTransform(gizmoDpr, 0, 0, gizmoDpr, 0, 0);
    ctx.clearRect(0, 0, GIZMO_SIZE, GIZMO_SIZE);

    const cx = GIZMO_SIZE / 2;
    const cy = GIZMO_SIZE / 2;
    const R = 36;

    // 背景の円
    ctx.beginPath();
    ctx.arc(cx, cy, 52, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(24, 27, 36, 0.8)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // ワールド軸をカメラ座標系へ変換して2D投影
    const invQuat = camera.quaternion.clone().invert();
    const items = [];
    GIZMO_AXES.forEach((axis) => {
      [1].forEach((sign) => {
        const v = axis.dir.clone().multiplyScalar(sign).applyQuaternion(invQuat);
        items.push({
          label: axis.label,
          color: axis.color,
          sign,
          dir: axis.dir.clone().multiplyScalar(sign),
          x: cx + v.x * R,
          y: cy - v.y * R,
          depth: v.z, // + が手前
        });
      });
    });
    items.sort((a, b) => a.depth - b.depth); // 奥から描く

    gizmoBalls = [];
    items.forEach((it) => {
      const alpha = 0.35 + 0.65 * ((it.depth + 1) / 2); // 奥は薄く
      ctx.globalAlpha = alpha;

      // 軸の線（正方向のみ）
      if (it.sign > 0) {
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(it.x, it.y);
        ctx.strokeStyle = it.color;
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }

      const isHover = gizmoHover?.label === it.label;
      const r = it.sign > 0 ? (isHover ? 12 : 10.5) : (isHover ? 8 : 6.5);
      ctx.beginPath();
      ctx.arc(it.x, it.y, r, 0, Math.PI * 2);
      if (it.sign > 0) {
        ctx.fillStyle = it.color;
        ctx.fill();
        ctx.fillStyle = '#0f1117';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(it.label, it.x, it.y + 0.5);
      } else {
        ctx.fillStyle = 'rgba(24, 27, 36, 0.9)';
        ctx.fill();
        ctx.strokeStyle = it.color;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      gizmoBalls.push({ x: it.x, y: it.y, r: Math.max(r, 11), dir: it.dir, item: it });
    });

    // 中心点
    ctx.beginPath();
    ctx.arc(cx, cy, 3, 0, Math.PI * 2);
    ctx.fillStyle = '#e2e8f0';
    ctx.fill();
  }

  // 軸クリックでその方向からの視点へスナップ（距離と注視点は維持）
  function snapCameraToAxis(dir) {
    const offset = camera.position.clone().sub(controls.target);
    const dist = offset.length();
    const d = dir.clone();
    if (Math.abs(d.y) > 0.99) d.z += 0.02; // 真上/真下のジンバル回避
    d.normalize();
    camera.position.copy(controls.target).addScaledVector(d, dist);
    controls.update();
  }

  function gizmoHitTest(e) {
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    // 手前の丸を優先（後から描いたものが手前）
    for (let i = gizmoBalls.length - 1; i >= 0; i--) {
      const b = gizmoBalls[i];
      if ((mx - b.x) ** 2 + (my - b.y) ** 2 <= b.r ** 2) return b;
    }
    return null;
  }

  canvas.addEventListener('pointermove', (e) => {
    const hit = gizmoHitTest(e);
    gizmoHover = hit ? hit.item : null;
    invalidate();
    canvas.style.cursor = hit ? 'pointer' : 'default';
  });
  canvas.addEventListener('click', (e) => {
    const hit = gizmoHitTest(e);
    if (hit) snapCameraToAxis(hit.dir);
  });
  canvas.addEventListener('pointerleave', () => { gizmoHover = null; invalidate(); });

  return { update };
}
