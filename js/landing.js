// 랜딩: 스크롤 / 버튼 / 드래그로 섹션이 시계 방향으로 회전
(function () {
  const slides = [...document.querySelectorAll('.slide')];
  const ring = document.querySelector('.ring');
  const N = slides.length;
  const step = 360 / N;
  const radius = 560;
  let index = 0;

  slides.forEach((s, i) => {
    s.style.transform = `rotateY(${i * step}deg) translateZ(${radius}px)`;
  });

  function go(i) {
    index = (i + N) % N;
    // 시계 방향 = 다음 섹션이 오른쪽에서 오도록 링을 -step 씩 회전
    ring.style.transform = `rotateY(${-index * step}deg)`;
    document.querySelectorAll('.dot').forEach((d, j) => d.classList.toggle('active', j === index));
  }
  const next = () => go(index + 1);
  const prev = () => go(index - 1);

  document.getElementById('next').addEventListener('click', next);
  document.getElementById('prev').addEventListener('click', prev);
  document.querySelectorAll('.dot').forEach((d, i) => d.addEventListener('click', () => go(i)));

  // 휠 스크롤 (세로 스크롤 1회 = 1칸, 연속 입력 방지)
  let locked = false;
  window.addEventListener('wheel', (e) => {
    if (locked) return;
    locked = true;
    e.deltaY > 0 ? next() : prev();
    setTimeout(() => (locked = false), 700);
  }, { passive: true });

  // 드래그 / 터치 스와이프
  let startX = null;
  const area = document.querySelector('.landing');
  area.addEventListener('pointerdown', (e) => { startX = e.clientX; });
  area.addEventListener('pointerup', (e) => {
    if (startX === null) return;
    const dx = e.clientX - startX;
    startX = null;
    if (Math.abs(dx) > 50) (dx < 0 ? next() : prev());
  });

  // 키보드
  window.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') next();
    if (e.key === 'ArrowLeft') prev();
  });

  go(0);
})();
