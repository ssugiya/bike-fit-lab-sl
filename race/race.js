import * as THREE from 'three';
import { createRace, staminaLimit, RECOVERED, CALM, gradeAt, partAt, GOAL } from './sim.js';
import { createRacer } from '../racer.js';
import { createWorld, heightAt, STEEPER } from './world.js';

const $ = (id) => document.getElementById(id);
const COLORS = {
  you: { jersey: '#ffd21f', frame: '#ffd21f', helmet: '#ffd21f', dot: '#ffd93b' },
  climber: { jersey: '#e2453f', frame: '#c8322d', dot: '#ff7b72' },
  breaker: { jersey: '#3478e0', frame: '#2358ad', dot: '#79b2ff' },
  sprinter: { jersey: '#2fa55b', frame: '#1f7c43', dot: '#63d68c' },
};
const HINTS = { relaxed: '粘れる\n風を受ける', normal: 'ほどほど', deep: '風に強い\n踏む力は落ちる' };
const RECORD_KEY = 'bikeFitRace_v1';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
$('view').append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#cfe3f1');
scene.fog = new THREE.Fog('#cfe3f1', 90, 520);
scene.add(new THREE.HemisphereLight(0xffffff, 0x9aa38d, 2.1));
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(-3, 6, 4);
scene.add(sun, createWorld());
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 600);

let race = null;
let racers = [];
let phase = 'menu'; // menu / count / race / done
let countLeft = 0;
let doneFor = 0;
let messageFor = 0;
let eventsRead = 0;
let power = 'steady'; // save / steady / push
let low = false;      // 上体を下げているか
let marker = null; // 自分の目印。色で、休む・前へ・アタックを示す
const held = new Set(); // アタックを押している指やキー

function readRecord() {
  try { return JSON.parse(localStorage.getItem(RECORD_KEY)) ?? {}; } catch { return {}; }
}
function writeRecord(record) {
  try { localStorage.setItem(RECORD_KEY, JSON.stringify(record)); } catch { /* 記録できなくても遊べる */ }
}

function prepare() {
  racers.forEach((r) => { scene.remove(r.group); r.dispose(); });
  race = createRace();
  racers = race.riders.map((rider) => {
    const { jersey, frame, helmet = '#f1f2f3' } = COLORS[rider.isPlayer ? 'you' : rider.type];
    const racer = createRacer({
      colors: { jerseyColor: jersey, frameColor: frame, helmetColor: helmet, shoeColor: '#eef0f2' },
      rider: { height: rider.isPlayer ? 1780 : 1700 + Math.random() * 160 },
    });
    if (rider.isPlayer) { // 集団の中でも自分が分かる目印
      const mark = new THREE.Mesh(new THREE.ConeGeometry(110, 200, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: '#ffd93b', depthTest: false }));
      mark.position.y = 2150;
      mark.renderOrder = 1;
      marker = mark;
      racer.group.add(mark);
    }
    scene.add(racer.group);
    return racer;
  });
  eventsRead = 0;
  trend = spirit = 0;
  lastStamina = lastMorale = 100;
  setPower('steady');
  setLow(false);
  held.clear();
  draw(0);
  aim(1);
}

