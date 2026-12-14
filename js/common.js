// 공통: 햄버거 드로어, 로그인/가입 모달, 탈퇴 선택 (Supabase 기반, async)
(function () {
  const $ = (s) => document.querySelector(s);

  async function renderDrawer() {
    const u = await TP.currentUser();
    $('#who') && ($('#who').textContent = u ? `${u.nickname} (${u.email})` : '로그인하지 않음');
    $('#menu-logged-in') && $('#menu-logged-in').classList.toggle('hidden', !u);
    $('#menu-logged-out') && $('#menu-logged-out').classList.toggle('hidden', !!u);
  }
  function toggleDrawer(open) {
    $('#drawer').classList.toggle('open', open);
    $('#overlay').classList.toggle('hidden', !open);
    renderDrawer();
  }
  function openAuth(mode) {
    $('#auth-modal').classList.remove('hidden');
    setAuthMode(mode);
  }
  let authMode = 'login';
  function setAuthMode(mode) {
    authMode = mode;
    $('#auth-title').textContent = mode === 'login' ? '로그인' : '회원가입';
    $('#nick-field').classList.toggle('hidden', mode === 'login');
    $('#auth-submit').textContent = mode === 'login' ? '로그인' : '가입하기';
    $('#auth-switch').textContent = mode === 'login' ? '계정이 없으신가요? 회원가입' : '이미 계정이 있나요? 로그인';
    $('#auth-error').textContent = '';
  }
  async function submitAuth() {
    const email = $('#auth-email').value.trim();
    const pw = $('#auth-pw').value;
    try {
      if (!email || pw.length < 6) throw new Error('이메일과 6자 이상 비밀번호를 입력해 주세요.');
      if (authMode === 'login') await TP.signIn(email, pw);
      else await TP.signUp(email, pw, $('#auth-nick').value.trim() || email.split('@')[0]);
      // 세션이 실제로 저장됐는지 확인한 뒤 개인 페이지(app.html)로 이동
      const me = await TP.currentUser();
      if (!me) throw new Error('로그인 세션을 저장하지 못했습니다. 다시 시도해 주세요.');
      // 자동 이동이 막혀도 바로 들어갈 수 있도록 링크를 함께 보여 줌
      $('#auth-error').innerHTML = '로그인되었습니다. <a href="app.html" style="color:#E8C684">개인 페이지로 이동</a>';
      location.replace('app.html');
    } catch (e) { $('#auth-error').textContent = e.message; }
  }
  async function withdraw() {
    const mode = document.querySelector('input[name="wd"]:checked').value;
    const msg = mode === 'purge'
      ? '모든 생각과 행성 데이터가 완전히 삭제됩니다. 탈퇴할까요?'
      : '개인정보는 삭제되고 글은 익명으로 보관됩니다. 탈퇴할까요?';
    if (!confirm(msg)) return;
    try {
      await TP.deleteAccount(mode);
      location.href = 'index.html';
    } catch (e) { alert(e.message); }
  }

  document.addEventListener('DOMContentLoaded', () => {
    $('#hamburger') && $('#hamburger').addEventListener('click', () => toggleDrawer(true));
    $('#overlay') && $('#overlay').addEventListener('click', () => toggleDrawer(false));
    $('#btn-login') && $('#btn-login').addEventListener('click', () => openAuth('login'));
    $('#btn-signup') && $('#btn-signup').addEventListener('click', () => openAuth('signup'));
    $('#auth-submit') && $('#auth-submit').addEventListener('click', submitAuth);
    $('#auth-switch') && $('#auth-switch').addEventListener('click', () => setAuthMode(authMode === 'login' ? 'signup' : 'login'));
    $('#auth-close') && $('#auth-close').addEventListener('click', () => $('#auth-modal').classList.add('hidden'));
    $('#btn-logout') && $('#btn-logout').addEventListener('click', async () => { await TP.signOut(); location.href = 'index.html'; });
    $('#btn-withdraw') && $('#btn-withdraw').addEventListener('click', () => $('#withdraw-box').classList.toggle('hidden'));
    $('#btn-withdraw-confirm') && $('#btn-withdraw-confirm').addEventListener('click', withdraw);
    renderDrawer();
  });
})();
