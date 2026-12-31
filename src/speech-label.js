// ==========================================
// 相手のひとこと。3Dの中に置く板なので、自分の体や自転車と重なる部分はその奥に隠れる
// ==========================================
import * as THREE from 'three';

const FONT_PX = 17;
const HEIGHT_PX = 32;
const PADDING_PX = 12;
const RADIUS_PX = 12;
const BORDER_PX = 2;
const TAIL_PX = 9;        // 口元へ向けたしっぽの高さ
const TAIL_HALF_PX = 5;   // しっぽの根元の幅の半分
const TAIL_LEAN_PX = 7;   // しっぽの先を、口元の側へ傾ける上限
const BOX_PX = HEIGHT_PX + TAIL_PX;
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
  const font = () => `700 ${FONT_PX}px ${getComputedStyle(document.body).fontFamily}`;
  let drawn = '';
  let widthPx = 0;
  let measured = '';
  let spoken = null; // いま出しているセリフ
  let mouthX = 0;    // 話し始めたときの口元。頭の揺れでしっぽが動かないよう、言い終えるまで変えない

  function measure(text) {
    if (text === measured) return;
    measured = text;
    const context = canvas.getContext('2d');
    context.font = font();
    widthPx = Math.ceil(context.measureText(text).width) + PADDING_PX * 2;
  }

  /** mouthX: 口元の位置。吹き出しの左端から (px) */
  function draw(text, ratio, mouthX) {
    const inset = RADIUS_PX + TAIL_HALF_PX + BORDER_PX;
    const target = Math.round(mouthX);
    const root = THREE.MathUtils.clamp(target + TAIL_LEAN_PX, inset, widthPx - inset);
    const tip = root + THREE.MathUtils.clamp(target - root, -TAIL_LEAN_PX, TAIL_LEAN_PX);
    const key = `${ratio} ${root} ${tip} ${text}`;
    if (key === drawn) return;
    drawn = key;
    const context = canvas.getContext('2d');
    const [width, height] = [Math.round(widthPx * ratio), Math.round(BOX_PX * ratio)];
    if (canvas.width !== width || canvas.height !== height) texture.dispose(); // 大きさが変わるときは、作り直す
    canvas.width = width; // 前の絵も消える
    canvas.height = height;
    context.scale(ratio, ratio);
    context.fillStyle = '#fff';
    context.strokeStyle = INK;
    context.lineWidth = BORDER_PX;
    context.beginPath();
    const [left, top, right, bottom] = [BORDER_PX / 2, TAIL_PX + BORDER_PX / 2, widthPx - BORDER_PX / 2, BOX_PX - BORDER_PX / 2];
    context.lineJoin = 'round';
    context.moveTo(root - TAIL_HALF_PX, top);
    context.lineTo(tip, BORDER_PX);
    context.lineTo(root + TAIL_HALF_PX, top);
    context.arcTo(right, top, right, bottom, RADIUS_PX);
    context.arcTo(right, bottom, left, bottom, RADIUS_PX);
    context.arcTo(left, bottom, left, top, RADIUS_PX);
    context.arcTo(left, top, right, top, RADIUS_PX);
    context.closePath();
    context.fill();
    context.stroke();
    context.fillStyle = INK;
    context.font = font();
    context.textBaseline = 'middle';
    context.fillText(text, PADDING_PX, TAIL_PX + HEIGHT_PX / 2 + 1);
    texture.needsUpdate = true;
  }

  const at = new THREE.Vector3();
  const seen = new THREE.Vector3();

  return {
    group,
    /** line: { text, point, mouth }。黙っていれば null / width, height: 3D表示の枠 (px)。文字の大きさは、距離によらず同じにする */
    update(line, camera, width, height) {
      group.visible = !!line;
      if (!line) {
        spoken = null;
        return;
      }
      const ratio = renderer.getPixelRatio();
      measure(line.text);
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
      const top = snap(((1 - at.y) / 2) * height - HEIGHT_PX / 2 - TAIL_PX);
      if (line.text !== spoken) {
        spoken = line.text;
        mouthX = ((seen.copy(line.mouth).project(camera).x + 1) / 2) * width - left;
      }
      draw(line.text, ratio, mouthX);
      at.x = ((left + widthPx / 2) / width) * 2 - 1;
      at.y = 1 - ((top + BOX_PX / 2) / height) * 2;
      at.unproject(camera);
      const mmPerPx = (2 * depth) / (camera.projectionMatrix.elements[5] * height);
      group.children.forEach((sprite) => {
        sprite.position.copy(at);
        sprite.scale.set(widthPx * mmPerPx, BOX_PX * mmPerPx, 1);
      });
    },
  };
}
