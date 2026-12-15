// 데이터 계층 (Supabase) + 행성 규칙 (일/월/년)
// 모든 함수는 async 입니다. 테이블/RLS 는 supabase/schema.sql 기준.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const sb = createClient(window.TP_CONFIG.SUPABASE_URL, window.TP_CONFIG.SUPABASE_KEY);

const today = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10); // Asia/Seoul

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

// ---- 인증 ----
async function signUp(email, password, nickname) {
  let user;
  const { data, error } = await sb.auth.signUp({ email, password });
  if (error) {
    // 이미 auth 계정이 있으면 가입 대신 로그인으로 이어서 프로필만 맞춤
    if (!/already|registered|exists/i.test(error.message)) throw new Error(error.message);
    user = await signIn(email, password);
  } else {
    if (!data.session) throw new Error('이메일 인증이 켜져 있습니다. Supabase Auth 설정에서 Confirm email 을 끄거나 메일 인증을 완료해 주세요.');
    user = data.user;
  }
  // 프로필은 id 기준 upsert: 이미 행이 있으면 무시(기존 닉네임 유지), 없으면 생성
  const { error: pe } = await sb.from('users').upsert({ id: user.id, nickname }, { onConflict: 'id', ignoreDuplicates: true });
  if (pe) throw new Error(pe.message);
  return user;
}
async function signIn(email, password) {
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw new Error('이메일 또는 비밀번호가 올바르지 않습니다.');
  return data.user;
}
async function signOut() { await sb.auth.signOut(); }
async function currentUser() {
  const { data } = await sb.auth.getSession();
  const u = data.session?.user;
  if (!u) return null;
  const { data: prof } = await sb.from('users').select('nickname').eq('id', u.id).maybeSingle();
  return { id: u.id, email: u.email, nickname: prof?.nickname || u.email.split('@')[0] };
}

// mode: 'purge' 데이터 완전 삭제 | 'retain' 글 보관(닉네임 익명화, 탈퇴 기록)
// 주의: auth 계정 자체 삭제는 서버(Edge Function, service role)가 필요해 여기서는 로그아웃까지 처리합니다.
async function deleteAccount(mode) {
  const u = await currentUser();
  if (!u) throw new Error('로그인이 필요합니다.');
  if (mode === 'purge') {
    const { error } = await sb.from('users').delete().eq('id', u.id); // thoughts/planets 는 CASCADE 로 삭제
    if (error) throw new Error(error.message);
  } else {
    await sb.from('users').update({ nickname: '탈퇴한 사용자' }).eq('id', u.id);
    await sb.from('account_deletions').insert({ user_hash: await sha256(u.id), mode });
  }
  await signOut();
  return mode;
}

// ---- 생각(게시글) ----
// 생각마다 작성자가 고른 색(thoughts.color)을 저장합니다. 색이 없는 기존 글은 저장 순서로 팔레트 색을 씁니다.
const PALETTE = ['#E8C684', '#8BB8E8', '#E07A5F', '#81B29A', '#B388EB', '#F2CC8F', '#5FA8D3', '#F28DB2', '#9BC53D', '#FF9F1C'];
function colorRank(rows) { // rows: [{id, created_at}] → Map(id -> 저장 순서 번호)
  const sorted = [...rows].sort((a, b) => a.created_at.localeCompare(b.created_at));
  return new Map(sorted.map((r, i) => [r.id, i]));
}
// 생각의 색: 작성자가 고른 color 를 쓰고, 없으면(기존 글) 기본 팔레트 색
function resolveColor(t, rank) { return t.color || PALETTE[(rank.get(t.id) ?? 0) % PALETTE.length]; }

