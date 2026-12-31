// ==========================================
// 相手のひとこと。3Dの中に置く板なので、自分の体や自転車と重なる部分はその奥に隠れる
// ==========================================
import * as THREE from 'three';

const FONT_PX = 17;
const HEIGHT_PX = 32;
const PADDING_PX = 12;
const RADIUS_PX = 12;
const BORDER_PX = 2;
const INK = '#181b24';     // 漫画の吹き出しのように、白地に黒い文字と縁。黒い名前の札とも見分けやすい
const MARGIN_PX = 6;      // 画面の端から空ける
const BODY_HALF = 350;    // 自分の体と自転車の、奥行きの半分より少し広く (mm)
export const RIVAL_STENCIL = 2; // 相手が映っている画素の印 (rivals.js)

export function createSpeechLabel(renderer) {
  const canvas = document.createElement('canvas');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  const layer = (options) => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: texture, depthWrite: false, toneMapped: false, stencilWrite: true, stencilRef: RIVAL_STENCIL, ...options,
    }));
    sprite.renderOrder = 5; // 相手を描いた後
    return sprite;
  };
  const group = new THREE.Group();
  // 話している相手の腕には隠れないよう、相手が映っている所だけは奥行きを見ずに重ねる
  group.add(layer({ stencilFunc: THREE.NotEqualStencilFunc }), layer({ stencilFunc: THREE.EqualStencilFunc, depthTest: false }));
  group.visible = false;
  let drawn = '';
  let widthPx = 0;

  function draw(text, ratio) {
    const key = `${ratio} ${text}`;
    if (key === drawn) return;
    drawn = key;
    const context = canvas.getContext('2d');
    const font = `700 ${FONT_PX}px ${getComputedStyle(document.body).fontFamily}`;
    context.font = font;
    widthPx = Math.ceil(context.measureText(text).width) + PADDING_PX * 2;
    canvas.width = Math.round(widthPx * ratio);
    canvas.height = Math.round(HEIGHT_PX * ratio);
    context.scale(ratio, ratio);
    context.fillStyle = '#fff';
    context.strokeStyle = INK;
    context.lineWidth = BORDER_PX;
    context.beginPath();
    context.roundRect(BORDER_PX / 2, BORDER_PX / 2, widthPx - BORDER_PX, HEIGHT_PX - BORDER_PX, RADIUS_PX);
    context.fill();
    context.stroke();
    context.fillStyle = INK;
    context.font = font;
    context.textBaseline = 'middle';
    context.fillText(text, PADDING_PX, HEIGHT_PX / 2 + 1);
    texture.dispose(); // 大きさが変わるので、作り直す
    texture.needsUpdate = true;
  }

  const at = new THREE.Vector3();
  const seen = new THREE.Vector3();

  return {
    group,
    /** line: { text, point }。黙っていれば null / width, height: 3D表示の枠 (px)。文字の大きさは、距離によらず同じにする */
    update(line, camera, width, height) {
      group.visible = !!line;
      if (!line) return;
      const ratio = renderer.getPixelRatio();
      draw(line.text, ratio);
      camera.updateMatrixWorld();
      at.copy(line.point);
      // 相手が自分と同じ列にいる間も、体より奥に置く。視線に沿ってずらすので、映る位置は変わらない
      const { position } = camera;
      if (Math.abs(at.z) < BODY_HALF && Math.abs(position.z) > BODY_HALF) {
        const behind = -BODY_HALF * Math.sign(position.z);
        at.sub(position).multiplyScalar(THREE.MathUtils.clamp((behind - position.z) / (at.z - position.z), 1, 1.5)).add(position);
      }
      const depth = -seen.copy(at).applyMatrix4(camera.matrixWorldInverse).z;
      if (depth <= camera.near) {
        group.visible = false;
        return;
      }
      // 画面からはみ出さないように寄せ、文字がにじまないよう画素に合わせる
      at.project(camera);
      const snap = (px) => Math.round(px * ratio) / ratio;
      const left = snap(Math.max(MARGIN_PX, Math.min(width - widthPx - MARGIN_PX, ((at.x + 1) / 2) * width - widthPx / 2)));
      const top = snap(((1 - at.y) / 2) * height - HEIGHT_PX / 2);
      at.x = ((left + widthPx / 2) / width) * 2 - 1;
      at.y = 1 - ((top + HEIGHT_PX / 2) / height) * 2;
      at.unproject(camera);
      const mmPerPx = (2 * depth) / (camera.projectionMatrix.elements[5] * height);
      group.children.forEach((sprite) => {
        sprite.position.copy(at);
        sprite.scale.set(widthPx * mmPerPx, HEIGHT_PX * mmPerPx, 1);
      });
    },
  };
}
