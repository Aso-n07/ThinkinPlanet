// 데이터 계층 + 행성 규칙 (일/월/년)
// 지금은 localStorage 로 동작하고, Supabase 연결 시 같은 함수 인터페이스를 유지합니다.
(function (global) {
  const KEY_USERS = 'tp_users';
  const KEY_SESSION = 'tp_session';
  const KEY_THOUGHTS = 'tp_thoughts';

  const read = (k, d) => JSON.parse(localStorage.getItem(k) || JSON.stringify(d));
  const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

  // ---- 인증 ----
  function signUp(email, password, nickname) {
    const users = read(KEY_USERS, []);
    if (users.some(u => u.email === email)) throw new Error('이미 가입된 이메일입니다.');
    const user = { id: uid(), email, password, nickname, created_at: new Date().toISOString() };
    users.push(user);
    write(KEY_USERS, users);
    write(KEY_SESSION, user.id);
    return user;
  }
  function signIn(email, password) {
    const user = read(KEY_USERS, []).find(u => u.email === email && u.password === password);
    if (!user) throw new Error('이메일 또는 비밀번호가 올바르지 않습니다.');
    write(KEY_SESSION, user.id);
    return user;
  }
  function signOut() { localStorage.removeItem(KEY_SESSION); }
  function currentUser() {
    const id = read(KEY_SESSION, null);
    return id ? read(KEY_USERS, []).find(u => u.id === id) || null : null;
  }
  // mode: 'purge' 완전 삭제 | 'retain' 보관(개인정보 제거, 글은 익명 보관)
  function deleteAccount(mode) {
    const user = currentUser();
    if (!user) throw new Error('로그인이 필요합니다.');
    let users = read(KEY_USERS, []).filter(u => u.id !== user.id);
    let thoughts = read(KEY_THOUGHTS, []);
    if (mode === 'purge') {
      thoughts = thoughts.filter(t => t.user_id !== user.id);
    } else {
      thoughts = thoughts.map(t => t.user_id === user.id ? { ...t, user_id: 'anonymous' } : t);
    }
    write(KEY_USERS, users);
    write(KEY_THOUGHTS, thoughts);
    signOut();
    return mode;
  }

  // ---- 생각(게시글) ----
  function listThoughts(userId) {
    return read(KEY_THOUGHTS, []).filter(t => t.user_id === userId && !t.deleted_at)
      .sort((a, b) => b.written_on.localeCompare(a.written_on) || b.created_at.localeCompare(a.created_at));
  }
  function addThought(userId, content, writtenOn) {
    const text = (content || '').trim();
    if (!text) throw new Error('내용을 입력해 주세요.');
    if (text.length > 2000) throw new Error('2,000자 이하로 입력해 주세요.');
    const thoughts = read(KEY_THOUGHTS, []);
    const t = { id: uid(), user_id: userId, content: text, written_on: writtenOn,
      created_at: new Date().toISOString(), updated_at: new Date().toISOString(), deleted_at: null };
    thoughts.push(t);
    write(KEY_THOUGHTS, thoughts);
    return t;
  }
  function updateThought(id, content) {
    const thoughts = read(KEY_THOUGHTS, []);
    const t = thoughts.find(x => x.id === id);
    if (!t) throw new Error('글을 찾을 수 없습니다.');
    t.content = content.trim();
    t.updated_at = new Date().toISOString();
    write(KEY_THOUGHTS, thoughts);
    return t;
  }
  function deleteThought(id) {
    const thoughts = read(KEY_THOUGHTS, []);
    const t = thoughts.find(x => x.id === id);
    if (t) t.deleted_at = new Date().toISOString();
    write(KEY_THOUGHTS, thoughts);
  }

  // ---- 행성 (기간별 집계) ----
  // period_key: 일 '2026-12-13', 월 '2026-12', 년 '2026'
  function periodKeys(writtenOn) {
    return [
      { type: 'year', key: writtenOn.slice(0, 4) },
      { type: 'month', key: writtenOn.slice(0, 7) },
      { type: 'day', key: writtenOn },
    ];
  }
  // 행성 크기: 글 수에 대한 로그 스케일 (0.6 ~ 2.4)
  function planetSize(count) {
    return Math.min(2.4, 0.6 + Math.log2(1 + count) * 0.45);
  }
  function buildPlanets(userId) {
    const map = new Map();
    for (const t of listThoughts(userId)) {
      for (const p of periodKeys(t.written_on)) {
        const id = p.type + ':' + p.key;
        if (!map.has(id)) map.set(id, { id, type: p.type, key: p.key, thoughts: [], chars: 0 });
        const planet = map.get(id);
        planet.thoughts.push(t);
        planet.chars += t.content.length;
      }
    }
    return [...map.values()].map(p => ({ ...p, count: p.thoughts.length, size: planetSize(p.thoughts.length) }));
  }
  const today = () => {
    const d = new Date(Date.now() + 9 * 3600 * 1000); // Asia/Seoul
    return d.toISOString().slice(0, 10);
  };

  global.TP = {
    signUp, signIn, signOut, currentUser, deleteAccount,
    listThoughts, addThought, updateThought, deleteThought,
    buildPlanets, planetSize, periodKeys, today,
  };
})(window);