function setPower(next) {
  power = next;
  document.querySelectorAll('[data-power]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.power === next));
}
function setLow(next) {
  low = next;
  document.querySelectorAll('[data-low]').forEach((b) => b.setAttribute('aria-pressed', Boolean(b.dataset.low) === next));
}

/** いま起きていることを一言で。風よけは、誰の後ろなのかも伝える */
function nowText({ mode, gap, spent, broken, shield, s, behind }) {
  if (spent) return ['alone', `バテた：体力${RECOVERED}まで踏めない`];
  if (broken) return ['alone', `気持ちが切れた：精神力${CALM}までアタックできない`];
  if (mode === 'attack') return ['attack', 'アタック中：精神力を燃やしている'];
  if (low && gradeAt(s) > 0.03) return ['alone', '上りでは、上体を上げるほうが楽'];
  if (mode === 'front') return ['front', gap === null ? '先頭で踏んでいる' : '踏んで前へ'];
  if (behind > 25) return ['alone', `先頭と${Math.round(behind)}m差：精神力が減っていく`];
  if (shield) return ['', `${shield.name}の後ろで風よけ`];
  if (gap === null) return ['alone', '先頭：風を全部受けている'];
  return ['alone', gap > 7 ? `前と${Math.round(gap)}m離れている` : '風よけの外にいる'];
}

let trend = 0; // 体力の、1秒あたりの増減をなめらかにした値
let spirit = 0; // 同じく精神力
let lastStamina = 100;
let lastMorale = 100;
function drawTrend(id, rate) {
  const [name, text] = rate < -5 ? ['fast', '▼▼ 急減'] : rate < -0.4 ? ['down', '▼ 減る'] : rate > 0.25 ? ['up', '▲ 回復'] : ['', '― 維持'];
  $(id).className = name;
  $(id).textContent = text;
}
function drawTrends(dt) {
  const { stamina, morale } = race.player;
  if (dt > 0) {
    trend += ((stamina - lastStamina) / dt - trend) * Math.min(1, dt * 4);
    spirit += ((morale - lastMorale) / dt - spirit) * Math.min(1, dt * 4);
  }
  [lastStamina, lastMorale] = [stamina, morale];
  drawTrend('trend', trend);
  drawTrend('spirit', spirit);
}

function show(text, seconds = 1.6, big = false) {
  $('message').textContent = text;
  $('message').className = big ? 'on big' : 'on';
  messageFor = seconds;
}

function start() {
  $('menu').hidden = $('result').hidden = true;
  $('top').hidden = $('controls').hidden = false;
  prepare();
  phase = 'count';
  countLeft = 3;
}

function draw(dt) {
  race.riders.forEach((rider, i) => {
    const { group, update } = racers[i];
    group.position.set(rider.s, heightAt(rider.s), rider.z);
    group.rotation.z = Math.atan(STEEPER * gradeAt(rider.s));
    const attack = rider.mode === 'attack' && !rider.finishedAt && !rider.spent && !rider.broken;
    // 上りで前へ踏んでいる間は、立って漕ぐ
    const climbing = ['front', 'solo', 'chase'].includes(rider.mode) && !rider.finishedAt && !rider.spent
      && (gradeAt(rider.s) > 0.03 || (rider.mode === 'front' && race.time - rider.frontAt < 1.8)); // 平坦でも、踏み出しは立つ
    const stance = attack ? 'attack' : climbing ? 'standing' : 'seated';
    const tuck = rider.finishedAt ? 0 : rider.tuck;
    const effort = rider.finishedAt ? 0 : rider.power / rider.cp;
    // 足を止めているときも、ゆっくり回す
    update(dt, { rpm: dt === 0 ? 0 : attack ? 118 : climbing ? (gradeAt(rider.s) > 0.03 ? 78 : 100) : 55 + 38 * Math.min(1.2, effort), speed: rider.v, stance, tuck });
  });
}

// 風よけがないときだけ、自分のまわりを流れる線
const STREAKS = 26;
const wind = new THREE.InstancedMesh(new THREE.BoxGeometry(1.5, 0.018, 0.018), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0 }), STREAKS);
wind.frustumCulled = false;
scene.add(wind);
const streaks = Array.from({ length: STREAKS }, () => ({ x: Math.random() * 9, y: 0.4 + Math.random() * 1.7, z: (Math.random() - 0.5) * 2.4 }));
const streakAt = new THREE.Matrix4();
function blow(dt) {
  const { s, z, v, draft = 1, finishedAt, mode, spent, broken } = race.player;
  const rush = mode === 'attack' && !spent && !broken; // アタック中は、風よけの中でも線を流して勢いを見せる
  const strength = finishedAt ? 0 : rush ? 0.95 : draft < 0.8 ? 0 : Math.min(0.75, v / 14);
  wind.material.opacity += (strength - wind.material.opacity) * Math.min(1, dt * 5);
  streaks.forEach((line, i) => {
    line.x = (line.x + 9 - v * dt * (rush ? 1.8 : 0.8)) % 9;
    const x = s - 4 + line.x;
    wind.setMatrixAt(i, streakAt.makeTranslation(x, heightAt(x) + line.y, z + line.z));
  });
  wind.instanceMatrix.needsUpdate = true;
}

