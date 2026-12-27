// 道と景色。x が進む向き、y が高さ、z が右
import * as THREE from 'three';
import { GOAL, gradeAt } from './sim.js';

/** 坂の見た目を強める倍率。実際の勾配のままだと、画面では平らに見える。走りの計算には使わない */
export const STEEPER = 1.8;
const START = -60;
const END = GOAL + 160;
const heights = [0];
for (let x = START; x < END; x++) heights.push(heights.at(-1) + STEEPER * gradeAt(Math.max(0, x)));
const base = heights[-START];

export function heightAt(x) {
  const t = Math.min(heights.length - 1.001, Math.max(0, x - START));
  const i = Math.floor(t);
  return heights[i] + (heights[i + 1] - heights[i]) * (t - i) - base;
}

function ribbon(z0, z1, lift, color, from = START, to = END, step = 4) {
  const points = [];
  const index = [];
  for (let x = from; ; x = Math.min(to, x + step)) {
    points.push(x, heightAt(x) + lift, z0, x, heightAt(x) + lift, z1);
    if (x === to) break;
  }
  for (let i = 0; i < points.length / 3 - 2; i += 2) index.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide }));
}

// 左は崖で、下は湖。水面はいつも水平なので、道の傾きが見比べられる。右は山の斜面
const LAKE = heightAt(GOAL) - 5;
const rough = (x, k) => Math.sin(x * 0.21 + k * 2.1) * 0.6 + Math.sin(x * 0.083 + k * 4.7) * 0.8;
/** 右の斜面の、道からの高さ */
const hillLift = (x, z) => (z < 6 ? 0 : (z - 6) * 0.55 + rough(x, Math.round(z / 9)) * Math.min(1, (z - 6) / 6));

/** 横に並べた点の列 [左右の位置, 高さ] を、道に沿ってつなぐ */
function terrain(profileAt, color, step = 6) {
  const points = [];
  const index = [];
  let columns = 0;
  for (let x = START; x <= END; x += step) {
    const row = profileAt(x);
    columns = row.length;
    row.forEach(([z, y]) => points.push(x, y, z));
  }
  const rows = points.length / 3 / columns;
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < columns - 1; c++) {
      const a = r * columns + c;
      index.push(a, a + 1, a + columns, a + 1, a + columns + 1, a + columns);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide, flatShading: true }));
}

function scatter(geometry, color, places) {
  const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshLambertMaterial({ color, flatShading: true }), places.length);
  const dummy = new THREE.Object3D();
  places.forEach(([x, z, size, lift = 0], i) => {
    dummy.position.set(x, heightAt(x) + lift * size, z);
    dummy.scale.setScalar(size);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.frustumCulled = false;
  return mesh;
}

export function createWorld() {
  const world = new THREE.Group();
  world.add(ribbon(-3.9, 3.9, 0, '#6b7078'));
  world.add(ribbon(-3.6, -3.48, 0.012, '#e8eaed'), ribbon(3.48, 3.6, 0.012, '#e8eaed'));
  const dashes = [];
  for (let x = START; x < END; x += 9) dashes.push([x, 0, 1, 0.015]);
  world.add(scatter(new THREE.BoxGeometry(3, 0.01, 0.12), '#e8eaed', dashes));

  world.add(terrain((x) => [3.8, 6, 11, 20, 34, 60, 110].map((z) => [z, heightAt(x) - 0.03 + hillLift(x, z)]), '#8fb277'));
  world.add(terrain((x) => [[-3.8, heightAt(x) - 0.03], [-5.2, heightAt(x) - 0.1]], '#9dbb83'));
  world.add(terrain((x) => {
    const top = heightAt(x) - 0.1;
    return [0, 0.3, 0.65, 1].map((t, i) => {
      const jut = i === 0 ? 0 : rough(x, i) * 0.9;
      return [-5.2 - t * (top - LAKE) * 0.3 - jut, top + (LAKE - 0.5 - top) * t];
    });
  }, '#a08c76'));
  const lake = new THREE.Mesh(new THREE.PlaneGeometry(3000, 1500).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#4f93bd' }));
  lake.position.set(GOAL / 2, LAKE, -755);
  world.add(lake);

  const trees = Array.from({ length: 220 }, () =>
    [START + Math.random() * (END - START), 9 + Math.random() ** 1.5 * 60, 0.7 + Math.random() * 0.9]);
  const onHill = ([x, z, size], up) => [x, z, size, up + (hillLift(x, z) - 0.3) / size];
  world.add(scatter(new THREE.CylinderGeometry(0.18, 0.24, 1.6, 5), '#7a5f49', trees.map((t) => onHill(t, 0.7))));
  world.add(scatter(new THREE.ConeGeometry(1.7, 4.4, 6), '#5d8a5c', trees.map((t) => onHill(t, 3.4))));

  // 崖側のガードレール。道と同じ傾きの線になる
  const posts = [];
  for (let x = START; x < END; x += 6) posts.push([x, -4.6, 1, 0.35]);
  world.add(scatter(new THREE.BoxGeometry(0.12, 0.8, 0.12), '#c9ced4', posts));
  world.add(terrain((x) => [[-4.5, heightAt(x) + 0.42], [-4.5, heightAt(x) + 0.76]], '#f4f5f6'));

  // ゴールの門と、路面の線
  const y = heightAt(GOAL);
  const red = new THREE.MeshLambertMaterial({ color: '#e5484d' });
  [[0.5, 5, 0.5, 2.5, -4.6], [0.5, 5, 0.5, 2.5, 4.6], [0.6, 1.2, 9.7, 5.3, 0]].forEach(([w, h, d, up, z]) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), red);
    mesh.position.set(GOAL, y + up, z);
    world.add(mesh);
  });
  const white = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  const line = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.02, 7.2), white);
  line.position.set(GOAL, y + 0.015, 0);
  world.add(line);
  return world;
}
