// 게시판 + 3D 행성 뷰
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const $ = (s) => document.querySelector(s);
const user = TP.currentUser();
if (!user) location.href = 'index.html';

// ---------- 게시판 ----------
$('#date').value = TP.today();

function renderList() {
  const items = TP.listThoughts(user.id);
  $('#list').innerHTML = items.length ? '' : '<p style="color:#9aa3c7">아직 보낸 생각이 없습니다.</p>';
  for (const t of items) {
    const el = document.createElement('div');
    el.className = 'thought';
    el.innerHTML = `<div class="meta">${t.written_on} · ${t.content.length}자</div>
      <div class="body"></div>
      <div class="actions"><button data-act="edit">수정</button><button data-act="del" class="danger">삭제</button></div>`;
    el.querySelector('.body').textContent = t.content;
    el.querySelector('[data-act="edit"]').onclick = () => {
      const next = prompt('내용을 수정하세요', t.content);
      if (next !== null && next.trim()) { TP.updateThought(t.id, next); renderList(); }
    };
    el.querySelector('[data-act="del"]').onclick = () => {
      if (confirm('이 생각을 삭제할까요?')) { TP.deleteThought(t.id); renderList(); }
    };
    $('#list').appendChild(el);
  }
}

$('#save').addEventListener('click', () => {
  try {
    TP.addThought(user.id, $('#content').value, $('#date').value);
    $('#content').value = '';
    $('#form-error').textContent = '';
    renderList();
  } catch (e) { $('#form-error').textContent = e.message; }
});

// ---------- 3D 행성 ----------
let scene, camera, renderer, controls, group, currentType = 'day';
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const planetMeshes = [];

function initScene() {
  const host = $('#scene');
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05060f);
  camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 200);
  camera.position.set(0, 3, 16);
  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(devicePixelRatio);
  renderer.setSize(innerWidth, innerHeight);
  host.appendChild(renderer.domElement);
  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.minDistance = 4;
  controls.maxDistance = 40;

  scene.add(new THREE.AmbientLight(0xffffff, 0.45));
  const sun = new THREE.PointLight(0xffffff, 2.2, 0, 0);
  sun.position.set(8, 10, 10);
  scene.add(sun);

  // 배경 별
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

// 행성 색은 기간 키로 고정 (같은 기간이면 항상 같은 색)
function colorFor(key) {
  let h = 0;
  for (const c of key) h = (h * 31 + c.charCodeAt(0)) % 360;
  return new THREE.Color(`hsl(${h}, 60%, 55%)`);
}

function buildPlanetsView(type) {
  currentType = type;
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('active', b.dataset.type === type));
  while (group.children.length) group.remove(group.children[0]);
  planetMeshes.length = 0;

  const planets = TP.buildPlanets(user.id).filter(p => p.type === type)
    .sort((a, b) => a.key.localeCompare(b.key));
  // 행성을 나선형으로 배치
  planets.forEach((p, i) => {
    const angle = i * 0.9;
    const r = 2 + i * 1.3;
    const geo = new THREE.SphereGeometry(p.size, 48, 48);
    const mat = new THREE.MeshStandardMaterial({ color: colorFor(p.key), roughness: 0.6, metalness: 0.1 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(Math.cos(angle) * r, Math.sin(i * 0.5) * 1.2, Math.sin(angle) * r);
    mesh.userData = p;
    group.add(mesh);
    planetMeshes.push(mesh);
  });
  if (!planets.length) {
    const msg = document.createElement('div');
    msg.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);color:#9aa3c7';
    msg.id = 'empty-msg';
    msg.textContent = '아직 이 기간의 행성이 없습니다. 게시판에서 생각을 보내 보세요.';
    document.querySelector('#scene').appendChild(msg);
  }
  const old = document.getElementById('empty-msg');
  if (old && planets.length) old.remove();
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
    d.innerHTML = `<div class="meta">${t.written_on}</div><div class="b"></div>`;
    d.querySelector('.b').textContent = t.content;
    body.appendChild(d);
  }
  $('#modal').classList.remove('hidden');
}

window.showView = function (v) {
  const board = v === 'board';
  $('#view-board').classList.toggle('hidden', !board);
  $('#view-planet').classList.toggle('hidden', board);
  $('#tab-board').classList.toggle('active', board);
  $('#tab-planet').classList.toggle('active', !board);
  if (!board) {
    if (!renderer) initScene();
    buildPlanetsView(currentType);
  } else renderList();
};

document.querySelectorAll('.tabs button').forEach(b =>
  b.addEventListener('click', () => buildPlanetsView(b.dataset.type)));
$('#modal-close').addEventListener('click', () => $('#modal').classList.add('hidden'));
$('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') $('#modal').classList.add('hidden'); });

renderList();