const eye = new THREE.Vector3();
const target = new THREE.Vector3();
/** 自分の斜め後ろから見る。視線の角度は坂でも変えず、道が上がる・下がるのを見せる */
function aim(ease) {
  const { s, z, mode } = race.player;
  const narrow = camera.aspect < 0.8;
  const back = narrow ? 7.2 : 6;
  eye.lerp(new THREE.Vector3(s - back, heightAt(s) + 3, z * 0.6 + 2.1), ease);
  eye.x = s - back;
  target.lerp(new THREE.Vector3(s + 7, heightAt(s) + (narrow ? -0.6 : 0.2), z * 0.6 - 0.3), ease);
  target.x = s + 7;
  camera.position.copy(eye);
  camera.lookAt(target);
  const fov = (narrow ? 58 : 48) + (mode === 'attack' && !race.player.broken && !race.player.spent ? 16 : mode === 'front' && !race.player.spent ? 5 : 0);
  camera.fov += (fov - camera.fov) * ease;
  // 操作部に隠れないよう、絵を上へずらす
  const covered = $('controls').offsetHeight;
  camera.setViewOffset(innerWidth, innerHeight, 0, Math.max(0, covered - 150) * 0.75, innerWidth, innerHeight);
  camera.updateProjectionMatrix();
}

const profile = $('profile');
function drawProfile() {
  const ratio = Math.min(2, devicePixelRatio);
  const [w, h] = [profile.clientWidth, profile.clientHeight];
  if (profile.width !== Math.round(w * ratio)) [profile.width, profile.height] = [Math.round(w * ratio), Math.round(h * ratio)];
  const g = profile.getContext('2d');
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  g.clearRect(0, 0, w, h);
  const top = heightAt(200);
  const X = (s) => 6 + (Math.max(0, Math.min(GOAL, s)) / GOAL) * (w - 12);
  const Y = (s) => h - 10 - ((heightAt(Math.max(0, Math.min(GOAL, s))) + 3) / (top + 3)) * (h - 24);
  g.beginPath();
  g.moveTo(X(0), h);
  for (let s = 0; s <= GOAL; s += 10) g.lineTo(X(s), Y(s));
  g.lineTo(X(GOAL), h);
  g.fillStyle = '#4a5268';
  g.fill();
  g.fillStyle = '#e5484d';
  g.fillRect(X(GOAL) - 2, Y(GOAL) - 14, 3, 14);
  [...race.riders].reverse().forEach((r) => {
    g.beginPath();
    g.arc(X(r.s), Y(r.s) - 5, r.isPlayer ? 5.5 : 3.5, 0, Math.PI * 2);
    g.fillStyle = COLORS[r.isPlayer ? 'you' : r.type].dot;
    g.fill();
    if (r.isPlayer) { g.strokeStyle = '#000'; g.stroke(); }
  });
}

function drawHud(dt) {
  const { player } = race;
  drawTrends(dt);
  const [state, text] = nowText(player);
  $('now').className = state;
  if ($('now').textContent !== text) $('now').textContent = text;
  marker?.material.color.set({ front: '#ff9a3d', attack: '#ff5a45' }[player.mode] ?? '#6fb0ff');
  drawProfile();
  $('rank').textContent = `${race.standings().indexOf(player) + 1}位`;
  const part = partAt(player.s);
  const slope = part.grade ? `${part.grade > 0 ? '↗' : '↘'}${part.name}${Math.round(Math.abs(part.grade) * 1000) / 10}%` : `→${part.name}`;
  $('left').textContent = `${slope} 残り${Math.max(0, Math.ceil(GOAL - player.s))}m`;
  $('speed').textContent = `${Math.round(player.v * 3.6)}km/h`;
  const sheltered = (player.draft ?? 1) < 0.8;
  $('shelter').textContent = sheltered ? '風よけ中' : '風が強い';
  $('shelter').className = sheltered ? '' : 'wind';
  $('stamina').style.width = `${player.stamina}%`;
  $('stamina').className = player.stamina < 25 ? 'low' : '';
  $('lost').style.width = `${100 - staminaLimit(player)}%`;
  $('morale').style.width = `${player.morale}%`;
  $('attack').classList.toggle('on', player.mode === 'attack');
  $('attack').classList.toggle('empty', player.spent || player.broken || (player.morale < 8 && player.mode !== 'attack'));
}

function readEvents() {
  for (; eventsRead < race.events.length; eventsRead++) {
    const { kind, rider } = race.events[eventsRead];
    if (rider.isPlayer || race.player.finishedAt) continue;
    if (kind === 'attack') show(`${rider.label}の${rider.name}がアタック！`);
  }
}