// ---- 세계관 (행성 묶음) ----
// 현재 선택한 세계관은 브라우저에 저장. null 이면 '기본 세계관'
const WORLD_KEY = 'tp.currentWorld';
function getWorldId() { return localStorage.getItem(WORLD_KEY) || null; }
function setWorldId(id) { if (id) localStorage.setItem(WORLD_KEY, id); else localStorage.removeItem(WORLD_KEY); }
async function listWorlds() {
  const me = await currentUser();
  if (!me) return [];
  const { data, error } = await sb.from('worlds').select('id, name, created_at').eq('user_id', me.id).order('created_at');
  if (error) throw new Error(error.message);
  return data;
}
async function createWorld(name) {
  const n = (name || '').trim();
  if (!n) throw new Error('세계관 이름을 입력해 주세요.');
  const me = await currentUser();
  const { data, error } = await sb.from('worlds').insert({ user_id: me.id, name: n }).select().single();
  if (error) throw new Error(error.message);
  return data;
}
// 현재 세계관으로 맞는 조건 (기본 세계관 = world_id 가 null)
function inWorld(q, worldId) { return worldId ? q.eq('world_id', worldId) : q.is('world_id', null); }

async function listThoughts() {
  // 내 생각 목록: 내 글만, 현재 세계관만
  const me = await currentUser();
  if (!me) return [];
  const { data, error } = await inWorld(sb.from('thoughts').select('*').eq('user_id', me.id).is('deleted_at', null), getWorldId())
    .order('written_on', { ascending: false }).order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  const rank = colorRank(data);
  return data.map(t => ({ ...t, color: resolveColor(t, rank) }));
}
async function addThought(content, writtenOn, color, isPublic = false) {
  const text = (content || '').trim();
  if (!text) throw new Error('내용을 입력해 주세요.');
  if (text.length > 2000) throw new Error('2,000자 이하로 입력해 주세요.');
  if (!/^#[0-9A-Fa-f]{6}$/.test(color || '')) throw new Error('행성 색상을 선택해 주세요.');
  const u = await currentUser();
  const { data, error } = await sb.from('thoughts')
    .insert({ user_id: u.id, content: text, written_on: writtenOn, color, is_public: !!isPublic, world_id: getWorldId() }).select().single();
  if (error) throw new Error(error.message);
  await syncSafe([writtenOn]);
  return data;
}
async function updateThought(id, content) {
  const date = await writtenOnOf(id);
  const { error } = await sb.from('thoughts')
    .update({ content: content.trim(), updated_at: new Date().toISOString() }).eq('id', id);
  if (error) throw new Error(error.message);
  await syncSafe([date]);
}
async function deleteThought(id) {
  const date = await writtenOnOf(id);
  const { error } = await sb.from('thoughts').update({ deleted_at: new Date().toISOString() }).eq('id', id);
  if (error) throw new Error(error.message);
  await syncSafe([date]);
}

// ---- 행성 ----
const keyOf = (type, d) => (type === 'day' ? d : type === 'month' ? d.slice(0, 7) : d.slice(0, 4));
// 행성은 현재 세계관의 생각에서 바로 계산합니다.
function makePlanet(type, key, thoughts, id) {
  const sorted = [...thoughts].sort((a, b) => b.written_on.localeCompare(a.written_on) || b.created_at.localeCompare(a.created_at));
  const byTime = [...thoughts].sort((a, b) => a.created_at.localeCompare(b.created_at));
  return {
    id: id || `${type}:${key}`, type, key,
    thoughts: sorted, count: sorted.length, size: planetSize(sorted.length),
    colors: byTime.map(t => t.color), // 혼합 없이 생각 색을 그대로 (작성 순서)
    colorCounts: countColors(sorted),
  };
}
async function buildPlanets() {
  // 나의 행성들: 반드시 내 글/내 행성만 (공개 정책 때문에 남의 공개 글도 RLS 를 통과하므로 직접 거름)
  const me = await currentUser();
  if (!me) return [];
  const { data: ths, error } = await inWorld(sb.from('thoughts').select('*').eq('user_id', me.id).is('deleted_at', null), getWorldId());
  if (error) throw new Error(error.message);
  const rank = colorRank(ths);
  const all = ths.map(t => ({ ...t, color: resolveColor(t, rank) }));
  // 현재 세계관의 생각만으로 일/월/년 행성을 만듦 (월 행성 = 그 달 생각, 년 행성 = 그 해 생각)
  const planets = [];
  for (const type of ['day', 'month', 'year']) {
    const keys = [...new Set(all.map(t => keyOf(type, t.written_on)))];
    for (const key of keys) planets.push(makePlanet(type, key, all.filter(t => keyOf(type, t.written_on) === key)));
  }
  return planets;
}

// 생각 저장은 이미 끝났으므로 행성 동기화 자리는 비워 둡니다.
// 세계관별로 행성을 나누므로 planets 캐시 테이블은 읽지 않고, 행성은 생각에서 바로 계산합니다.
async function syncSafe() {}
async function writtenOnOf(id) {
  const { data, error } = await sb.from('thoughts').select('written_on').eq('id', id).single();
  if (error) throw new Error(error.message);
  return data.written_on;
}
// 글 공개 여부 변경 (작성자 본인만 가능 - RLS)
async function setThoughtPublic(id, isPublic) {
  const { error } = await sb.from('thoughts').update({ is_public: !!isPublic }).eq('id', id);
  if (error) throw new Error(error.message);
}

// 회원 목록: 가입한 모든 사람 (닉네임, 가입일, 공개 글 수). 내 계정은 isMe 로 표시
async function listMembers() {
  const me = await currentUser();
  const { data: us, error } = await sb.from('users').select('id, nickname, created_at').order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  const { data: pub, error: e2 } = await sb.from('thoughts').select('user_id').eq('is_public', true).is('deleted_at', null);
  if (e2) throw new Error(e2.message);
  const cnt = new Map();
  for (const r of pub) cnt.set(r.user_id, (cnt.get(r.user_id) || 0) + 1);
  return us.map(u => ({ id: u.id, nickname: u.nickname, joined: u.created_at, publicCount: cnt.get(u.id) || 0, isMe: !!me && me.id === u.id }));
}

// 남의 행성들: 다른 사람이 공개한 글만 사용자별·기간별로 묶어 행성으로 만듭니다 (작성자 닉네임 포함)
async function buildOthersPlanets() {
  const me = await currentUser();
  let q = sb.from('thoughts').select('*').eq('is_public', true).is('deleted_at', null);
  if (me) q = q.neq('user_id', me.id);
  const { data: ths, error } = await q;
  if (error) throw new Error(error.message);
  if (!ths.length) return [];
  const ids = [...new Set(ths.map(t => t.user_id))];
  const { data: us, error: e2 } = await sb.from('users').select('id, nickname').in('id', ids);
  if (e2) throw new Error(e2.message);
  const nick = new Map(us.map(u => [u.id, u.nickname]));
  const rank = colorRank(ths);
  const all = ths.map(t => ({ ...t, color: resolveColor(t, rank) }));
  const planets = [];
  for (const uid of ids) {
    const mine = all.filter(t => t.user_id === uid);
    for (const type of ['day', 'month', 'year']) {
      const keys = [...new Set(mine.map(t => keyOf(type, t.written_on)))];
      for (const key of keys) {
        const p = makePlanet(type, key, mine.filter(t => keyOf(type, t.written_on) === key), `${uid}:${type}:${key}`);
        p.owner = nick.get(uid) || '익명';
        p.ownerId = uid;
        planets.push(p);
      }
    }
  }
  return planets;
}

// 색상별 생각 수 (평균 아님, 색 그대로 세기). [{color, count}] 를 많은 순으로
function countColors(thoughts) {
  const m = new Map();
  for (const t of thoughts) m.set(t.color, (m.get(t.color) || 0) + 1);
  return [...m].map(([color, count]) => ({ color, count })).sort((a, b) => b.count - a.count);
}
// 행성 크기: 글 수에 대한 로그 스케일 (0.6 ~ 2.4)
function planetSize(count) {
  return Math.min(2.4, 0.6 + Math.log2(1 + count) * 0.45);
}

window.TP = {
  signUp, signIn, signOut, currentUser, deleteAccount,
  listThoughts, addThought, updateThought, deleteThought,
  buildPlanets, buildOthersPlanets, listMembers, setThoughtPublic, planetSize, today, PALETTE, countColors,
  listWorlds, createWorld, getWorldId, setWorldId,
};
