import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildThoughtGraph } from './graph.js';

const $ = (s) => document.querySelector(s);
const badge = (color) => `<span class="color-badge"><i style="background:${color}"></i>${color}</span>`;
const user = await TP.currentUser();
if (!user) location.href = 'index.html';

$('#date').value = TP.today();

let selColor = TP.PALETTE[0];
function renderSwatches() {
  const box = $('#swatches');
  box.innerHTML = '';
  for (const c of TP.PALETTE) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'swatch' + (c === selColor ? ' on' : '');
    b.style.background = c;
    b.title = c;
    b.setAttribute('aria-label', `행성 색 ${c}`);
    b.onclick = () => { selColor = c; renderSwatches(); };
    box.appendChild(b);
  }
  $('#color-pick').value = selColor;
  $('#color-hex').textContent = selColor;
}
$('#color-pick').addEventListener('input', (e) => { selColor = e.target.value; renderSwatches(); });
renderSwatches();

async function renderList() {
  const items = await TP.listThoughts();
  $('#list').innerHTML = items.length ? '' : '<p style="color:#9aa3c7">아직 보낸 생각이 없습니다.</p>';
  for (const t of items) {
    const el = document.createElement('div');
    el.className = 'thought';
    el.innerHTML = `<div class="meta">${badge(t.color)} ${t.written_on} · ${t.content.length}자 · <span class="pub-tag ${t.is_public ? 'on' : ''}">${t.is_public ? '공개' : '비공개'}</span></div>
      <div class="body"></div>
      <div class="actions"><button data-act="pub">${t.is_public ? '비공개로 바꾸기' : '공개로 바꾸기'}</button><button data-act="edit">수정</button><button data-act="del" class="danger">삭제</button></div>`;
    el.querySelector('.body').textContent = t.content;
    el.querySelector('[data-act="pub"]').onclick = async () => { await TP.setThoughtPublic(t.id, !t.is_public); renderList(); };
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
    await TP.addThought($('#content').value, $('#date').value, selColor, $('#is-public').checked);
    $('#content').value = '';
    $('#is-public').checked = false;
    $('#form-error').textContent = '';
    renderList();
  } catch (e) { $('#form-error').textContent = e.message; }
});

let scene, camera, renderer, controls, group, currentType = 'day';
let viewMode = 'mine';
let ownerFilter = null;
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const planetMeshes = [];
const TILT = Math.PI / 2.6;
let dayExtent = 0;

function dateLabel(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.font = '26px Source Code Pro, monospace';
  ctx.fillStyle = '#E2E2E9';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 32);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sp.scale.set(1.8, 0.45, 1);
  return sp;
}

function fitDayCamera() {
  if (!dayExtent || !camera) return;
  const vfov = THREE.MathUtils.degToRad(camera.fov);
  const hfov = 2 * Math.atan(Math.tan(vfov / 2) * camera.aspect);
  const d = (dayExtent * 1.3) / Math.tan(Math.min(vfov, hfov) / 2);
  camera.position.set(0, d * 0.8, d * 0.6);
  controls.target.set(0, 0, 0);
  controls.maxDistance = Math.max(40, d * 1.6);
  camera.lookAt(0, 0, 0);
  controls.update();
}

function initScene() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05060f);
  camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 400);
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
    fitDayCamera();
  });
  (function loop() {
    requestAnimationFrame(loop);
    group.rotation.y += 0.0008;
    controls.update();
    renderer.render(scene, camera);
  })();
}

function stripeTexture(colorCounts, w = 1024, h = 512) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  const total = colorCounts.reduce((s, c) => s + c.count, 0) || 1;
  let x = 0;
  for (const { color, count } of colorCounts) {
    const cw = (count / total) * w;
    ctx.fillStyle = color;
    ctx.fillRect(x, 0, cw + 1, h);
    x += cw;
  }
  if (!colorCounts.length) { ctx.fillStyle = '#555'; ctx.fillRect(0, 0, w, h); }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makePlanet(p, x, y, z) {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(p.size, 48, 48),
    new THREE.MeshStandardMaterial({
      map: stripeTexture(p.colorCounts),
      roughness: 0.55, metalness: 0.05,
    }));
  mesh.position.set(x, y, z);
  mesh.userData = p;

  if (p.colorCounts.length >= 2) {
    const ring = new THREE.Group();
    ring.rotation.x = TILT;
    const total = p.colorCounts.reduce((s, c) => s + c.count, 0);
    let a = 0;
    for (const { color, count } of p.colorCounts) {
      const len = (count / total) * Math.PI * 2;
      const arc = new THREE.Mesh(
        new THREE.RingGeometry(p.size * 1.35, p.size * 1.6, 96, 1, a, len),
        new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
      ring.add(arc);
      a += len;
    }
    mesh.add(ring);
  }
  return mesh;
}

