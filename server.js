'use strict';

// ===== 서버 (Supabase) 연결 =====
// 공개용 키라서 게임 파일에 넣어도 괜찮다. 진짜 비밀 키(secret)는 절대 여기 넣지 않는다.
const SUPA_URL = 'https://zycnheerlcsngdtpnkhj.supabase.co';
const SUPA_KEY = 'sb_publishable_0V5WhlkuNWYr76Wy5Co_TQ_tXemKUr9';
const sb = window.supabase ? window.supabase.createClient(SUPA_URL, SUPA_KEY) : null;

// 지금 접속한 사람: { id, nickname } (없으면 null). nickname = 게임 아이디 (계정 이름).
// 구글로 처음 들어와 아직 아이디를 안 정했으면 { id, nickname: null }
let ME = null;
const ID_RULE = /^[0-9A-Za-z가-힣_]{2,8}$/;

// 로그인 상태를 읽는다. 구글 로그인에서 돌아오면 주소에 붙은 정보로 Supabase가 알아서 로그인해 둔다
async function serverInit() {
  if (!sb) return false;
  const { data } = await sb.auth.getSession();
  const u = data.session && data.session.user;
  ME = null;
  if (!u) return true;
  // 시즌 3부터 구글 로그인만: 예전 익명 계정과 아이디·비밀번호(가짜 메일) 계정은 로그아웃시킨다
  if (u.is_anonymous || String(u.email || '').endsWith('@sam.game')) { await sb.auth.signOut(); return true; }
  const { data: prof, error } = await sb.from('profiles').select('nickname').eq('id', u.id).maybeSingle();
  if (error) throw error;
  ME = { id: u.id, nickname: prof ? prof.nickname : null };
  if (ME.nickname) pingSeen(); // 마지막 접속 (2026-11-08): 첫 화면에만 머물러도 접속으로 센다
  return true;
}
// 기기 표식 (2026-11-19 기획자, 다계정 확인용): 이 브라우저에 한 번 만든 무작위 번호. 저장이 막힌 브라우저면 빈 값
function deviceId() {
  try {
    let d = localStorage.getItem('ddang_dev');
    if (!d) { d = (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)); localStorage.setItem('ddang_dev', d); }
    return d;
  } catch (e) { return ''; }
}
// 마지막 접속 신호: 들어왔을 때 한 번, 화면을 켜 두면 10분마다 (서버도 같은 계정은 10분에 한 번만 적는다)
let seenTimer = null;
function pingSeen() {
  const go = () => { if (ME && ME.nickname) api('seen', { dev: deviceId() }).catch(() => {}); };
  go();
  if (!seenTimer) seenTimer = setInterval(go, 10 * 60 * 1000);
}

// 구글 로그인 (2026-10-26): 구글이 주는 로그인 단추·팝업을 이 페이지에서 바로 쓴다 (Google Identity Services).
// Supabase 주소로 다녀오지 않아서, 구글 창에 서버 주소 대신 게임 주소가 보인다. 클라이언트 ID는 공개돼도 되는 값
const GOOGLE_CLIENT_ID = '634851733129-m5cvp1dlv758c7uksngpa95u0cgi311m.apps.googleusercontent.com';
let googleNonce = null; // 이번 로그인 시도의 일회용 값 (구글에는 해시를, Supabase에는 원래 값을 준다)
async function googleNonceHash() {
  googleNonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(24))));
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(googleNonce));
  return Array.from(new Uint8Array(h), b => b.toString(16).padStart(2, '0')).join('');
}
// 구글이 돌려준 신분증(credential)으로 Supabase에 로그인한다
async function signInWithGoogleCredential(credential) {
  const { error } = await sb.auth.signInWithIdToken({ provider: 'google', token: credential, nonce: googleNonce });
  if (error) throw new Error(error.message);
  await serverInit();
}

// 처음 들어온 사람: 게임 아이디를 정한다 (만 14세 이상·처리방침·약관 동의를 함께 보낸다)
async function registerNickname(nickname) {
  const d = await api('register', { nickname, agree: true });
  if (d.error) throw new Error(d.error);
  await serverInit();
}

// 게임 서버(Edge Function "game")에 요청한다. 돌려받는 것: { error, view, serverNow, admin }
// error는 게임 규칙상 안 되는 이유(예: "이미 장수가 있어요"). 연결이 안 되면 예외를 던진다
// 4초 넘게 답이 없으면 같은 요청을 한 번 더 보내고 먼저 온 답을 쓴다 (2026-12-25 기획자 승인): 서버 함수가 가끔 멈추는데, 멈춘 요청은 끝내 답이 없고 새 요청은 된다.
// 화면을 불러오는 요청만: 명령은 두 번 처리될 수 있어서 다시 보내지 않는다
const RESEND_MS = 4000;
const RESEND_OK = /^(state|status|tourView|boardList|medalRank|hallMore)$/;
function api(action, payload = {}) {
  if (!RESEND_OK.test(action)) return apiCall(action, payload);
  return new Promise((ok, fail) => {
    let left = 1; // 아직 답을 기다리는 요청 수. 모두 실패했을 때만 실패로 친다
    const send = () => apiCall(action, payload).then(d => { clearTimeout(timer); ok(d); }, e => { clearTimeout(timer); if (--left === 0) fail(e); });
    const timer = setTimeout(() => { left++; send(); }, RESEND_MS);
    send();
  });
}
async function apiCall(action, payload) {
  // 요청이 몰려 서버가 저장하지 못했으면(503) 1~2초 쉬었다가 한 번 더 조용히 보낸다 (2026-10-28).
  // 503이면 서버에 아무것도 저장되지 않았으므로 다시 보내도 두 번 처리되지 않는다
  for (let attempt = 0; ; attempt++) {
    // region: 서버 함수를 DB가 있는 시드니에서 돌린다 (가까운 곳에서 돌면 DB를 오갈 때마다 한국↔호주를 오가 느렸다, 2026-10-27)
    const { data, error } = await sb.functions.invoke('game', { body: { action, mapAt: typeof MAP_AT === 'number' ? MAP_AT : 0, ...payload }, region: 'ap-southeast-2' }); // mapAt: 내가 가진 지도 (다르면 서버가 지도를 같이 보낸다, 2026-11-06)
    if (!error) return data;
    const status = error.context && error.context.status;
    if (status === 503 && attempt === 0) { await new Promise(ok => setTimeout(ok, 1000 + Math.random() * 1000)); continue; }
    // 서버가 12초 넘게 걸려 끊었으면(504, 2026-11-15) 읽기 요청만 바로 한 번 더 (명령은 두 번 처리될 수 있어서 다시 보내지 않는다)
    if (status === 504 && attempt === 0 && /^(state|duelView|status|seen|boardList|miniList|medalRank|hallMore)$/.test(action)) continue;
    // 로그인이 풀렸으면(401: 컴퓨터가 잠들었다 깨는 등으로 토큰이 만료) 한 번 새로 받아서 다시 보낸다 (2026-11-07)
    if (status === 401 && attempt === 0) { try { await sb.auth.refreshSession(); } catch (e) { /* 아래에서 처리 */ } continue; }
    let msg = error.message;
    try { msg = (await error.context.json()).error || msg; } catch (e) { /* 그대로 */ }
    const err = new Error(msg);
    if (status === 401) err.needLogin = true; // 다시 받아도 안 되면 로그아웃시킨다 (game.js call)
    throw err;
  }
}

async function serverSignOut() {
  if (sb) await sb.auth.signOut();
  ME = null;
}
