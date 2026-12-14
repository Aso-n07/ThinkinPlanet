// 행성에 글 보내기 + 나의 행성들 뷰 (Supabase 기반)
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const $ = (s) => document.querySelector(s);
const user = await TP.currentUser();
if (!user) location.href = 'index.html';

// ---------- 행성에 글 보내기 ----------
$('#date').value = TP.today();

async function renderList() {
  const items = await TP.listThoughts();
  $('#list').innerHTML = items.length ? '' : '<p style="color:#9aa3c7">아직 보낸 생각이 없습니다.</p>';
  for (const t of items) {
    const el = document.createElement('div');
    el.className = 'thought';
    el.innerHTML = `<div class="meta"><span class="dot-color" style="background:${t.color}"></span>${t.written_on} · ${t.content.length}자</div>
      <div class="body"></div>
      <div class="actions"><button data-act="edit">수정</button><button data-act="del" class="danger">삭제</button></div>`;
    el.querySelector('.body').textContent = t.content;
    el.querySelector('[data-act="edit"]').onclick = async () => {
      const next = prompt('내용을 수정하세요', t.content);
      if (next !== null && next.trim()) { await TP.updateThought(t.id, next); renderList(); }
    };
    el.querySelector('[data-act="del"]').onclick = async () => {
      if (confirm('이 생각을 삭제할까요?')) { await TP.deleteThought(t.id); renderList(); }
    };
    $('#list').appendChild(el);
  }
}

$('#save').addEventListener('click', async () => {
  try {
    await TP.addThought($('#content').value, $('#date').value);
    $('#content').value = '';
    $('#form-error').textContent = '';
    renderList();
  } catch (e) { $('#form-error').textContent = e.message; }
});

// ---------- 나의 행성들 (3D) ----------
let scene, camera, renderer, controls, group, currentType = 'day';
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const planetMeshes = [];

function initScene() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05060f);
  camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 200);
  camera.position.set(0, 3, 16);
  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(devicePixelRatio);
  renderer.setSize(innerWidth, innerHeight);
  $('#scene').appendChild(renderer.domElement);
  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.minDistance = 4;
  controls.maxDistance = 40;

  scene.add(new THREE.AmbientLight(0xffffff, 0.45));
  const sun = new THREE.PointLight(0xffffff, 2.2, 0, 0);
  sun.position.set(8, 10, 10);
  scene.add(sun);

  const starGeo = new THREE.BufferGeometry();
  const pts = [];
  for (let i = 0; i < 1500; i++) pts.push((Math.random() - 0.5) * 120, (Math.random() - 0.5) * 120, (Math.random() - 0.5) * 120);
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.12 })));

  group = new THREE.Group();
  scene.add(group);

  renderer.domElement.addEventListener('click', onClick);
  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });
  (function loop() {
    requestAnimationFrame(loop);
    group.rotation.y += 0.0008;
    controls.update();
    renderer.render(scene, camera);
  })();
}

// 행성 표면: 생각 색을 경계가 또렷한 구역으로 나눠 그립니다 (색을 섞지 않음)
// 구역 너비 = 그 색 생각의 수 / 전체 생각의 수
function planetTexture(thoughts) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const counts = new Map();
  for (const t of thoughts) counts.set(t.color, (counts.get(t.color) || 0) + 1);
  const total = thoughts.length || 1;
  let x = 0;
  for (const [color, n] of counts) {
    const w = (n / total) * canvas.width;
    ctx.fillStyle = color;
    ctx.fillRect(x, 0, w + 1, canvas.height); // +1 은 틈 방지
    x += w;
  }
  if (!counts.size) { ctx.fillStyle = '#555'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

async function buildPlanetsView(type) {
  currentType = type;
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('active', b.dataset.type === type));
  while (group.children.length) group.remove(group.children[0]);
  planetMeshes.length = 0;
  document.getElementById('empty-msg')?.remove();

  const planets = (await TP.buildPlanets()).filter(p => p.type === type)
    .sort((a, b) => a.key.localeCompare(b.key));
  planets.forEach((p, i) => {
    const angle = i * 0.9;
    const r = 2 + i * 1.3;
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(p.size, 48, 48),
      new THREE.MeshStandardMaterial({ map: planetTexture(p.thoughts), roughness: 0.6, metalness: 0.1 }));
    mesh.position.set(Math.cos(angle) * r, Math.sin(i * 0.5) * 1.2, Math.sin(angle) * r);
    mesh.userData = p;
    group.add(mesh);
    planetMeshes.push(mesh);
  });
  if (!planets.length) {
    const msg = document.createElement('div');
    msg.id = 'empty-msg';
    msg.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);color:#9aa3c7';
    msg.textContent = '아직 이 기간의 행성이 없습니다. "행성에 글 보내기"에서 생각을 보내 보세요.';
    $('#scene').appendChild(msg);
  }
}

function onClick(e) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObjects(planetMeshes)[0];
  if (hit) openPlanetModal(hit.object.userData);
}

function openPlanetModal(p) {
  const label = { day: '일', month: '월', year: '년' }[p.type];
  $('#modal-title').textContent = `${p.key} 의 행성 (${label}) · 생각 ${p.count}개`;
  const body = $('#modal-body');
  body.innerHTML = '';
  for (const t of p.thoughts) {
    const d = document.createElement('div');
    d.className = 'thought';
    d.innerHTML = `<div class="meta"><span class="dot-color" style="background:${t.color}"></span>${t.written_on}</div><div class="b"></div>`;
    d.querySelector('.b').textContent = t.content;
    body.appendChild(d);
  }
  $('#modal').classList.remove('hidden');
}

window.showView = async function (v) {
  const board = v === 'board';
  $('#view-board').classList.toggle('hidden', !board);
  $('#view-planet').classList.toggle('hidden', board);
  $('#tab-board').classList.toggle('active', board);
  $('#tab-planet').classList.toggle('active', !board);
  if (!board) {
    if (!renderer) initScene();
    await buildPlanetsView(currentType);
  } else renderList();
};

document.querySelectorAll('.tabs button').forEach(b =>
  b.addEventListener('click', () => buildPlanetsView(b.dataset.type)));
$('#modal-close').addEventListener('click', () => $('#modal').classList.add('hidden'));
$('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') $('#modal').classList.add('hidden'); });

renderList();
