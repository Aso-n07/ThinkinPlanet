// 랜딩: 카드가 원형 궤도를 따라 시계 방향으로 회전
// - 회전은 중앙의 .orbit 레이어에만 적용 (카드 개별 회전 없음)
// - 각 카드는 궤도 회전과 반대로 같은 각도만큼 역회전해 항상 똑바로 서 있음 (CSS calc)
// - 누적 각도(angle)를 쓰므로 next 는 항상 시계 방향, prev 는 반시계로 되돌아감
(function () {
  const orbit = document.querySelector('.orbit');
  const slides = [...document.querySelectorAll('.slide')];
  const dotsWrap = document.getElementById('dots');
  const N = slides.length;
  const STEP = 360 / N;
  let angle = 0; // 궤도 누적 각도(deg), 양수 = 시계 방향

  // 각 카드의 궤도 위치(base) 지정: 0deg = 정면(위쪽)
  slides.forEach((s, i) => s.style.setProperty('--base', `${i * STEP}deg`));

  // 점(dot) 생성
  const dots = slides.map((_, i) => {
    const b = document.createElement('button');
    b.className = 'dot';
    b.setAttribute('aria-label', `${i + 1}번째 카드`);
    b.addEventListener('click', () => goTo(i));
    dotsWrap.appendChild(b);
    return b;
  });

  // 현재 정면(위쪽)에 있는 카드 인덱스
  function frontIndex() {
    const k = Math.round(angle / STEP);
    return ((-k % N) + N) % N;
  }

  // PC 정보 패널 / 시계 / 분면 알약 메뉴를 현재 정면 카드에 맞춰 갱신
  const panelLabel = document.getElementById('panel-label');
  const panelTitle = document.getElementById('panel-title');
  const panelDesc = document.getElementById('panel-desc');
  const clock = document.getElementById('clock-readout');
  const pills = [...document.querySelectorAll('.sector-nav button')];

  function render() {
    orbit.style.setProperty('--theta', `${angle}deg`);
    const f = frontIndex();
    slides.forEach((s, i) => s.classList.toggle('front', i === f));
    dots.forEach((d, i) => d.classList.toggle('active', i === f));
    pills.forEach((p, i) => p.classList.toggle('active', i === f));

    const card = slides[f].querySelector('.orbit-card');
    panelTitle.textContent = card.querySelector('h1').textContent;
    panelDesc.textContent = card.querySelector('p').textContent;
    panelLabel.textContent = `0${f + 1}/0${N} 분면 · ${pills[f].textContent.replace(/^0\d\s*/, '')}`;
    const deg = ((angle % 360) + 360) % 360;
    clock.textContent = `${f + 1}/${N} · ${String(Math.round(deg)).padStart(3, '0')}°`;
  }

  pills.forEach((p, i) => p.addEventListener('click', () => goTo(i)));

  // 시계 방향으로 n 칸 (음수면 반시계)
  function rotateBy(n) {
    angle += n * STEP;
    render();
  }
  const next = () => rotateBy(1);
  const prev = () => rotateBy(-1);

  // 목표 카드를 정면으로: 항상 시계 방향의 최단 경로 (0~N-1칸)
  function goTo(i) {
    const cur = frontIndex();
    const steps = ((i - cur) % N + N) % N;
    rotateBy(steps);
  }

  document.getElementById('next').addEventListener('click', next);
  document.getElementById('prev').addEventListener('click', prev);
  slides.forEach((s, i) => s.addEventListener('click', () => { if (i !== frontIndex()) goTo(i); }));

  // 휠: 한 번에 한 칸, 연속 입력 방지
  let locked = false;
  window.addEventListener('wheel', (e) => {
    if (locked) return;
    locked = true;
    e.deltaY > 0 ? next() : prev();
    setTimeout(() => (locked = false), 700);
  }, { passive: true });

  // 드래그 / 스와이프: 오른쪽으로 밀면 시계 방향
  let startX = null;
  const area = document.querySelector('.landing');
  area.addEventListener('pointerdown', (e) => { startX = e.clientX; });
  area.addEventListener('pointerup', (e) => {
    if (startX === null) return;
    const dx = e.clientX - startX;
    startX = null;
    if (Math.abs(dx) > 50) (dx > 0 ? next() : prev());
  });

  // 키보드: 오른쪽 = 시계 방향
  window.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') next();
    if (e.key === 'ArrowLeft') prev();
  });

  render();
})();