function bigSize(count, type) {
  const [base, k, max] = type === 'year' ? [5, 1.1, 9] : [3, 0.9, 6];
  return Math.min(max, base + k * Math.sqrt(Math.max(count, 1)));
}

async function buildPlanetsView(type) {
  currentType = type;
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('active', b.dataset.type === type));
  while (group.children.length) group.remove(group.children[0]);
  planetMeshes.length = 0;
  dayExtent = 0;
  controls.maxDistance = 40;
  document.getElementById('empty-msg')?.remove();

  const source = viewMode === 'others' ? TP.buildOthersPlanets : TP.buildPlanets;
  let planets = (await source()).filter(p => p.type === type);
  if (viewMode === 'others' && ownerFilter) planets = planets.filter(p => p.ownerId === ownerFilter);
  planets = planets.sort((a, b) => a.key.localeCompare(b.key) || (a.owner || '').localeCompare(b.owner || ''));
  if (type === 'day') {
    const maxSize = Math.max(0.6, ...planets.map(p => p.size));
    const c = 2 * 1.6 * maxSize + 1.0;
    planets.forEach((p, i) => {
      const r = c * Math.sqrt(i);
      const a = i * 2.39996323;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const mesh = makePlanet(p, x, 0, z);
      group.add(mesh);
      planetMeshes.push(mesh);
      const label = dateLabel(p.owner ? `${p.owner} ${p.key.slice(5)}` : p.key.slice(5));
      label.position.set(x, p.size * 1.9 + 0.5, z);
      group.add(label);
    });
    dayExtent = c * Math.sqrt(Math.max(planets.length - 1, 0)) + 1.6 * maxSize + 1;
    fitDayCamera();
  } else {
    const big = planets.map(p => ({ ...p, size: bigSize(p.count, type) }));
    const maxSize = Math.max(...big.map(p => p.size));
    const c = 2 * maxSize * 1.5 + 2.5;
    big.forEach((p, i) => {
      const r = c * Math.sqrt(i);
      const a = i * 2.39996323;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const mesh = makePlanet(p, x, 0, z);
      group.add(mesh);
      planetMeshes.push(mesh);
      const label = dateLabel(p.owner ? `${p.owner} ${p.key}` : p.key);
      label.position.set(x, p.size * 1.9 + 0.6, z);
      group.add(label);
    });
    dayExtent = c * Math.sqrt(Math.max(big.length - 1, 0)) + 1.6 * maxSize + 1;
    fitDayCamera();
  }
  if (!planets.length) {
    const msg = document.createElement('div');
    msg.id = 'empty-msg';
    msg.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);color:#9aa3c7';
    msg.textContent = viewMode === 'others'
      ? '아직 공개된 다른 사람의 행성이 없습니다.'
      : '아직 이 기간의 행성이 없습니다. 행성에 글 보내기 탭에서 생각을 보내 보세요.';
    $('#scene').appendChild(msg);
  }
}

function onClick(e) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObjects(planetMeshes, true)[0];
  if (!hit) return;
  let obj = hit.object;
  while (obj && !obj.userData.key) obj = obj.parent;
  if (obj) openPlanetModal(obj.userData);
}