function finish() {
  phase = 'done';
  const order = race.standings();
  const rank = order.indexOf(race.player) + 1;
  const winner = order[0];
  $('place').textContent = rank === 1 ? '優勝！' : `${rank}位`;
  const left = Math.round(race.player.stamina);
  const gap = race.player.finishedAt - winner.finishedAt;
  $('story').textContent = rank === 1
    ? `${order[1].finishedAt ? '' : `2位に${(race.gapAtFinish).toFixed(0)}m差。`}残り体力 ${left}。`
    : `${winner.label}の${winner.name}が優勝。${gap.toFixed(1)}秒差。残り体力 ${left}${left > 20 ? '：もっと早く仕掛けられた' : ''}。`;
  $('table').replaceChildren(...order.slice(0, Math.max(3, 0)).concat(rank > 3 ? [race.player] : []).map((r) => {
    const row = document.createElement('li');
    if (r.isPlayer) row.className = 'me';
    [`${order.indexOf(r) + 1}位`, r.isPlayer ? r.name : `${r.name}（${r.label}）`, r.finishedAt ? `${r.finishedAt.toFixed(1)}秒` : ''].forEach((text) => {
      const cell = document.createElement('span');
      cell.textContent = text;
      row.append(cell);
    });
    return row;
  }));
  const old = readRecord();
  const record = {
    runs: (old.runs ?? 0) + 1, wins: (old.wins ?? 0) + (rank === 1 ? 1 : 0),
    best: Math.min(old.best ?? 99, rank), time: Math.min(old.time ?? 999, race.player.finishedAt),
  };
  writeRecord(record);
  $('record').textContent = `${record.runs}回目。優勝${record.wins}回、最高${record.best}位、最速${record.time.toFixed(1)}秒`;
  $('result').hidden = false;
  $('controls').hidden = true;
}

const STEP = 1 / 60;
let last = performance.now();
let rest = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (messageFor > 0 && (messageFor -= dt) <= 0) $('message').classList.remove('on');
  if (phase === 'count') {
    const before = Math.ceil(countLeft);
    if (countLeft === 3) show('3', 1, true);
    countLeft -= dt;
    const after = Math.ceil(countLeft);
    if (countLeft <= 0) {
      phase = 'race';
      show('スタート！', 1);
    } else if (after !== before) show(String(after), 1, true);
  } else if (phase === 'race' || (phase === 'done' && doneFor < 5)) {
    for (rest += dt; rest >= STEP; rest -= STEP) race.step(STEP, { power, low, attack: held.size > 0 });
    readEvents();
    if (race.over) {
      if (doneFor === 0) {
        race.gapAtFinish = race.player.s - Math.max(...race.riders.filter((r) => !r.isPlayer).map((r) => r.s));
        show('ゴール！', 1.2);
      }
      doneFor += dt;
      if (phase === 'race' && doneFor > 1.3) finish();
    }
    draw(dt);
    blow(dt);
    aim(Math.min(1, dt * 5));
  }
  if (race) {
    if (phase !== 'menu') drawHud(phase === 'race' ? dt : 0);
    renderer.render(scene, camera);
  }
}

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  if (race) aim(1);
}
addEventListener('resize', resize);

// --- 操作 ---
const begin = () => { doneFor = 0; rest = 0; start(); };
$('start').onclick = $('again').onclick = begin;
document.querySelectorAll('[data-power]').forEach((b) => b.addEventListener('pointerdown', () => setPower(b.dataset.power)));
document.querySelectorAll('[data-low]').forEach((b) => b.addEventListener('pointerdown', () => setLow(Boolean(b.dataset.low))));
const attack = $('attack');
attack.addEventListener('pointerdown', (e) => { attack.setPointerCapture(e.pointerId); held.add(e.pointerId); });
['pointerup', 'pointercancel', 'lostpointercapture'].forEach((type) => attack.addEventListener(type, (e) => held.delete(e.pointerId)));
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('blur', () => held.clear());
addEventListener('keydown', (e) => {
  if (e.repeat || (phase !== 'race' && phase !== 'count')) return;
  if (e.code === 'Space') { held.add('key'); e.preventDefault(); }
  const levels = ['save', 'steady', 'push'];
  const shift = { ArrowRight: 1, ArrowLeft: -1 }[e.code];
  if (shift) setPower(levels[Math.min(2, Math.max(0, levels.indexOf(power) + shift))]);
  if (e.code === 'ArrowDown') setLow(true);
  if (e.code === 'ArrowUp') setLow(false);
});
addEventListener('keyup', (e) => { if (e.code === 'Space') held.delete('key'); });

resize();
prepare();
window.raceDebug = { get race() { return race; }, renderer, held };
requestAnimationFrame(frame);
