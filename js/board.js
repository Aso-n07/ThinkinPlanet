// 행성에 글 보내기 + 나의 행성들 / 남의 행성들 뷰 (Supabase 기반)
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const $ = (s) => document.querySelector(s);
const user = await TP.currentUser();
if (!user) location.href = 'index.html';

// ---------- 행성에 글 보내기 ----------
$('#date').value = TP.today();

// 행성 색 선택: 추천 우주 팔레트 스와치 + 직접 고르는 컬러 피커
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

function badge(color) {
  return `<span class="color-badge"><i style="background:${color}"></i>${color}</span>`;
}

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

// ---------- 3D 행성 (나의 행성들 / 남의 행성들) ----------
let scene, camera, renderer, controls, group, currentType = 'day';
let viewMode = 'mine';
let ownerFilter = null;
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const planetMeshes = [];
const TILT = Math.PI / 2.6;
let dayExtent = 0;

// 행성 위 라벨: 텍스트(스프라이트). 남의 행성은 "닉네임 MM-DD"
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

// 화면 비율(가로/세로)에 맞춰 전체 배치가 한 덩어리로 보이도록 카메라 거리 계산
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
    if (currentType === 'day') fitDayCamera();
  });
  (function loop() {
    requestAnimationFrame(loop);
    group.rotation.y += 0.0008;
    controls.update();
    renderer.render(scene, camera);
  })();
}

// 색 구역 텍스처: 색끼리 섞지 않고 경계가 또렷한 구역으로 나눔. 구역 너비 = 색별 생각 수 비율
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

// 행성 한 개 만들기: 표면은 색 구역, 색이 2개 이상이면 색별 고리 호(arc)를 함께 둠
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
  } else planets.forEach((p, i) => {
    const angle = i * 0.9;
    const r = 2 + i * 1.3;
    const mesh = makePlanet(p, Math.cos(angle) * r, Math.sin(i * 0.5) * 1.2, Math.sin(angle) * r);
    group.add(mesh);
    planetMeshes.push(mesh);
  });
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

// 연결 규칙: 같은 날짜(written_on)에 쓴 생각끼리 선으로 잇는다 (추천 기준)
function graphEdges(thoughts) {
  const edges = [];
  for (let i = 0; i < thoughts.length; i++)
    for (let j = i + 1; j < thoughts.length; j++)
      if (thoughts[i].written_on === thoughts[j].written_on) edges.push([i, j]);
  return edges;
}

// 상세 창 안의 그물 그래프 (SVG). 노드 색은 생각 색 그대로, 색을 섞지 않음
function buildThoughtGraph(thoughts) {
  const W = 420, H = 420, cx = W / 2, cy = H / 2, R = 150;
  const n = thoughts.length;
  const pos = thoughts.map((_, i) => {
    const a = (i / Math.max(n, 1)) * Math.PI * 2 - Math.PI / 2;
    return [cx + Math.cos(a) * R, cy + Math.sin(a) * R];
  });
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('class', 'thought-graph');
  for (const [i, j] of graphEdges(thoughts)) {
    const l = document.createElementNS(NS, 'line');
    l.setAttribute('x1', pos[i][0]); l.setAttribute('y1', pos[i][1]);
    l.setAttribute('x2', pos[j][0]); l.setAttribute('y2', pos[j][1]);
    l.setAttribute('stroke', 'rgba(226,226,233,0.35)'); l.setAttribute('stroke-width', '1.5');
    svg.appendChild(l);
  }
  thoughts.forEach((t, i) => {
    const g = document.createElementNS(NS, 'g');
    g.setAttribute('class', 'tg-node');
    const c = document.createElementNS(NS, 'circle');
    c.setAttribute('cx', pos[i][0]); c.setAttribute('cy', pos[i][1]); c.setAttribute('r', 11);
    c.setAttribute('fill', t.color); c.setAttribute('stroke', '#05060f'); c.setAttribute('stroke-width', '2');
    const title = document.createElementNS(NS, 'title');
    title.textContent = `${t.written_on} · ${t.content.slice(0, 60)}`;
    g.appendChild(title); g.appendChild(c);
    const tx = document.createElementNS(NS, 'text');
    tx.setAttribute('x', pos[i][0]); tx.setAttribute('y', pos[i][1] + 26);
    tx.setAttribute('text-anchor', 'middle'); tx.setAttribute('fill', '#9aa3c7'); tx.setAttribute('font-size', '11');
    tx.textContent = t.written_on.slice(5);
    g.appendChild(tx);
    svg.appendChild(g);
  });
  return svg;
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
  for (const t of p.thoughts) {
    const d = document.createElement('div');
    d.className = 'thought';
    d.innerHTML = `<div class="meta">${badge(t.color)} ${t.written_on}</div><div class="b"></div>`;
    d.querySelector('.b').textContent = t.content;
    body.appendChild(d);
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
