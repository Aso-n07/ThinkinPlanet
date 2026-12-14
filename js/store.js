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
  const { data, error } = await sb.auth.signUp({ email, password });
  if (error) throw new Error(error.message);
  if (!data.session) throw new Error('이메일 인증이 켜져 있습니다. Supabase Auth 설정에서 Confirm email 을 끄거나 메일 인증을 완료해 주세요.');
  const user = data.user;
  const { error: pe } = await sb.from('users').insert({ id: user.id, nickname });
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
// 생각마다 색을 하나씩 준다. 색은 DB에 저장하지 않고, 저장 순서(created_at)로 팔레트에서 고른다.
// 서로 다른 색이 연속으로 배정되므로 같은 행성 안에서도 색이 섞이지 않고 구분된다.
const PALETTE = ['#E8C684', '#8BB8E8', '#E07A5F', '#81B29A', '#B388EB', '#F2CC8F', '#5FA8D3', '#F28DB2', '#9BC53D', '#FF9F1C'];
function colorRank(rows) { // rows: [{id, created_at}] → Map(id -> 저장 순서 번호)
  const sorted = [...rows].sort((a, b) => a.created_at.localeCompare(b.created_at));
  return new Map(sorted.map((r, i) => [r.id, i]));
}
function colorOf(rank, id) { return PALETTE[(rank.get(id) ?? 0) % PALETTE.length]; }

async function listThoughts() {
  const { data, error } = await sb.from('thoughts').select('*').is('deleted_at', null)
    .order('written_on', { ascending: false }).order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  const rank = colorRank(data);
  return data.map(t => ({ ...t, color: colorOf(rank, t.id) }));
}
async function addThought(content, writtenOn) {
  const text = (content || '').trim();
  if (!text) throw new Error('내용을 입력해 주세요.');
  if (text.length > 2000) throw new Error('2,000자 이하로 입력해 주세요.');
  const u = await currentUser();
  const { data, error } = await sb.from('thoughts')
    .insert({ user_id: u.id, content: text, written_on: writtenOn }).select().single();
  if (error) throw new Error(error.message);
  return data;
}
async function updateThought(id, content) {
  const { error } = await sb.from('thoughts')
    .update({ content: content.trim(), updated_at: new Date().toISOString() }).eq('id', id);
  if (error) throw new Error(error.message);
}
async function deleteThought(id) {
  const { error } = await sb.from('thoughts').update({ deleted_at: new Date().toISOString() }).eq('id', id);
  if (error) throw new Error(error.message);
}

// ---- 행성 ----
// DB 트리거가 생각 저장 시 planets / planet_thoughts 를 만들어 두므로, 여기서는 조회만 합니다.
async function buildPlanets() {
  const { data, error } = await sb.from('planets')
    .select('id, period_type, period_key, thought_count, planet_thoughts(thoughts(id, content, written_on, created_at, deleted_at))');
  if (error) throw new Error(error.message);
  const { data: all, error: e2 } = await sb.from('thoughts').select('id, created_at').is('deleted_at', null);
  if (e2) throw new Error(e2.message);
  const rank = colorRank(all);
  return data.map(p => {
    const thoughts = p.planet_thoughts.map(pt => pt.thoughts).filter(t => t && !t.deleted_at)
      .map(t => ({ ...t, color: colorOf(rank, t.id) }))
      .sort((a, b) => b.written_on.localeCompare(a.written_on));
    return {
      id: p.id, type: p.period_type, key: p.period_key,
      thoughts, count: thoughts.length, size: planetSize(thoughts.length),
    };
  }).filter(p => p.count > 0);
}
// 행성 크기: 글 수에 대한 로그 스케일 (0.6 ~ 2.4)
function planetSize(count) {
  return Math.min(2.4, 0.6 + Math.log2(1 + count) * 0.45);
}

window.TP = {
  signUp, signIn, signOut, currentUser, deleteAccount,
  listThoughts, addThought, updateThought, deleteThought,
  buildPlanets, planetSize, today,
};
