// 랜딩: 스크롤에 따라 궤도가 시계 방향으로 회전
// - 스크롤 1화면(innerHeight) = 궤도 1/4 회전(90°). 아래로 스크롤하면 시계 방향으로 넘어감
// - 회전은 중앙의 .orbit 레이어에만 적용, 각 카드는 역회전해 항상 똑바로 서 있음 (CSS calc)
// - 화살표 버튼·방향키·휠 한 칸 넘김·스와이프는 사용하지 않음 (스크롤만)
(function () {
  const orbit = document.querySelector('.orbit');
  const slides = [...document.querySelectorAll('.slide')];
  const dotsWrap = document.getElementById('dots');
  const N = slides.length;
  const STEP = 360 / N; // 카드 간격 90°

  // 카드 배치: 시계 방향 회전에서 카드 i+1 은 카드 i 의 왼쪽(270°)에서 올라온다.
  // 따라서 카드 i 의 base = (N - i) * 90° → 스크롤이 내려갈수록 1 → 2 → 3 → 4 순서로 시간이 흐르듯 넘어감
  slides.forEach((s, i) => s.style.setProperty('--base', `${((N - i) % N) * STEP}deg`));

  // 점(dot) 표시: 클릭하면 해당 카드까지 스크롤
  const dots = slides.map((_, i) => {
    const b = document.createElement('button');
    b.className = 'dot';
    b.setAttribute('aria-label', `${i + 1}번째 카드`);
    b.addEventListener('click', () => goTo(i));
    dotsWrap.appendChild(b);
    return b;
  });

  const panelLabel = document.getElementById('panel-label');
  const panelTitle = document.getElementById('panel-title');
  const panelDesc = document.getElementById('panel-desc');
  const clock = document.getElementById('clock-readout');
  const pills = [...document.querySelectorAll('.sector-nav button')];

  // 현재 스크롤 위치에 따른 궤도 누적 각도(deg, 시계 방향 양수)
  function currentAngle() {
    return (window.scrollY / window.innerHeight) * STEP;
  }

  // 현재 정면(위쪽)에 있는 카드 인덱스
  function frontIndex() {
    const k = Math.round(currentAngle() / STEP);
    return ((k % N) + N) % N;
  }

  function render() {
    const angle = currentAngle();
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

  // 목표 카드가 정면에 오도록 스크롤 (시계 방향 최단 경로)
  function goTo(i) {
    window.scrollTo({ top: i * window.innerHeight, behavior: 'smooth' }); // 카드 i 는 스크롤 i 화면에서 정면
  }

  pills.forEach((p, i) => p.addEventListener('click', () => goTo(i)));
  slides.forEach((s, i) => s.addEventListener('click', () => { if (i !== frontIndex()) goTo(i); }));

  window.addEventListener('scroll', render, { passive: true });
  window.addEventListener('resize', render);
  render();
})();