function openPlanetModal(p) {
  const label = { day: '일', month: '월', year: '년' }[p.type];
  $('#modal-title').textContent = `${p.owner ? p.owner + ' 의 ' : ''}${p.key} 의 행성 (${label}) · 생각 ${p.count}개`;
  const body = $('#modal-body');
  body.innerHTML = '';
  const summary = document.createElement('div');
  summary.className = 'color-summary';
  summary.innerHTML = p.colorCounts.map(c => `${badge(c.color)} <span class="cnt">${c.count}</span>`).join(' ');
  body.appendChild(summary);
  const graphTitle = document.createElement('p');
  graphTitle.className = 'graph-hint';
  graphTitle.textContent = '같은 날 쓴 생각끼리 선으로 연결됩니다.';
  body.appendChild(graphTitle);
  body.appendChild(buildThoughtGraph(p.thoughts));
  const byDay = new Map();
  for (const t of p.thoughts) {
    if (!byDay.has(t.written_on)) byDay.set(t.written_on, []);
    byDay.get(t.written_on).push(t);
  }
  for (const [day, items] of [...byDay].sort((a, b) => a[0].localeCompare(b[0]))) {
    const h = document.createElement('h4');
    h.className = 'day-group';
    h.textContent = `${day} · ${items.length}개`;
    body.appendChild(h);
    for (const t of items) {
      const d = document.createElement('div');
      d.className = 'thought';
      d.innerHTML = `<div class="meta">${badge(t.color)} ${t.written_on}</div><div class="b"></div>`;
      d.querySelector('.b').textContent = t.content;
      body.appendChild(d);
    }
  }
  $('#modal').classList.remove('hidden');
}

async function renderMembers() {
  const box = $('#members');
  box.innerHTML = '<p style="color:#9aa3c7">불러오는 중...</p>';
  const list = await TP.listMembers();
  box.innerHTML = '';
  for (const m of list) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'member-card';
    el.innerHTML = `<strong></strong><span class="m-sub">${m.isMe ? '나 · ' : ''}공개 글 ${m.publicCount}개</span>`;
    el.querySelector('strong').textContent = m.nickname || '익명';
    el.onclick = () => openMember(m);
    box.appendChild(el);
  }
  if (!list.length) box.innerHTML = '<p style="color:#9aa3c7">아직 가입한 회원이 없습니다.</p>';
}

async function openMember(m) {
  ownerFilter = m.id;
  $('#view-members').classList.add('hidden');
  $('#view-planet').classList.remove('hidden');
  $('#back-members').classList.remove('hidden');
  $('#page-title').textContent = `${m.nickname || '익명'} 의 행성`;
  if (!renderer) initScene();
  await buildPlanetsView(currentType);
}
$('#back-members').addEventListener('click', () => {
  ownerFilter = null;
  $('#page-title').textContent = '남의 행성들';
  window.showView('others');
});

async function renderWorlds() {
  const box = $('#world-list');
  const worlds = [{ id: null, name: '기본' }, ...(await TP.listWorlds())];
  const cur = TP.getWorldId();
  box.innerHTML = '';
  for (const w of worlds) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'world-item' + ((w.id || null) === (cur || null) ? ' active' : '');
    b.textContent = w.name;
    b.onclick = async () => { TP.setWorldId(w.id); await renderWorlds(); await buildPlanetsView(currentType); };
    box.appendChild(b);
  }
}
$('#world-tree-toggle').addEventListener('click', () => {
  const body = $('#world-tree-body');
  const open = body.classList.toggle('hidden') === false;
  $('#world-tree-toggle').setAttribute('aria-expanded', String(open));
  $('#world-tree-toggle .caret').textContent = open ? '▾' : '▸';
});
$('#world-new').addEventListener('click', async () => {
  const name = prompt('새 세계관 이름을 입력하세요 (최대 30자)');
  if (name === null) return;
  try {
    const w = await TP.createWorld(name);
    TP.setWorldId(w.id);
    await renderWorlds();
    await buildPlanetsView(currentType);
  } catch (e) { alert(e.message); }
});

window.showView = async function (v) {
  const board = v === 'board';
  const members = v === 'others';
  viewMode = members ? 'others' : 'mine';
  if (v !== 'others') ownerFilter = null;
  $('#view-board').classList.toggle('hidden', !board);
  $('#view-members').classList.toggle('hidden', !members);
  $('#view-planet').classList.toggle('hidden', board || members);
  $('#back-members').classList.add('hidden');
  $('#tab-board').classList.toggle('active', board);
  $('#tab-planet').classList.toggle('active', v === 'planet');
  $('#tab-others').classList.toggle('active', members);
  if (board) renderList();
  else if (members) await renderMembers();
  else {
    if (!renderer) initScene();
    await buildPlanetsView(currentType);
  }
};

document.querySelectorAll('.tabs button').forEach(b =>
  b.addEventListener('click', () => buildPlanetsView(b.dataset.type)));
$('#modal-close').addEventListener('click', () => $('#modal').classList.add('hidden'));
$('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') $('#modal').classList.add('hidden'); });

renderList();
renderWorlds();
