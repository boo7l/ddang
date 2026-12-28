'use strict';
// 창 바깥(어두운 배경)을 누르면 닫기 (2026-11-28 기획자): 누르기 시작한 곳과 뗀 곳이 모두 바깥일 때만 닫는다.
// 입력칸에서 글자를 드래그하다 마우스가 창 밖으로 조금 나가도 꺼지지 않게
function outsideClose(el, close) {
  let downOut = false;
  el.addEventListener('pointerdown', e => { downOut = e.target === el; });
  el.addEventListener('click', e => { if (downOut && e.target === el) close(); downOut = false; });
}

// ===== 화면 =====
// 게임 계산은 engine.js, 규칙과 숫자는 rules.js, 지도 그리기는 map.js에 있다. 여기는 화면이다.
let MY_ID = null;     // 내 계정 id (서버 계정)
const RANK_PUBLIC = false; // 🏆 명성 순위 단추 (2026-11-24 기획자: 시즌 도중 순위는 일단 숨김, 관리자만). true로 바꾸면 모두에게 다시 보인다
const AI_PUBLIC = true; // 2026-12-19 기획자: 시즌 10 도움말 고친 뒤 다시 공개. 2026-12-16 기획자: 시즌 10 도움말 고치기 전까지 다시 관리자만. 2026-11-29 기획자: 전체 공개. // 🪶 제갈량에게 묻기 공개 (2026-11-19 기획자. 2026-11-27 기획자: 다시 숨김, 말할 때 true + 서버 index.ts AI.public도 true). 화면 맨 처음에 읽히도록 여기 둔다 (아래 메뉴 코드에서 씀)
const HELP_PUBLIC = true; // 2026-12-19 기획자: 다시 공개. 2026-12-16 기획자: 시즌 10 규칙으로 고치기 전까지 다시 관리자만. 2026-11-29 기획자: 전체 공개. // 📜 도움말 단추 공개 (2026-11-27 기획자: 다시 숨김, 말할 때 true로). false면 관리자만
const PREP_HIDE = false; // 2026-11-27 기획자: 준비 중에도 도움말·제갈량 공개 (true로 바꾸면 다시 관리자만)
let IS_ADMIN = false;
const TOUR_TAB = new URLSearchParams(location.search).has('tour');
const ADMIN_TAB = new URLSearchParams(location.search).has('admin'); // 관리 탭 (2026-11-19 기획자): index.html?admin 으로 열면 관리 페이지부터 // 대회 탭 (2026-11-19): index.html?tour 로 열면 대회만 보인다 // 개발자 도구를 쓸 수 있는 계정인지 (서버가 알려 준다)
const me = () => S.generals[MY_ID];
const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
// 가운데 점 붙이기·물결 내리기 (2026-11-03, 삼국지3글꼴): 이 글꼴은 '·' 자체가 넓어서 양옆 띄어쓰기를 화면에서 뺀다 ("통솔 87 · 무력" → "통솔 87·무력").
// 글자를 쓰는 곳(코드·서버 기록·채팅)은 그대로 두고, 화면에 붙는 글자만 바꾼다. 입력칸은 건드리지 않는다. 글꼴을 다른 것으로 바꾸면 TIGHT_DOTS를 false로
const TIGHT_DOTS = true;
(function tightDots() {
  if (!TIGHT_DOTS || typeof MutationObserver !== 'function') return;
  const SKIP = /^(SCRIPT|STYLE|TEXTAREA|INPUT|OPTION|TITLE|text)$/; // OPTION 안에는 span을 넣을 수 없다
  const ok = t => t.parentNode && !SKIP.test(t.parentNode.nodeName) && !t.parentNode.isContentEditable;
  const one = t => {
    if (!(t.data.includes('·') || t.data.includes('~')) || !ok(t)) return;
    let d = t.data.replace(/ +· +/g, '·').replace(/ +·$/, '·').replace(/^· +/, '·');
    if (d.startsWith('·') && document.body.contains(t)) { // 점이 덩어리 맨 앞이면 앞 글자 덩어리 끝의 띄어쓰기도 뺀다 (예: "명예의 전당 <span>· 지난 통일")
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); w.currentNode = t;
      const p = w.previousNode();
      if (p && / +$/.test(p.data) && ok(p)) p.data = p.data.replace(/ +$/, '');
    }
    if (d !== t.data) t.data = d;
    // 물결(~)은 이 글꼴에서 위에 붙어 보여서, 화면에서만 <span class="tl">로 감싸 조금 내린다 (2026-11-03)
    if (d.includes('~') && !(t.parentNode.classList && t.parentNode.classList.contains('tl'))) {
      const frag = document.createDocumentFragment();
      d.split('~').forEach((part, i) => {
        if (i) { const sp = document.createElement('span'); sp.className = 'tl'; sp.textContent = '~'; frag.appendChild(sp); }
        if (part) frag.appendChild(document.createTextNode(part));
      });
      t.parentNode.replaceChild(frag, t);
    }
  };
  const fix = n => {
    if (n.nodeType === 3) return one(n);
    if (n.nodeType !== 1 || SKIP.test(n.nodeName)) return;
    const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT), list = [];
    for (let t = w.nextNode(); t; t = w.nextNode()) list.push(t);
    list.forEach(one);
  };
  const start = () => {
    fix(document.body);
    new MutationObserver(list => { for (const m of list) { if (m.type === 'characterData') fix(m.target); else m.addedNodes.forEach(fix); } })
      .observe(document.body, { childList: true, subtree: true, characterData: true });
  };
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
const fmtLeft = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${pad(s % 60)}`; };

// ===== 서버와 주고받기 =====
// 세계는 서버에 있다. 무슨 일을 하든 서버에 요청하고, 서버가 돌려준 "내가 볼 수 있는 세계"로 화면을 다시 그린다.
let ORIGIN = null;  // 지도 파일에 적힌 처음 성 주인 (새 시즌이면 여기로 되돌린다)
let lastFetch = 0;  // 마지막으로 서버에서 받아 온 시각
let turnWait = 1000; // 턴이 넘어간 뒤 몇 ms 기다렸다 받아 올지: 1~6초 무작위 (2026-10-28 흩어 묻기: 모두가 같은 1초에 몰리지 않게)
let busy = false;   // 서버 요청 중

function applyView(d) {
  const oldSeason = S && S.season;
  S = d.view || null;
  if (S && oldSeason && S.season !== oldSeason) { location.reload(); return; } // 게임 화면에 있는 동안 새 시즌이 시작됐다 (자동 시즌 시작, 2026-11-02)
  if (S) S.timeOffset += d.serverNow - Date.now(); // 내 컴퓨터 시계를 서버 시계에 맞춘다
  if (S && S.letterWait) LETTER_UNTIL = Object.fromEntries(Object.entries(S.letterWait).map(([k, ms]) => [k, Date.now() + ms])); // 외교 서신: 세력마다 다시 보낼 수 있는 시각 (내 컴퓨터 시계 기준)
  IS_ADMIN = !!d.admin;
  $('#adminBtn').hidden = !IS_ADMIN;
  $('#keysBtn').hidden = !hotkeysOk(); // 단축키: 지금은 관리자만 (2026-11-22)
  $('#bgmTestBtn').hidden = !IS_ADMIN; // 임시 (2026-11-17): 천통 음악 미리듣기
  syncPrepBtns(); // 도움말·제갈량에게 묻기 (문 닫힘이면 관리자만)
  // 오른쪽 위 순위 단추에 내 순위를 함께 (세계를 받아 올 때마다 새로)
  const myRank = S && me() ? meritRanking().findIndex(g => g.name === me().name && g.faction === me().faction) + 1 : 0;
  $('#rankBtn').textContent = myRank ? `🏆 순위 (${myRank}위)` : '🏆 순위';
  bgmSync(); // 명성이 1,000·2,000을 넘으면 곡을 바꾼다
  ACCOUNTS = d.accounts || {};
  lastFetch = Date.now();
  turnWait = 1000 + Math.random() * 5000; // 다음 턴에 받아 올 때 기다릴 시간 (사람마다 다르게)
  // 시즌 지도 (2026-11-06): 서버의 지도가 내가 그린 것과 다르면 바꾼다 (0이면 기본 지도로 돌아간다)
  if (S && S.mapAt !== undefined && S.mapAt !== MAP_AT) {
    const m = S.mapAt ? S.map : MAP_DATA;
    if (m) swapMap(m, S.mapAt);
  }
  if (S) delete S.map; // 지도는 MAP에 들어갔다
  if (!ORIGIN) ORIGIN = MAP.cities.map(c => c.faction);
  MAP.cities.forEach((c, i) => { c.faction = ORIGIN[i]; });
  if (S) applyOwners();
  syncChatChannel();
  tourSync(); // 무술대회 단추·창 (2026-11-14)
}

// 서버에 요청하고 세계를 받아 온다. 성공하면 true (실패 이유는 알림 창으로)
async function call(action, payload = {}) {
  busy = true;
  try {
    const d = await api(action, payload);
    // 정지된 계정은 로그아웃. 시즌 준비 중이면 로그인한 채로 첫 화면으로: 게임은 못 들어가도 게시판은 쓴다 (관리자는 들어온다, 2026-10-31)
    if (d.banned) { await logout(); sayTitle(d.error); return null; }
    if (d.preparing) { IS_ADMIN = false; showTitle(preparing ? undefined : d.error); return null; } // 문이 닫혔으면 첫 화면 안내가 맡고, 통일 뒤 장수가 없는 사람에게는 이유를 보여 준다
    applyView(d);
    if (d.error) { alert(d.error); return false; }
    return true;
  } catch (e) {
    lastFetch = Date.now(); // 실패해도 1초마다 다시 묻지 않게 (예전엔 알림 창이 끝없이 떴다, 2026-11-07)
    if (e.needLogin) { await sessionLost(); return null; }
    alert('서버와 연결하지 못했어요: ' + (e.message || e));
    return false;
  } finally {
    busy = false;
  }
}
// 로그인이 풀렸으면 알림 창을 띄우지 않고 첫 화면으로 보낸다 (2026-11-07)
async function sessionLost() {
  await logout();
  sayTitle('로그인이 풀렸어요. 다시 로그인해 주세요.');
}

// ===== 천하통일 화면 =====
let celebrated = false; // 이번에 페이지를 연 뒤 축하 화면을 띄웠는지
// u를 주면 그 내용으로 보여 준다 (개발자 도구의 미리 보기: 진행 상태는 바꾸지 않는다)
function unifyDialog(u = S.unified) {
  const f = factionById(u.faction);
  // 명성 순위의 소속은 명예의 전당처럼 가장 오래 몸담은 세력으로 (2026-10-27)
  const rows = rankRows(meritRanking().map(r => ({ ...r, faction: homeFaction(S.generals[r.id]) })));
  openModal(`
    <h2>🏆 천하통일</h2>
    <p class="unifyHead"><span class="swatch" style="background:${f.color}"></span><b class="hi">${esc(f.name)}</b> 세력이 천하를 손에 넣었습니다!</p>
    <p class="dim">${dateText(0)} → ${dateText(u.turn)} (${u.turn}달)</p>
    <h3>명성 순위 <span class="dim small">· 상위 10명</span></h3>
    <table class="stats rank members"><tr><th>순위</th><th>장수</th><th>세력</th><th>명성</th></tr>${rows}</table>
    <p class="dim">이번 시즌은 여기서 끝났어요. 다음 시즌을 기다려 주세요.<br>(메뉴에서 음악을 틀면 전용 음악 재생)</p>
    <div class="modalBtns"><button id="unifyHide" class="btnLeft hideBtn">다시 보지 않기</button><button data-close class="main">닫기</button></div>`, () => {
    $('#unifyHide').onclick = () => { try { localStorage.setItem('unifyHide', String(S.season)); } catch (e) { /* 저장 못 해도 닫기는 된다 */ } closeModal(); };
  });
}
// 천하통일 창 [다시 보지 않기] (2026-11-11): 누른 시즌에는 들어와도 저절로 뜨지 않는다. [결과 보기]로는 언제든 본다. 새 시즌이면 다시 뜬다
const unifyHidden = () => { try { return localStorage.getItem('unifyHide') === String(S.season); } catch (e) { return false; } };

// ===== 관리 페이지 (2026-11-06: 🛠 관리 창 + 👁 관리자 보기 팝업을 한 페이지로. 예전 팝업 방식은 git 태그 backup-admin-popup-20261106) =====
// 왼쪽(휴대폰은 위) 메뉴: 운영 · 장수 · 채팅 · 가입자. 장수를 누르면 오른쪽(휴대폰은 아래) 칸에 정보·제재가 열린다
// 2026-11-18 재디자인: 묶음별 왼쪽 메뉴. 운영 탭은 현황 · 공지 · 시즌 세 화면으로 나눈다 (카드는 한 번에 그리고 data-sec로 골라 보인다)
const ADMIN_NAV = [
  ['게임', [['ops:status', '📊 현황'], ['ops:notice', '📢 공지'], ['tourney', '🏟 대회'], ['ops:season', '🗓 시즌'], ['ops:editor', '🧪 에디터']]], // 에디터 (2026-11-18): 세계에 내 장수 혼자일 때만
  ['회원', [['members', '🗂 가입자'], ['factions', '🚩 세력'], ['users', '👥 장수'], ['chat', '💬 채팅'], ['trash', '🗑 지운 글'], ['aiasks', '🪶 공명'], ['sanctions', '⚠ 제재']]], // 게시판 지운 글 (2026-11-18: 게시판에서 옮김). 2026-11-18 기획자: 묶음 이름 사람 → 회원, 순서 가입자·세력·장수·채팅·지운 글
]; // 무술대회·설전대회는 '대회' 한 화면 (2026-11-18: 대회는 한 번에 하나라 합침. 위에서 종류를 고른다)
// 지역 이벤트 예약 (2026-11-21 기획자): 고른 구역에 드는 성 이름 (세력 색 점과 함께)
const regionCityText = r => MAP.cities.filter(c => regionOf(c) === r).map(c => { const f = c.faction && factionById(c.faction); return `${f ? `<span class="swatch" style="background:${f.color}"></span>` : ''}${esc(c.name)}`; }).join(' · ');
// 지역 이벤트 효과 한 줄 (2026-11-21 기획자: 예약할 때 미리 보기). 숫자는 rules.js regionEvents에서
const regionEventText = key => {
  const e = RULES.regionEvents.find(x => x.key === key); if (!e) return '';
  const sg = v => (v > 0 ? '+' : '') + v, rng = v => (Array.isArray(v) ? (v[0] < 0 ? `-${-v[1]}~${-v[0]}` : `+${v[0]}~${v[1]}`) : `${sg(Math.round(v * 100))}%`); // [-60, -40] → -40~60 (기록과 같은 모양)
  const fx = [];
  if (e.food) fx.push(`이번 수확 ${sg(Math.round(e.food * 100))}%`);
  if (e.agri) fx.push(`농업 ${rng(e.agri)}`);
  if (e.comm) fx.push(`상업 ${rng(e.comm)}`);
  if (e.peace) fx.push(`치안 ${sg(e.peace)}`);
  if (e.wall && seasonNow() >= (e.wallFrom || 1)) fx.push(`방어 -${e.wall[0]}~${e.wall[1]}%`);
  if (e.troops) fx.push(`병력 ${sg(Math.round(e.troops * 100))}%`);
  if (e.gold) fx.push(`머무는 장수 금 +${fmt(e.gold)}`);
  return fx.join(' · ');
};
// 지역 이벤트를 화면에 늘어놓는 순서 (2026-12-06 기획자): 교역 호황을 세 번째로 (좋은 효과끼리). 실제 굴리는 순서(rules.js)는 그대로
const regionEventsShown = () => { const a = RULES.regionEvents.filter(e => e.key !== 'boom'), b = RULES.regionEvents.find(e => e.key === 'boom'); if (b) a.splice(2, 0, b); return a; };
let tourAdminKind = 'martial'; // 대회 화면에서 보고 있는 종류
let adminTab = 'ops', opsSec = 'status';
// 관리 페이지를 열 때 보던 화면을 숨기고, 돌아갈 때 다시 보인다 (상단 바·배경은 그대로)
const ADMIN_HIDES = ['title', 'hofPage', 'create', 'trait', 'join', 'game', 'mTabs', 'refreshBtn', 'miniLink'];
let adminPrev = null; // 열기 전에 보이던 것들 + 게임 화면 표시
function adminEnter() {
  if (adminPrev) return;
  adminPrev = { shown: ADMIN_HIDES.filter(id => $('#' + id) && !$('#' + id).hidden), inGame: document.body.classList.contains('inGame') };
  adminPrev.shown.forEach(id => { $('#' + id).hidden = true; });
  document.body.classList.remove('inGame'); // 휴대폰 게임 화면 고정을 풀어 페이지가 스크롤되게
  closeModal(); scrollTo(0, 0);
}
function adminShow(tab, html, onMount) {
  adminTab = tab;
  adminEnter();
  $('#adminPage').hidden = false;
  const cur = tab === 'ops' ? `ops:${opsSec}` : tab === 'debate' ? 'tourney' : tab;
  $('#adminNav').innerHTML = ADMIN_NAV.map(([g, items]) => `<div class="anGroup"><div class="anHead">${g}</div>${items.map(([k, t]) => `<button data-anav="${k}" class="${k === cur ? 'on' : ''}">${t}</button>`).join('')}</div>`).join('');
  $('#adminNav').querySelectorAll('[data-anav]').forEach(b => { b.onclick = () => openAdmin(b.dataset.anav); });
  $('#adminMain').innerHTML = html;
  if (onMount) onMount($('#adminMain'));
}
function openAdmin(tab = 'ops') { closeAdminSide(); if (tab.startsWith('ops')) { if (tab.includes(':')) opsSec = tab.split(':')[1]; adminToolsDialog(); } else if (tab === 'tourney') { const T = S && S.tourney; tourneyAdminDialog(T && (T.phase === 'entry' || T.phase === 'run') ? tourKind(T) : tourAdminKind); } else if (tab === 'debate') tourneyAdminDialog('debate'); else if (tab === 'trash') adminTrashDialog(); else if (tab === 'aiasks') adminAiAsksDialog(); else if (tab === 'sanctions') adminSanctionsDialog(); else adminDialog(tab); }
function adminSide(html, onMount) {
  const s = $('#adminSide');
  s.hidden = false; s.innerHTML = html; $('.adminLayout').classList.add('withSide');
  if (onMount) onMount(s);
  s.scrollTop = 0;
  if (innerWidth <= 700) s.scrollIntoView({ block: 'start' });
}
function closeAdminSide() { const s = $('#adminSide'); s.hidden = true; s.innerHTML = ''; $('.adminLayout').classList.remove('withSide'); }
function closeAdmin() {
  closeAdminSide(); $('#adminPage').hidden = true;
  if (adminPrev) { adminPrev.shown.forEach(id => { $('#' + id).hidden = false; }); document.body.classList.toggle('inGame', adminPrev.inGame); adminPrev = null; }
  if (!$('#game').hidden && S && me() && me().faction) { render(); renderLegend(); renderAll(); }
}
// 관리 표 정렬 (2026-11-06): 제목 칸을 누르면 그 열로 오름차순 → 다시 누르면 내림차순. 고른 열은 표를 다시 그려도 유지
// 칸에 data-sort가 있으면 그 숫자(시각 등), class="num"이면 글자 속 숫자, 아니면 글자(가나다)로 비교한다
const adminSort = {};
function sortableTable(table, key) {
  if (!table || !table.rows.length) return;
  const head = table.rows[0];
  const val = (tr, i) => {
    const td = tr.cells[i];
    if (!td) return '';
    if (td.dataset.sort !== undefined) return +td.dataset.sort || 0;
    if (td.classList.contains('num')) return +(td.textContent.replace(/[^\d.-]/g, '') || 0);
    return td.textContent.trim();
  };
  const apply = () => {
    const s = adminSort[key];
    [...head.cells].forEach((th, i) => { th.dataset.arrow = s && s.col === i ? (s.dir > 0 ? '▲' : '▼') : ''; });
    if (!s) return;
    const rows = [...table.rows].slice(1);
    rows.sort((a, b) => { const x = val(a, s.col), y = val(b, s.col); return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'ko')) * s.dir; });
    rows.forEach(r => r.parentNode.appendChild(r)); // 제목 줄은 맨 위에 그대로
  };
  [...head.cells].forEach((th, i) => {
    if (!th.textContent.trim()) return;
    th.classList.add('sortable'); th.title = '눌러서 정렬';
    th.onclick = () => { const s = adminSort[key]; adminSort[key] = { col: i, dir: s && s.col === i ? -s.dir : -1 }; apply(); }; // 처음 누르면 내림차순(큰 값·최근 먼저), 다시 누르면 오름차순 (2026-11-09)
  });
  apply();
}
// 가입자 탭 (2026-10-31): 가입한 계정 전체. 장수가 없는 계정도 보이고 정지할 수 있다. 검색은 다시 그리지 않고 줄만 숨긴다 (한글 입력)
async function membersDialog() {
  adminShow('members', '<p class="dim">불러오는 중…</p>');
  let d;
  try { d = await api('adminMembers'); } catch (e) { d = { error: e.message }; }
  if ($('#adminPage').hidden || adminTab !== 'members') return; // 불러오는 사이에 닫았거나 다른 탭으로 갔다
  const list = d.members || [];
  const banText = t => (t > Date.now() ? `⛔ ${t - Date.now() > 5 * 365 * 24 * HOUR ? '영구' : fmtTime(t).split(' ')[0] + '까지'}` : '');
  const rows = list.map(m => {
    const g = S && S.generals[m.id];
    const prev = m.prev || []; // 예전 아이디 (최근 것부터). 옛 아이디로 검색해도 찾아진다
    return `<tr data-name="${esc([m.name, ...prev.map(h => h.name)].join(' ').toLowerCase())}"><td>${esc(m.name)}</td><td>${prev.length ? prev.map(h => `${esc(h.name)} <span class="dim small">(${fmtTime(h.t).split(' ')[0]}까지)</span>`).join('<br>') : '<span class="dim">-</span>'}</td><td data-sort="${m.at || 0}">${m.at ? fmtTime(m.at) : '-'}</td><td data-sort="${m.last || 0}">${m.last ? fmtTime(m.last) : '-'}</td>
      <td>${g ? `<button class="link" data-pid="${esc(m.id)}" title="정보 · 제재">${esc(g.name)}</button>` : '<span class="dim">없음</span>'}</td>
      <td data-sort="${(g && (g.createdAt || g.firstJoin)) || 0}">${g && g.createdAt ? fmtTime(g.createdAt) : g && g.firstJoin ? `${fmtTime(g.firstJoin)} <span class="dim small" title="만든 시각 기록이 없어 처음 세력에 들어간 시각">(임관)</span>` : '<span class="dim">-</span>'}</td>
      <td class="num" data-sort="${m.seasons || 0}">${m.seasons || 0}회</td><td data-sort="${m.medals || 0}">${medalBadge(m.medals)}</td><td>${[m.admin ? '관리자' : banText(m.ban), m.memo ? `<span class="memoTag" title="관리자 메모">${esc(m.memo)}</span>` : ''].filter(Boolean).join(' ')}</td>
      <td class="nowrap"><button class="mini" data-mmemo="${esc(m.id)}" title="관리자 메모 (본인에게는 안 보여요)">메모</button>${m.admin ? '' : ` <button class="mini" data-mban="${esc(m.id)}">정지</button>`}</td></tr>`;
  }).join('');
  adminShow('members', `${d.error ? `<p>${esc(d.error)}</p>` : `<p><input type="text" id="memberFind" placeholder="아이디 검색" autocomplete="off"></p>
    <div class="adminScroll"><table class="stats rank"><tr><th>아이디</th><th>예전 아이디</th><th>가입 시각</th><th>마지막 접속</th><th>이번 시즌 장수</th><th>이번 시즌 참가</th><th title="세력에 들어간 시즌 수 (시즌 6부터, 진행 중인 시즌 포함)">참가 시즌</th><th>훈장</th><th>상태</th><th></th></tr>${rows}</table></div>`}`, box => {
    box.querySelectorAll('[data-pid]').forEach(b => { b.onclick = () => playerDialog(b.dataset.pid, 'members'); });
    box.querySelectorAll('[data-mban]').forEach(b => { b.onclick = () => memberBanDialog(list.find(m => m.id === b.dataset.mban)); });
    box.querySelectorAll('[data-mmemo]').forEach(b => { b.onclick = async () => { // 관리자 메모 (2026-11-10): 비우면 지운다
      const m = list.find(x => x.id === b.dataset.mmemo);
      const v = prompt(`${m.name} 관리자 메모 (50자까지, 비우면 지워요)`, m.memo || '');
      if (v === null) return;
      let d; try { d = await api('adminMemo', { id: m.id, memo: v }); } catch (e) { d = { error: e.message }; }
      if (d.error) alert(d.error); else membersDialog();
    }; });
    sortableTable(box.querySelector('.adminScroll table'), 'members');
    const find = box.querySelector('#memberFind');
    if (find) find.oninput = () => {
      const q = find.value.trim().toLowerCase();
      box.querySelectorAll('tr[data-name]').forEach(tr => { tr.hidden = !tr.dataset.name.includes(q); });
    };
  });
}
// 정지 사유 묻기 (2026-11-22): 취소하면 null, 비워 두면 '' (사유 없이 정지). 받은 사람의 기록 · 접속 화면 · 제재 기록에 남는다
function askBanReason(name, len) {
  const r = prompt(`${name}의 계정을 ${len} 정지할까요?\n정지되는 동안 아예 접속할 수 없어요.\n\n사유 (100자까지, 비워 둬도 돼요. 본인에게 보여요)`, '부계정 운영');
  return r === null ? null : r.trim().slice(0, 100);
}
function memberBanDialog(m) {
  const banned = m.ban > Date.now();
  adminSide(`<h3>🛠 ${esc(m.name)} <span class="dim small">· 계정 정지</span></h3>
    <p>정지되는 동안 아예 접속할 수 없어요.${banned ? ` 지금 정지 중이에요.` : ''}</p>
    <p><button data-days="1" class="danger">하루</button> <button data-days="7" class="danger">7일</button> <button data-days="3650" class="danger">영구</button>${banned ? ' <button data-days="0">풀기</button>' : ''}</p>
    <p class="sideBtns"><button id="mBack">✕ 닫기</button></p>`, box => {
    box.querySelector('#mBack').onclick = closeAdminSide;
    box.querySelectorAll('[data-days]').forEach(b => { b.onclick = async () => {
      const days = +b.dataset.days;
      const reason = days ? askBanReason(m.name, b.textContent) : '';
      if (reason === null) return;
      if (!days && !confirm('계정 정지를 풀까요?')) return;
      if (await call('adminBan', { id: m.id, days, reason })) { closeAdminSide(); membersDialog(); }
    }; });
  });
}

// ===== 관리자 보기 (개발자 도구) =====
// 모든 장수의 자세한 정보(아이디·금·예약)와 모든 세력의 채팅. 서버가 관리자에게만 보내 준다
let ACCOUNTS = {}; // 계정id → 아이디 (관리자만 받는다)
// 관리자 보기 · 유저 목록: 세력을 한 번도 바꾸지 않은 장수(가입 1번)만 보기 (2026-11-03, 개국공신 후보 확인용)
let adminLoyalOnly = false;
function adminDialog(tab = 'users', fid = null) {
  if (tab === 'members') { membersDialog(); return; }
  const gens = allGenerals().sort((a, b) => String(a.faction).localeCompare(String(b.faction)) || b.merit - a.merit);
  const fname = id => (id ? esc(factionById(id).name) : '<span class="dim">재야</span>');
  const swatch = id => (id ? `<span class="swatch" style="background:${factionById(id).color}"></span>` : '');
  const counts = {};
  gens.forEach(g => { counts[g.faction || ''] = (counts[g.faction || ''] || 0) + 1; });
  let body;
  if (tab === 'factions') {
    // 세력 탭 (2026-11-10): 이번 시즌 세력별 장수 수·성·병력 등. 병력은 장수 병력만 (다른 세력 성의 수비대는 관리자에게도 숨긴다, 2026-11-09)
    const fs = MAP.factions.map(f => {
      const gs = gens.filter(g => g.faction === f.id), cs = citiesOfFaction(f.id), n = gs.length || 1;
      const avg = k => gs.length ? Math.round(gs.reduce((a, g) => a + effStats(g)[k], 0) / n) : 0;
      return { f, gs, cs, troops: gs.reduce((a, g) => a + (g.troops || 0), 0), gold: gs.reduce((a, g) => a + (g.gold || 0), 0), merit: gs.reduce((a, g) => a + (g.merit || 0), 0), lea: avg('lea'), war: avg('war'), int: avg('int') };
    }).filter(x => x.gs.length || x.cs.length).sort((a, b) => b.cs.length - a.cs.length || b.gs.length - a.gs.length);
    const free = gens.filter(g => !g.faction).length, total = MAP.cities.length, empty = MAP.cities.filter(c => !c.faction).length;
    const gradeText = cs => [3, 2, 1].map(k => [k, cs.filter(c => c.grade === k).length]).filter(([, n]) => n).map(([k, n]) => `${GRADE_NAME[k]} ${n}`).join(' · ');
    const rows = fs.map(x => `<tr><td>${swatch(x.f.id)}<button class="link" data-uf="${x.f.id}" title="이 세력 장수 보기">${esc(x.f.name)}</button>${x.cs.length ? '' : ' <span class="dim small">(멸망)</span>'}</td>
      <td class="num">${x.gs.length}명</td><td class="num">${x.cs.length}</td><td class="small">${gradeText(x.cs) || '-'}</td>
      <td class="num">${fmt(x.troops)}</td><td class="num">${fmt(x.gold)}</td><td class="num">${fmt(x.merit)}</td>
      <td class="num">${x.lea}</td><td class="num">${x.war}</td><td class="num">${x.int}</td></tr>`).join('');
    body = `<p class="dim">세력 ${fs.filter(x => x.cs.length).length}개 · 성 ${total}개 중 빈 땅 ${empty}개 · 장수 ${gens.length}명 (재야 ${free}명)</p>
      <div class="adminScroll"><table class="stats rank"><tr><th>세력</th><th>장수</th><th>성</th><th>성 규모</th><th title="장수 병력 합 (수비대 제외)">총 병력</th><th>총 금</th><th>총 명성</th><th>평균 통솔</th><th>평균 무력</th><th>평균 지력</th></tr>${rows}</table></div>
      <p class="dim small">총 병력은 장수 병력만 더했어요 (다른 세력 성의 수비대는 숨겨져 있어서 빠져요). 세력 이름을 누르면 그 세력 장수 목록으로 가요.</p>`;
  } else if (tab === 'users') {
    // 세력을 눌러 그 세력 장수만 본다 (재야는 '-'). 처음엔 장수가 가장 많은 세력
    const keys = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
    const pick = (fid === '*' || fid === null) && gens.length ? '*' : fid !== null && counts[fid === '-' ? '' : fid] ? (fid === '-' ? '' : fid) : (keys[0] || ''); // '*' = 전체 (2026-11-08). 처음 열면 전체부터 (2026-11-18 기획자)
    const summary = (gens.length ? `<button class="pick${pick === '*' ? ' on' : ''}" data-uf="*">전체 <span class="dim">${gens.length}</span></button>` : '') + keys.map(f => `<button class="pick${f === pick ? ' on' : ''}" data-uf="${f || '-'}">${swatch(f)}${fname(f)} <span class="dim">${counts[f]}</span></button>`).join('') || '장수가 없어요.';
    // 예약은 개수만 (내용은 장수 이름을 눌러서 본다)
    const queueCount = g => (g.queue || []).filter(Boolean).length;
    const traitText = g => { const t = GENERAL_TRAITS[g.trait]; return t ? `${esc(t.name)} <span class="dim">(${t.tier})</span>` : '<span class="dim">-</span>'; };
    const faceLabel = id => { const f = FACES.find(x => x.id === id); return f ? f.style[0] + f.id.slice(1) : '-'; }; // m1 → 무1, c2 → 문2
    const treasureText = g => { const t = treasuresOf(g); return t.length ? t.map(n => `${esc(n)} <span class="dim">(${trLabel(n, true)})</span>`).join(", ") : "<span class=\"dim\">-</span>"; }; // 보유 보물 (2026-11-10)
    const changes = g => Math.max(0, (g.joins || 1) - 1); // 세력 변경 횟수 (장수 기록 창과 같은 셈)
    const rows = gens.filter(g => (pick === '*' || (g.faction || '') === pick) && (!adminLoyalOnly || changes(g) === 0)).map(g => `<tr><td>${esc(ACCOUNTS[g.id] || '?')}${medalOf(g.id)}</td><td><button class="link" data-pid="${esc(g.id)}" title="정보 · 제재">${esc(g.name)}</button>${(S.mutes || {})[g.id] > Date.now() ? ' 🔇' : ''}${(S.bans || {})[g.id] > Date.now() ? ' ⛔' : ''}</td><td>${faceLabel(g.face)}</td><td>${swatch(g.faction)}${fname(g.faction)}</td>
      <td>${g.city ? esc(cityById(g.city).name) : '-'}</td><td class="num">${g.unitType ? `${g.unitType} ` : ''}${fmt(g.troops)}</td>
      <td class="num">${fmt(g.gold || 0)}</td><td class="num">${fmt(g.merit)}</td>${STATS.map(st => `<td class="num" title="기본 ${g.stats[st.key]}">${effStats(g)[st.key]}</td>`).join("")}
      <td class="num">${changes(g)}</td><td class="num">${queueCount(g)}</td><td>${traitText(g)}</td><td>${treasureText(g)}</td></tr>`).join('');
    body = `<div class="picks">${summary}</div><p class="dim">모두 ${gens.length}명 · ${pick === '*' ? '전체' : fname(pick)} ${pick === '*' ? gens.length : counts[pick] || 0}명${adminLoyalOnly ? ` 중 세력 변경 0회 ${(rows.match(/<tr>/g) || []).length}명` : ''} 보는 중
        <label class="lockSw" style="margin-left:12px"><input type="checkbox" id="aLoyal" data-keep="${pick || '-'}"${adminLoyalOnly ? ' checked' : ''}> 세력 변경 0회만</label></p>
      <div class="adminScroll"><table class="stats rank genTable"><tr><th>아이디</th><th>장수</th><th>얼굴</th><th>세력</th><th>위치</th><th>병력</th><th>금</th><th>명성</th><th>통솔</th><th>무력</th><th>지력</th><th>변경</th><th>예약</th><th>특성</th><th>보물</th></tr>${rows}</table></div>`;
  } else {
    // 채팅이 있거나 장수가 있는 세력만
    const RON = RULES.ronin.chat, fs = MAP.factions.filter(f => chatOf(f.id).length || counts[f.id]);
    if (chatOf(RON).length || roninOn()) fs.push({ id: RON, name: '재야', ron: true }); // 재야 채팅방 (2026-11-20 기획자: 관리에서 안 보였음)
    const roomName = id => (id === RON ? '재야' : factionById(id).name);
    fid = fid || (fs[0] && fs[0].id);
    adminChatFid = fid; // 자동 갱신 때 같은 방을 다시 그린다 (2026-11-28)
    const list = fid ? chatOf(fid) : [];
    const allChat = fs.reduce((n, f) => n + chatOf(f.id).length, 0);
    body = `<div class="picks">${fs.map(f => `<button class="pick${f.id === fid ? ' on' : ''}" data-f="${f.id}">${f.ron ? '' : swatch(f.id)}${esc(f.name)} <span class="dim">${chatOf(f.id).length}</span></button>`).join('') || '<p class="dim">채팅이 있는 세력이 없어요.</p>'}</div>
      <ul class="adminChat">${list.map(m => `<li><span class="t">${fmtTime(m.t)}</span><span class="who">${m.letter && m.letter.admin ? '<b class="adminName">부기</b> <span class="dim small">(관리자)</span>' : ''}${m.letter && !m.letter.sys && !m.letter.admin ? `📜 ${m.letter.dir === 'in' ? `${fName(m.letter.other)}에서 온 서신 · ` : `${fName(m.letter.other)}에 보낸 서신 · `}` : ''}${m.letter && m.letter.admin ? '' : chatWho(m, m.letter && m.letter.dir === 'in' ? m.letter.other : fid)}</span>${esc(m.text)}${m.id ? ` <button class="mini x" data-delchat="${esc(m.id)}" title="이 글 지우기">✕</button>` : ''}</li>`).join('') || '<li class="dim">아직 아무 말도 없어요.</li>'}</ul>${fid ? `<p class="adminChatSend"><input type="text" id="acText" maxlength="${CHAT_LEN}" placeholder="${esc(roomName(fid))}${fid === RON ? '' : ' 세력'} 채팅에 '부기'로 보내기"> <button id="acSend" class="main">보내기</button></p>` : ''}${allChat ? '<p class="adminDelAll"><button id="acDelAll" class="mini" title="이번 시즌의 모든 방 채팅 지우기 (테스트 정리용)">모두 지우기</button></p>' : ''}`;
  }
  adminShow(tab, `${body}<p class="dim small">${tab === 'chat' ? '채팅은 이 화면을 보는 동안 10초마다 새로 받아 와요.' : '새 정보는 1분마다 받아 와요. 메뉴를 다시 누르면 새로 그려요.'}</p>`, box => {
    box.querySelectorAll('[data-f]').forEach(b => { b.onclick = () => adminDialog('chat', b.dataset.f); });
    box.querySelectorAll('[data-uf]').forEach(b => { b.onclick = () => adminDialog('users', b.dataset.uf); });
    if (tab === 'users' || tab === 'factions') sortableTable(box.querySelector('.adminScroll table'), tab);
    if (box.querySelector('#aLoyal')) box.querySelector('#aLoyal').onchange = e => { adminLoyalOnly = e.target.checked; adminDialog('users', e.target.dataset.keep); };
    box.querySelectorAll('[data-pid]').forEach(b => { b.onclick = () => playerDialog(b.dataset.pid, tab, fid); }); // 장수 이름 → 정보·제재
    box.querySelectorAll('.adminChat [data-gid]').forEach(b => { b.onclick = () => playerDialog(b.dataset.gid, 'chat', fid); }); // 채팅의 장수 이름 → 정보·제재 (2026-11-05)
    const acSend = box.querySelector('#acSend'); if (acSend) { const go = async () => { const t = box.querySelector('#acText').value.trim(); if (!t) return; if (await call('adminChat', { faction: fid, text: t })) adminDialog('chat', fid); }; acSend.onclick = go; box.querySelector('#acText').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) go(); }; } // 관리자 채팅 개입 (2026-11-15)
    const chatUl = box.querySelector('.adminChat'); if (chatUl) chatUl.scrollTop = chatUl.scrollHeight; // 최신 글(맨 아래)부터 보이게 (2026-11-09)
    const delAll = box.querySelector('#acDelAll'); if (delAll) delAll.onclick = async () => { // 이번 시즌 채팅 모두 지우기 (2026-11-28)
      if (!confirm('이번 시즌의 모든 채팅(모든 세력·재야 방, 서신 포함)을 지울까요? 되돌릴 수 없어요.')) return;
      if (await call('adminDelAllChat', {})) adminDialog('chat');
    };
    box.querySelectorAll('[data-delchat]').forEach(b => { b.onclick = async () => { // 채팅 글 지우기 (2026-10-31)
      if (!confirm('이 글을 지울까요? 되돌릴 수 없어요.')) return;
      if (await call('adminDelChat', { id: b.dataset.delchat })) adminDialog('chat', fid);
    }; });
  });
}

// 오픈 예고 문구: 시즌 5 · 11월 8일(일) 저녁 8시 시작 예정 (연도는 보이지 않는다)
const hourText = h => (h < 6 ? `새벽 ${h}시` : h < 12 ? `오전 ${h}시` : h === 12 ? '낮 12시' : h < 18 ? `오후 ${h - 12}시` : `저녁 ${h - 12}시`);
const openText = ({ season, displaySeason, at, label }) => { const k = new Date(at + 9 * 3600000); return `시즌 ${displaySeason || season}${label ? `(${label})` : ''} · ${k.getUTCMonth() + 1}월 ${k.getUTCDate()}일(${'일월화수목금토'[k.getUTCDay()]}) ${hourText(k.getUTCHours())} 시작 예정`; };

// ===== 관리 창 (관리자만, 어느 화면에서든 오른쪽 위 "🛠 관리") =====
// 장수가 없거나 세력에 들기 전에도 쓸 수 있다. 턴·시즌을 바꾸면 모든 장수에게 적용된다
// 🧪 테스트 장수 칸 (2026-11-13, 관리자): 문이 닫힌 시즌에서 테스트 장수를 넣고, 명성을 바꾸고, 대신 대도독 행동을 시킨다
function testCardHtml() {
  if (!S) return '';
  const facs = playable(), gens = allGenerals().filter(g => g.faction).sort((a, b) => String(a.faction).localeCompare(String(b.faction)) || b.merit - a.merit);
  // 테스트 장수가 지금 할 수 있는 대도독 행동만 단추로 (2026-11-13: 모든 단추를 늘 보여 주니 헷갈렸다)
  const acts = g => {
    if (!g.test) return '<span class="dim small">직접 조작</span>';
    const b = (a, l) => `<button class="mini" data-tas="${a}" data-tid="${esc(g.id)}">${l}</button>`;
    const h = (S.cmdHand || {})[g.faction], c = commanderOf(g.faction), t = now();
    if (h && h.to === g.id && h.until > t) return `<span class="small">⏳ 넘겨받기 대기 (${Math.max(1, Math.ceil((h.until - t) / MIN))}분)</span> ${b('cmdAccept', '수락')} ${b('cmdDecline', '사양')}`;
    if (c === g) return `${allyTestHtml(g)}${b('cmdResign', '반납')} <select class="tHand" data-tid="${esc(g.id)}"><option value="">${handWord()}…</option>${gens.filter(o => o.faction === g.faction && o !== g).map(o => `<option value="${esc(o.id)}">${esc(o.name)}</option>`).join('')}</select>`;
    if (!c) return b('cmdAccept', '도독직 수락');
    return '<span class="dim small">-</span>';
  };
  return `<h2>🧪 테스트 장수</h2>
    <p class="dim small">관리자만 · 문이 닫힌 시즌에서만 추가 · 새 시즌 시작하면 사라지고 시즌 번호에 안 세요</p>
    <p>세력 <select id="atF">${facs.map(f => `<option value="${esc(f.id)}">${esc(f.name)}</option>`).join('')}</select>
      수 <input id="atN" type="number" min="1" max="10" value="5" style="width:4em"> 명성 <input id="atM" type="number" min="0" value="600" style="width:6em">
      <button id="atAdd">추가</button> <button id="atClear">테스트 장수 모두 지우기</button></p>
    ${gens.length ? `<div class="adminScroll"><table class="stats rank"><tr><th>장수</th><th>세력</th><th>명성</th><th>대도독 (테스트 장수 대신)</th></tr>${gens.map(g => `<tr><td>${esc(g.name)}${flagOf(g.id)}${g.test ? ' <span class="dim small">테스트</span>' : ''}</td><td>${esc(factionById(g.faction).name)}</td>
      <td><input type="number" min="0" value="${g.merit || 0}" data-tmerit="${esc(g.id)}" style="width:5em"></td><td>${acts(g)}</td></tr>`).join('')}</table></div>` : '<p class="dim">세력에 든 장수가 없어요.</p>'}`;
}
// 예약표 오른쪽 칸 (2026-11-13 기획자): 관리자가 문이 닫힌 시즌을 볼 때만. 1초마다 다시 그리지 않고 내용이 바뀔 때만, 입력 중이면 건너뛴다
const TEST_GENS = true; // 🧪 테스트 장수 칸 코드 스위치. 평소 켜고 끄기는 관리 → 지금 시즌의 체크 (S.testGensOff, 2026-11-19)
let testColHtml = '';
function renderTestCol(force = false) {
  const col = $('#testCol'); if (!col) return;
  const on = TEST_GENS && IS_ADMIN && S && S.closed && !S.testGensOff; // 관리 → 지금 시즌의 체크로 켜고 끈다 (2026-11-19)
  col.hidden = !on;
  if (!on) return;
  const box = $('#testBox'), html = testCardHtml();
  if (!force && (html === testColHtml || box.contains(document.activeElement))) return;
  testColHtml = html; box.innerHTML = html; bindTestCard(box);
}
// 테스트 대도독의 동맹 단추 (2026-11-13): 받은 제안 수락·거절, 동맹 파기, 새 제안(24턴)
function allyTestHtml(g) {
  const t = now(), x = (a, l, k, v) => `<button class="mini" data-tas="${a}" data-tid="${esc(g.id)}" data-${k}="${esc(v)}">${l}</button> `;
  let h = (S.allyOffers || []).filter(o => o.to === g.faction && o.until > t).map(o => x('allyAccept', `${fName(o.from)} 동맹 수락`, 'from', o.from) + x('allyReject', '거절', 'from', o.from)).join('');
  h += (S.alliances || []).filter(a => (a.a === g.faction || a.b === g.faction) && S.turn < a.end && !a.breaker).map(a => x('allyBreak', `${fName(a.a === g.faction ? a.b : a.a)} 파기`, 'with', a.a === g.faction ? a.b : a.a)).join('');
  h += `<select class="tAlly" data-tid="${esc(g.id)}"><option value="">동맹 제안(24턴)…</option>${playable().filter(f => f.id !== g.faction && commanderOf(f.id)).map(f => `<option value="${esc(f.id)}">${esc(f.name)}</option>`).join('')}</select><br>`;
  return h;
}
function bindTestCard(box) {
  const run = async body => { if (await call('adminTest', body)) { renderTestCol(true); if (me() && me().faction) renderAll(); } };
  const add = box.querySelector('#atAdd'); if (!add) return;
  add.onclick = () => run({ op: 'add', faction: $('#atF').value, n: +$('#atN').value, merit: +$('#atM').value });
  box.querySelector('#atClear').onclick = () => { if (confirm('테스트 장수를 모두 지울까요?')) run({ op: 'clear' }); };
  box.querySelectorAll('[data-tmerit]').forEach(i => { i.onchange = () => run({ op: 'merit', id: i.dataset.tmerit, merit: +i.value }); });
  box.querySelectorAll('[data-tas]').forEach(b => { b.onclick = () => run({ op: 'as', id: b.dataset.tid, act: b.dataset.tas, from: b.dataset.from, with: b.dataset.with }); });
  box.querySelectorAll('.tAlly').forEach(s => { s.onchange = () => { if (s.value) run({ op: 'as', id: s.dataset.tid, act: 'allyPropose', to: s.value, turns: 24 }); }; });
  box.querySelectorAll('.tHand').forEach(s => { s.onchange = () => { if (s.value) run({ op: 'as', id: s.dataset.tid, act: 'cmdHand', to: s.value }); }; });
}
function adminToolsDialog() {
  const state = !S ? '-' : S.unified ? '천하통일 (턴 멈춤)' : S.paused ? '⏸ 멈춤' : '흐르는 중';
  const door = S && S.closed ? '🔒 닫힘 (관리자만 들어옴)' : S && S.unified ? '🔓 열림 (시즌 종료: 구경·채팅만)' : '🔓 열림';
  const ahead = S && Math.round(S.timeOffset / MIN); // 빨리 감은 분
  const plan = S && S.nextOpen, pk = plan && new Date(plan.at + 9 * 3600000); // 오픈 예약 (한국 시각으로 칸에 다시 채운다)
  const head = (t, d) => `<div class="acHead"><h3>${t}</h3>${d ? `<p class="acDesc">${d}</p>` : ''}</div>`; // 카드 제목 + 설명 (2026-11-18 재디자인)
  const tile = (k, v, sub) => `<div class="acTile"><span class="k">${k}</span><span class="v">${v}</span>${sub ? `<span class="s">${sub}</span>` : ''}</div>`;
  adminShow('ops', `<div class="adminCards">
    <div class="adminCard wide" data-sec="status">
    ${head('지금 시즌')}
    <div class="acTiles">
      ${tile('시즌', S ? `시즌 ${S.season || 1}` : '-', S && S.scenario ? esc(S.scenario) : '')}
      ${tile('날짜', S ? dateText(S.turn) : '-', S ? `${S.turn}턴 · ${state}` : '')}
      ${tile('시각', S ? fmtTime(now()) : '-', ahead ? `실제보다 ${ahead}분 빠름` : '')}
      ${tile('장수', `${S ? allGenerals().length : 0}명`)}
      ${tile('문', door)}
    </div>
    <p class="acBtns"><button id="aPause">${S && S.paused ? '▶ 턴 다시 흐르기' : '⏸ 턴 멈추기'}</button>${S && !skipBlocked(me()) ? '<button data-skip="1">+1턴</button>' : ''}<button id="aDoor">${S && S.closed ? '🔓 문 열기 (모두 들어오게)' : '🔒 문 닫기 (관리자만)'}</button></p>
    </div>
    <div class="adminCard wide" data-sec="status">
    ${head('지역 이벤트 예약', '그 달이 되면 확률과 상관없이 터져요')}
    ${(S && S.eventPlan || []).length ? `<ul class="acList">${S.eventPlan.map((x, i) => { const e = RULES.regionEvents.find(r => r.key === x.key) || {}; return `<li>${e.icon || ''} <b>${dateText(x.turn)}</b> · ${esc(x.region)} ${esc(e.name || x.key)} <span class="dim small">(${regionCityText(x.region)}) · ${regionEventText(x.key)}</span> <button class="mini" data-evdel="${i}">취소</button></li>`; }).join('')}</ul>` : '<p class="dim">예약 없음</p>'}
    <div class="acForm"><select id="aeKey">${regionEventsShown().map(e => `<option value="${e.key}">${e.icon} ${e.name}</option>`).join('')}</select>
       <select id="aeRegion">${[...new Set(MAP.cities.map(regionOf).filter(Boolean))].map(r => `<option>${esc(r)}</option>`).join('')}</select>
       <span class="dim small" id="aeFx">${regionEventText(regionEventsShown()[0].key)}</span>
       <span class="dim small" id="aeCities">${regionCityText([...new Set(MAP.cities.map(regionOf).filter(Boolean))][0])}</span>
       <label><input id="aeY" type="number" value="${dateOf((S && S.turn || 0) + 1).year}" style="width:5em">년</label> <label><input id="aeM" type="number" min="1" max="12" value="${dateOf((S && S.turn || 0) + 1).month}" style="width:3.5em">월</label> <button id="aeAdd">예약</button></div>
    <p class="dim small">지금 ${dateText(S ? S.turn : 0)} · 구역은 지역 이벤트와 같은 묶음 (형주는 형북·형남)</p>
    </div>
    <div class="adminCard" data-sec="notice">
    ${head('전체 메시지', `지금 있는 모든 장수의 기록에 노란색으로 (${S ? allGenerals().length : 0}명)`)}
    <p><input id="aMsg" maxlength="200" value="[📢] " placeholder="200자까지" class="acFull"></p><!-- 입력칸에 [📢]를 미리 넣어 둔다. 필요 없으면 지우면 된다 (2026-11-02) -->
    <p class="acBtns"><button id="aMsgSend">보내기</button></p>
    </div>
    <div class="adminCard" data-sec="notice">
    ${head('크리스마스 테마', '첫 화면 배경 (모두에게, 로그인 전에도)')}
    <p><label class="lockSw"><input type="checkbox" id="aXmas"${S && S.xmas ? ' checked' : ''}> 🎄 <b>크리스마스 테마</b> 켜기</label></p>
    </div>
    <div class="adminCard" data-sec="notice">
    ${head('패치노트 NEW', '첫 화면 📜 패치노트 단추에 빨간 표시')}
    <p><label class="lockSw"><input type="checkbox" id="aNoteNew"${S && S.noteNew ? ' checked' : ''}> <b>NEW</b> 표시 켜기</label></p>
    </div>
    <div class="adminCard" data-sec="notice">
    ${head('알림 팝업', '게임 화면에 창으로 뜸 · 내릴 때까지 유지')}
    <div class="acNow">${S && S.popup ? `<span class="dim small">지금 떠 있음 · ${fmtTime(S.popup.id)} 올림</span><br>${esc(S.popup.text).replace(/\n/g, '<br>')}` : '<span class="dim">떠 있는 알림 없음</span>'}</div>
    <p><textarea id="aPop" maxlength="300" rows="3" placeholder="300자까지 (줄바꿈 가능)" class="acFull"></textarea></p>
    <p class="acBtns">${S && S.popup ? '<button id="aPopClear">내리기</button>' : ''}<button id="aPopSend">팝업 올리기</button></p>
    </div>
    <div class="adminCard" data-sec="notice">
    ${head('첫 화면 알림', '로그인 전 첫 화면에 창으로 뜸 · 내릴 때까지 유지')}
    <div class="acNow">${S && S.titlePopup ? `<span class="dim small">지금 떠 있음 · ${fmtTime(S.titlePopup.id)} 올림</span><br>${esc(S.titlePopup.text).replace(/\n/g, '<br>')}` : '<span class="dim">떠 있는 알림 없음</span>'}</div>
    <p><textarea id="aTPop" maxlength="500" rows="3" placeholder="500자까지 (줄바꿈 가능)" class="acFull"></textarea></p>
    <p class="acBtns">${S && S.titlePopup ? '<button id="aTPopClear">내리기</button>' : ''}<button id="aTPopSend">첫 화면에 올리기</button></p>
    </div>
    <div class="adminCard wide" data-sec="season">
    ${head('다음 시즌 오픈 예약', '한국 시각')}
    <div class="acNow">${plan ? `<b>${esc(openText(plan))}</b><br><span class="dim small">${plan.auto ? (S.season !== plan.season ? `🔓 그 시각에 시즌 ${S.season}이 끝나 있으면 ${esc(seasonMap().map.scenario || '지금')} 지도로 시즌 ${plan.season}을 만들어 자동으로 열어요. 아직 진행 중이면 예약만 없어져요.` : '🔓 그 시각에 자동으로 열려요.') : '🔒 예고만 보여요. 새 시즌과 문은 직접 처리해요.'}</span>` : '<span class="dim">예약 없음</span>'}</div>
    <div class="acForm"><label>시즌 <input id="aoS" type="text" maxlength="24" value="${plan ? esc(plan.displaySeason || plan.season) : S ? S.season + (S.closed && !S.unified ? 0 : 1) : ''}" style="width:9em"></label>
       <label><input id="aoY" type="number" value="${pk ? pk.getUTCFullYear() : new Date().getFullYear()}" style="width:5.5em">년</label>
       <label><input id="aoM" type="number" min="1" max="12" value="${pk ? pk.getUTCMonth() + 1 : ''}" style="width:3.5em">월</label>
       <label><input id="aoD" type="number" min="1" max="31" value="${pk ? pk.getUTCDate() : ''}" style="width:3.5em">일</label>
       <select id="aoH">${[...Array(24).keys()].map(h => `<option value="${h}"${(pk ? pk.getUTCHours() : 20) === h ? ' selected' : ''}>${hourText(h)}</option>`).join('')}</select></div>
    <div class="acForm"><label>예고에 붙일 이름 <input id="aoL" type="text" maxlength="12" placeholder="예: 초한쟁패" value="${plan && plan.label ? esc(plan.label) : ''}" style="width:9em"></label> <span class="dim small">비우면 안 보여요</span></div>
    <div class="acForm"><label class="lockSw"><input type="checkbox" id="aoAuto"${plan && plan.auto ? ' checked' : ''}> 자동 시즌 시작</label> <span class="dim small">체크하지 않으면 예고만 하고 자동으로 열지 않아요 · 문자 이름은 실제 다음 시즌 번호와 연결돼요</span></div>
    <p class="acBtns">${plan ? '<button id="aoClear">예약 취소</button>' : ''}<button id="aoSave">${plan ? '예약 변경' : '예약 저장'}</button></p>
    </div>
    <div class="adminCard wide" data-sec="season">
    ${head('다음 시즌 지도', '지도 편집기로 만든 .json 파일 · "새 시즌 시작"(직접 또는 자동 오픈)을 할 때 쓰여요. 지금 시즌에는 영향 없음')}
    ${S && S.nextMap ? `<p>올려 둔 지도: <b class="hi">${esc(S.nextMap.scenario || '이름 없음')}</b> · ${yearText(S.nextMap.year || RULES.startYear)}${S.nextMapName ? ` <span class="dim small">(${esc(S.nextMapName)})</span>` : ''} <button id="amClear" class="mini">올린 지도 지우기</button></p>${mapPreview(S.nextMap)}`
      : `<p class="dim">올려 둔 지도가 없어요. 새 시즌은 서버 기본 지도(${esc(MAP_DATA.scenario || '?')} · ${yearText(MAP_DATA.year || RULES.startYear)})로 열려요.</p>`}
    <div class="acForm"><input type="file" id="amFile" accept=".json"> <span class="dim small" id="amNote"></span></div>
    <div id="amPreview"></div>
    <p class="acBtns"><button id="amUpload" disabled>업로드</button></p>
    </div>
    <div class="adminCard wide danger" data-sec="season">
    ${head('⚠ 위험', '되돌릴 수 없어요')}
    <div class="acDanger"><div><b>새 시즌 시작</b><br><label class="lockSw"><input type="checkbox" id="aKeepMap"${S && S.keepMap ? ' checked' : ''}> 이전 시나리오 유지</label> <span class="dim small">${esc(seasonMap().map.scenario || '이름 없음')} ${seasonMap().how}로 열려요${S && S.nextMap && S.keepMap ? ' (올려 둔 지도가 먼저)' : ''}</span></div><button id="aSeason" class="danger">새 시즌 시작</button></div>
    <div class="acDanger"><div><b>완전 초기화 (내 계정)</b><br><span class="dim small">내 장수와 계정을 지우고 첫 화면으로</span></div><button id="aReset" class="danger">완전 초기화</button></div>
    </div>
    ${editorCardHtml()}</div>`, box => {
    box.querySelectorAll('[data-sec]').forEach(c => { c.hidden = c.dataset.sec !== opsSec; }); // 운영 탭 세 화면 (2026-11-18)
    bindEditor(box);
    // 다음 시즌 지도 올리기 (2026-11-06): 파일을 고르면 이 화면에서 먼저 검사·미리 보기, 올리기를 누르면 서버가 다시 검사해서 둔다
    let picked = null, pickedName = '';
    $('#amFile').onchange = async e => {
      const file = e.target.files[0];
      picked = null; $('#amUpload').disabled = true; $('#amPreview').innerHTML = '';
      if (!file) return;
      try {
        const m = JSON.parse(await file.text());
        const lost = Array.isArray(m.cities) ? findIsolated(m) : [];
        if (!Array.isArray(m.cities) || !Array.isArray(m.factions)) throw new Error('지도 파일 모양이 아니에요');
        if (lost.length) throw new Error(`떨어진 성이 있어요: ${lost.map(c => c.name).join(', ')}`);
        picked = m; pickedName = file.name;
        $('#amNote').textContent = '✔ 검사 통과';
        $('#amPreview').innerHTML = mapPreview(m);
        $('#amUpload').disabled = false;
      } catch (err) { $('#amNote').textContent = '✘ ' + err.message; }
    };
    $('#amUpload').onclick = async () => {
      if (!picked || !confirm(`「${picked.scenario || '이름 없음'}」 지도를 다음 시즌 지도로 올릴까요?\n지금 시즌에는 영향이 없고, 새 시즌을 시작할 때 쓰여요.`)) return;
      if (await call('adminMapUpload', { map: picked, fileName: pickedName })) afterAdmin();
    };
    if ($('#amClear')) $('#amClear').onclick = async () => { if (!confirm('올려 둔 지도를 지울까요? 새 시즌은 기본 지도로 열려요.')) return; if (await call('adminMapClear')) afterAdmin(); };
    box.querySelectorAll('[data-skip]').forEach(b => { b.onclick = async () => { await call('skip', { turns: +b.dataset.skip }); afterAdmin(); }; });
    $('#aPause').onclick = async () => { await call('pause'); afterAdmin(); };
    $('#aMsgSend').onclick = async () => {
      const text = $('#aMsg').value.trim();
      if (!text || text === '[📢]') { alert('보낼 내용을 적어 주세요.'); return; }
      if (!confirm(`모든 장수의 기록에 보낼까요? 보내면 지울 수 없어요.\n\n${text}`)) return;
      if (await call('adminNotice', { text })) afterAdmin();
    };
    $('#aXmas').onchange = async e => { if (await call('adminXmas', { on: e.target.checked })) { XMAS_ON = e.target.checked; afterAdmin(); } else e.target.checked = !e.target.checked; }; // 크리스마스 테마 (2026-12-22)
    $('#aNoteNew').onchange = async e => { if (await call('adminNoteNew', { on: e.target.checked })) afterAdmin(); else e.target.checked = !e.target.checked; };
    $('#aPopSend').onclick = async () => {
      const text = $('#aPop').value.trim();
      if (!text) { alert('올릴 내용을 적어 주세요.'); return; }
      if (!confirm(`알림 팝업을 올릴까요?${S.popup ? '\n지금 떠 있는 알림은 이걸로 바뀌어요.' : ''}\n\n${text}`)) return;
      if (await call('adminPopup', { text })) afterAdmin();
    };
    $('#aTPopSend').onclick = async () => {
      const text = $('#aTPop').value.trim();
      if (!text) { alert('올릴 내용을 적어 주세요.'); return; }
      if (!confirm(`첫 화면 알림을 올릴까요?${S.titlePopup ? '\n지금 떠 있는 알림은 이걸로 바뀌어요.' : ''}\n\n${text}`)) return;
      if (await call('adminTitlePopup', { text })) afterAdmin();
    };
    if ($('#aTPopClear')) $('#aTPopClear').onclick = async () => { if (!confirm('첫 화면 알림을 내릴까요?')) return; if (await call('adminTitlePopup', { clear: true })) afterAdmin(); };
    if ($('#aPopClear')) $('#aPopClear').onclick = async () => { if (!confirm('알림 팝업을 내릴까요?')) return; if (await call('adminPopup', { clear: true })) afterAdmin(); };
    $('#aoSave').onclick = async () => {
      const v = id => +$(id).value;
      if (await call('nextOpen', { season: $('#aoS').value.trim(), year: v('#aoY'), month: $('#aoM').value === '' ? NaN : v('#aoM'), day: $('#aoD').value === '' ? NaN : v('#aoD'), hour: v('#aoH'), auto: $('#aoAuto').checked, label: $('#aoL').value.trim() })) afterAdmin();
    };
    $('#aeKey').onchange = () => { $('#aeFx').textContent = regionEventText($('#aeKey').value); }; // 고른 이벤트의 효과 미리 보기 (2026-11-21)
    $('#aeRegion').onchange = () => { $('#aeCities').innerHTML = regionCityText($('#aeRegion').value); }; // 고른 구역의 성 미리 보기 (2026-11-21)
    $('#aeAdd').onclick = async () => { if (await call('adminEventPlan', { op: 'add', key: $('#aeKey').value, region: $('#aeRegion').value, year: $('#aeY').value, month: $('#aeM').value })) afterAdmin(); }; // 지역 이벤트 예약 (2026-11-15)
    box.querySelectorAll('[data-evdel]').forEach(b => { b.onclick = async () => { if (await call('adminEventPlan', { op: 'del', i: +b.dataset.evdel })) afterAdmin(); }; });
    if ($('#aoClear')) $('#aoClear').onclick = async () => { if (!confirm('오픈 예약을 취소할까요? 첫 화면 예고도 사라져요.')) return; await call('nextOpen', { clear: true }); afterAdmin(); };
    $('#aDoor').onclick = async () => {
      if (!confirm(S.closed ? '문을 열까요?\n모든 사람이 로그인해서 장수를 만들고 세력에 들어올 수 있어요.\n(새 시즌이면 첫 장수가 세력에 들어올 때 턴이 흐르기 시작해요)' : '문을 닫을까요?\n관리자 말고는 아무도 들어올 수 없어요.')) return;
      await call('door'); afterAdmin();
    };
    $('#aTestGens').onchange = async e => { if (await call('adminTestGens', { on: e.target.checked })) { afterAdmin(); renderTestCol(true); } else e.target.checked = !e.target.checked; };
    $('#aKeepMap').onchange = async e => { if (await call('adminKeepMap', { on: e.target.checked })) afterAdmin(); else e.target.checked = !e.target.checked; };
    $('#aSeason').onclick = async () => {
      const nm = seasonMap().map; // 새 시즌 지도: 올려 둔 지도 → (이전 시나리오 유지면) 지금 지도 → 기본 지도
      if (!confirm(`새 시즌을 시작할까요?\n모든 장수와 진행 상황이 지워지고, 모두 장수 만들기부터 다시 해요. (계정은 그대로)\n새 시즌은 문이 닫힌 채로 열려요 (관리자만 들어옴). 준비가 끝나면 "문 열기"를 누르세요.\n지도: ${nm.scenario || '이름 없음'} (${seasonMap().how})\n첫 장수가 세력에 들어오면 ${yearText(nm.year || RULES.startYear)} ${RULES.startMonth}월부터 턴이 흘러요.`)) return;
      if (await call('newSeason')) location.reload();
    };
    $('#aReset').onclick = async () => {
      if (!confirm('완전히 초기화할까요?\n내 장수가 세계에서 빠지고, 내 계정(아이디)도 지워져 첫 화면으로 돌아가요.\n관리자 지정도 다시 해야 해요.')) return;
      await call('leave');
      try { await serverSignOut(); } catch (e) { /* 무시 */ }
      location.reload();
    };
  });
}
// 🧪 에디터 카드 (2026-11-18 기획자): 내 장수의 능력치·금·명성·병력·병종·특성·보물을 바로 바꾼다. 세계에 내 장수 혼자일 때만 (engine.js editorBlocked, 서버도 같은 검사)
function editorCardHtml() {
  const g = S && S.generals[MY_ID], why = S ? editorBlocked(g) : '세계를 아직 못 받았어요.';
  // 테스트 장수 칸 켜고 끄기 (2026-11-20 기획자: 지금 시즌 카드에서 여기로). 장수 고치기가 잠겨 있어도 늘 보인다
  const head = `<div class="acHead"><h3>🧪 에디터</h3><p class="acDesc">테스트용 · 내 장수만 · 세계에 내 장수 혼자일 때만 쓸 수 있어요</p></div>
    <div class="acForm"><label class="lockSw"><input type="checkbox" id="aTestGens"${S && !S.testGensOff ? ' checked' : ''}> 🧪 테스트 장수 칸</label> <span class="dim small">켜 두면 문이 닫혔을 때 관리자 화면에만 보여요</span></div>`;
  if (why) return `<div class="adminCard wide" data-sec="editor">${head}<div class="acNow">🔒 ${esc(why)}</div></div>`;
  const n = (id, label, v, max, w = '6em') => `<label>${label} <input id="${id}" type="number" min="0"${max ? ` max="${max}"` : ''} value="${v}" style="width:${w}"></label>`;
  return `<div class="adminCard wide" data-sec="editor">${head}
    <p><b class="hi">${esc(g.name)}</b> <span class="dim small">· 비우거나 그대로 두면 안 바뀌어요</span></p>
    <div class="acForm">${STATS.map(st => n(`ed_${st.key}`, st.name, g.stats[st.key], RULES.statMax, '4.5em')).join(' ')} <span class="dim small">1~${RULES.statMax} (보물·장비·훈장 보너스 빼고)</span></div>
    <div class="acForm">${n('ed_gold', '금', g.gold || 0)} ${n('ed_merit', '명성', g.merit || 0)}</div>
    <div class="acForm"><label>병종 <select id="ed_unit"><option value=""${g.unitType ? '' : ' selected'}>없음</option>${Object.keys(UNIT_TYPES).map(u => `<option${g.unitType === u ? ' selected' : ''}>${u}</option>`).join('')}</select></label>
      ${n('ed_troops', '병력', g.troops || 0, troopsMax(g))} <span class="dim small">최대 ${fmt(troopsMax(g))} (${statV1() ? '능력치를 바꾸면 새 능력치 기준' : '통솔을 바꾸면 새 통솔 기준'})</span></div>
    <div class="acForm"><label>특성 <select id="ed_trait"><option value="">없음</option>${Object.entries(GENERAL_TRAITS).map(([k, t]) => `<option value="${k}"${g.trait === k ? ' selected' : ''}>${esc(t.name)} (${t.tier})</option>`).join('')}</select></label>
      <label>보물 <select id="ed_tr"><option value="">없음</option>${Object.keys(TREASURES).map(n => `<option value="${esc(n)}"${treasuresOf(g)[0] === n ? ' selected' : ''}>${esc(n)} (${esc(trLabel(n))})</option>`).join('')}</select></label> <span class="dim small">한 장수 1개</span></div>
    <div class="acForm"><label>병기 <select id="ed_siege"><option value="">없음</option>${siegeTypes().map(t => `<option${g.siege && g.siege[t] ? ' selected' : ''}>${t}</option>`).join('')}</select></label> ${n('ed_siegeDur', '내구도', g.siege && Object.values(g.siege).some(Boolean) ? siegeDur(g) : siegeDurMax(g), siegeDurMax(g), '4em')} <span class="dim small">1~${siegeDurMax(g)}</span></div>
    <p class="acBtns"><button id="edSave" class="main">적용</button></p>
  </div>`;
}
function bindEditor(box) {
  const save = box.querySelector('#edSave'); if (!save) return;
  save.onclick = async () => {
    const v = id => box.querySelector('#' + id).value;
    const body = { gold: v('ed_gold'), merit: v('ed_merit'), troops: v('ed_troops'), unitType: v('ed_unit'), trait: v('ed_trait'), treasure: v('ed_tr'), siege: v('ed_siege'), siegeDur: v('ed_siegeDur') };
    STATS.forEach(st => { body[st.key] = v('ed_' + st.key); });
    if (await call('adminEdit', body)) afterAdmin();
  };
}
// 지도 미리 보기 (2026-11-06, 관리 페이지 다음 시즌 지도): 작은 칸 지도 + 세력별 성 수·특성
function mapPreview(m) {
  const F = Object.fromEntries((m.factions || []).map(f => [f.id, f]));
  const cw = Math.max(22, Math.min(40, Math.floor(520 / (m.cols || 1)) - 3)), ch = Math.round(cw * 0.65);
  const cells = (m.cities || []).map(c => { const f = F[c.faction]; return `<div class="rpCity g${c.grade}${f ? '' : ' empty'}" style="grid-column:${c.x + 1};grid-row:${c.y + 1};${f ? `background:${esc(f.color)}` : ''};font-size:${cw < 34 ? 12 : 14}px">${esc(c.name)}</div>`; }).join('');
  const rows = (m.factions || []).map(f => {
    const n = (m.cities || []).filter(c => c.faction === f.id).length;
    const t = f.trait && cleanTrait(f.trait), old = !t && m.nameTraits !== false && FACTION_TRAITS[f.name]; // 지도에서 규칙 파일 특성을 껐으면 없음
    return `<tr><td><span class="swatch" style="background:${esc(f.color)}"></span>${esc(f.name)}</td><td class="num">${n}</td><td>${t ? `<b>${esc(t.name)}</b> <span class="dim">${esc(traitDesc(t.fx))}</span>` : old ? `<b>${esc(old.name)}</b> <span class="dim">${esc(old.desc)} (규칙 파일)</span>` : '<span class="dim">특성 없음</span>'}</td></tr>`;
  }).join('');
  const blank = (m.cities || []).filter(c => !c.faction).length;
  return `<div class="mapPrev"><div class="rpMap"><div class="rpGrid" style="grid-template-columns:repeat(${m.cols},${cw}px);grid-template-rows:repeat(${m.rows},${ch}px)">${cells}</div></div>
    <table class="stats"><tr><th>세력</th><th class="num">성</th><th>특성</th></tr>${rows}<tr><td class="dim">공백지</td><td class="num">${blank}</td><td></td></tr></table></div>
    <p class="dim small">${esc(m.scenario || '이름 없음')} · ${yearText(m.year || RULES.startYear)} 시작 · 성 ${(m.cities || []).length}개</p>`;
}
// 운영 탭에서 무언가 바꾼 뒤: 게임 화면이면 다시 그리고, 운영 탭도 새 상태로 다시 그린다
function afterAdmin() {
  if (!$('#game').hidden && me() && me().faction) { render(); renderLegend(); renderAll(); }
  if (!$('#adminPage').hidden) { if (adminTab === 'tourney' || adminTab === 'debate') tourneyAdminDialog(adminTab === 'debate' ? 'debate' : 'martial'); else adminToolsDialog(); }
}

// ===== 관리 페이지: 무술대회 (2026-11-14, tourney.js) =====
// 대회 열기(신청 기간 · 마감 뒤 첫 경기까지) · 취소 · 신청자 · 대진과 결과. 시험 대회는 공지 없이 관리자만 보이고, 시험 참가자로 인원을 채운다
const TOUR_PHASE = { entry: '📝 접수 중', run: '⚔ 경기 진행 중', done: '🏆 끝', cancel: '✖ 취소됨' };
const TOUR_STAGE = slot => (slot === 'f' ? '결승' : slot[0] === 's' ? '4강' : '8강');
// kind: 'martial' 무술대회 탭 · 'debate' 설전대회 탭 (2026-11-15). 대회는 한 번에 하나라, 다른 종류가 진행 중이면 열기 칸 대신 안내
function tourneyAdminDialog(kind = 'martial') {
  tourAdminKind = kind;
  const T0 = S && S.tourney, T = T0 && tourKind(T0) === kind ? T0 : null, R = RULES.tourney, C = tourCfg(T);
  const KN0 = kind === 'debate' ? '설전대회' : '무술대회', SN0 = kind === 'debate' ? '지력' : '무력';
  const otherLive = !T && T0 && (T0.phase === 'entry' || T0.phase === 'run'); // C: 지금(지난) 대회 참가비·보상 = 새 대회 기본값
  const live = T && (T.phase === 'entry' || T.phase === 'run');
  const fname = id => (id ? esc(factionById(id).name) : '<span class="dim">재야</span>');
  const entries = T ? T.entries.map((e, i) => `<tr><td class="num">${i + 1}</td><td>${esc(e.name)}</td><td>${fname(e.faction)}</td>${T.phase === 'entry' ? '' : `<td class="num">${e.war}</td>`}<td class="dim">${fmtClock(e.t)}</td></tr>`).join('') : '';
  const matches = T && T.matches ? T.matches.map(m => {
    const nm = k => (m.p[k] ? `${m.win === k ? '<b class="hi">' : ''}${esc(m.names[k])}${m.win === k ? '</b>' : ''}` : (m.bye && k === 1 ? '<span class="dim">부전승</span>' : '<span class="dim">?</span>'));
    const res = m.bye ? '<span class="dim">부전승</span>' : m.win != null ? `${tourHpName(T)} ${m.hp ? m.hp.join(' : ') : '-'}${m.tie ? ` <span class="dim small">(동점 → ${tourStatName(T)} 낮은 쪽)</span>` : ''}` : m.at ? (m.at <= Date.now() ? '<b>진행 중</b>' : '대기') : '';
    return `<tr><td>${TOUR_STAGE(m.slot)}</td><td>${nm(0)} vs ${nm(1)}</td><td class="dim">${m.at ? fmtTime(m.at) : ''}</td><td>${res}</td></tr>`;
  }).join('') : '';
  const kindLive = k => T0 && tourKind(T0) === k && (T0.phase === 'entry' || T0.phase === 'run') ? ' <span class="liveDot" title="진행 중">●</span>' : '';
  adminShow(kind === 'debate' ? 'debate' : 'tourney', `<div class="picks tourKinds">${[['martial', '🥋 무술대회'], ['debate', '🗣 설전대회']].map(([k, t]) => `<button class="pick${k === kind ? ' on' : ''}" data-tk="${k}">${t}${kindLive(k)}</button>`).join('')}</div>
    <div class="adminCards">
    <div class="adminCard wide">
    <p><button id="atPractice">${kind === 'debate' ? '🗣' : '🥋'} 연습 경기 (100 vs 100)</button> <span class="dim small">컴퓨터와 ${SN0} 100 대 100으로 겨뤄요. 서버와 상관없고 기록·보상 없음</span></p>
    </div>
    <div class="adminCard wide">
    <p class="sub">지금 ${KN0}</p>
    ${T ? `<table class="stats tourStat">
      <tr><th>상태</th><td>${TOUR_PHASE[T.phase] || T.phase}${T.test ? ' <span class="hi">· 시험 대회 (공지 없음 · 관리자만 보임)</span>' : ''}</td></tr>
      <tr><th>신청 마감</th><td>${fmtTime(T.entryEnd)}${T.phase === 'entry' ? ` <span class="dim">(${R.max}명이 차면 바로 마감)</span>` : ''}</td></tr>
      <tr><th>신청</th><td>${T.entries.length}명${T.size ? ` · ${T.size === 8 ? '8강' : T.size === 4 ? '4강' : '결승'}` : ''}</td></tr>
      ${T.champ ? `<tr><th>우승</th><td><b class="hi">${esc(T.champ.name)}</b> · 준우승 ${esc(T.runner.name)}</td></tr>` : ''}
    </table>
    ${T.entries.length ? `<table class="stats tourList"><tr><th class="num">#</th><th>장수</th><th>세력</th>${T.phase === 'entry' ? '' : `<th class="num">${tourStatName(T)}</th>`}<th>신청</th></tr>${entries}</table>` : '<p class="dim">아직 신청한 장수가 없어요.</p>'}
    ${matches ? `<table class="stats tourList"><tr><th>단계</th><th>대진</th><th>시각</th><th>결과</th></tr>${matches}</table>` : ''}
    ${T && T.phase === 'done' && !T.hidden && Date.now() - (T.doneAt || 0) < TOUR_SHOW_DONE ? `<p><button id="atHide">${tourName(T)} 단추 내리기</button> <span class="dim small">${fmtClock((T.doneAt || 0) + TOUR_SHOW_DONE)}에 저절로 사라져요</span></p>` : ''}
    ${live ? `<p>보상 바꾸기 · 우승 금 <input id="apP0g" type="number" min="0" value="${C.prize[0].gold}" style="width:6em"> 명성 <input id="apP0m" type="number" min="0" value="${C.prize[0].merit}" style="width:4em"> 경험치 <input id="apP0x" type="number" min="0" value="${C.prize[0].warExp}" style="width:4em"><br>준우승 금 <input id="apP1g" type="number" min="0" value="${C.prize[1].gold}" style="width:6em"> 명성 <input id="apP1m" type="number" min="0" value="${C.prize[1].merit}" style="width:4em"> 경험치 <input id="apP1x" type="number" min="0" value="${C.prize[1].warExp}" style="width:4em"> <button id="apSave">보상 저장</button> <span class="dim small">(참가비는 못 바꿔요)</span></p>` : ''}
    ${T && T.phase === 'entry' ? `<p><button id="atCloseNow">지금 마감</button> <span class="dim small">신청 기간을 기다리지 않고 바로 마감하고 대진을 짜요 (${R.minN - 1}명 이하면 취소·환불)</span></p>` : ''}
    ${live ? '<p><button id="atCancel" class="danger">대회 취소</button> <span class="dim small">접수 중에 취소하면 참가비를 돌려줘요. 경기가 시작된 뒤에 취소하면 보상 없이 끝나요.</span></p>' : ''}`
      : otherLive ? `<p class="dim">지금은 ${tourName(T0)}가 진행 중이에요. 대회는 한 번에 하나만 열 수 있어요.</p>` : `<p class="dim">아직 연 ${KN0}가 없어요.</p>`}
    </div>
    ${live || otherLive ? '' : `<div class="adminCard wide">
    <p class="sub">${KN0} 열기</p>
    <p>신청 기간 <input id="atHours" type="number" min="0.02" max="48" step="0.5" value="${R.entryHours}" style="width:5em"> 시간
       · 마감 뒤 첫 경기까지 <input id="atGap" type="number" min="1" max="180" value="${R.gapMin}" style="width:5em"> 분</p>
    <p>참가비 금 <input id="atFee" type="number" min="0" value="${C.fee}" style="width:6em"> <button id="atDefault" class="mini">기본값</button> <span class="dim small">(금 ${fmt(R.fee)} · 우승 ${fmt(R.prize[0].gold)}·${R.prize[0].merit}·${R.prize[0].warExp} · 준우승 ${fmt(R.prize[1].gold)}·${R.prize[1].merit}·${R.prize[1].warExp})</span></p>
    <p>우승 금 <input id="atP0g" type="number" min="0" value="${C.prize[0].gold}" style="width:6em"> · 명성 <input id="atP0m" type="number" min="0" value="${C.prize[0].merit}" style="width:4.5em"> · ${SN0} 경험치 <input id="atP0x" type="number" min="0" value="${C.prize[0].warExp}" style="width:4.5em"></p>
    <p>준우승 금 <input id="atP1g" type="number" min="0" value="${C.prize[1].gold}" style="width:6em"> · 명성 <input id="atP1m" type="number" min="0" value="${C.prize[1].merit}" style="width:4.5em"> · ${SN0} 경험치 <input id="atP1x" type="number" min="0" value="${C.prize[1].warExp}" style="width:4.5em"></p>
    <p class="dim small">${SN0} ${R.minWar} 이상${R.factionMax ? ` · 한 세력 ${R.factionMax}명까지` : R.majority ? ' · 한 세력 과반 불가' : ' · 세력 제한 없음'} · ${R.max}명이 차면 바로 마감 · ${R.minN - 1}명 이하면 취소·환불 · 경기는 ${R.slotMin}분마다 한 경기</p>
    <p><label class="lockSw"><input type="checkbox" id="atTest"> 시험 대회</label> <span class="dim small">공지 없이 관리자만 보이고 신청도 관리자만 해요. 보상·환불 없음. 경기는 정해지면 1분 뒤 한꺼번에 (5분 간격 없음)</span></p>
    <p id="atBotsRow" hidden>시험 참가자 <input id="atBots" type="number" min="0" max="${R.max - 1}" value="${R.max - 1}" style="width:4em"> 명 <span class="dim small">(능력치 80~120 무작위, 늘 컴퓨터가 둬요)</span></p>
    <p><button id="atOpen">대회 열기</button></p>
    </div>`}
    </div>`, () => {
    if ($('#atDefault')) $('#atDefault').onclick = () => { $('#atFee').value = R.fee; [0, 1].forEach(k => { $(`#atP${k}g`).value = R.prize[k].gold; $(`#atP${k}m`).value = R.prize[k].merit; $(`#atP${k}x`).value = R.prize[k].warExp; }); }; // 참가비·보상 기본값으로 (2026-11-15)
    document.querySelectorAll('#adminMain [data-tk]').forEach(b => { b.onclick = () => tourneyAdminDialog(b.dataset.tk); }); // 무술대회 · 설전대회 고르기 (2026-11-18)
    $('#atPractice').onclick = () => tourOpenPractice(kind); // 연습 경기 (2026-11-15)
    if ($('#atTest')) $('#atTest').onchange = e => { $('#atBotsRow').hidden = !e.target.checked; };
    if ($('#atOpen')) $('#atOpen').onclick = async () => {
      const KN = KN0; // 탭 종류로 연다 (2026-11-15)
      const hours = +$('#atHours').value, gap = +$('#atGap').value, test = $('#atTest').checked, bots = +$('#atBots').value;
      const fee = +$('#atFee').value, prize = [0, 1].map(k => ({ gold: +$(`#atP${k}g`).value, merit: +$(`#atP${k}m`).value, warExp: +$(`#atP${k}x`).value }));
      const money = `\n참가비 금 ${fmt(fee)} · 우승 금 ${fmt(prize[0].gold)}·명성 ${prize[0].merit}·경험치 ${prize[0].warExp} · 준우승 금 ${fmt(prize[1].gold)}·명성 ${prize[1].merit}·경험치 ${prize[1].warExp}`;
      if (!confirm(test ? `시험 대회를 열까요?\n공지 없이 관리자만 보여요. 시험 참가자 ${bots}명.\n신청 ${hours}시간 · 마감 뒤 ${gap}분에 첫 경기${money}` : `${KN}를 열까요?\n모든 장수에게 공지가 가요.\n신청 ${hours}시간 · 마감 뒤 ${gap}분에 첫 경기${money}`)) return;
      if (await call('tourneyOpen', { hours, gap, test, bots, fee, prize, kind })) afterAdmin();
    };
    if ($('#apSave')) $('#apSave').onclick = async () => { const prize = [0, 1].map(k => ({ gold: +$(`#apP${k}g`).value, merit: +$(`#apP${k}m`).value, warExp: +$(`#apP${k}x`).value })); if (!confirm(`이 대회 보상을 바꿀까요?
우승 금 ${fmt(prize[0].gold)}·명성 ${prize[0].merit}·경험치 ${prize[0].warExp} / 준우승 금 ${fmt(prize[1].gold)}·명성 ${prize[1].merit}·경험치 ${prize[1].warExp}`)) return; if (await call('tourneyPrize', { prize })) afterAdmin(); }; // 진행 중 대회 보상 (2026-11-15)
    if ($('#atHide')) $('#atHide').onclick = async () => { if (!confirm(`모두의 화면에서 ${tourName(T)} 단추를 내릴까요? (결과는 이 관리 탭에서 계속 볼 수 있어요)`)) return; if (await call('tourneyHide')) afterAdmin(); };
    if ($('#atCloseNow')) $('#atCloseNow').onclick = async () => {
      if (!confirm(`신청을 지금 마감할까요? (${T.entries.length}명)${T.entries.length < R.minN ? `\n${R.minN}명이 안 돼서 대회가 취소되고 참가비를 돌려줘요.` : ''}`)) return;
      if (await call('tourneyCloseNow')) afterAdmin();
    };
    if ($('#atCancel')) $('#atCancel').onclick = async () => {
      if (!confirm(T.phase === 'entry' ? '대회를 취소할까요? 신청한 장수에게 참가비를 돌려줘요.' : '진행 중인 대회를 취소할까요? 남은 경기는 결과가 반영되지 않고, 보상도 없어요.')) return;
      if (await call('tourneyCancel')) afterAdmin();
    };
  });
}

// ===== 명성 순위 (오른쪽 위 "🏆 순위") =====
// 모든 장수의 명성 순위. 세계를 새로 받아 올 때마다(턴이 바뀔 때, 1분마다) 최신으로 바뀐다
// 명성 순위 표의 줄들: 상위 10명만. 내가 10위 밖이면 맨 아래에 내 줄을 따로 붙인다
function rankRows(list) {
  const isMe = g => g.id === MY_ID; // 소속을 바꿔 보여 줄 때도 나를 찾게 계정 id로
  const myIdx = list.findIndex(isMe);
  const shown = list.map((g, i) => [g, i]).filter(([, i]) => i < 10 || i === myIdx);
  return shown.map(([g, i]) => {
    const mine = isMe(g);
    return `${i >= 10 ? '<tr><td colspan="4" class="dim center">…</td></tr>' : ''}<tr class="${mine ? 'mine' : ''}"><td class="num">${i + 1}</td><td>${esc(g.name)}${flagOf(g.id)}${medalOf(g.id)}</td>
      <td>${g.faction ? `<span class="swatch" style="background:${factionById(g.faction).color}"></span>${esc(factionById(g.faction).name)}` : '<span class="dim">재야</span>'}</td>
      <td class="num">${fmt(g.merit)}</td></tr>`;
  }).join('');
}

function rankDialog() {
  if (!S || rankLocked()) return;
  const list = meritRanking(), rows = rankRows(list);
  openModal(`<h2>🏆 명성 순위 <span class="dim small">· ${dateText(S.turn)} · 상위 10명 (장수 ${list.length}명)</span></h2>
    ${list.length ? `<div class="adminScroll"><table class="stats rank members"><tr><th>순위</th><th>장수</th><th>세력</th><th>명성</th></tr>${rows}</table></div>` : '<p class="dim">아직 장수가 없어요.</p>'}
    <p class="dim">명성은 ${seasonNow() >= RULES.s9cmd.fromSeason ? '' : '수련을 뺀 '}명령마다 쌓이고, 전투에 이기면 많이 쌓여요.<br>천하통일 때 이 순위로 시즌을 마무리해요.</p>
    <div class="modalBtns"><button data-close class="main">닫기</button></div>`);
}

// 첫 화면: 지금 시즌 상태 (로그인 없이 서버에 물어본다)
// 시즌이 끝나고 새 시즌을 시작하기 전에는 관리자만 게임에 들어온다 (2026-10-27). 로그인과 아이디 정하기는 그때도 된다: 게시판을 쓸 수 있게 (2026-10-31)
let resting = false; // 시즌을 쉬는 중 (첫 화면에 감사 문구가 보이는 동안): 관리자도 게임·장수 만들기로 안 들어간다. 다음 시즌을 예약하거나 문을 열면 풀린다 (2026-12-28 기획자)
let preparing = 0; // 준비 중인 시즌 번호 (0 = 열려 있음)
// 시즌 준비 중 (문 닫힘, 2026-11-24 기획자): 관리자가 아니면 도움말·공명의 조언을 숨긴다. 다음 시즌 규칙이 미리 보이지 않게 (상단 메뉴는 첫 화면에도 보인다)
function syncPrepBtns() {
  const locked = PREP_HIDE && !!preparing && !IS_ADMIN;
  $('#helpBtn').hidden = locked || (!HELP_PUBLIC && !IS_ADMIN);
  $('#rankBtn').hidden = !RANK_PUBLIC && !IS_ADMIN;
  $('#aiBtn').hidden = true; // 2026-12-28 기획자: 시즌을 쉬는 동안 공명 단추 내림 (관리자도). 되살릴 때: locked || !((AI_PUBLIC && ME && ME.nickname) || IS_ADMIN) // 제갈량에게 묻기 (2026-11-19)
}
function applyLoginGate() {
  syncPrepBtns();
  const closed = resting || (preparing && !IS_ADMIN);
  if (closed) $('#tEnter').hidden = true; // 관리자가 아니면 들어갈 수 없다
  if (closed && $('#tMsg').textContent.includes('준비 중')) $('#tMsg').hidden = true; // 서버가 준 "준비 중" 안내(tMsg)와 겹치지 않게 (2026-11-18: 상태를 받기 전에 들어가려 하면 두 줄이 같이 떴다)
}
$('#tNotice').onclick = () => showTitlePopup(lastTitlePopup, true); // 첫 화면 [📢 공지]: 알림 창 다시 띄우기 (2026-11-16)
async function renderSeasonBadge() {
  const el = $('#tSeason');
  try {
    const s = await api('status');
    globalThis.PUBLIC_SEASON = s.season || 1; globalThis.PUBLIC_YEAR = s.startYear; // 로그인 전 도움말·특성 설명이 지금 시즌 기준으로 보이게 (rules.js seasonNow)
    if (NOTE_NEW !== !!s.noteNew) { NOTE_NEW = !!s.noteNew; renderNotes(); }
    if (XMAS_ON !== !!s.xmas) { XMAS_ON = !!s.xmas; if (!$('#title').hidden) xmasApply(); } // 크리스마스 테마 (2026-12-22, 관리 → 공지)
    lastTitlePopup = s.titlePopup || null; $('#tNoticeRow').hidden = !lastTitlePopup; // [📢 공지] 단추: 알림이 있을 때만
    showTitlePopup(s.titlePopup);
    preparing = s.preparing ? s.season + (s.unified ? 1 : 0) : 0; // 통일로 끝났으면 다음 시즌, 문을 닫아 둔 새 시즌이면 그 시즌
    const wasResting = resting; resting = Number(s.season) === 12 && !!s.preparing && !s.nextOpen;
    if (wasResting !== resting) try { bgmSync(); } catch (e) { /* 음악 준비 전 */ } // 쉬는 중이면 천통 곡으로
    if (wasResting && !resting && ME && ME.nickname) $('#tEnter').hidden = false; // 쉬는 중이 풀리면 [입장하기]를 다시 (막아야 하면 바로 아래에서 다시 숨긴다)
    applyLoginGate();
    const f = s.unified ? (s.winner || factionById(s.unified) || { name: '', color: 'transparent' }) : null; // 종료 여부는 서버의 통일 상태로 (2026-12-22 제보: 거병 세력이 기본 지도에 없어 '진행 중'으로 보였다)
    const note = s.nextOpen ? `<span class="tNext">📢 ${esc(openText(s.nextOpen)).replace(' · ', '<br>')}</span>` : ''; // 시즌 이름과 날짜 사이는 줄바꿈 (2026-11-06) // 다음 시즌 예고: 🛠 관리에서 예약한다 (2026-11-02)
    // 시즌 11 종료 후 첫 화면에는 감사 문구를 표시한다. 종료 상태와 명예의 전당 기록은 그대로 둔다.
    // 시즌 12 세계가 닫혀 있는 동안에도 이 문구만 흰 글씨로 보인다. 다음 시즌을 예약하거나 문을 열면 원래 안내로 (2026-12-28 기획자)
    const thanks = (Number(s.season) === 11 && !!s.unified) || resting;
    el.innerHTML = thanks ? '<span style="color:#fff">땅국지를 즐겨주신 장수분들<br>모두 감사드립니다.</span>'
      : f ? `🏆 시즌 ${s.season} 종료 · <span class="swatch" style="background:${f.color}"></span>${f.name ? esc(f.name) + ' ' : ''}천하통일` + (note ? `<br>${note}` : '')
      : s.preparing ? note // 문이 닫힌 시즌에는 예약 안내만 표시
      : s.paused && !s.waiting ? `⏸ 시즌 ${s.season} · 잠시 멈춤`
      : `<span class="tNow">⚔ 시즌 ${s.season}${s.scenario ? ' ' + esc(s.scenario) : ''} 진행 중</span><span class="tDate">${dateText(s.turn, s.startYear)}</span>`; // 첫 장수를 기다리는 중이어도 "진행 중"으로 보인다
  } catch (e) { el.innerHTML = ''; }
}

// ===== 명예의 전당 (첫 화면 아래) =====
// 시즌이 끝날 때마다 서버가 남긴 명성 상위 10명 (소속 = 가장 오래 몸담은 세력. 시즌 1은 그 기록이 없어 소속 칸을 안 보인다). 모두 접혀 있고, 시즌 제목을 누르면 펼쳐진다
// 첫 화면에는 단추 하나, 내용은 하위 페이지 (2026-11-01). HOF는 최신 시즌이 맨 앞
let HOF = [], hofCur = 0, hofStart = 0;
const hofPerPage = () => (innerWidth <= 700 ? 3 : 6); // 한 줄에 보이는 시즌 수. 다 들어가면 화살표를 숨긴다
const hofSw = c => (c ? `<span class="swatch" style="background:${c}"></span>` : '');
async function renderHof() {
  const box = $('#hof');
  if (!sb) return;
  const { data, error } = await sb.from('hall_of_fame').select('season,ended_at,winner,winner_color,turn,top,heroes,start_year,scenario,titles,rp:replay->cols').order('season', { ascending: false }); // replay(세력 변화 기록)는 다시 보기를 열 때만 따로 받는다
  if (error || !data || !data.length) { box.innerHTML = ''; return; }
  HOF = data;
  box.innerHTML = '<button class="hofEntry">🏆 명예의 전당</button>';
  box.querySelector('.hofEntry').onclick = () => { hofCur = 0; hofStart = 0; showScreen('hofPage'); hofMedalMode(false); scrollTo(0, 0); };
}
function hofRender() {
  hofMedal = false; $('#hofMedalBtn').classList.remove('on'); // 시즌 기록을 그리면 훈장 순위는 끝
  const n = hofPerPage();
  hofStart = Math.max(0, Math.min(hofStart, HOF.length - n));
  const shown = HOF.slice(hofStart, hofStart + n);
  $('#hofChips').innerHTML = shown.map((h, k) => `<button data-i="${hofStart + k}"${hofStart + k === hofCur ? ' class="on"' : ''}>시즌 ${h.season}</button>`).join('') + '<span class="blank"></span>'.repeat(n - shown.length);
  $('#chipPrev').hidden = $('#chipNext').hidden = HOF.length <= n;
  $('#chipPrev').disabled = hofStart === 0;
  $('#chipNext').disabled = hofStart + n >= HOF.length;
  const h = HOF[hofCur], heroes = h.heroes || [];
  // 명성 1위 훈장은 시즌 4부터 (2026-11-02). 상위 10명 표의 맨 위 한 명 (동점이면 서버가 먼저 임관한 장수를 맨 위에 둔다)
  const topMerit = h.season === 4 && h.top.length && h.top[0].merit > 0 ? [h.top[0]] : [];
  const isHero = name => heroes.some(x => x.name === name) || topMerit.some(x => x.name === name);
  const hasFaction = h.top.some(g => g.faction);
  // 훈장 칸: 시즌 4부터는 계정 기준 누적이 표에 저장된다. 그 전 시즌은 시즌 3에서 처음 받은 훈장뿐이라 개국공신이면 1
  const medals = g => g.medals ?? (isHero(g.name) ? 1 : 0);
  $('#hofView').innerHTML = `<div class="winCard"><span class="s">시즌 ${h.season}${h.scenario ? ` (${esc(h.scenario)})` : ''} · ${dateText(h.turn, h.start_year || 190)} 천하통일</span><span class="w">${hofSw(h.winner_color)} ${esc(h.winner || '?')}</span></div>
    <div class="hofScroll"><table class="hofTable2"><tr><th></th><th>이름</th>${hasFaction ? '<th>소속</th>' : ''}<th class="num">명성</th><th class="num">통솔</th><th class="num">무력</th><th class="num">지력</th></tr>${h.top.slice(0, 10).map((g, i) => `<tr${i === 0 ? ' class="top"' : ''}><td class="num">${i + 1}</td><td>${esc(g.name)}${medalBadge(medals(g))}</td>${hasFaction ? `<td>${g.faction ? `${hofSw(g.color)}<span class="fName">${esc(g.faction)}</span>` : '<span class="dim">-</span>'}</td>` : ''}<td class="num">${fmt(g.merit)}</td><td class="num">${g.lea ?? '-'}</td><td class="num">${g.war ?? '-'}</td><td class="num">${g.int ?? '-'}</td></tr>`).join('')}</table></div>
    ${heroes.some(x => !x.other) ? `<p class="hofHeroes"><span class="medal">${MEDAL}</span> ${h.season >= 11 ? "상위 10인" : h.season >= 5 ? "오호대장" : "개국공신"}: ${heroes.filter(x => !x.other).map(x => esc(x.name)).join(', ')}</p>` : ''}
    ${heroes.some(x => x.other) ? `<p class="hofHeroes"><span class="medal">${MEDAL}</span> 호적수: ${heroes.filter(x => x.other).map(x => esc(x.name)).join(', ')}</p>` : ''}<!-- 2026-12-06 기획자 (시즌 9부터) -->
    ${topMerit.length ? `<p class="hofHeroes"><span class="medal">${MEDAL}</span> 명성 1위: ${topMerit.map(x => esc(x.name)).join(', ')}</p>` : ''}
    ${HOF_NOTES[h.season] ? `<p class="hofNote dim">${esc(HOF_NOTES[h.season])}</p>` : ''}${h.rp || h.season >= HOF_MORE_FROM ? `<p class="replayRow">${h.rp ? '<button id="hofReplay" class="replayBtn">▶ 세력 변화 보기</button>' : ''}${h.season >= HOF_MORE_FROM ? ' <button id="hofMore" class="mini">더보기</button>' : ''}</p>` : ''}${hofTitles(h.titles)}`;
  if ($('#hofReplay')) $('#hofReplay').onclick = () => openReplay(h);
  if ($('#hofMore')) $('#hofMore').onclick = () => hofMoreDialog(h);
}

// 훈장 순위 (2026-11-11 시안 A): 명예의 전당 오른쪽 위 단추. 시즌 정산과 따로라 시즌 줄을 숨기고 이 표만 보여 준다
const MEDAL_RANK = true; // 훈장 순위 단추 보이기 (2026-11-11 숨김 → 2026-12-22 기획자: 다시 켬)
let hofMedal = false;
async function hofMedalMode(on) {
  hofMedal = on;
  // 2026-12-22 기획자: 훈장 순위에서도 시즌 메뉴를 그대로 보인다 (시즌을 누르면 그 시즌 기록으로). 훈장 순위 단추는 켜짐 표시, 다시 누르면 시즌 기록으로
  $('#hofMedalBtn').classList.toggle('ghost', !MEDAL_RANK); $('#hofMedalBtn').classList.toggle('on', on);
  if (on) document.querySelectorAll('#hofChips .on').forEach(b => b.classList.remove('on')); // 2026-11-14: hidden 속성은 전역 [hidden] { display: none !important }에 걸려 자리까지 사라졌다 → 클래스로 // 숨겨도 자리는 남아 현판이 가운데에 (style.css .medalBtn[hidden])
  if (!on) { hofRender(); return; }
  $('#hofView').innerHTML = '<p class="dim center">불러오는 중…</p>';
  let list = [];
  try { list = (await api('medalRank')).list || []; } catch (e) { $('#hofView').innerHTML = '<p class="bad center">불러오지 못했어요. 잠시 뒤에 다시 눌러 주세요.</p>'; return; }
  if (!hofMedal) return; // 그사이 돌아갔으면 그리지 않는다
  let rank = 0, prev = null;
  const rows = list.map((x, i) => { const n = x.seasons.length; if (n !== prev) { rank = i + 1; prev = n; } return `<tr${rank === 1 ? ' class="top"' : ''}><td class="num">${rank}</td><td>${esc(x.name)}</td><td>${medalBadge(n)}</td></tr>`; }).join('');
  $('#hofView').innerHTML = `<p class="medalHead">🎖 역대 훈장 순위</p>${list.length ? `<div class="hofScroll"><table class="hofTable2 medalTable"><tr><th></th><th>게임 아이디</th><th>훈장</th></tr>${rows}</table></div>` : '<p class="dim center">아직 훈장을 받은 사람이 없어요.</p>'}
    <p class="medalNote dim">시즌 3부터 5명씩(시즌 11은 10명) 주어지는 훈장. 훈장이 있는 아이디로 생성된 장수는 훈장 1개당 통무지 +${RULES.medalBonus}${RULES.medalBonusMax < Infinity ? ` (최대 +${RULES.medalBonusMax})` : ''}</p>`;
}

// 특별 타이틀 (2026-11-11, 시즌 6부터): 구분선 아래에 '경세지재 · 이름 (내정 170번)'. 서버가 시즌 끝에 저장한다 (hall_of_fame.titles)
const hofTitles = list => (list && list.length ? `<hr class="hofDiv"><ul class="hofTitles">${list.map(x => `<li><span class="tName">${esc(x.t)}</span><span class="tWho">${x.names.map(esc).join(', ')}</span><span class="tVal dim">${esc(x.label)}${x.n != null ? ` ${fmt(x.n)}${esc(x.unit)}` : ''}</span></li>`).join('')}</ul>` : '');

// ===== 세력 변화 보기 (2026-11-06): 시즌 5부터 서버가 남긴 성 주인 변화 기록(hall_of_fame.replay)을 지도로 다시 본다 =====
// replay = { cols, rows, endTurn, factions:[{id,name,color}], cities:[{id,name,x,y,grade,faction(처음 주인)}], links, log:[[턴, 성 id, 새 주인 id 또는 '']] }
// 명예의 전당 더보기 (2026-12-06 기획자, 훈장은 시즌마다 셀 수 있는 범위가 달라 넣지 않음): 명성 1~50위 이름·소속·명성·통무지. 시즌 9부터는 명예의 전당 표(top)에 50명이 들어 있고, 그 전 시즌은 서버가 보관 기록(시즌 3부터)에서 꺼낸다
const HOF_MORE_FROM = 3;
async function hofMoreDialog(h) {
  let list = h.top.length > 10 ? h.top : null;
  if (!list) {
    const b = $('#hofMore'); b.disabled = true;
    try { list = (await api('hallMore', { season: h.season })).list || []; } catch (e) { list = null; }
    b.disabled = false;
    if (!list || !list.length) { alert('기록을 불러오지 못했어요. 잠시 뒤에 다시 눌러 주세요.'); return; }
  }
  const rows = list.slice(0, 50).map((g, i) => `<tr${i === 0 ? ' class="top"' : ''}><td class="num">${i + 1}</td><td>${esc(g.name)}</td><td>${g.faction ? `${hofSw(g.color)}<span class="fName">${esc(g.faction)}</span>` : '<span class="dim">-</span>'}</td><td class="num">${fmt(g.merit)}</td><td class="num">${g.lea ?? '-'}</td><td class="num">${g.war ?? '-'}</td><td class="num">${g.int ?? '-'}</td></tr>`).join('');
  openModal(`<h2>시즌 ${h.season} 명성 순위 <span class="dim small">· 1~${Math.min(50, list.length)}위</span></h2>
    <div class="adminScroll"><table class="hofTable2"><tr><th></th><th>이름</th><th>소속</th><th class="num">명성</th><th class="num">통솔</th><th class="num">무력</th><th class="num">지력</th></tr>${rows}</table></div>
    <div class="modalBtns"><button data-close class="main">닫기</button></div>`);
}
async function openReplay(h) {
  const b = $('#hofReplay'); b.disabled = true;
  const { data, error } = await sb.from('hall_of_fame').select('replay').eq('season', h.season).single();
  b.disabled = false;
  if (error || !data || !data.replay) { alert('기록을 불러오지 못했어요. 잠시 뒤에 다시 눌러 주세요.'); return; }
  replayDialog(h, data.replay);
}
function replayDialog(h, R) {
  const F = Object.fromEntries([...R.factions, BANDIT].map(f => [f.id, f])), byId = Object.fromEntries(R.cities.map(c => [c.id, c]));
  const log = (R.log || []).slice().sort((a, b) => a[0] - b[0]), end = R.endTurn || (log.length ? log[log.length - 1][0] : 0);
  // 칸 크기: 창 너비에 맞춘다 (PC 46×30, 휴대폰은 더 작게)
  const GAP = 4, avail = Math.min(640, innerWidth - 32) - 40, cw = Math.max(26, Math.min(46, Math.floor((avail - GAP * (R.cols - 1)) / R.cols))), ch = Math.round(cw * 0.65);
  const W = R.cols * cw + (R.cols - 1) * GAP, H = R.rows * ch + (R.rows - 1) * GAP;
  const cx = c => c.x * (cw + GAP) + cw / 2, cy = c => c.y * (ch + GAP) + ch / 2;
  const lines = (R.links || []).map(l => [byId[l[0]], byId[l[1]]]).filter(([a, b]) => a && b)
    .map(([a, b]) => `<line x1="${cx(a)}" y1="${cy(a)}" x2="${cx(b)}" y2="${cy(b)}"/>`).join('');
  const cells = R.cities.map(c => `<div class="rpCity g${c.grade}" data-c="${esc(c.id)}" style="grid-column:${c.x + 1};grid-row:${c.y + 1}">${esc(c.name)}</div>`).join('');
  openModal(`<h2>🗺 세력 변화 <span class="dim small">· 시즌 ${h.season}${h.scenario ? ` (${esc(h.scenario)})` : ''}</span></h2>
    <div class="rpDate" id="rpDate"></div>
    <div class="rpWrap">
      <div class="rpMap"><svg width="${W}" height="${H}">${lines}</svg><div class="rpGrid" style="grid-template-columns:repeat(${R.cols},${cw}px);grid-template-rows:repeat(${R.rows},${ch}px)">${cells}</div></div>
      <div class="rpSide" id="rpSide"></div>
    </div>
    <div class="rpEvt" id="rpEvt"></div>
    <div class="rpCtl"><button id="rpPlay">▶</button><input type="range" id="rpSlider" min="0" max="${end}" value="0"><button id="rpSpeed">×1</button></div>
    <div class="modalBtns"><button data-close class="main">닫기</button></div>`, box => {
    $('#modalBox').classList.add('wideBox');
    const cell = {}; box.querySelectorAll('[data-c]').forEach(d => { cell[d.dataset.c] = d; });
    let turn = 0, timer = null, speed = 1;
    // t턴까지의 성 주인과, 세력이 성을 모두 잃은 턴 (멸망 순서대로 아래에서부터 쌓으려고, 2026-11-06)
    const ownersAt = t => {
      const o = Object.fromEntries(R.cities.map(c => [c.id, c.faction || ''])), n = {}, deadAt = {};
      for (const id in o) if (o[id]) n[o[id]] = (n[o[id]] || 0) + 1;
      for (const [tt, id, f] of log) {
        if (tt > t) break;
        const old = o[id]; o[id] = f;
        if (old) { n[old]--; if (!n[old]) deadAt[old] = tt; }
        if (f) { n[f] = (n[f] || 0) + 1; delete deadAt[f]; }
      }
      return { o, deadAt };
    };
    const draw = (t, flash) => {
      const { o, deadAt } = ownersAt(t);
      for (const c of R.cities) { const f = F[o[c.id]]; cell[c.id].classList.toggle('empty', !f); cell[c.id].style.background = f ? f.color : ''; }
      const changed = log.filter(e => e[0] === t);
      if (flash) for (const e of changed) { const d = cell[e[1]]; if (d) { d.classList.remove('flash'); void d.offsetWidth; d.classList.add('flash'); } }
      $('#rpDate').innerHTML = `${dateText(t, h.start_year || RULES.startYear)} <small>(${t}턴)</small>`;
      const cnt = {}; for (const id in o) if (o[id]) cnt[o[id]] = (cnt[o[id]] || 0) + 1;
      const max = Math.max(1, R.cities.length); // 막대 최대치 = 지도 전체 성 수 (2026-11-07, 그 전엔 1위 세력의 성 수)
      $('#rpSide').innerHTML = R.factions.slice().sort((a, b) => (cnt[b.id] || 0) - (cnt[a.id] || 0) || (deadAt[b.id] ?? -1) - (deadAt[a.id] ?? -1)).map(f => `<div class="rpRow${cnt[f.id] ? '' : ' dead'}"><span class="swatch" style="background:${f.color}"></span><span class="nm">${esc(f.name)}</span><span class="bar" style="width:${Math.round((cnt[f.id] || 0) / max * 60)}px;background:${f.color}"></span><span class="n">${cnt[f.id] || 0}</span></div>`).join('');
      $('#rpEvt').innerHTML = changed.filter(e => byId[e[1]]).map(e => `${esc(byId[e[1]].name)} → ${F[e[2]] ? esc(F[e[2]].name) : '공백지'}`).join(' · ') || '&nbsp;';
      $('#rpSlider').value = t;
    };
    const stop = () => { clearInterval(timer); timer = null; if ($('#rpPlay')) $('#rpPlay').textContent = '▶'; };
    const start = () => {
      if (turn >= end) turn = 0;
      $('#rpPlay').textContent = '⏸';
      timer = setInterval(() => { if (!$('#rpSlider')) return stop(); turn++; draw(turn, true); if (turn >= end) stop(); }, 200 / speed); // 창을 닫으면 멈춘다
    };
    $('#rpPlay').onclick = () => (timer ? stop() : start());
    $('#rpSlider').oninput = e => { turn = +e.target.value; draw(turn); };
    $('#rpSpeed').onclick = e => { speed = speed === 1 ? 2 : speed === 2 ? 4 : 1; e.target.textContent = `×${speed}`; if (timer) { stop(); start(); } };
    draw(0);
    start();
  });
}
// 명예의 전당 시즌별 맨 아랫줄 안내 (2026-11-03)
const HOF_NOTES = {};
$('#hofBack').onclick = () => (hofMedal ? hofMedalMode(false) : showTitle()); // 훈장 순위에서는 시즌 기록으로 돌아간다
$('#hofMedalBtn').onclick = () => hofMedalMode(!hofMedal);
$('#chipPrev').onclick = () => { hofStart -= hofPerPage(); hofRender(); };
$('#chipNext').onclick = () => { hofStart += hofPerPage(); hofRender(); };
$('#hofChips').onclick = e => { const b = e.target.closest('button'); if (b) { hofCur = +b.dataset.i; hofRender(); } };
// 휴대폰에서 아래로 스크롤할 때 주소창 높이 변화로 resize가 발생해도 훈장 순위를 닫지 않는다.
// 시즌 단추 개수가 달라지는 화면 폭 경계(700px)를 넘을 때만 시즌 기록을 다시 그린다.
let hofChipsPerPage = hofPerPage();
addEventListener('resize', () => {
  const now = hofPerPage();
  if (now === hofChipsPerPage) return;
  hofChipsPerPage = now;
  if (!$('#hofPage').hidden && !hofMedal) hofRender();
});

// ===== 턴 =====
// 턴 처리는 서버가 한다. 여기서는 세계를 다시 받아 와서 그린다
async function refresh() {
  if (busy) return;
  await call('state');
  if (!S || $('#game').hidden) return;
  render();
  renderLegend();
  renderAll();
  showWarns();
}

// ===== 예약표 =====
let slot = 0; // 예약표에서 고른 칸
const slotTime = i => turnAfter(now(), i);
// 밤 턴(rules.js night)인 칸은 예약표에서 어둡게: 바로 앞 시간이 밤이었던 턴 (지금은 01:15 ~ 07:00)
const isNightTurn = t => turnLengthAt(t - 1) === RULES.night.turnLength && RULES.night.turnLength !== RULES.turnLength;

// 고른 칸에 명령을 넣고, 다음 칸으로 넘어간다
let lastOrder = null; // 마지막으로 예약한 명령 ("빈 칸 채우기"에 쓴다)
// 천하통일로 시즌이 끝났는지 (2026-11-11): 명령 단추는 평소 모양 그대로 두고 창도 열리지만, 예약은 아무 일도 일어나지 않는다
const seasonOver = () => !!(S && S.unified);
// 시즌이 끝나면 명령 창의 [예약] 단추를 눌러도 아무 반응이 없다 (창도 닫히지 않는다). 각 단추의 onclick보다 먼저 가로챈다
document.addEventListener('click', e => {
  if (!seasonOver()) return;
  const b = e.target.closest && e.target.closest('#modalBox #mOk, #modalBox #exOk');
  if (b) { e.stopPropagation(); e.preventDefault(); }
}, true);
async function reserve(order) {
  if (seasonOver()) return;
  const at = slot;
  lastOrder = order;
  slot = Math.min(at + 1, RULES.queueSize - 1);
  if (!(await queueCall('order', { i: at, order }, q => { q[at] = order; }))) { slot = at; renderCommands(); }
}
async function clearSlot(i, next = false) {
  if (next) slot = Math.min(i + 1, RULES.queueSize - 1); // 칸 비우기 단추·단축키: 비운 뒤 다음 칸을 고른다 (2026-11-22 기획자, 명령 넣을 때와 같게)
  await queueCall('order', { i, order: null }, q => { q[i] = null; });
}

// 예약표 바꾸기는 서버 답을 기다리지 않고 화면에 먼저 보여 준다 (서버가 느려도 바로 보이게).
// 서버가 거절하면 서버가 돌려준 진짜 예약표로 되돌아간다. 여러 번 빠르게 누르면 마지막 답이 올 때 한 번만 맞춘다
// 서버가 몰리지 않게 요청은 한 번에 하나씩 차례로 보낸다 (화면에는 바로 보임)
let pendingOrders = 0;
let orderChain = Promise.resolve();
async function queueCall(action, payload, change) {
  if (seasonOver()) return false; // 시즌이 끝나면 예약표는 바뀌지 않는다
  change(me().queue);
  renderCommands();
  pendingOrders++;
  busy = true;
  let ok = false;
  try {
    const send = orderChain.then(() => api(action, payload));
    orderChain = send.catch(() => {});
    const d = await send;
    ok = !d.error;
    if (!ok || pendingOrders === 1) applyView(d);
    if (!ok) alert(d.error);
  } catch (e) {
    if (e.needLogin) { pendingOrders--; busy = pendingOrders > 0; await sessionLost(); return false; }
    alert('서버와 연결하지 못했어요: ' + (e.message || e));
  }
  pendingOrders--;
  busy = pendingOrders > 0;
  if (!ok && !busy) await call('state'); // 실패했으면 서버의 진짜 예약표를 다시 받아 온다
  if (!busy) renderCommands();
  return ok;
}

// 병기 사용 모드 (2026-11-29 기획자, 시즌 9부터): 예약 없이 바로. 나만 보는 설정
function siegeModeLabel(p) {
  return p.siegeMode === 'off' ? '미사용' : p.siegeMode === 'cond' ? '조건부' : '사용';
}
function siegeModeDialog() {
  const p = me(), t = Object.keys(SIEGE).find(k => p.siege && p.siege[k]);
  if (!t) return;
  const ram = t === '충차', cur = p.siegeMode || 'on', min = p.siegeMin || (ram ? SIEGE_MODE_DEFAULT.wall : SIEGE_MODE_DEFAULT.troops);
  const opt = (v, name, desc) => `<label class="opt"><input type="radio" name="smode" value="${v}"${cur === v ? ' checked' : ''}> <b>${name}</b> <span class="r dim">${desc}</span></label>`;
  openModal(`<h2>병기 설정 <span class="dim small">· ${t}${siegeDurText(p)}</span></h2>
    <p class="dim small">전투시 병기 사용 여부를 설정해요</p>
    <div class="opts">${opt('on', '사용', '')}${opt('off', '미사용', '')}${opt('cond', '조건부', '일정 수치 이상일 때만')}</div>
    <p>${ram ? '성 방어' : '상대 병력'} <input id="smMin" type="number" min="1" value="${min}" style="width:7em"> ${ram ? '이상' : '명 이상'}</p>
    <div class="modalBtns"><button data-close>취소</button><button id="smOk" class="main">확인</button></div>`, box => {
    const sync = () => { box.querySelector('#smMin').disabled = box.querySelector('input[name=smode]:checked').value !== 'cond'; };
    box.querySelectorAll('input[name=smode]').forEach(r => { r.onchange = sync; });
    sync();
    $('#modalBox').classList.add('smBox'); // 가로 폭 줄이기 (2026-11-29)
    box.querySelector('#smOk').onclick = async () => {
      const mode = box.querySelector('input[name=smode]:checked').value;
      if (await call('siegeMode', { mode, min: box.querySelector('#smMin').value })) { closeModal(); renderAll(); }
    };
  });
}

// 방어 모드 (예약 없이 바로)
async function onDefense() {
  await call('defense');
  renderAll();
}

// ===== 명령 창 (작은 대화 상자) =====
function openModal(html, onMount) {
  $('#modalBox').classList.remove('tourModal', 'helpBox'); // helpBox: 새 도움말 높이 고정 (2026-11-25) // 무술대회 창에서 바로 다른 창으로 넘어가도 넓이가 남지 않게
  $('#modalBox').innerHTML = typeof cmdWord === 'function' && S ? cmdWord(html) : html; // 빈 땅 시작: 대도독 → 군주 (2026-12-15)
  $('#modal').hidden = false;
  $('#modalBox').querySelectorAll('[data-close]').forEach(b => { b.onclick = closeModal; });
  if (onMount) onMount($('#modalBox'));
  numberPicks();
}
function closeModal() { const bc = document.getElementById('boardCover'); if (bc) bc.remove(); const op = document.getElementById('ofPop'); if (op) op.remove(); closePickMap(); $('#modal').hidden = true; $('#modalBox').innerHTML = ''; $('#modalBox').classList.remove('wideBox', 'adminBox', 'recBox', 'memberBox', 'playerBox', 'tourModal', 'boardBox', 'aiBox', 'smBox'); } // tourModal: 무술대회 창 넓이 (2026-11-15: 안 지워서 게시판이 넓어졌음)

// 대화 상자 공통: 목록에서 하나 고르고 예약하기
// 비용 줄 (2026-11-14 기획자): "금 200 / 1,500" = 드는 값 / 지금 가진 값. 지금 모자라면 가볍게 "부족" 표시만 (예약이라 실행 때 모일 수도 있다)
const costLine = (label, cost, have, note = '') => `<span class="costLine${cost != null && have < cost ? ' short' : ''}">${label} <b class="hi">${cost == null ? '-' : fmt(cost)}</b> / ${fmt(have)}${note ? ` <span class="dim small">(${note})</span>` : ''}${cost != null && have < cost ? ' <span class="shortTag">부족</span>' : ''}</span>`;
// foot: 단추 줄 왼쪽에 쓰는 비용 줄 (2026-11-14, costLine)
function pickDialog(title, intro, opts, okText, onOk, extra = '', optsClass = '', foot = '') { // optsClass: 'narrow'면 선택 줄의 가로 폭을 줄인다 (출진·이동·수송, 2026-11-08)
  openModal(`
    <h2>${title} <span class="dim small">· ${dateText(S.turn + 1 + slot)} (${fmtClock(slotTime(slot))}) 턴에 예약</span></h2>
    ${intro}
    ${opts && pickIds(opts).length ? `<div class="pickHead"><span class="dim small">${pickIds(opts).length}곳 중에서 고르세요</span><button type="button" id="pickMapBtn">지도</button></div>` : ''}
    ${opts ? `<div class="opts${optsClass ? ' ' + optsClass : ''}">${opts}</div>` : '<p class="bad">고를 수 있는 대상이 없어요. (이 턴에 있을 성 기준)</p>'}
    ${extra}
    <div class="modalBtns">${foot ? `<div class="costFoot">${foot}</div>` : ''}<button data-close>취소</button><button id="mOk" class="main" disabled>${okText}</button></div>`, box => {
    box.querySelectorAll('input[name=tgt]').forEach(r => { r.onchange = () => { $('#mOk').disabled = false; }; });
    if (box.querySelector('input[name=tgt]:checked')) $('#mOk').disabled = false;
    $('#mOk').onclick = () => { const v = box.querySelector('input[name=tgt]:checked'); if (onOk(v.value, box) !== false) closeModal(); };
    const mb = $('#pickMapBtn');
    if (mb) mb.onclick = () => {
      const cur = box.querySelector('input[name=tgt]:checked');
      pickMap(title === '군량 수송' ? '수송할 성' : `${title}할 성`, pickIds(opts), cityAtSlot(me(), slot).id, cur && cur.value, id => {
        const r = box.querySelector(`input[name=tgt][value="${id}"]`);
        if (!r) return;
        r.checked = true; $('#mOk').disabled = false; r.dispatchEvent(new Event('change', { bubbles: true })); // 비용 줄 등이 따라 바뀌게 (2026-11-15)
        r.closest('.opt').scrollIntoView({ block: 'nearest' });
      });
    };
  });
}

// ===== 지도로 고르기 (2026-11-10): 성을 고르는 창(출진·이동·군량 수송·첩보·파괴·유언)의 [지도] 단추 =====
// 명예의 전당 세력 변화 보기와 같은 간략 지도를 창 위에 한 겹 더 띄운다. 고를 수 있는 성만 밝게(점선), 지금 있는 성은 흰 테두리.
// 성을 누르면 팝업이 닫히고 목록에서 그 성이 골라진다
const pickIds = opts => { const ids = [...opts.matchAll(/name="tgt" value="([^"]+)"/g)].map(m => m[1]).filter(id => !id.startsWith('sup:')); return ids.length && ids.every(id => MAP.cities.some(c => c.id === id)) ? ids : []; }; // 토벌 선택지(sup:)는 지도에서 빼고 센다 (2026-12-14)
function closePickMap() { const c = document.getElementById('pickMap'); if (c) c.remove(); }
function pickMap(title, ids, homeId, picked, onPick, o = {}) { // o.homeLabel: 흰 테두리 성 설명, o.onHome: 흰 테두리 성을 누르면 (보급 지도, 2026-11-18)
  closePickMap();
  const byId = Object.fromEntries(MAP.cities.map(c => [c.id, c]));
  const GAP = 4, avail = Math.min(640, innerWidth - 32) - 40, cw = Math.max(26, Math.min(46, Math.floor((avail - GAP * (MAP.cols - 1)) / MAP.cols))), ch = Math.round(cw * 0.65);
  const W = MAP.cols * cw + (MAP.cols - 1) * GAP, H = MAP.rows * ch + (MAP.rows - 1) * GAP;
  const cx = c => c.x * (cw + GAP) + cw / 2, cy = c => c.y * (ch + GAP) + ch / 2;
  const lines = (MAP.links || []).map(l => [byId[l[0]], byId[l[1]]]).filter(([a, b]) => a && b).map(([a, b]) => `<line x1="${cx(a)}" y1="${cy(a)}" x2="${cx(b)}" y2="${cy(b)}"/>`).join('');
  const cells = MAP.cities.map(c => { const f = factionOf(c);
    return `<div class="rpCity g${c.grade}${f ? '' : ' empty'}${ids.includes(c.id) ? ' can' : ''}${c.id === homeId ? ' home' : ''}${c.id === picked ? ' picked' : ''}" data-c="${esc(c.id)}" style="grid-column:${c.x + 1};grid-row:${c.y + 1};${f ? `background:${f.color}` : ''}">${esc(c.name)}</div>`; }).join('');
  const cover = document.createElement('div');
  cover.id = 'pickMap';
  cover.innerHTML = `<div class="win pmBox"><h2>${esc(title)} <span class="dim small">· 성을 누르면 골라져요</span></h2>
    <div class="rpMap pmMap"><svg width="${W}" height="${H}">${lines}</svg><div class="rpGrid" style="grid-template-columns:repeat(${MAP.cols},${cw}px);grid-template-rows:repeat(${MAP.rows},${ch}px)">${cells}</div></div>
    <div class="pmLegend">${homeId ? `<span><i class="pmHome"></i>${esc(o.homeLabel || '지금 있는 성')}</span>` : ''}<span><i class="pmCan"></i>고를 수 있는 성</span></div>
    <div class="modalBtns"><button type="button" data-pm-close>닫기</button></div></div>`;
  document.body.appendChild(cover);
  cover.querySelector('[data-pm-close]').onclick = closePickMap;
  outsideClose(cover, closePickMap);
  cover.querySelectorAll('.rpCity.can').forEach(d => { d.onclick = () => { closePickMap(); onPick(d.dataset.c); }; });
  if (o.onHome && homeId) { const h = cover.querySelector(`.rpCity[data-c="${homeId}"]`); if (h) { h.style.cursor = 'pointer'; h.onclick = () => { closePickMap(); o.onHome(); }; } }
}

// 성의 수비 부대 글: 우리 세력 성이면 모두 보여 주고, 다른 세력 성이면 수비대·장수 모두 있는지만 (2026-11-04, 그 전엔 수비대장은 자세히)
// 첩보가 유효한 성은 수비 장수도 이름·병종·병력까지 (2026-10-30)
// 관리자 장수는 모든 성을 첩보한 것처럼 본다 (2026-11-20 기획자: 게임 흐름 파악용. 서버도 관리자에게는 성·장수 정보를 숨기지 않는다)
const ADMIN_SEE_ALL = true; // 2026-12-14 기획자: 다시 켬 (옾풍 감시용). 2026-11-25 기획자: 관리자 장수도 일반 장수처럼 첩보로만 (서버 api.js ADMIN_SEE_ALL과 같이)
const seeAll = () => ADMIN_SEE_ALL && !!IS_ADMIN;
// link: 성 정보의 수비 칸에서는 장수 이름을 누르면 장수 정보 창 (2026-11-22 기획자, 이름이 보이는 사람만). 출진 창은 고르는 목록이라 링크 없음
function defenseText(c, defs, sep, link = false) {
  const ours = c.faction === me().faction || !!(S.cities[c.id] || {}).spied || !!(S.cities[c.id] || {}).here || seeAll(); // here: 재야가 머무는 성 (2026-11-25)
  const out = ours ? defs.map(d => (d.guard ? `<span class="guardDef">${esc(d.name)} · ${fmt(d.troops)}</span>` : `${link && d.ref && S.generals[d.ref.id] ? `<button class="link${d.ref.id === MY_ID ? ' mine' : ''}" data-gid="${esc(d.ref.id)}">${esc(d.name)}</button>` : esc(d.name)} · ${d.type} ${fmt(d.troops)}`)) : []; // 수비대장은 살짝 회색 (2026-11-06)
  if (!ours && defs.some(d => d.guard)) out.push('<span class="guardDef">수비대 있음</span>'); // 첩보가 없으면 수비대도 있는지만 (2026-11-04)
  if (!ours && defs.some(d => !d.guard)) out.push('장수 수비 있음');
  return out.join(sep);
}

function attackDialog() {
  const p = me(), from = cityAtSlot(p, slot), me1 = unitOf(p);
  const rows = attackTargetsFrom(from.id, p.faction).map(c => {
    const f = factionById(c.faction);
    const defs = defendersOf(c);
    const d = defs[0];
    const hidden = defs.length > 0 && !(S.cities[c.id] || {}).spied && !(S.cities[c.id] || {}).here && !seeAll(); // 2026-11-04 수비대 병력도 첩보가 있어야 안다. // 장수가 지키면 병력을 몰라 예상할 수 없다 (첩보가 유효하면 안다, 2026-10-30)
    // 다른 세력 성의 방어는 첩보가 있어야 안다 (2026-10-26)
    const wall = c.faction ? S.cities[c.id].wall : 0, seen = wall !== undefined;
    // 맨 앞에서 요격할 부대와 맞붙었을 때를 비교한다 (상성 포함, 지금 기준. 수비대장만 있을 때)
    const can = d && me1.type && !hidden && seen;
    const mine = can ? attackPower(me1, d) : 0, def = can ? defensePower(d, wall, me1) / (1 - wallCut(wall)) : 0; // 방어도 피해 감소를 수비 쪽 세기로 쳐서 비교 (2026-11-06)
    // 공백지는 무혈입성, 수비 부대가 있으면 전투력 비교 (모르면 ?), 수비 부대 없는 세력 성은 아래에서 성벽으로 판단
    let guess = !c.faction ? '무혈입성' : !can ? '?' : mine > def * 1.2 ? '유리' : mine < def * 0.8 ? '불리' : '비슷';
    let cls = guess;
    // 지키는 부대가 없는 세력 성: 성벽(방어)을 이번에 다 깎을 수 있는지 (지금 병력 기준)
    if (seen && !d && c.faction) {
      const lo = Math.max(1, Math.floor(p.troops * RULES.siegeRate.min)), hi = Math.max(1, Math.floor(p.troops * RULES.siegeRate.max));
      [guess, cls] = !p.troops ? ['?', '?'] : wall <= lo ? ['점령 가능', '유리'] : wall <= hi ? ['점령할 수도', '비슷'] : [`성벽 ${Math.ceil(wall / ((lo + hi) / 2))}번쯤`, '불리'];
    }
    return `<label class="opt"><input type="radio" name="tgt" value="${c.id}">
      <span class="swatch" style="background:${f ? f.color : 'var(--empty)'}"></span>
      <b>${esc(c.name)}</b> <span class="dim">${f ? esc(f.name) : '공백지'}</span>${allyTag(c)}${policyAtkTag(c)}${marchMult(from, c) > 1 ? ` <span class="bad small"${farTwoTurn(from, c) ? ' title="2턴: 이번 칸에 출발, 다음 칸(행군)에 도착해 전투"' : ''}>(먼 길)</span>` : ''}
      <span class="r">${defs.length ? (!hidden && defs.length > 1 ? `${defenseText(c, defs.slice(0, 1), ', ')} 외 ${defs.length - 1}부대` : defenseText(c, defs, ', ')) /* 2026-12-14 기획자: 첩보로 보이면 맨 앞 부대 + 나머지 수만 (전체는 성 정보 수비 칸) */ : c.faction ? `방어부대 없음 · 방어 ${seen ? fmt(wall) : '?'}` : '방어부대 없음'} · <span class="g-${cls}">${guess}</span></span></label>`;
  }).join('');
  // 토벌 (2026-12-14 기획자): 이 성을 최근 약탈한 재야 부대마다 선택지 하나 (서버가 이름·약탈한 턴·병력을 알려 준다)
  const supL = typeof suppressOn === 'function' && suppressOn() && from.faction === p.faction && S.suppress && Array.isArray(S.suppress[from.id]) ? S.suppress[from.id] : [], supN = supL.length, SR = RULES.raid.suppress;
  const supGuess = d => { if (!me1.type || !p.troops) return '?'; const a = attackPower(me1, d), b = defensePower(d, 0, me1); return a > b * 1.2 ? '유리' : a < b * 0.8 ? '불리' : '비슷'; };
  const supRow = supL.map(d => { const ago = d.at != null ? S.turn - d.at : null, g = supGuess(d); return `<label class="opt"><input type="radio" name="tgt" value="sup:${esc(d.id)}">
      <span class="swatch" style="background:${(factionById(from.faction) || {}).color || 'var(--empty)'}"></span>
      <b>${esc(from.name)}</b> <span class="hi">토벌</span> ${esc(d.name)} 부대 <span class="dim">(${ago == null ? '최근' : ago <= 0 ? '이번 달' : ago + '달 전'} 약탈)</span>
      <span class="r"><span class="g-${g}">${g}</span></span></label>`; }).join('');
  pickDialog('출진', `<p>${esc(from.name)}에서 병력 전부를 이끌고 바로 옆 성을 칩니다. 그 턴에 바로 전투가 벌어지고, 지키는 부대가 없거나 모두 물리치면 성벽(방어)을 공격해요. 방어가 0이 되면 점령해요.</p>
    <p class="dim">지금 ${p.unitType || '병사 없음'} ${fmt(p.troops)} · 예상은 지금 병력 기준</p>${supN ? `<p class="small">⚔ <b class="hi">토벌</b>: ${esc(josa(from.name, '을를'))} 약탈한 재야 부대와 싸워요. 금·군량 절반 · 전멸시키면 그 재야는 ${SR.ban}턴 동안 모병·약탈 금지</p>` : ''}`,
  supRow + rows, '예약', v => reserve(String(v).startsWith('sup:') ? { cmd: 'attack', to: from.id, target: String(v).slice(4), sup: true } : { cmd: 'attack', to: v }), '', 'narrow', attackFoot(1));
  // 고른 성이 먼 길이면 왼쪽 아래 금·군량도 배로 (2026-11-15 기획자: 교지를 고르면 20 → 40)
  $('#modalBox').addEventListener('change', e => {
    if (e.target.name !== 'tgt') return;
    const sup = String(e.target.value).startsWith('sup:'), c = sup ? from : cityById(e.target.value), ft = $('#modalBox .costFoot');
    if (c && ft) ft.innerHTML = attackFoot(sup ? RULES.raid.suppress.cost : marchMult(from, c)); // 토벌은 절반
  });
  function attackFoot(m) {
    return costLine('금', Math.round(attackGoldOf(p.troops) * m), p.gold, `병력 1,000당 ${RULES.attackGold.per1000}${m > 1 ? ` · 먼 길 ×${m}` : m < 1 ? ' · 토벌 절반' : ''}`) + costLine('군량', Math.round(marchFood(p.troops, p.faction, p) * m), (S.cities[from.id] || {}).food || 0, `병력 × ${RULES.marchFoodRate}${traitOf(p.faction).food ? ` · 세력 특성 ${Math.round(traitOf(p.faction).food * 100)}%` : ''}${leaFoodCut(p) ? ` · 통솔 -${Math.round(leaFoodCut(p) * 100)}%` : ''}${gTrait(p).marchFood ? ` · ${gTrait(p).name} -${Math.round(gTrait(p).marchFood * 100)}%` : ''}${m > 1 ? ` · 먼 길 ×${m}` : ''}`);
  }
}

// 고른 칸이 실행될 때의 병종: 그 앞 칸에 예약한 징병이 있으면 그 병종, 없으면 지금 병종
function unitAtSlot(p, i) {
  const d = p.queue.slice(0, i).reverse().find(o => o && o.cmd === 'draft' && o.who !== 'guard'); // 수비대장 징병은 내 병종과 상관없다
  return d ? d.unit : p.unitType;
}

// '병과 고정' 스위치 (2026-10-30): 켜 두면 징병을 누르자마자 그 칸 때의 병종으로 예약 (병종 고르는 창 없이). 이 브라우저에 기억
const DRAFT_LOCK_KEY = 'ddang-draft-lock';
let draftLock = false;
try { draftLock = localStorage.getItem(DRAFT_LOCK_KEY) === '1'; } catch (e) { /* 저장소를 못 쓰면 꺼진 채 */ }
// 수비대도 병과처럼 고정할 수 있다 (2026-11-14 기획자): 고정 대상 = 이 칸 앞의 마지막 징병 예약(수비대 징병이면 '수비대'),
// 없으면 이 브라우저에서 마지막으로 한 징병이 수비대였을 때 '수비대', 아니면 지금 병사가 있을 때 지금 병종
const DRAFT_LAST_KEY = 'ddang-draft-last', GUARD_UNIT = '수비대';
const draftLockUnit = (p, at) => {
  const q = p.queue.slice(0, at).reverse().find(o => o && o.cmd === 'draft');
  if (q) return q.who === 'guard' ? GUARD_UNIT : q.unit;
  let last = ''; try { last = localStorage.getItem(DRAFT_LAST_KEY) || ''; } catch (e) { /* 없음 */ }
  if (last === 'guard') return GUARD_UNIT;
  return p.troops > 0 ? p.unitType : null;
};
// 재야 모병의 고정 병종 (2026-12-14): 수비대·2티어는 빼고
const roninLockUnit = (p, at) => { const u = draftLockUnit(p, at); return u && u !== GUARD_UNIT && !unitTier2(u) ? u : null; };
// 징병을 한 번 하면 병과 고정을 자동으로 켠다 (2026-11-14 기획자)
const draftReserve = unit => { draftLock = true; try { localStorage.setItem(DRAFT_LAST_KEY, unit === GUARD_UNIT ? 'guard' : 'own'); localStorage.setItem(DRAFT_LOCK_KEY, '1'); } catch (e) { /* 이번만 */ } reserve(unit === GUARD_UNIT ? { cmd: 'draft', unit: GUARD_UNIT, who: 'guard' } : { cmd: 'draft', unit }); };
// 징병 창 예상치 옆 보너스 글: '(치안 불안 -15% · 인망 +12% · 자웅일대검 +6%)' (2026-12-18 기획자: 예상 병력에 특성·보물 반영)
const draftBonusNote = (list, rate = 1) => { const a = [...(rate < 1 ? [`치안 불안 -${Math.round((1 - rate) * 100)}%`] : []), ...list.map(([n, v]) => `${esc(n)} +${Math.round(v * 100)}%`)]; return a.length ? ` <span class="dim small">(${a.join(' · ')})</span>` : ''; };
function draftDialog() {
  const p = me(), from = cityAtSlot(me(), slot), cur = unitAtSlot(p, slot);
  if (isRonin(p)) { // 재야 모병 (2026-11-24, 시즌 9부터): 1티어만, 징병의 60% (2026-11-25, 75%에서), 치안 안 깎음
    const rLock = roninLockUnit(p, slot);
    if (draftLock && rLock && !suppressBanLeft(p, null)) { draftReserve(rLock); return; } // 병과 고정 (2026-12-14 기획자: 모병도)
    const R = RULES.roninArmy, [b0, b1] = draftBase(effStats(p)), bonus = draftMeritBonus(p.merit);
    const rl = draftBonuses(p, from, null), rm = 1 + rl.reduce((a, x) => a + x[1], 0);
    const lo = Math.floor((b0 + bonus) * R.draftRate * rm), hi = Math.floor((b1 + bonus) * R.draftRate * rm), sn = k => STATS.find(s => s.key === k).name;
    const ropts = unitTypesNow().filter(t => !unitTier2(t)).map(t => { const u = UNIT_TYPES[t]; return `<label class="opt"><input type="radio" name="tgt" value="${t}"${t === cur ? ' checked' : ''}>
      <b>${t}</b> <span class="dim">${sn(u.stat)} ${effStats(p)[u.stat]}</span><span class="r dim">${u.beats}에 강함</span></label>`; }).join('');
    pickDialog('모병', `<p>${esc(from.name)}에서 의병 <b class="hi">${fmt(lo)}~${fmt(hi)}</b>명을 모읍니다${draftBonusNote(rl)}. (징병의 ${Math.round(R.draftRate * 100)}% · 성 치안은 깎지 않아요)</p>
      ${p.troops > 0 ? `<p>현재 <b class="hi">${p.unitType} ${fmt(p.troops)}</b>/${fmt(troopsMax(p))} · 다른 병종을 모으면 지금 병력은 해산해요.</p>` : ''}
      <p class="dim">병사는 개인 군량을 먹어요 (지금 ${fmt(p.food || 0)}/${fmt(R.foodMax)}). 임관하면 병력은 그대로, 개인 군량은 사라져요.</p>${suppressBanLeft(p, null) ? `<p class="bad">토벌당한 뒤라 ${suppressBanLeft(p, null)}턴 동안 모병할 수 없어요.</p>` : ''}`,
      ropts, '예약', t => { if (p.troops > 0 && cur && t !== cur && !confirm(`${t}을 모으면 그때 있는 ${cur} 병력은 모두 해산해요. 예약할까요?`)) return false; draftReserve(t); }, '', '', costLine('금', RULES.myGoldCost.draft, p.gold));
    return;
  }
  const lockUnit = draftLockUnit(p, slot);
  if (draftLock && lockUnit && !(unitTier2(lockUnit) && from.grade < RULES.tier2.gradeMin)) { draftReserve(lockUnit); return; } // 2티어는 대도시가 아니면 창을 띄운다
  const bonus = draftMeritBonus(p.merit), [b0, b1] = draftBase(effStats(p));
  const pRate = peaceDraft((S.cities[from.id] || {}).peace ?? 100), dl = draftBonuses(p, from, null), dm = 1 + dl.reduce((a, x) => a + x[1], 0), cav = isRonin(p) ? 0 : traitOf(p.faction).cavalryDraft || 0;
  const lo = Math.floor((b0 + bonus) * pRate * dm), hi = Math.floor((b1 + bonus) * pRate * dm);  const statName = k => STATS.find(s => s.key === k).name;
  const gcs = S.cities[from.id] || {}, gNow = gcs.guard || 0, gMax = RULES.guardMax[from.grade], gFull = false; // 이 성 수비대장. 2026-11-11부터 방어 모드 장수가 꽉 차도 수비대 징병이 된다
  // 2티어 병종 (2026-11-24, 시즌 9부터): 대도시 이상 성에서만 (아니면 흐리게), 금 500. 승급: 지금 병력을 같은 계통 2티어로 (1,000명당 250)
  const T2 = RULES.tier2, bigCity = from.grade >= T2.gradeMin;
  const optOf = t => {
    const u = UNIT_TYPES[t], t2 = unitTier2(t), off = t2 && !bigCity;
    const weak = Object.keys(UNIT_TYPES).find(k => !UNIT_TYPES[k].base && UNIT_TYPES[k].beats === unitFam(t));
    return `<label class="opt${off ? ' dim' : ''}"><input type="radio" name="tgt" value="${t}"${t === cur && !off ? ' checked' : ''}${off ? ' disabled data-off="1"' : ''}>
      <b>${t}</b> <span class="dim">${statName(u.stat)} ${effStats(p)[u.stat]}</span>
      <span class="r dim">${t2 ? u.desc + '<br>' : ''}${u.beats}에 강함 · ${weak}에 약함</span></label>`;
  };
  // 기본 병종 · 정예 병종 탭 (2026-11-24 기획자: 정예는 따로, 창 안에서 전환)
  const baseOpts = unitTypesNow().filter(t => !unitTier2(t)).map(optOf).join('');
  const eliteOpts = unitTypesNow().filter(unitTier2).map(optOf).join('') + (() => {
    const up = cur && p.troops > 0 && !unitTier2(cur) ? unitUp(cur) : null;
    if (!up) return '';
    const off = !bigCity;
    return `<label class="opt${off ? ' dim' : ''}"><input type="radio" name="tgt" value="up:${up}"${off ? ' disabled data-off="1"' : ''}>
      <b>⬆ 승급</b> <span class="dim">${cur} → ${up} · 금 ${fmt(upgradeCost(p.troops))}</span>
      <span class="r dim">병력 ${fmt(p.troops)}명 그대로<br>1,000명당 ${T2.upPer1000}</span></label>`;
  })();
  const hasElite = !!eliteOpts, startElite = hasElite && unitTier2(cur);
  const opts = hasElite ? `<div data-dtab="base"${startElite ? ' hidden' : ''}>${baseOpts}</div><div data-dtab="elite"${startElite ? '' : ' hidden'}><p class="dim small">정예 병종은 대도시 이상 성에서만 모으고 승급할 수 있어요 · 금 ${fmt(T2.gold)}${T2.food !== 1 ? ` · 군량 ${T2.food}배` : ""}</p>${eliteOpts}</div>` : baseOpts;
  const tabsHtml = hasElite ? `<div class="helpTabs" id="draftTabs"><button type="button" data-dt="base"${startElite ? '' : ' class="on"'}>기본</button><button type="button" data-dt="elite"${startElite ? ' class="on"' : ''}>정예</button></div>` : '';
  pickDialog('징병', `<p>${esc(from.name)}에서 병사 <b class="hi">${fmt(lo)}~${fmt(hi)}</b>명을 모읍니다${draftBonusNote(dl, pRate)}${cav ? ` <span class="dim small">(기병은 +${Math.round(cav * 100)}% 더)</span>` : ''}. 병종마다 전투력에 쓰는 능력치가 달라요.</p>
    ${p.troops > 0 ? `<p id="draftHave">현재 <b class="hi">${p.unitType} ${fmt(p.troops)}</b>/${fmt(troopsMax(p))}</p>` : ""}    <p class="dim" id="draftNow">${p.troops > 0 ? `다른 병종을 모으면 지금 병력은 모두 해산해요.` : '병사가 없어요. 병종을 골라 새로 모아요.'}</p>${tabsHtml}`,
  opts, '예약', (t, box) => {
    if (box.querySelector('#draftGuard').checked) { // 수비대장 징병 (2026-11-04)
      draftReserve(GUARD_UNIT); // 2026-11-14: 수비대는 병종 없음
      return;
    }
    if (t.startsWith('up:')) { reserve({ cmd: 'draft', unit: t.slice(3), upgrade: true }); return; } // 승급 (2026-11-24)
    if (p.troops > 0 && cur && t !== cur && !confirm(`${t}을 모으면 그때 있는 ${cur} 병력은 모두 해산해요. 예약할까요?`)) return false;
    draftReserve(t);
  }, `<label class="guardSw"><input type="checkbox" id="draftGuard"${gFull ? ' disabled' : ''}> 🛡 <b>수비대 징병</b> <span class="dim">· 징병한 병사를 내 병력 대신 ${esc(from.name)} 수비대에 넣어요. 수비대장은 모든 능력치가 ${RULES.guardStat}이에요.</span>${gFull ? `<br><span class="bad">방어 모드 장수가 ${RULES.defenseMax}명 꽉 차 있어서 지금은 수비대 징병을 할 수 없어요.</span>` : ''}<br><span class="dim">(지금 ${fmt(gNow)} / ${fmt(gMax)} · 수비대는 병종이 없어요)</span></label>
    <p class="dim small">치안이 ${RULES.peaceLow} 미만인 성에서는 징병할 수 없어요.</p>`, '', `<span id="draftCost">${costLine('금', unitTier2(cur) && bigCity ? T2.gold : RULES.myGoldCost.draft, p.gold)}</span>`);
  // 고른 병종(2티어 500 · 승급)에 따라 비용 줄을 바꾼다 (2026-11-24)
  $('#modalBox').querySelectorAll('#draftTabs [data-dt]').forEach(b => { b.onclick = () => { // 탭 전환: 안 보이는 쪽에서 고른 것은 풀고 예약 단추를 다시 막는다
    $('#modalBox').querySelectorAll('#draftTabs [data-dt]').forEach(x => x.classList.toggle('on', x === b));
    $('#modalBox').querySelectorAll('[data-dtab]').forEach(d => { d.hidden = d.dataset.dtab !== b.dataset.dt; });
    const ck = $('#modalBox').querySelector('input[name=tgt]:checked');
    if (ck && ck.closest('[data-dtab]').hidden) { ck.checked = false; if (!$('#draftGuard').checked) $('#mOk').disabled = true; }
  }; });
  // 비용 줄: 수비대 징병이면 고른 병종과 상관없이 보통 징병 값 (2026-11-25 버그: 정예 탭에서 수비대 징병이 500으로 나옴)
  const draftCostNow = () => { const ck = $('#modalBox').querySelector('input[name=tgt]:checked'), v = ck ? ck.value : '';
    $('#draftCost').innerHTML = costLine('금', $('#draftGuard').checked || !v ? RULES.myGoldCost.draft : v.startsWith('up:') ? upgradeCost(p.troops) : unitTier2(v) ? T2.gold : RULES.myGoldCost.draft, p.gold); };
  $('#modalBox').querySelectorAll('input[name=tgt]').forEach(r => r.addEventListener('change', draftCostNow));
  // 체크하면 병종 선택을 수비대장 병종으로 맞춘다
  const gBox = $('#draftGuard');
  const ownNow = $('#draftNow').textContent;
  gBox.onchange = () => {
    $('#draftNow').textContent = gBox.checked ? '수비대는 병종 없이 모아요.' : ownNow;
    $('#modalBox').querySelectorAll('input[name=tgt]').forEach(r => { r.disabled = gBox.checked || r.dataset.off === '1'; }); // 수비대 징병이면 병종 선택을 막는다 (대도시가 아니라 막힌 2티어는 그대로)
    if (gBox.checked) { const r = $('#modalBox').querySelector('input[name=tgt]:not([data-off])'); if (r && !$('#modalBox').querySelector('input[name=tgt]:checked')) r.checked = true; $('#mOk').disabled = false; }
    draftCostNow();
  };
}

function spyDialog() {
  const from = cityAtSlot(me(), slot);
  const int = effStats(me()).int;
  const opts = spyRangeTargets(from.id, me().faction).map(c => {
    const f = factionById(c.faction), until = (S.cities[c.id] || {}).spied;
    return `<label class="opt"><input type="radio" name="tgt" value="${c.id}">
      <span class="swatch" style="background:${f.color}"></span><b>${esc(c.name)}</b> <span class="dim">${esc(f.name)}</span>
      <span class="r dim">${until ? `${dateText(until)} 전까지 알고 있음` : '모름'}</span></label>`;
  }).join('');
  pickDialog('첩보', `<p>${esc(from.name)}${spyRange() > 1 ? `에서 ${spyRange()}칸 안의` : '의 이웃한'} 다른 세력 성에 첩자를 보내 상대방의 도시 정보를 알아냅니다. 성공하면 ${RULES.spyTurns}턴 동안 우리 세력 모두가 성 정보와 출진 창에서 볼 수 있어요.</p>
    <p class="dim">지력 ${int} · 성공 확률 약 ${Math.round((spySuccessRate(int) + (gTrait(me()).plot || 0)) * 100)}%</p>`, opts, '예약', v => reserve({ cmd: 'spy', to: v }), '', 'narrow', costLine('금', RULES.myGoldCost.plot, me().gold));
}

// '능력 고정' 스위치 (2026-11-02, 징병의 병과 고정처럼): 켜 두면 수련을 누르자마자 고정된 능력치로 예약 (고르는 창 없이). 이 브라우저에 기억
// 고정되는 능력치: 이 칸보다 앞에 예약한 수련이 있으면 그 능력치, 없으면 이 브라우저에서 마지막으로 고른 능력치. 이미 최대면 고정하지 않는다
const TRAIN_LOCK_KEY = 'ddang-train-lock', TRAIN_STAT_KEY = 'ddang-train-stat';
let trainLock = false;
try { trainLock = localStorage.getItem(TRAIN_LOCK_KEY) === '1'; } catch (e) { /* 저장소를 못 쓰면 꺼진 채 */ }
function trainLockStat(p, i) {
  const queued = p.queue.slice(0, i).reverse().find(o => o && o.cmd === 'train');
  let k = queued ? queued.stat : null;
  if (!k) try { k = localStorage.getItem(TRAIN_STAT_KEY); } catch (e) { /* 없음 */ }
  return k && STATS.some(s => s.key === k) && p.stats[k] < RULES.statMax ? k : null;
}
function trainDialog() {
  const p = me(), xp = k => (p.statExp && p.statExp[k]) || 0;
  const cool = trainBlocked(p, slot); // 수련 쿨타임 (2026-12-10, 시즌 9)
  if (cool) { alert(cool); return; }
  const lockStat = trainLockStat(p, slot);
  if (trainLock && lockStat) { reserve({ cmd: 'train', stat: lockStat }); return; }
  const opts = STATS.map(st => `<label class="opt"><input type="radio" name="tgt" value="${st.key}"${p.stats[st.key] >= RULES.statMax ? ' disabled' : ''}>
      <b>${st.name} 수련</b> <span class="dim">${p.stats[st.key]}</span>
      <span class="r">${bar(xp(st.key), expNeed(p.stats[st.key]))} <span class="dim">${xp(st.key)}/${expNeed(p.stats[st.key])}</span></span></label>`).join('');
  const trainFoot = traitOf(p.faction).freeTrain ? `<span class="costLine">금 들지 않음 <span class="dim">(${esc(traitOf(p.faction).name)})</span></span>` : costLine('금', RULES.myGoldCost.train, p.gold);
  const nth = ((p.record || {}).n_train || 0) + p.queue.slice(0, slot).filter(o => o && o.cmd === 'train').length + 1; // 이 칸의 수련이 이번 시즌 몇 번째인지 (앞에 예약한 수련까지 센다)
  const effLine = RULES.trainCool ? `<p class="trainEff">${RULES.trainCool}턴에 한 번 · 명성은 없어요</p>` : seasonNow() >= RULES.trainDecay.fromSeason ? `<p class="trainEff">이번 시즌 <b>${nth}번째</b> 수련 · 효율 <b>${Math.round(trainEff(nth) * 100)}%</b> <span class="dim">(50번째까지 100%, 그 뒤 10번마다 10%씩 줄어 40%까지)</span></p>` : ''; // 수련 효율 (시즌 8부터, 2026-11-16 기획자)
  pickDialog('수련', `<p>능력치 하나를 골라 경험치를 집중해서 쌓습니다 (한 번에 ${(isRonin(p) ? RULES.ronin.train : RULES.statExp.train).min}~${(isRonin(p) ? RULES.ronin.train : RULES.statExp.train).max}). 경험치가 다 차면 그 능력치가 1 올라요.</p>${effLine}`, opts, '예약', v => {
      trainLock = true; // 수련을 한 번 하면 능력 고정을 자동으로 켠다 (2026-11-14 기획자, 징병과 같이)
      try { localStorage.setItem(TRAIN_STAT_KEY, v); localStorage.setItem(TRAIN_LOCK_KEY, '1'); } catch (e) { /* 이번만 */ }
      reserve({ cmd: 'train', stat: v });
    }, '', '', trainFoot);
  $('#modalBox .opts').classList.add('train');
}

function siegeDialog() {
  const p = me(), at = cityAtSlot(p, slot), GN = ['', '소성', '중성', '대도시', '수도'];
  const opts = siegeTypes().map(t => [t, SIEGE[t]]).map(([t, w]) => {
    const own = p.siege && p.siege[t], small = at.grade < siegeGradeMin(t); // 성 크기 제한 (2026-11-28, 시즌 9부터)
    const remake = own && siegeDurOn() && siegeDur(p) < siegeDurMax(p), have = own && !remake; // 같은 병기도 내구도가 덜 찼으면 다시 만들 수 있다 (2026-12-21 기획자)
    // 설명은 16px, 괄호 부분은 다음 줄로 (2026-11-03: 충차·벽력거)
    return `<label class="opt siegeOpt"><input type="radio" name="tgt" value="${t}"${have || small ? ' disabled' : ''}>
      <b>${t}</b> <span class="siegeUses">${[...(w.use || '')].map(u => '<span class="siegeUse ' + (u === '공' ? 'atk' : 'def') + '">' + u + '</span>').join('')}</span> <span class="dim">금 ${fmt(siegePrice(p, t))}${small ? ` · ${GN[siegeGradeMin(t)]}` : ''}${remake ? ' · 다시 만들면 내구도 가득' : have ? ' · 가지고 있음' : ''}</span>
      <span class="r ${have || small ? 'dim' : ''}">${w.desc.replace(' (', '<br>(')}</span></label>`; // 2026-11-29 기획자: 못 만들어도 설명은 보이게. 2026-12-09 기획자: 가지고 있어도 '가지고 있음' 대신 설명 (지금 병기는 아래 줄에 나옴)
  }).join('');
  pickDialog('병기 제작', `<p>금을 내고 병기를 만들어 내 부대에 갖춥니다.${seasonNow() >= 9 ? '' : ' 공격할 때만 효과가 있어요.'} 부대마다 병기는 하나만 가질 수 있고, 다른 병기를 만들면 가지고 있던 병기는 사라져요. 부대가 전멸하${seasonNow() >= SIEGE_EFFECT.retreatFrom ? '거나 성이 점령당하' : ''}면 ${Math.round(SIEGE_EFFECT.breakChance * 100)}% 확률로 부서져요.</p>
    <p class="dim">지금 병기 ${Object.keys(SIEGE).find(t => p.siege && p.siege[t]) || '없음'}${siegeDurText(p)}${p.siegeFix && !siegeDurOn() ? '(강화) · 새로 만들면 강화가 사라져요' : ''}${siegeDurOn() ? ` · 새 병기는 내구도 ${siegeDurMax(p)}` : ''}</p>`, opts, '예약', v => {
    const old = Object.keys(SIEGE).find(t => p.siege && p.siege[t]);
    if (old && old !== v && !confirm(`실행되면 가지고 있던 ${josa(old, '은는')} 버려지고 ${josa(v, '으로')} 바뀌어요. 예약할까요?`)) return false;
    reserve({ cmd: 'siege', type: v });
  }, '', '', `<span id="siegeCost">${costLine('금', null, p.gold)}</span>`);
  // 고른 병기 값으로 비용 줄을 바꾼다 (2026-11-14)
  $('#modalBox').querySelectorAll('input[name=tgt]').forEach(r => r.addEventListener('change', () => { $('#siegeCost').innerHTML = costLine('금', siegePrice(p, r.value), p.gold); }));
}

// 상점: 예약 없이 바로 산다 (턴을 쓰지 않고, 명성은 없다). 사면 창을 그대로 두고 값만 다시 보여 준다
function shopDialog(msg = '') {
  const p = me(), statName = k => STATS.find(s => s.key === k).name;
  const rows = Object.entries(SHOP).map(([name, it]) => {
    const n = gearCount(p, name), price = shopPrice(p, name), top = gearStats(p)[it.stat] >= RULES.statMax;
    return `<div class="opt"><b>${name}</b> <span class="dim">${statName(it.stat)}+${it.bonus}·${n}개 보유·</span><span style="color:#fff">현재 ${statName(it.stat)} ${effStats(p)[it.stat]}</span>
      <span class="r">${top ? `<span class="dim">${statName(it.stat)} 최고</span>` : `<button data-buy="${name}"${p.gold < price ? ' disabled' : ''}>금 ${fmt(price)}에 사기</button>`}</span></div>`;
  }).join('');
  openModal(`<h2>상점 <span class="dim small">· 바로 사요 (턴을 쓰지 않아요)</span></h2>
    <p>하나 살 때마다 그 능력치가 ${SHOP.명검.bonus} 올라요. 여러 번 살 수 있지만, 같은 물건은 살 때마다 비싸져요. (능력치 최대 ${RULES.statMax})</p>
    <div class="opts">${rows}</div>
    ${msg ? `<p class="hi">${esc(msg)}</p>` : ''}
    <div class="modalBtns"><div class="costFoot"><span class="costLine">내 금 <b class="hi">${fmt(p.gold)}</b></span></div><button data-close class="main">닫기</button></div>`, box => {
    box.querySelectorAll('[data-buy]').forEach(b => {
      b.onclick = async () => {
        const item = b.dataset.buy;
        box.querySelectorAll('[data-buy]').forEach(x => { x.disabled = true; });
        const ok = await call('buy', { item });
        renderAll();
        shopDialog(ok ? `${josa(item, '을를')} 구매했다!` : ''); // 기록창 대신 여기만 (2026-11-05)
      };
    });
  });
}



// 계략: 이웃한 다른 세력 성을 고른다. 성공 확률은 지금 지력 기준
function plotDialog(kind) {
  const p = me(), from = cityAtSlot(me(), slot), int = effStats(p).int, name = PLOT_NAME[kind];
  let anyAgain = 0;
  const opts = spyTargetsFrom(from.id, me().faction).map(c => {
    const f = factionById(c.faction), cs = S.cities[c.id];
    // 최근 같은 계략을 맞은 성 (2026-11-21 기획자): 성 정보와 같은 💬·🔨 아이콘. 이 계략과 같은 종류만 (그것만 효과 절반)
    const pt = PLOT_TIP.find(([k]) => k === kind + 'Turn'), PR = RULES.plotRepeat, left = pt && plotRepeatOn() && cs[pt[0]] != null ? cs[pt[0]] + PR.turns - S.turn : 0;
    const again = left > 0 ? ` <span class="plotAgain" title="최근 ${josa(pt[1], '을를')} 맞은 성 · 앞으로 ${left}턴 안에 다시 ${josa(pt[1], '을를')} 맞으면 효과가 절반이에요">${pt[2]}</span>` : '';
    if (again) anyAgain = PR.turns;
    return `<label class="opt"><input type="radio" name="tgt" value="${c.id}">
      <span class="swatch" style="background:${f.color}"></span><b>${esc(c.name)}</b>${again} <span class="dim">${esc(f.name)}</span>${allyTag(c)}
      <span class="r dim">${kind === 'destroy' ? `방어 ${cs.wall === undefined ? '?' : cs.wall}` : ''}</span></label>`;
  }).join('');
  const againNote = (anyAgain ? `<p class="dim small">${PLOT_TIP.find(([k]) => k === kind + 'Turn')[2]} 최근 ${anyAgain}턴 안에 ${josa(name, '을를')} 맞은 성 · 또 맞으면 효과가 절반</p>` : '');
  const effect = kind === 'destroy'
    ? `성공하면 그 성의 <b>방어</b>를 ${Math.floor(int * PLOT.destroy.wallPerInt[0] + PLOT.destroy.wallPlus)}~${Math.floor(int * PLOT.destroy.wallPerInt[1] + PLOT.destroy.wallPlus)} 낮춰요.`
    : `성공하면 그 성의 <b>치안</b>을 ${Math.floor(int * PLOT.rumor.peacePerInt[0] + PLOT.rumor.peacePlus)}~${Math.floor(int * PLOT.rumor.peacePerInt[1] + PLOT.rumor.peacePlus)}, 농업·상업을 ${Math.floor(int * PLOT.rumor.devPerInt[0] + PLOT.rumor.devPlus)}~${Math.floor(int * PLOT.rumor.devPerInt[1] + PLOT.rumor.devPlus)}씩 낮춰요.`;
  pickDialog(name, `<p>${esc(from.name)}의 이웃한 다른 세력 성에 ${kind === 'destroy' ? '공작대를 보내 성벽을 무너뜨립니다' : '흉흉한 소문을 퍼뜨립니다'}. ${effect} 대성공이면 ${PLOT.critMul}배!</p>
    <p class="dim">지력 ${int} · 성공 확률 약 ${Math.round((PLOT.successRate(int) + (gTrait(p).plot || 0)) * 100)}%</p>`,
  opts, '예약', v => reserve({ cmd: kind, to: v }), againNote, 'narrow', costLine('금', RULES.myGoldCost.plot, p.gold));
}

// 요술 (2026-12-07 기획자, 보물 태평요술서): 이웃한 다른 세력 성에 그 달에 일어날 수 있는 해로운 지역 이벤트 하나
function sorceryDialog() {
  const p = me(), from = cityAtSlot(p, slot), month = dateOf(S.turn + 1 + slot).month, R = RULES.sorcery;
  const cool = sorceryBlocked(p, slot);
  if (cool) { alert(cool); return; }
  const list = sorceryEvents(month);
  const opts = neighborsOf(MAP, from).filter(c => c.faction && c.faction !== p.faction && !allied(p.faction, c.faction)).map(c => {
    const f = factionById(c.faction);
    return `<label class="opt"><input type="radio" name="tgt" value="${c.id}"><span class="swatch" style="background:${f.color}"></span><b>${esc(c.name)}</b> <span class="dim">${esc(f.name)}</span><span class="r dim">${Math.round(Math.min(1, Math.max(0, sorceryRate(p, c))) * 100)}%</span></label>`;
  }).join('');
  pickDialog('요술', `<p>${esc(from.name)}의 이웃한 다른 세력 성에 재해를 부릅니다. ${month}월에 일어날 수 있는 ${list.map(e => e.icon + ' ' + e.name).join('·') || '재해가 없어요'} 중 하나가 그 성에만 일어나요.</p>
    <p class="dim">지력 ${effStats(p).int} · 성공 확률 = 지력 ÷ ${R.div} · 한 번 쓰면 ${R.cooldown}턴 동안 다시 쓸 수 없어요 · 당한 쪽에는 그냥 재해로 보여요</p>`,
  opts, '예약', v => reserve({ cmd: 'sorcery', to: v }), '', 'narrow', costLine('금', R.gold, p.gold));
}

// 군량 구매: 얼마어치 살지 고른다 (이 칸이 실행될 때 있을 성에 들어간다)
function buyFoodDialog() {
  // 쓸 금을 직접 적는다 (1~goldMax). 예전 선택지는 빠른 단추로
  const p = me(), at = cityAtSlot(p, slot), cs = S.cities[at.id], max = foodMax(at.grade), perGold = foodPriceOf(p), { goldMax } = RULES.foodBuy;
  const ronin = isRonin(p), choices = ronin ? RULES.foodBuy.roninChoices : RULES.foodBuy.choices, rMax = RULES.roninArmy.foodMax; // 재야: 개인 군량으로 (2026-11-24)
  openModal(`
    <h2>군량 구매 <span class="dim small">· ${dateText(S.turn + 1 + slot)} (${fmtClock(slotTime(slot))}) 턴에 예약</span></h2>
    <p>${ronin ? '개인 군량으로' : `${esc(at.name)}에`} 군량을 들입니다. <b class="hi">이번 달 시세는 금 1당 군량 ${perGold}</b>이에요.</p>
    <p class="dim">시세는 매달 바뀌어요 (${RULES.foodBuy.min}~${RULES.foodBuy.max}). 실제로는 예약한 턴의 시세로 사요.</p>
    <p class="dim">${ronin ? `개인 군량 ${fmt(p.food || 0)} / ${fmt(rMax)}` : `${esc(at.name)} 군량 ${fmt(cs.food)} / ${fmt(max)}`} · 창고에 다 안 들어가면 들어가는 만큼만 사고 금도 그만큼만 내요</p>
    <p class="dim">지금 내 금 <b class="hi">${fmt(p.gold)}</b></p>
    <p class="sub">쓸 금 <span class="dim">(1~${fmt(goldMax)})</span></p>
    <p><input type="number" id="bGold" min="1" max="${goldMax}" step="1" value="${choices[0]}" style="width:110px">
      ${choices.map(n => `<button type="button" class="mini" data-gold="${n}">${fmt(n)}</button>`).join(' ')}
      <span class="dim" id="bEst"></span></p>
    <div class="modalBtns"><button data-close>취소</button><button id="mOk" class="main">예약</button></div>`, box => {
    const input = box.querySelector('#bGold');
    const est = () => { const n = Math.floor(+input.value); box.querySelector('#bEst').textContent = n >= 1 ? `→ 약 군량 ${fmt(n * perGold)}` : ''; };
    input.oninput = est;
    est();
    box.querySelectorAll('[data-gold]').forEach(b => { b.onclick = () => { input.value = b.dataset.gold; est(); }; });
    box.querySelector('#mOk').onclick = () => {
      const n = Math.floor(+input.value);
      if (!(n >= 1 && n <= goldMax)) { alert(`금은 1~${fmt(goldMax)} 사이로 적어 주세요.`); return; }
      closeModal();
      reserve({ cmd: 'buyFood', item: String(n) });
    };
  });
}

// 증여 (2026-11-28 기획자, 시즌 9부터, RULES.gift): 이 턴에 있을 성의 우리 세력 장수에게 금 또는 보물. 조건이 안 되는 장수는 흐리게 + 이유
function giftDialog() {
  const p = me(), R = RULES.gift, at = cityAtSlot(p, slot);
  const cool = giftBlocked(p, slot);
  if (cool) { alert(cool); return; }
  const pend = p.treasureFound && TREASURES[p.treasureFound.name] ? p.treasureFound.name : null; // 고르는 중인 새 보물도 줄 수 있다 (2026-12-13 기획자)
  const trs = [...treasuresOf(p), ...(pend ? [pend] : [])].map(n => { const fee = giftTreasureFee(n); return { n, isNew: n === pend, regift: n === pend ? 0 : giftRegiftLeft(p, n, S.turn + 1 + slot), fee, poor: p.gold < fee }; }); // poor: 수수료를 낼 금이 없다 (2026-11-28)
  const shortWhy = x => ((x.merit || 0) < R.minMerit ? `명성 ${R.minMerit} 미만` : (x.merit || 0) >= (p.merit || 0) ? '나보다 명성 높음' : giftTargetWhy(p, x, at.id)); // 목록 칸에 들어가게 짧게 (2026-11-28) // 증여로 받은 보물은 12턴 동안 다시 못 줌
  const opts = allGenerals().filter(x => x.id !== p.id && x.faction === p.faction && x.city === at.id).sort((a, b) => (b.merit || 0) - (a.merit || 0)).map(x => {
    const no = giftTargetWhy(p, x, at.id) ? shortWhy(x) : '';
    return `<label class="opt"${no ? ' style="opacity:.5"' : ''}><input type="radio" name="tgt" value="${x.id}"${no ? ' disabled' : ''}><b>${esc(x.name)}</b> <span class="dim">명성 ${fmt(x.merit || 0)}${treasuresOf(x).length ? ' · 보물 있음' : ''}</span>${no ? ` <span class="dim small">(${esc(no)})</span>` : ''}</label>`;
  }).join('');
  const extra = `
    <p class="sub">줄 것</p>
    <p class="picks"><label class="opt"><input type="radio" name="gk" value="gold" checked> 금</label>
      ${trs.length ? trs.map((t, i) => `<label class="opt"><input type="radio" name="gk" value="tr${i}"${t.regift ? ' disabled' : ''}> 보물 「${esc(t.n)}」${t.isNew ? ' <span class="dim">(새로 찾은 보물)</span>' : ''} <span class="dim">(${t.regift ? `${t.regift}턴 뒤 가능` : `수수료 금 ${fmt(t.fee)}${t.poor ? ' · 금 부족' : ''}`})</span></label>`).join('\n      ') : '<label class="opt"><input type="radio" name="gk" disabled> 보물 <span class="dim">(가진 보물 없음)</span></label>'}</p>
    <p class="sub">금 <span class="dim">(1~${fmt(R.goldMax)} · 받는 장수는 ${Math.round((1 - R.fee) * 100)}%를 받아요)</span></p>
    <p><input type="number" id="gAmount" min="1" max="${R.goldMax}" step="1" value="${Math.max(1, Math.min(R.goldMax, 1000, p.gold))}" style="width:110px">
      ${[500, 1000, R.goldMax].map(n => `<button type="button" class="mini" data-gamt="${n}">${fmt(n)}</button>`).join(' ')} <span id="gEst" class="dim"></span></p>`;
  pickDialog('증여', `<p>${esc(at.name)}에 있는 우리 세력 장수에게 금이나 보물을 줘요. 둘 다 명성 ${R.minMerit} 이상이고, 받는 장수의 명성이 나보다 낮아야 해요.</p>
    <p class="dim">금은 한 번에 ${fmt(R.goldMax)}까지 (수수료 ${Math.round(R.fee * 100)}%) · 보물은 받는 장수에게 보물이 없을 때만 (수수료 판매가의 ${Math.round(R.fee * 100)}%) · 한 번 주면 ${R.cooldown}턴 동안 다시 줄 수 없어요 · 실행할 때 조건을 다시 봐요</p>
    <p class="dim">내 명성 ${fmt(p.merit || 0)} · 내 금 ${fmt(p.gold)}</p>`,
  opts, '예약', (v, box) => {
    const kind = box.querySelector('input[name=gk]:checked').value;
    if (/^tr\d+$/.test(kind)) { const t = trs[+kind.slice(2)]; if (t.poor) alert(`지금 금(${fmt(p.gold)})이 수수료(${fmt(t.fee)})보다 적어요. 실행할 때도 모자라면 실패해요.`); reserve({ cmd: 'gift', target: v, type: 'treasure', item: t.n }); return; }
    const n = Math.floor(+box.querySelector('#gAmount').value);
    if (!(n >= 1 && n <= R.goldMax)) { alert(`금은 1~${fmt(R.goldMax)} 사이로 적어 주세요.`); return false; }
    if (n > p.gold) alert(`지금 금(${fmt(p.gold)})보다 많아요. 실행할 때도 모자라면 실패해요.`); // 2026-11-28 기획자: 경고만, 예약은 한다 (수입을 기다리는 예약일 수 있음)
    reserve({ cmd: 'gift', target: v, type: 'gold', amount: String(n) });
  }, extra, 'narrow');
  const est = () => { const n = Math.floor(+$('#gAmount').value); $('#gEst').textContent = n >= 1 ? `→ 받는 금 ${fmt(Math.round(n * (1 - R.fee)))}` : ''; };
  $('#gAmount').oninput = est; est();
  document.querySelectorAll('[data-gamt]').forEach(b => { b.onclick = () => { $('#gAmount').value = b.dataset.gamt; est(); }; });
}

// 이동·수송 목록에서 성 이름 옆: 규모 별(★) + 이웃에 다른 세력 성이 있으면 ⚔전선 (2026-11-02)
const isFront = c => neighborsOf(MAP, c).some(n => n.faction && n.faction !== c.faction);
// 이동·수송 목록 (2026-11-03): 칼(전선)은 성 이름 옆, 규모 별은 오른쪽 정렬된 군량 글자 바로 왼쪽
const frontTag = c => (isFront(c) ? ' <span class="frontTag" title="전선: 이웃에 다른 세력 성이 있어요">⚔</span>' : '');
const gradeStars = c => `<span class="pstars" title="${GRADE_NAME[c.grade]}">${c.grade >= 4 ? '<i class="big"></i>' : '<i></i>'.repeat(c.grade)}</span> `; // 수도는 큰 별 하나 (2026-11-16)

// 군량 수송: 이 턴에 있을 성과 2칸 안의 우리 성 사이에서 보내기·가져오기. 양은 1~transportMax(10,000) 직접 입력 (빠른 단추도)
function transportDialog() {
  const p = me(), at = cityAtSlot(p, slot), here = S.cities[at.id];
  const opts = linkedOwnCities(at.id, p.faction, transportReachOf(p)).filter(c => transportLinked(at, c, p.faction, p)).map(c => { // 수도가 끼면 3칸 (2026-11-16, 시즌 8부터)
    const cs = S.cities[c.id];
    return `<label class="opt"><input type="radio" name="tgt" value="${c.id}"><b>${esc(c.name)}</b>${isFarRoad(at, c) ? ' <span class="dim">(먼 길)</span>' : ''}${frontTag(c)}
      <span class="r foodR">${gradeStars(c)}군량 ${fmt(cs.food)} / ${fmt(foodMax(c.grade))}</span></label>`;
  }).join('');
  const noCap = !!gTrait(p).transportNoCap, max = noCap ? Math.max(...Object.values(RULES.foodMax)) : RULES.transportMax; // 보급관: 제한 없음 (가장 큰 창고만큼까지 적을 수 있게)
  const extra = `
    <p class="sub">방향</p>
    <p class="picks"><label class="opt"><input type="radio" name="dir" value="fetch" checked> 가져오기 <span class="dim">(고른 성 → ${esc(at.name)})</span></label>
      <label class="opt"><input type="radio" name="dir" value="send"> 보내기 <span class="dim">(${esc(at.name)} → 고른 성)</span></label></p>
    <p class="sub">양 <span class="dim">(${noCap ? '보급관: 제한 없음' : `1~${fmt(max)}`})</span></p>
    <p><input type="number" id="tAmount" min="1" max="${max}" step="1" value="1000" style="width:110px">
      ${[1000, 2000, 5000, max].map(n => `<button type="button" class="mini" data-amt="${n}">${fmt(n)}</button>`).join(' ')}</p>`;
  pickDialog('군량 수송', `<p>${esc(josa(at.name, '과와'))} 우리 땅으로 ${gTrait(p).transportRange ? `${gTrait(p).transportRange}칸 (보급관)` : `${RULES.moveRange}칸`} 안의 우리 성 사이에서 군량을 옮겨요${capitalOn() && !gTrait(p).transportRange ? ` (수도가 끼면 ${RULES.capital.transportRange}칸)` : ''}. 가는 동안 줄지 않아요.</p>
    <p class="dim">${esc(at.name)} 군량 ${fmt(here.food)} / ${fmt(foodMax(at.grade))} · 실행할 때 보내는 성에 있는 만큼만, 받는 성에 들어가는 만큼만 옮겨요</p>`,
  opts, '예약', (v, box) => {
    const amount = Math.floor(+box.querySelector('#tAmount').value);
    if (!(amount >= 1 && amount <= max)) { alert(`양은 1~${fmt(max)} 사이로 적어 주세요.`); return false; }
    const dir = box.querySelector('input[name=dir]:checked').value;
    reserve({ cmd: 'transport', to: v, dir, amount: String(amount) });
  }, extra, 'narrow');
  document.querySelectorAll('[data-amt]').forEach(b => { b.onclick = () => { $('#tAmount').value = b.dataset.amt; }; });
}

// 하야: 예약 없이 바로. 되돌릴 수 없으니 한 번 더 묻는다
async function resignDialog() {
  const p = me(), f = factionById(p.faction);
  if (emptyMode() && isCommander(p) && soloRise(p.faction)) { // 1인 세력 해체 (2026-12-18 기획자): 언제든, 벌칙 없음, 거병 무효
    if (!confirm(`「${f.name}」 세력을 해체하고 재야가 될까요?

- 성은 공백지가 돼요.
- 거느린 병사는 모두 해산하고, 예약해 둔 명령은 지워져요.
- 임관 대기는 없어요. 거병은 이번 시즌 거병 수에서 빠지지만, 다시 거병할 수는 없어요.
- 거병할 때 받은 명성은 돌려놓아요.
- 거병할 때 낸 금은 돌려받지 않아요.`)) return;
    if (await call('resign')) { renderAll(); render(); }
    return;
  }
  if (!confirm(`지금 바로 ${f.name} 세력을 떠나 재야가 될까요?

- 거느린 병사는 모두 해산해요.
- 예약해 둔 명령은 모두 지워져요.
${RULES.resignMeritCut ? `- 명성이 ${Math.round(RULES.resignMeritCut * 100)}% 줄어요. (지금 ${fmt(p.merit)} → ${fmt(p.merit - Math.floor(p.merit * RULES.resignMeritCut))})
- 금·능력치는 그대로예요.` : '- 명성·금·능력치는 그대로예요.'}
${roninOn() ? `- ${me().city ? cityById(me().city).name : '이 성'}에 재야로 남아요. 이동·탐색·${seasonNow() >= RULES.s9cmd.fromSeason ? '' : '수련·'}의뢰를 할 수 있고, 들어갈 세력의 성에 가서 [임관]해요.` : '- 세력을 새로 골라 들어가요.'}
- ${seasonNow() >= RULES.rejoinAllFrom ? `모든 세력에 ${RULES.rejoinWait}턴 동안 임관할 수 없어요.` : `${f.name} 세력에는 ${RULES.rejoinWait}턴 동안 다시 들어갈 수 없어요.`}`)) return;
  if (await call('resign')) { if (isRonin(me())) renderAll(); else showJoin(); } // 시즌 8부터 재야로 남는다
}

// 장수 삭제: 예약 없이 바로. 되돌릴 수 없고, 지운 뒤 한동안 새 장수를 못 만드니 한 번 더 묻는다 (2026-10-26)
async function deleteGeneralDialog() {
  const p = me();
  if (!confirm(`장수 ${josa(p.name, '을를')} 지우고 처음부터 다시 만들까요?

- 장수·병력·금·명성·능력치·기록이 모두 사라져요. 되돌릴 수 없어요.
- 계정(아이디)은 그대로예요.
- 지운 뒤 ${Math.round(RULES.recreateWait / MIN / 60)}시간 동안은 새 장수를 만들 수 없어요.`)) return;
  if (await call('deleteGeneral')) { slot = 0; showTitle(); } // 지운 뒤에는 메인 화면으로 (2026-11-07, 그 전엔 바로 장수 생성). 입장하기를 누르면 장수 생성으로 간다
}

function moveDialog() {
  const from = cityAtSlot(me(), slot);
  if (isRonin(me())) { // 재야 이동 (2026-11-16, 시즌 8부터): 누구 땅이든 2칸
    // 2026-12-20 기획자: 칸 수가 많으면 목록이 장황해서, 거리(1칸·2칸…)별로 묶고 묶음 안에선 같은 세력끼리 모은다
    const steps = roninMoveOf(me()), seen = new Set(), groups = [];
    for (let k = 1; k <= steps; k++) {
      const ring = roninReach(from.id, k).filter(c => !seen.has(c.id));
      ring.forEach(c => seen.add(c.id));
      if (ring.length) groups.push([k, ring.sort((a, b) => String(a.faction || '~').localeCompare(String(b.faction || '~')) || a.name.localeCompare(b.name))]);
    }
    const row = c => { const f = c.faction && factionById(c.faction); return `<label class="opt"><input type="radio" name="tgt" value="${c.id}"><b>${esc(c.name)}</b>${isFarRoad(from, c) ? ' <span class="dim">(먼 길)</span>' : ''} <span class="r">${f ? `<span class="swatch" style="background:${f.color}"></span>${esc(f.name)}` : '<span class="dim">빈 땅</span>'}</span></label>`; };
    const opts = groups.map(([k, list]) => `${groups.length > 1 ? `<div class="optGroup dim small">${k}칸 · ${list.length}곳</div>` : ''}${list.map(row).join('')}`).join('');
    pickDialog('이동', `<p>재야는 누구 땅이든 ${roninMoveOf(me())}칸까지 떠돌 수 있어요.</p>`, opts, '예약', v => reserve({ cmd: 'move', to: v }), '', 'narrow');
    return;
  }
  const hub = edictCity(me().faction, 'rally', S.turn + 1 + slot); // 집결지 (2026-12-25): 고른 칸이 실행될 턴 기준
  const opts = moveReachOwn(me(), from.id, S.turn + 1 + slot).map(c =>
    `<label class="opt"><input type="radio" name="tgt" value="${c.id}"><b>${esc(c.name)}</b>${c.id === hub ? ' <span class="small">📯 집결</span>' : ''}${isFarRoad(from, c) ? ' <span class="dim">(먼 길)</span>' : ''}${frontTag(c)}
      <span class="r foodR">${gradeStars(c)}군량 ${fmt(S.cities[c.id].food)}</span></label>`).join('');
  pickDialog('이동', `<p>${esc(from.name)}에서 내 세력의 다른 성으로 장수와 병력이 옮겨 갑니다. 한 번에 ${gTrait(me()).freePath ? '' : '우리 땅으로 '}${moveRangeOf(me())}칸까지 갈 수 있어요. 병사는 머무는 성의 군량을 먹어요.</p>`,
    opts, '예약', v => reserve({ cmd: 'move', to: v }), '', 'narrow');
}

// 재야 임관 (2026-11-16, 시즌 8부터): 지금 머무는 성의 세력에 들어간다. 2026-11-22 기획자: 예약 없이 확인하면 바로 (턴을 쓰지 않는다). 하야 대기·임관 상한은 서버가 본다
// 약탈 (2026-11-25 기획자, 시즌 9부터): 그 턴에 머물 성을 턴다. 확인 창만
// 약탈 추정치 (2026-11-25 기획자): 지금 보이는 그 성 상업·농업으로 금·군량 범위. 군량은 그 성 군량·내 개인 군량 빈자리까지. 성 수치를 모르면 그렇다고
function raidGuess(p, at) {
  const R = RULES.raid, cs = S.cities[at.id] || {}, lo = 1 - R.spread, hi = 1 + R.spread;
  if (cs.comm == null || cs.agri == null) return '<span class="dim">예상: 이 성의 상업·농업을 몰라서 계산할 수 없어요. (머무는 성이나 첩보한 성만 보여요)</span>';
  const room = Math.max(0, RULES.roninArmy.foodMax - (p.food || 0)), cap = v => Math.min(v, room, cs.food != null ? cs.food : Infinity);
  const g0 = Math.round(cs.comm * R.gold * lo), g1 = Math.round(cs.comm * R.gold * hi), f0 = cap(Math.round(cs.agri * R.food * lo)), f1 = cap(Math.round(cs.agri * R.food * hi));
  const room0 = f1 < Math.round(cs.agri * R.food * hi) ? ' <span class="dim">(개인 군량 빈자리·성 군량까지만)</span>' : '';
  return `예상: <b class="hi">금 ${fmt(g0)}~${fmt(g1)}</b> · <b class="hi">군량 ${fmt(f0)}~${fmt(f1)}</b>${room0}`;
}
function raidDialog() {
  const p = me(), at = cityAtSlot(p, slot), R = RULES.raid, f = at.faction && factionById(at.faction);
  const last = (S.raidAt || {})[at.id], wait = last != null ? Math.max(0, R.cityWait - (S.turn + 1 + slot - last)) : 0;
  const short = p.troops < R.minTroops, ban = suppressBanLeft(p, null); // 토벌당한 재야 (2026-12-14)
  openModal(`<h2>🏴 약탈 <span class="dim small">· ${dateText(S.turn + 1 + slot)} (${fmtClock(slotTime(slot))}) 턴에 예약</span></h2>
    <p><b class="hi">${esc(at.name)}</b> ${f ? `<span class="swatch" style="background:${f.color}"></span>${esc(f.name)}` : '<span class="dim">공백지</span>'}에서 금과 군량을 빼앗습니다.</p>
    <ul class="small">
      <li>시도할 때마다 <b class="bad">명성 -${R.merit}</b></li>
      <li>얻는 것: 금 ≈ 그 성 상업 × ${R.gold}, 군량 ≈ 농업 × ${R.food}${R.fullTroops > 0 ? ` (병력 ${fmt(R.fullTroops)}명보다 적으면 그만큼 줄어요)` : ''}
        <ul><li>${raidGuess(p, at)}</li></ul></li>
      <li>${f ? `지키는 부대가 있으면 ${Math.round(R.fightChance * 100)}% 확률로 ${R.rounds}합을 싸워요. 전멸하면 실패예요.` : '공백지는 싸우지 않아요.'}</li>
      <li>같은 성은 ${R.cityWait}턴에 한 번만 털 수 있어요.</li>
    </ul>
    ${short ? `<p class="bad">병력이 ${fmt(R.minTroops)}명 이상이어야 해요. (지금 ${fmt(p.troops)})</p>` : ''}
    ${wait ? `<p class="bad">${esc(at.name)}은(는) 얼마 전 약탈당해 이 칸에서는 털 수 없어요. (${wait}턴 뒤부터)</p>` : ''}
    ${ban ? `<p class="bad">토벌당한 뒤라 ${ban}턴 동안 약탈할 수 없어요.</p>` : ''}
    <div class="modalBtns"><button data-close>취소</button><button id="rdOk" class="main"${short || wait || ban ? ' disabled' : ''}>예약</button></div>`, box => {
    box.querySelector('#rdOk').onclick = () => { closeModal(); reserve({ cmd: 'raid' }); };
  });
}
// 거병 (2026-11-25 기획자, 시즌 9부터): 그 턴에 머물 공백지·도적군 성에서 새 세력. 이름을 짓고 조건을 보여 준다
// 빈 땅 시작 시즌 (2026-12-15): 세력 색을 고른다. 처음엔 겹치지 않는 색을 무작위로 골라 둔다
function riseColorPick() {
  for (let k = 0; k < 200; k++) { const c = '#' + [0, 0, 0].map(() => Math.floor(Math.random() * 256).toString(16).padStart(2, '0')).join(''); if (!riseColorWhy(c)) return c; }
  return '#8e44ad';
}
const riseColorRow = () => (emptyMode() ? `<p>세력 색 <input type="color" id="riseColor" value="${riseColorPick()}"> <span class="bad small" id="riseColorWhy"></span></p>` : '');
const RISE_ARR_NOTE = '이동 칸 말고는 턴을 더 쓰지 않아요. 도착했을 때 빈 땅이 아니거나, 이름·색이 겹치면 이동만 해요.';
// 자유 거병 (2026-12-15 기획자, 빈 땅 시작 시즌 처음 RULES.empty.freeTurns턴): 지금 머무는 공백지에서 턴을 쓰지 않고 바로
// 갈취 즉시 실행 (2026-12-16 기획자): 확인 한 번 → 바로
async function levyNowConfirm() {
  const p = me(), left = levyLeft(p);
  if (left) { alert(`갈취는 ${left}턴 뒤에 다시 쓸 수 있어요.`); return; }
  const c = cityById(p.city), [lo, hi] = levyRange(p);
  if (!confirm(`${c.name}에서 갈취할까요?\n금 ${fmt(lo)}~${fmt(hi)}${p.faction ? ` · 치안 -${gTrait(p).levy.peace}` : ''} · 명성 -${gTrait(p).levy.merit} · 쿨타임 ${gTrait(p).levy.cooldown}턴`)) return;
  if (await call('levyNow')) renderAll();
}
function riseFreeDialog() {
  if (me().rose) { alert('거병은 장수마다 한 번만 할 수 있어요.'); return; } // 2026-12-17 기획자
  const p = me(), at = cityById(p.city), R = RULES.rise, E = RULES.empty, left = R.max - (S.riseCount || 0);
  const wait = p.leftFaction && p.leftFaction.until > S.turn ? p.leftFaction.until - S.turn : 0;
  // 도착하면 거병 (2026-12-16 기획자): 예약의 마지막 이동 도착지가 빈 땅이면 고를 수 있다 (도착 턴에 조건을 다시 본다)
  const mi = (p.queue || []).map(o => o && o.cmd).lastIndexOf('move'), mo = mi >= 0 ? p.queue[mi] : null, dest = mo && cityById(mo.to);
  const hereOk = !!(at && !at.faction), arriveOk = !!(dest && !dest.faction && dest !== at), both = hereOk && arriveOk;
  if (!hereOk && !arriveOk) { alert(`${at ? at.name : '이곳'}은(는) 빈 땅이 아니에요. 빈 땅으로 이동한 뒤 거병하거나, 빈 땅으로 가는 이동을 예약한 뒤 [도착하면 거병]을 고르세요.`); return; }
  const req = [[hereOk || arriveOk, hereOk ? `공백지 (${esc(at.name)})` : `도착할 성이 공백지 (${esc(dest.name)})`],
    [p.gold >= E.freeGold, `금 ${fmt(E.freeGold)} (지금 ${fmt(p.gold)})`],
    [!wait, wait ? `하야 대기 ${wait}턴 남음` : '하야 대기 없음'],
    [left > 0, `이번 시즌 남은 거병 ${Math.max(0, left)}/${R.max}`]];
  const can = req.every(([ok]) => ok);
  openModal(`<h2>🚩 자유 거병 <span class="dim small">· ${freeForever() ? '기간 무제한' : `${E.freeTurns - S.turn}턴 남음`}</span></h2>
    ${both ? `<p><label><input type="radio" name="rsWhen" value="now" checked> 지금 바로: <b class="hi">${esc(at.name)}</b>에서</label></p>
    <p><label><input type="radio" name="rsWhen" value="arrive"> 도착하면: <b class="hi">${esc(dest.name)}</b>에 도착하는 턴에</label></p>`
    : `<p>${hereOk ? `<b class="hi">${esc(at.name)}</b>에서 지금 바로` : `<b class="hi">${esc(dest.name)}</b>에 도착하는 턴에`} 새 세력을 세우고 군주가 됩니다.</p>`}
    <p id="rsNote" class="dim small">${hereOk ? '턴을 쓰지 않고 바로 거병해요.' : RISE_ARR_NOTE}</p>
    <p class="small">${req.map(([ok, t]) => `<span class="${ok ? '' : 'dim'}">${ok ? '✔' : '✘'} ${t}</span>`).join('<br>')}</p>
    <p>세력 이름 <input id="riseName" maxlength="${R.nameMax}" placeholder="1~${R.nameMax}글자" autocomplete="off" style="width:8em"> <span class="bad small" id="riseWhy"></span></p>
    ${riseColorRow()}
    <ul class="small dim">
      <li>거병은 장수마다 시즌당 한 번이에요. 세력이 해체되거나 멸망해도 다시 거병할 수 없어요.</li>
      <li>${E.freeProtect}턴 동안은 다른 세력을 공격하지도, 공격받지도 않아요 (계략 포함). 공백지·도적군 성으로는 출진할 수 있어요.</li>
      <li>군주는 (소속 장수가 있는 경우) 하야할 수 없고 양도로만 자리를 넘길 수 있지만, 혼자일 때는 [하야]로 세력을 해체할 수 있어요.</li>
${freeForever() ? '' : `      <li>자유 거병 기간이 끝나는 ${dateText(E.freeTurns)}에 장수가 군주 혼자면 세력이 해체돼요.</li>
`}    </ul>
    <div class="modalBtns"><button data-close>취소</button><button id="riseOk" class="main"${can ? '' : ' disabled'}>거병</button></div>`, box => {
    const when = () => (both ? box.querySelector('input[name=rsWhen]:checked').value : hereOk ? 'now' : 'arrive');
    box.querySelectorAll('input[name=rsWhen]').forEach(r => { r.onchange = () => { box.querySelector('#rsNote').textContent = when() === 'arrive' ? RISE_ARR_NOTE : '턴을 쓰지 않고 바로 거병해요.'; }; });
    box.querySelector('#riseOk').onclick = async () => {
      const name = box.querySelector('#riseName').value.trim(), why = riseNameWhy(name), color = box.querySelector('#riseColor').value, cw = riseColorWhy(color), w = when();
      box.querySelector('#riseWhy').textContent = why; box.querySelector('#riseColorWhy').textContent = cw;
      if (why || cw || !confirm(w === 'arrive' ? `${dest.name}에 도착하면 「${name}」 세력을 세울까요?` : `「${name}」 세력을 세울까요?`)) return;
      closeModal();
      if (w === 'arrive') { if (await call('riseArrive', { name, color })) renderAll(); return; }
      if (await call('riseNow', { name, color })) { render(); renderAll(); } // 지도 색도 바로 (renderAll은 지도를 다시 그리지 않는다)
    };
  });
}
function riseDialog() {
  if (freeRise() && !(freeForever() && (cityAtSlot(me(), slot) || {}).faction === BANDIT.id)) { riseFreeDialog(); return; } // 무제한이면 도적군 성에선 보통 거병 창 (안 그러면 도적군 성 거병을 할 길이 없다)
  const p = me(), at = cityAtSlot(p, slot), R = RULES.rise, left = R.max - (S.riseCount || 0);
  const okCity = !at.faction || at.faction === BANDIT.id, wait = p.leftFaction && p.leftFaction.until > S.turn ? p.leftFaction.until - S.turn : 0;
  const req = [[okCity, `공백지나 도적군 성 (${esc(at.name)}: ${!at.faction ? '공백지' : at.faction === BANDIT.id ? '도적군 성 · 싸워서 이겨야 해요' : esc(factionById(at.faction).name) + ' 세력 성'})`],
    ...(emptyMode() ? [[!p.rose, '장수마다 거병 1번 (아직 안 했어요)']] : []), // 2026-12-17 기획자
    [(p.merit || 0) >= R.minMerit, `명성 ${fmt(R.minMerit)} 이상 (지금 ${fmt(p.merit || 0)})`],
    [p.troops >= R.minTroops, `병력 ${fmt(R.minTroops)}명 이상 (지금 ${fmt(p.troops)})`],
    [p.gold >= R.gold, `금 ${fmt(R.gold)} (지금 ${fmt(p.gold)}) · 시도할 때 내고, 지면 잃어요`],
    [(p.food || 0) >= riseFoodOf(p.troops), `군량 ${fmt(riseFoodOf(p.troops))} (병력 × ${R.foodRate}, 지금 ${fmt(p.food || 0)}) · 금과 함께 시도할 때 써요`],
    [!wait, wait ? `하야 대기 ${wait}턴 남음` : '하야 대기 없음'],
    [left > 0, `이번 시즌 남은 거병 ${Math.max(0, left)}/${R.max}`]];
  const can = req.every(([ok]) => ok);
  openModal(`<h2>🚩 거병 <span class="dim small">· ${dateText(S.turn + 1 + slot)} (${fmtClock(slotTime(slot))}) 턴에 예약</span></h2>
    <p>새 세력을 세우고 ${cmdTitle()}${josa(cmdTitle(), '이가').slice(-1)} 됩니다.</p>
    <p class="small">${req.map(([ok, t]) => `<span class="${ok ? '' : 'dim'}">${ok ? '✔' : '✘'} ${t}</span>`).join('<br>')}</p>
    <p>세력 이름 <input id="riseName" maxlength="${R.nameMax}" placeholder="1~${R.nameMax}글자" autocomplete="off" style="width:8em"> <span class="bad small" id="riseWhy"></span></p>
    ${riseColorRow()}
    <ul class="small dim">
      <li>거병하면 명성 +${R.meritEmpty} (도적 제압 시 +${R.merit}), 그 성이 첫 근거지가 돼요.</li>
      <li>${R.protect}턴 동안은 공격받지도, 공격하지도 못해요 (파괴·유언·요술 포함).</li>
      <li>${emptyMode() ? '군주는 하야할 수 없어요 (소속 장수가 있는 경우). 양도로만 자리를 넘길 수 있어요. 장수가 군주 혼자일 때는 [하야]로 벌칙 없이 해체할 수 있어요.' : `${R.lockTurns}턴 동안은 하야·대도독 반납·위임을 할 수 없어요.`}</li>${emptyMode() ? `<li>${R.protect}턴 보호 중에도 공백지·도적군 성으로는 출진할 수 있어요. 실행 턴에 색이나 이름이 다른 세력과 겹치면 거병이 실패해요.</li>` : ''}
    </ul>
    <div class="modalBtns"><button data-close>취소</button><button id="riseOk" class="main"${can ? '' : ' disabled'}>예약</button></div>`, box => {
    box.querySelector('#riseOk').onclick = () => {
      const name = box.querySelector('#riseName').value.trim(), why = riseNameWhy(name);
      if (why) { box.querySelector('#riseWhy').textContent = why; return; }
      const ce = box.querySelector('#riseColor'), color = ce ? ce.value : undefined, cw = ce ? riseColorWhy(color) : ''; // 빈 땅 시작: 색 (2026-12-15)
      if (cw) { box.querySelector('#riseColorWhy').textContent = cw; return; }
      closeModal(); reserve(color ? { cmd: 'rise', name, color } : { cmd: 'rise', name });
    };
  });
}
function enlistDialog() {
  const p = me(), at = cityById(p.city), f = at && at.faction && factionById(at.faction);
  const hereOk = !!(f && !f.bandit);
  // 도착하면 임관 (2026-12-15 기획자): 예약의 마지막 이동이 지금 성과 다른 세력 땅이면 고를 수 있다
  const mi = (p.queue || []).map(o => o && o.cmd).lastIndexOf('move'), mo = mi >= 0 ? p.queue[mi] : null;
  const dest = mo && cityById(mo.to), df = dest && dest.faction && factionById(dest.faction);
  const arriveOk = !!(df && !df.bandit && (!hereOk || df.id !== f.id));
  if (!hereOk && !arriveOk) { alert(`${at ? at.name : '이곳'}은(는) 임관할 세력이 없는 땅이에요. 세력의 성으로 이동한 뒤 임관하세요.`); return; }
  const wait = hereOk && rejoinLeft(p, f.id), full = hereOk && (S.joinFull || []).includes(f.id), blocked = !!(wait || full);
  const sw = x => `<span class="swatch" style="background:${x.color}"></span><b>${esc(x.name)}</b>`;
  const NOW_NOTE = '턴을 쓰지 않고 바로 소속돼요. 예약해 둔 재야 명령은 모두 지워져요.';
  const ARR_NOTE = '이동 칸 말고는 턴을 더 쓰지 않아요. 도착했을 때 주인이 바뀌었거나 임관할 수 없으면 이동만 해요.';
  const nowText = hereOk ? `지금 바로: <b class="hi">${esc(at.name)}</b>에서 ${sw(f)} 세력에` : '';
  const arrText = arriveOk ? `도착하면: <b class="hi">${esc(dest.name)}</b>에 도착하는 턴에 ${sw(df)} 세력에` : '';
  const both = hereOk && arriveOk;
  openModal(`<h2>임관</h2>
    ${both ? `<p><label><input type="radio" name="enWhen" value="now" checked> ${nowText}</label></p>
    <p><label><input type="radio" name="enWhen" value="arrive"> ${arrText}</label></p>`
    : `<p>${hereOk ? nowText : arrText} 임관하시겠습니까?</p>`}
    <p id="enWarn" class="bad"${hereOk && blocked ? '' : ' hidden'}>${wait ? `지금은 하야 대기 중이에요 (${wait}턴 남음).` : full ? '장수가 많은 세력이라 지금은 임관할 수 없어요.' : ''}</p>
    <p id="enNote" class="dim small">${hereOk ? NOW_NOTE : ARR_NOTE}</p>
    <div class="modalBtns"><button data-close>취소</button><button id="enOk" class="main"${hereOk && blocked ? ' disabled' : ''}>확인</button></div>`, box => {
    const ok = box.querySelector('#enOk'), warn = box.querySelector('#enWarn'), note = box.querySelector('#enNote');
    const when = () => (both ? box.querySelector('input[name=enWhen]:checked').value : hereOk ? 'now' : 'arrive');
    box.querySelectorAll('input[name=enWhen]').forEach(r => { r.onchange = () => {
      const arrive = when() === 'arrive';
      warn.hidden = arrive || !blocked; ok.disabled = !arrive && blocked;
      note.textContent = arrive ? ARR_NOTE : NOW_NOTE;
    }; });
    ok.onclick = async () => { const w = when(); closeModal(); if (await call(w === 'arrive' ? 'enlistArrive' : 'enlistNow')) renderAll(); }; // 고른 것을 창을 닫기 전에 읽는다 (닫으면 창 내용이 지워진다)
  });
}

// ===== 도움말 (초심자 안내) =====
// 핵심만 짧게. 숫자는 rules.js에서 가져와서 규칙을 고쳐도 안내가 따라간다
// 한 번에 한 항목씩: 위의 항목 단추나 이전·다음으로 넘겨 본다
// 도움말 (2026-11-14 기획자: 첫 화면은 섹션 목록, 하나씩 눌러 들어간다). page -1 = 목록
function helpDialog(page = -1) {
  const turnMin = RULES.turnLength / MIN, nightMin = RULES.night.turnLength / MIN;
  const pages = [
    ['🎯 목표', '<p>세력에 들어가 동료들과 함께 이웃 성을 하나씩 차지해, 천하를 손에 넣는 게임이에요.</p>'],
    ['⏳ 턴과 명령 예약', `<ul>
      <li>1턴 = ${turnMin}분 = 게임 속 <b>1달</b>. 모든 장수가 같은 정각에 움직여요. 밤 ${RULES.night.from}~${RULES.night.to}시에는 1턴 = ${nightMin}분으로 느려져요.</li>
      <li>오른쪽 <b>명령 예약표</b>에 ${RULES.queueSize}턴까지 명령을 넣어 두면, 접속하지 않아도 한 턴에 하나씩 실행돼요.</li>
      <li>실행할 수 없는 명령(금이 모자람 등)은 <b>실패 → 대기</b>로 넘어가요. 결과는 <b>기록</b> 창에서 확인해요.</li></ul>`],
    ['💰 금과 군량', `<ul>
      <li><b>💰금</b> (내 것): 1·4·7·10월에 내가 있는 성의 <b>상업 수치</b>에 따라 들어와요. 징병·수련·상점·군량 구매에 써요. 내정은 금 없이 턴만 써요.</li>
      <li><b>🌾군량</b> (성마다 따로): 4·10월에 그 성의 <b>농업 수치</b>에 따라 수확하고, 병사는 머무는 성의 군량을 매달 먹어요(100명당 ${Math.round(RULES.foodPerTroops * 100)}). 출진하면 병력의 ${Math.round(RULES.marchFoodRate * 100)}%만큼이 소비돼요${statV1() ? ` (통솔 10마다 ${Math.round(RULES.statV1.leaMarchFood * 1000)}%씩 덜 써요)` : ''}.</li>
      ${seasonNow() >= RULES.crowdFromSeason ? `<li><b>🏯성 정원</b>: 한 성에 머무는 우리 세력 장수가 정원(소성 ${RULES.crowdCap[1]} · 중성 ${RULES.crowdCap[2]} · 대도시 ${RULES.crowdCap[3]}명)을 넘으면, 그 성 장수 모두의 금 수입 중 <b>상업 몫</b>이 줄어요. 많이 넘을수록 더 크게 줄어요. 성 정보의 장수 칸에서 볼 수 있어요.</li>` : ''}</ul>`], // 성 정원 (2026-11-13 도움말, 시즌 7부터)
    ['📊 능력치', `<ul>
      ${statV1() ? `<li><b>최대 병력</b>: 세 능력치 평균 × ${RULES.statV1.troopsPerAvg} ${RULES.statV1.troopsBase < 0 ? "- " + fmt(-RULES.statV1.troopsBase) : "+ " + fmt(RULES.statV1.troopsBase)}${RULES.statV1.meritTroops ? ` + 명성 × ${RULES.statV1.meritTroops} (명성 몫은 최대 ${fmt(RULES.statV1.meritTroopsMax)})` : ''}. 징병 1번에 ${fmt(RULES.statV1.draftBase)} + 통솔 × ${RULES.statV1.draftPer.min}~${RULES.statV1.draftPer.max}명이 모여요.</li>
      <li><b>통솔</b>: 징병 속도(빨리 채움)${RULES.statV1.leaMarchFood ? ', 출진 군량 절약' : ''}, 치안, 보병${RULES.statV1.leaDmgCut ? `, 모든 병종 받는 피해 감소 (통솔 10마다 -${Math.round(RULES.statV1.leaDmgCut * 10 * 1000) / 10}%)` : ''}</li>` : `<li><b>통솔</b>: 최대 병력(통솔 × ${RULES.troopsPerLea}), 징병, 치안, 보병</li>`}
      <li><b>무력</b>: 축성, 기병, <b>단기접전</b>(양쪽 무력 ${RULES.duel.minWar} 이상이면 전투 중 가끔), <b>돌격</b>(무력 ${RULES.charge.minWar} 이상이면 전투 중 가끔), 모든 병종 전투력에 보너스 (무력 10마다 +${Math.round(RULES.warPer1 * 10 * 1000) / 10}%)</li>
      <li><b>지력</b>: 농업·상업, 궁병, <b>계략</b>(파괴·유언·첩보 성공률), <b>책략</b>(지력 ${RULES.scheme.minInt} 이상이면 전투 중 가끔)</li>
      <li>행동하면 그 능력치의 <b>경험치</b>가 쌓이고, 다 차면 1 올라요. (내정 → 그 내정의 능력치, 출진 → 병종의 능력치${seasonNow() >= RULES.s9cmd.fromSeason ? '' : ', <b>수련</b> → 고른 능력치'})</li>
      <li><b>상점</b>(장수 창의 단추)에서 명마(통솔)·명검(무력)·서적(지력)를 사면 하나에 +${SHOP.명검.bonus}. 예약 없이 바로 사지고, 여러 번 살 수 있지만 살 때마다 비싸져요.</li></ul>`],
    ['⚔ 싸우는 법', `<ol>
      <li><b>징병</b>으로 병사를 모아요. 병종은 <b>기병 → 보병 → 궁병 → 기병</b> 순으로 상대에게 강해요 (전투력 +${Math.round((seasonNow() >= 7 ? RULES.matchupS7 : RULES.matchup) * 100)}%). 다른 병종을 모으면 있던 병력은 해산하니 조심해요.</li>
      <li>적 성을 누르면 수비대와 장수 수비가 있는지만 보여요. 병력은 <b>첩보</b>에 성공해야 알 수 있어요.</li>
      <li>출진하면 최대 <b>${RULES.roundsMax}합</b>까지 싸워요. 수비 부대를 모두 쓰러뜨리면 이어서 <b>성벽</b>을 공격해요. <b>방어가 0이 되면 점령</b>해요. 지키는 장수가 없는 성도 성벽은 깎아야 해요.</li>
      <li>상대의 방어가 강하다면 <b>계략</b>(파괴·유언)으로 적 성의 방어·치안을 깎아 두면 좋아요.</li>
      <li>빈 땅(공백지)은 싸우지 않고 들어가요.</li></ol>`],
    // 전투 상세 (2026-11-04): 정확한 공식 대신 조건·느낌·예시만. 길어서 안에서 스크롤한다 (.helpScroll)
    ['🗡 전투 상세', `<div class="helpScroll">
      <p>출진하면 최대 ${RULES.roundsMax}합을 싸워요. 합 중에 아래 일이 가끔 벌어지는데, 셋 다 출진 한 번에 한 번까지만 나와요.</p>
      <p class="helpSub">⚡ 단기접전</p><ul>
      <li>양쪽 모두 무력 ${RULES.duel.minWar} 이상일 때 낮은 확률로 발생해요.</li>
      <li>무력이 높은 쪽이 이기기 쉽지만, 낮은 쪽이 이길 때도 있어요.</li>
      <li>진 쪽만 병력을 잃고, 이긴 쪽 무력이 높을수록 많이 잃어요. (예: 무력 100이 이기면 1,500~2,000명)</li>
      <li><b>빠뜨롱 나와</b>가 있으면 더 자주 벌어지고, 가진 쪽이 더 잘 이겨요.</li></ul>
      <p class="helpSub">🔥 책략 · 🐎 돌격</p><ul>
      <li>책략은 지력, 돌격은 무력으로 해요. ${seasonNow() >= RULES.anySideFrom ? `${RULES.scheme.minInt} 이상이면 상대보다 낮아도 쓸 수 있어요. 공격·수비 어느 쪽이든 써요. 능력치가 높은 쪽이 먼저 기회를 잡아요.` : `${RULES.scheme.minInt} 이상이고 상대보다 높아야 쓸 수 있어요. 공격·수비 어느 쪽이든 써요.`}</li>
      <li>능력치가 높을수록 발생 확률이 높아요.</li>
      <li>상대와 능력치 차이가 클수록 아파요.</li>
      <li>책략과 돌격은 따로 세서, 한 출진에 둘 다 나올 수도 있어요.</li></ul>
      <p>🛡 <b>침착</b> 특성이 있으면 ${seasonNow() >= 9 ? `상대의 단기접전·책략·돌격을 ${Math.round(GENERAL_TRAITS.calm.calmBlock * 100)}% 확률로 무효로 해요.` : "단기접전·책략·돌격으로 받는 피해가 절반이에요."}</p>
      <p class="helpSub">🏯 공성</p><ul>
      <li>수비 부대를 모두 물리치면(또는 막는 부대가 없으면) 성벽을 공격해요.</li>
      <li>남은 병력이 많을수록 방어를 많이 깎지만, 성벽에서 날아오는 화살·돌에 그만큼 병력도 잃어요. (예: 병력 10,000이면 방어 ${fmt(10000 * RULES.siegeRate.min)}~${fmt(10000 * RULES.siegeRate.max)}을 깎고 ${fmt(10000 * RULES.siegeRate.min * RULES.siegeLoss)}~${fmt(10000 * RULES.siegeRate.max * RULES.siegeLossMax)}명을 잃어요)</li>
      <li><b>방어가 0이 되면 점령</b>이에요. 점령하면 방어는 성 크기에 따라 조금 다시 세워져요.</li>
      <li>방어가 높은 성을 지키는 부대는 받는 피해가 줄어요. (방어 1,000이면 피해 ${wallCutStepped() ? 25 : 30}% 감소)</li>
      <li><b>충차</b>는 방어를 더 많이 깎고, <b>정란</b>은 수비 부대와 싸울 때 강해지고, <b>벽력거</b>는 싸우기 전에 먼저 쏴요.${seasonNow() >= 9 ? ' <b>연노</b>는 성을 지킬 때 강해져요.' : ''}</li></ul>
      ${seasonNow() >= RULES.fieldFromSeason ? `<p class="helpSub">🏕 야전</p><ul>
      <li>같은 턴에 두 성이 <b>서로를 향해 출진</b>하면, 성 밖 들판에서 먼저 1:1로 맞붙어요. (예약 순서대로)</li>
      <li>들판에는 <b>성벽이 없어서</b> 양쪽 모두 공격하는 쪽으로 싸워요.</li>
      <li>야전을 모두 이기면 남은 합으로 그대로 상대 성을 공격해요. 야전과 공성을 합쳐 ${RULES.roundsMax}합이에요.</li>
      <li>${RULES.roundsMax}합 안에 승부가 나지 않으면 양쪽 모두 자기 성으로 돌아가요.</li>
      <li><b>55도발 · 병기 · 설득민수 · 관통맨</b>은 야전에서 통하지 않아요.</li></ul>` : ''}
    </div>`], // 야전 (2026-11-13 도움말, 시즌 7부터)
    ['📋 명령 한눈에', `
      <p class="sub">내정 <span class="dim">(금 없이 1턴)</span></p><ul>
      <li><b>농업</b>: 성의 농업을 올려요. 4·10월 수확 때 군량이 더 들어와요. (지력)</li>
      <li><b>상업</b>: 성의 상업을 올려요. 1·4·7·10월에 금이 더 들어와요. (지력)</li>
      <li><b>축성</b>: 성의 방어를 올려요. 그 성을 지킬 때 받는 피해가 줄어요 (${wallCutStepped() ? '방어가 높을수록 피해 감소 (최대 25%)' : `방어 100마다 피해 ${Math.round(RULES.wallCutPer100 * 100)}% 감소`}). (무력)</li>
      <li><b>치안</b>: 치안을 올려요. ${RULES.peaceOk} 아래면 수입·징병 -${Math.round((1 - peaceIncome(RULES.peaceLow)) * 100)}%, ${RULES.peaceLow} 아래면 수입 -${Math.round((1 - peaceIncome(0)) * 100)}%에 징병할 수 없어요. (통솔)${seasonNow() >= RULES.s9cmd.fromSeason ? `<br>치안이 최대치여도 할 수 있어요. 이때 이 성에 적 첩보가 걸려 있으면 ${Math.round(RULES.s9cmd.counterSpy * 100)}% 확률로 <b>첩자 색출</b>: 적 세력의 정보망을 끊어요.` : ''}${seasonNow() >= RULES.s9cmd.fromSeason ? `</li>
      <li>🎲 모든 내정은 ${Math.round(RULES.s9cmd.domExplore * 100)}% 확률로 <button class="link" id="helpExplore"><b>탐색 이벤트</b></button>가 함께 일어나요 (금·군량·의병·장비·보물·특성 주머니 등, 가끔 도적).` : ''}</li></ul>
      <p class="sub">군사</p><ul>
      <li><b>징병</b>: 금 ${RULES.myGoldCost.draft}으로 병사를 모아요. 병종(보병·기병·궁병)을 골라요.</li>
      <li><b>출진</b>: 이웃 성을 공격해요. 공백지는 싸우지 않고 들어가요.</li>
      <li><b>이동</b>: 우리 땅으로 ${RULES.moveRange}칸 안의 우리 성으로 옮겨요.</li>
      ${RULES.features.siege ? '<li><b>병기</b>: 금으로 충차·정란·벽력거' + (seasonNow() >= 9 ? '·연노' : '') + '를 만들어요. 공격할 때 힘이 돼요.' + (seasonNow() >= 9 ? ' 벽력거는 수비할 때도 쏘고, 연노는 수비할 때만 힘이 돼요.' : '') + '</li>' : ''}</ul>
      <p class="sub">계략 <span class="dim">(지력이 높을수록 잘 돼요)</span></p><ul>
      <li><b>파괴</b>: 이웃 적 성의 방어를 깎아요.</li>
      <li><b>유언</b>: 이웃 적 성의 치안·농업·상업을 깎아요.</li>
      ${cmdOn('spy') ? `<li><b>첩보</b>: ${spyRange() > 1 ? `${spyRange()}칸 안의` : '이웃'} 적 성의 농업·상업·방어·치안·군량을 알아내요. 성공하면 ${RULES.spyTurns}턴 동안 우리 세력 모두가 볼 수 있어요.</li>` : ''}</ul>
      <p class="sub">기타</p><ul>
      ${RULES.features.explore && seasonNow() < RULES.s9cmd.fromSeason ? `<li><button class="link" id="helpExplore"><b>탐색</b></button>: 금 ${RULES.myGoldCost.explore}으로 주변을 뒤져요. 금·군량·의병·장비·보물을 얻거나, 가끔 도적을 만나요. <span class="dim">(탐색을 누르면 확률표)</span></li>` : ''}
      ${seasonNow() >= RULES.s9cmd.fromSeason ? '' : `<li><b>수련</b>: 금 ${RULES.myGoldCost.train}으로 고른 능력치의 경험치를 쌓아요.</li>`}
      <li><b>군량 구매</b>: 금을 군량으로 바꿔요. 시세는 매달 바뀌어요.</li>
      <li><b>군량 수송</b>: ${RULES.moveRange}칸 안의 우리 성과 군량을 주고받아요.</li>
      <li><b>증축</b>: 모든 내정치가 최대치의 ${Math.round(RULES.expand.ready * 100)}% 이상인 우리 소성·중성${capitalOn() ? "·대도시" : ""}을 한 단계 키워요${capitalOn() ? " (대도시 → 수도는 세력당 하나)" : ""}. 많은 금을 쓰는 대신 명성과 능력 경험치를 얻을 수 있어요.</li></ul>`],
    // 대도독 · 동맹 (2026-11-13 도움말, 시즌 7부터): 숫자는 RULES.commander에서
    ...(seasonNow() >= RULES.commander.fromSeason ? [['🚩 대도독', (R => `<div class="helpScroll">
      <p>세력마다 한 명 둘 수 있는 길잡이예요. 다른 장수에게 명령을 내리지는 못하고, 공지 · 방침 · 동맹을 맡아요. 대도독 칸은 명령 창 아래에 있어요.</p>
      <p class="helpSub">🚩 대도독 되기</p><ul>
      <li>명성 ${fmt(R.minMerit)} 이상이고 세력 장수가 ${R.minMembers}명 이상이면 <b>도독직 수락</b>으로 오를 수 있어요. 세력의 첫 대도독은 세력 명성 1위만 될 수 있어요.</li>
      <li>명성 ${fmt(R.minMerit)} 이상인 같은 세력 장수에게 <b>위임</b>할 수 있어요. 받는 장수가 ${R.handWait / (60 * MIN)}시간 안에 수락해야 넘어가요.</li>
      <li>직접 <b>반납</b>할 수 있어요. ${R.offline / (60 * MIN)}시간 넘게 접속하지 않거나, 명성이 ${fmt(R.minMerit)} 아래로 떨어지거나, 세력 장수가 ${R.minMembers}명 아래로 줄면 자리를 잃어요.</li>
      <li>대도독은 이름 옆에 🚩가 붙어요.</li>${seasonNow() >= R.perkFromSeason ? `
      <li><b>혜택</b>: 병력 상한 +${fmt(R.perkTroops)}, 금 수입 +${Math.round(R.perkGold * 100)}%</li>
      <li>직접 반납하면 ${R.resignWait}턴 동안 다시 맡을 수 없어요. (위임은 괜찮아요)</li>` : ''}</ul>
      <p class="helpSub">📌 공지</p><ul>
      <li>세력 채팅 맨 위에 고정돼요. (${R.noticeLen}자)</li></ul>
      <p class="helpSub">🧭 방침</p><ul>
      <li>방어할 성과 공격 목표를 하나씩 정하면 우리 세력 지도에 🛡 · 🗡로 표시돼요. 강제는 없어요.</li>${policyFxOn() ? `
      <li>🛡 방어할 성: 지키는 쪽이 받는 피해 -${Math.round(R.policyFx.def * 100)}% · 🗡 공격 목표: 그 성으로 출진하면 공격력 +${Math.round(R.policyFx.atk * 100)}% (야전 포함)</li>
      <li>효과는 바꾼 뒤 ${R.policyFx.delay}턴이 지나야 켜져요. 대도독이 없어지면 방침도 사라져요.</li>` : ''}</ul>
      <p class="helpSub">🤝 동맹</p><ul>
      <li>양쪽 세력 모두 대도독이 있어야 해요. 기간을 ${R.allyMin}~${R.allyMax}턴 중에 정해 제안하고, 상대 대도독이 ${R.handWait / (60 * MIN)}시간 안에 수락하면 맺어져요.</li>
      <li>동맹 중에는 서로 <b>출진 · 파괴 · 유언</b>을 할 수 없어요. 예약은 되지만 실행할 때 막히고, 금 · 군량은 들지 않아요. 첩보는 돼요.</li>
      <li>세력당 ${R.allyMax2}개까지 맺을 수 있어요.</li>
      <li><b>파기</b>하면 ${R.allyBreakTurns}턴 뒤에 풀려요. (그동안은 아직 동맹) 파기한 세력 장수 모두 명성 -${R.allyBreakMerit}, 대도독은 -${R.allyBreakMeritCmd}예요.</li>
      <li>기간이 끝나서 풀리면 벌칙은 없어요.</li></ul>
      <p class="helpSub">🚪 해고</p><ul>
      <li>${R.fireOffline / HOUR}시간 넘게 접속하지 않은 세력 장수를 해고할 수 있어요.${awayNote()}</li>
      <li>해고된 장수는 재야가 되고 거느리던 병력은 해산해요.</li></ul>
    </div>`)(RULES.commander)]] : []),
    // 작은 팁 (2026-11-10): 제목 상자만 보이고, 누르면 펼쳐지고 다시 누르면 접힌다 (details)
    ['💡 작은 팁', `<div class="tipBoxes">
      <details class="tipBox"><summary>특성</summary><p>각 세력과 장수에게 개성을 주는 <b>특성</b>이 있어요. 장수 정보에서 확인할 수 있고, 탐색을 하면 특성을 바꿀 기회를 얻을 수도 있어요. <button class="link" id="helpTraitOdds">확률표</button></p></details>
      <details class="tipBox"><summary>보물</summary><p>${seasonNow() >= RULES.s9cmd.fromSeason ? '치안 순찰(탐색 이벤트)이나 적 성 함락에서' : '탐색을 하다 보면'} 아주 드물게 <b>전설의 보물</b>을 찾을 수 있어요. 능력치를 +3~+7 올려 주고, 능력치 최대치(${RULES.statMax})를 넘길 수도 있어요. 보물은 세상에 하나씩이고 장수 한 명당 1개까지 가질 수 있어요. 싸우다 내 부대가 전멸하면 낮은 확률로 보물이 사라지거나(${Math.round(TREASURE_RULES.loseRate * 100)}%) 적에게 빼앗길 수 있으니(${Math.round(TREASURE_RULES.takeRate * 100)}%) 조심하세요.</p></details>
      <details class="tipBox"><summary>세력</summary><p><b>세력</b> 창에서 세력을 누르면 그 세력의 인원수와 특성을 볼 수 있어요.</p></details>
      <details class="tipBox"><summary>방어 모드</summary><p>장수 창의 <b>방어 모드</b>를 켜 두면, 내가 있는 성이 공격받을 때 앞장서서 막아요. 한 성에 최대 ${RULES.defenseMax}명까지 켤 수 있고, 수비 장수가 쓰러지면 병력 많은 장수가 자동으로 이어받아요.</p></details>
      <details class="tipBox"><summary>명성</summary><p><b>명성</b>이 높을수록 금 수입과 징병되는 병사가 늘어나요. <button class="link" id="helpMeritTable">명성표</button></p></details>
      <details class="tipBox"><summary>훈장</summary><p>시즌이 끝날 때 세력과 상관없이 명성 상위 ${RULES.heroCount}명${RULES.heroCount === 5 ? '(오호대장)' : ''}이 받아요.${(S && S.season || 1) >= RULES.underdogMedalFrom ? ` ${RULES.heroCount}명이 모두 통일 세력 소속이면, 다른 세력 소속 중 명성 1위(호적수)도 받아요.` : ''} 하나마다 다음 시즌부터 통솔·무력·지력 +${RULES.medalBonus}로 시작해요${RULES.medalBonusMax < Infinity ? ` (최대 +${RULES.medalBonusMax})` : ''}.</p></details>
      <details class="tipBox"><summary>수비대장</summary><p><b>수비대장</b>은 게임 초반 공백지를 제외한 성을 지켜주는 NPC 부대예요. 해당 세력의 소속 장수가 없는 동안에는 매턴 병력을 조금씩 회복하고, 한번 전멸하면 다시 생기지 않아요. 군량은 먹지 않아요.</p></details>
      <details class="tipBox"><summary>임관 제한</summary><p>시즌 초반에는 한 세력에 장수가 몰리지 않도록, 전체 장수 중 일정 비율 이상이 모인 세력에는 새로 임관할 수 없어요. (${joinCapText()}) ${emptyMode() ? `(재야는 세지 않음, 장수가 ${RULES.joinCap.free}명 이하인 세력은 언제나 임관 가능)` : `(세력에 든 장수가 ${RULES.joinCap.minTotal}명 이상일 때부터, 성이 남은 세력이 ${RULES.joinCap.offAt}개 이하가 되면 제한 없음, 그 뒤로 다시 생기지 않음)`}</p></details></div>`], // 임관 제한 팁 (2026-11-20 기획자)
  ];
  if (page < 0 || !pages[page]) { // 첫 화면: 섹션 단추 목록
    openModal(`
    <h2>땅국지 도움말</h2>
    <div class="helpIndex">${pages.map(([t], i) => { const m = t.match(/^(\S+)\s+(.*)$/); return `<button data-page="${i}"><span class="hiIc">${m ? m[1] : ''}</span><span class="hiT">${m ? m[2] : t}</span></button>`; }).join('')}</div>
    <div class="modalBtns"><button data-close class="main">닫기</button></div>`, box => {
      box.querySelectorAll('[data-page]').forEach(b => { b.onclick = () => helpDialog(+b.dataset.page); });
    });
    $('#modalBox').classList.add('wideBox');
    return;
  }
  const [title, body] = pages[page];
  openModal(`
    <h2>땅국지 도움말</h2>
    <div class="help"><h3>${title}</h3>${body}</div>
    <div class="modalBtns helpNav">
      <button data-close class="main">닫기</button>
      <button id="helpList">☰ 목록으로</button>
    </div>`, box => {
    $('#helpList').onclick = () => helpDialog(-1);
    const ex = box.querySelector('#helpExplore');
    if (ex) ex.onclick = () => exploreOddsDialog(page, '도움말로', 'normal');
    const mt = box.querySelector('#helpMeritTable');
    if (mt) mt.onclick = () => meritTableDialog(() => helpDialog(page), '도움말');
    const to = box.querySelector('#helpTraitOdds');
    if (to) to.onclick = () => traitOddsDialog(() => helpDialog(page), '도움말');
  });
  $('#modalBox').classList.add('wideBox');
}
// 도움말에서 들어가는 탐색 확률표 (2026-10-31). 숫자는 rules.js의 EXPLORE에서 읽는다. from: 돌아갈 도움말 쪽 (또는 돌아갈 함수, backName: 단추 이름. 패치노트에서도 연다 2026-11-07)
function exploreOddsDialog(from, backName = '도움말로', tab = null) { // tab: 처음 열 탭 ('normal' | 'ronin'). 없으면 재야면 재야 탭
  const range = o => `${fmt(o.min)}~${fmt(o.max)}`;
  const text = {
    gold: e => `금 +${range(e)}<br><span class="dim">그중 ${Math.round(e.jackpot.rate * 100)}%는 대박 +${range(e.jackpot)}</span>`,
    food: e => `그 성 군량 +${range(e)}<br><span class="dim">그중 ${Math.round(e.jackpot.rate * 100)}%는 대박 +${range(e.jackpot)}</span>`,
    troops: e => `병력 +${range(e)} <span class="dim">(지금 병종, 없으면 보병)</span>${e.ronin ? '<br>병력이 상한이면 남는 의병은 돌려보냄' : '<br>내 병력이 상한이면 수비대로 배치'}`,
    item: () => '장비 하나 (명마·명검·서적) 획득',
    feast: e => `그 성 치안 +${e.peace}, 농업·상업 각각 +${e.min}~${e.max}`,
    none: () => '아무 일 없음',
    bandit: e => e.minRate == null ? `금 -${Math.round(e.goldMinRate * 100)}~${Math.round(e.goldMaxRate * 100)}%` : `병사가 있으면 병력 -${Math.round(e.minRate * 100)}~${Math.round(e.maxRate * 100)}%<br>없으면 금 -${Math.round(e.goldMinRate * 100)}~${Math.round(e.goldMaxRate * 100)}%`,
    master: e => `무작위 능력치 +${e.gain}`,
    pouch: () => `특성 3장 중 하나로 바꾸거나 지금 특성 유지${seasonNow() >= 7 ? '<br>R 최소 1장 보장(다시 뽑기 포함)' : ''}`,
    spy: () => `가장 가까운 적 성 하나의 정보가 ${RULES.spyTurns}턴 동안 우리 세력에 보임`,
    engineer: () => siegeDurOn() ? `병기가 있으면 내구도 ${SIEGE_EFFECT.durFix[0]}~${SIEGE_EFFECT.durFix[1]} 회복 <span class="dim">(가득이면 효과 없음)</span><br>없으면 병기 하나 무작위 획득 (내구도 ${SIEGE_EFFECT.durMax})` : '병기가 있으면 강화: 부서질 때 1번 버팀 (중첩 불가)<br>없으면 병기 하나 무작위 획득', // 2026-11-15 기획자 문구
    sage: e => `무작위 능력치 경험치 +${e.min}~${e.max}${seasonNow() >= RULES.s9cmd.fromSeason ? '' : '<br><span class="dim">수련 횟수에는 안 셈</span>'}`, // 재야 (2026-11-19)
    help: e => `명성 +${e.min}~${e.max}`,
    treasure: () => `전설의 보물 하나 (능력치 +3~+7, 세상에 하나씩, 장수당 1개까지)<br>${seasonNow() >= 7 ? '이미 보물이 있으면 교환 가능, 남은 보물이 없으면 장비 발견' : '이미 보물이 있으면 장비 발견'}`, // 시즌 7부터 바꾸기·팔기 (2026-11-13 표 문구)
  };
  const name = { gold: '금 발견', food: '군량 발견', troops: '의병 합류', item: '장비 발견', feast: '마을 잔치', none: '허탕', bandit: '도적', master: '★ 달인', pouch: '특성 주머니', spy: '밀서 입수' /* 2026-11-26 기획자: 첩자 심문 → 밀서 입수 (첩보·첩자 색출과 헷갈려서) */, engineer: '기술자', treasure: '★ 보물', sage: '현인', help: '주민 돕기' };
  const rows = list => list.filter(e => e.weight > 0).sort((a, b) => b.weight - a.weight).map(e => `<tr><th>${name[e.key]}</th><td class="num">${e.weight}%</td><td>${text[e.key](e)}</td></tr>`).join('');
  // 일반 / 재야 탭 (2026-11-19 기획자). 재야 표는 시즌 8부터 (재야가 생긴 시즌)
  const roninOk = typeof RONIN_EXPLORE !== 'undefined' && (!S || seasonNow() >= RULES.ronin.fromSeason);
  const tabs = [{ k: 'normal', label: '일반', list: EXPLORE, head: seasonNow() >= RULES.s9cmd.fromSeason ? `내정할 때 ${Math.round(RULES.s9cmd.domExplore * 100)}% 확률로 일어나는 일이에요.` : `금 ${RULES.myGoldCost.explore} · 명성 +${RULES.merit.explore}` }]; // 2026-11-25: 시즌 9는 탐색 명령 대신 내정 이벤트
  if (roninOk) tabs.push({ k: 'ronin', label: '재야', list: RONIN_EXPLORE, head: `금 ${RULES.myGoldCost.explore}` });
  const start = tab === 'normal' || !roninOk ? 'normal' : tab === 'ronin' || (S && S.generals && isRonin(me())) ? 'ronin' : 'normal'; // 재야인 장수는 재야 탭부터 (2026-11-19 기획자 확인)
  openModal(`
    <h2>탐색 확률표</h2>
    ${tabs.length > 1 ? `<div class="helpTabs">${tabs.map(t => `<button data-otab="${t.k}"${t.k === start ? ' class="on"' : ''}>${t.label}</button>`).join('')}</div>` : ''}
    ${tabs.map(t => `<div data-opane="${t.k}"${t.k === start ? '' : ' hidden'}><p>${t.head}</p><table class="oddsTable">${rows(t.list)}</table></div>`).join('')}
    <div class="modalBtns"><button id="exploreBack" class="main">◀ ${backName}</button></div>`, box => {
    box.querySelector('#exploreBack').onclick = () => (typeof from === 'function' ? from() : helpDialog(from));
    box.querySelectorAll('[data-otab]').forEach(b => { b.onclick = () => {
      box.querySelectorAll('[data-otab]').forEach(x => x.classList.toggle('on', x === b));
      box.querySelectorAll('[data-opane]').forEach(p => { p.hidden = p.dataset.opane !== b.dataset.otab; });
    }; });
  });
  $('#modalBox').classList.add('wideBox');
}

// ===== 화면 전환 (기획서 12장 화면 흐름) =====
// 7 장수 생성 → 4 세력 선택 → 5 메인 화면. 1·6 로그인·가입은 서버 단계에서 만든다.
// 처음 켤 때 "로딩 중..." 덮개: 첫 화면이 정해지고 글꼴(둥근모)까지 받은 뒤에 걷는다. 아무리 늦어도 10초 뒤엔 걷는다 (2026-10-27)
let loaderDone = false;
function hideLoader() {
  if (loaderDone) return;
  loaderDone = true;
  const off = () => { $('#loader').hidden = true; document.body.classList.remove('loading'); };
  Promise.race([document.fonts.load('16px Sam3KR'), new Promise(ok => setTimeout(ok, 10000))]).then(off, off);
}
setTimeout(() => { $('#loader').hidden = true; document.body.classList.remove('loading'); }, 15000); // 혹시 첫 화면을 못 정해도 덮개가 영영 남지 않게

// 첫 화면 지나가는 사람 (2026-11-29 기획자): 흐르는 배경 위 맨 앞 땅(눈) 위를 불규칙한 간격으로 지나간다. 젊은 농민·수염 문관(걷기)·무관(말)
// 그림: img/titlebg/{farmer,scholar,rider}.png = 오른쪽을 보는 4장면 한 줄 (tools/titlebg_sprite.ps1). 1픽셀 = 화면 높이 0.25% (배경과 같은 도트 크기)
// 화면 속도 = 제 걸음 − 땅이 흐르는 속도(초당 4.18vh, 왼쪽). 그래서 오른쪽으로 걷는 사람은 천천히 뒤로 밀리고, 말은 앞으로 나아간다
// w: 나올 비율 (2026-11-29 기획자: 셋 다 같게 1·1·1)
const TRAV = [
  { img: 'farmer', w: 1, speed: 2.6, fps: 4 }, // 2026-11-29 기획자: 너무 작고 빨라서 40px·초당 4장면
  { img: 'scholar', w: 1, speed: 2.2, fps: 3.5 },
  { img: 'rider', w: 1, speed: 13, fps: 10 }, // 달리기(질주) 그림, 더 빠르게 (2026-11-29)
];
const TRAV_PX = 0.25, TRAV_GROUND = 4.24, TRAV_FOOT = 29.5; // 발 높이: 화면 아래에서 28.5~29.5vh = 땅 위 눈 사이 길 가운데 (2026-11-29 기획자: 길을 걷는 느낌, r_ground_road3 두툼한 눈)
let travTimer = null;
function travStart() {
  if (travTimer || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const next = first => { travTimer = setTimeout(() => { travSpawn(); next(); }, (first ? 2000 : 7000) + Math.random() * 16000); }; // 처음엔 2~18초, 그 뒤 7~23초마다
  next(true);
}
// 첫 화면 배경 잠시 멈춤 (2026-11-29 기획자: 미니게임 하는 동안). 배경 흐름·걷기 장면·이동 모두 멈추고, 새 인물도 안 나온다
function titleBgPause(on) {
  document.body.classList.toggle('bgPause', on);
  document.querySelectorAll('.trav').forEach(e => e.getAnimations().forEach(a => (on ? a.pause() : a.play())));
}
function travStop() { clearTimeout(travTimer); travTimer = null; document.querySelectorAll('.trav').forEach(e => e.remove()); }
function travSpawn() {
  if (!document.body.classList.contains('titleAnim') || document.body.classList.contains('bgPause') || document.hidden || document.querySelectorAll('.trav').length >= 3) return; // 동시에 최대 3명 (2026-11-29 기획자, 2에서)
  let r = Math.random() * TRAV.reduce((s, t) => s + t.w, 0), t = TRAV[0];
  for (const x of TRAV) { r -= x.w; if (r < 0) { t = x; break; } }
  const im = new Image();
  im.onload = () => {
    const vh = innerHeight / 100, fw = im.naturalWidth / 4, fh = im.naturalHeight, W = fw * TRAV_PX * vh, H = fh * TRAV_PX * vh;
    const right = Math.random() < 0.5, v = (right ? t.speed - TRAV_GROUND : -(t.speed + TRAV_GROUND)) * vh; // 화면에서 초당 px (+ 오른쪽)
    const x0 = v > 0 ? -W : innerWidth, x1 = v > 0 ? innerWidth : -W, dur = Math.abs(x1 - x0) / Math.abs(v) * 1000;
    const el = document.createElement('div');
    el.className = 'trav';
    el.style.cssText = `width:${W}px;height:${H}px;bottom:${TRAV_FOOT - Math.random()}vh;background-image:url("${im.src}");background-size:${W * 4}px ${H}px;--sw:${W * 4}px;animation-duration:${4 / t.fps}s`;
    const tr = [...document.querySelectorAll('.xmasLayer')].pop(); if (tr) tr.after(el); else document.body.prepend(el); // 맨 앞에 넣어서 다른 화면 요소보다 아래에 그려지게 (크리스마스판: 길가 나무보다 앞)
    const flip = right ? '' : ' scaleX(-1)';
    el.animate([{ transform: `translateX(${x0}px)${flip}` }, { transform: `translateX(${x1}px)${flip}` }], { duration: dur, easing: 'linear' }).onfinish = () => el.remove();
  };
  im.src = `img/titlebg/${t.img}${document.body.classList.contains('xmas') ? '_x' : ''}.png?v=${TRAV_V}`; // 크리스마스판: 산타 옷 (2026-12-22)
}
const TRAV_V = 4; // 사람 그림을 바꾸면 올린다 (브라우저가 옛 그림을 기억하지 않게)

// 크리스마스판 (2026-12-22 기획자): 'admin' = 관리자만 · 'all' = 모두 · 'off' = 끔. 장식한 집(style.css field_x) · 산타 옷 사람(*_x.png) · 길가 불빛 나무 · 눈
let XMAS_ON = false; // 2026-12-22 기획자: 관리 → 공지 [크리스마스 테마] 체크 (서버 S.xmas, status로 받는다). 켜면 모두에게, 끄면 아무에게도
// 길가 나무: 나무 줄 그림(xtree)을 땅과 같은 속도로 흘리고, 불빛만 뽑은 두 장(xlightA·B)을 번갈아 깜빡인다. 그림은 tools/titlebg_xtree.ps1
const XTREE = { w: 452, h: 76, bottom: 32.5, sec: 320, loops: 12 }; // 그림 폭 452px = 113vh (땅 그림 두 장 폭), 320초에 12번 = 땅과 같은 초당 4.24vh
let xmasRaf = 0;
function xmasStart() {
  if (document.querySelector('.xmasLayer')) return;
  const W = XTREE.w * TRAV_PX, H = XTREE.h * TRAV_PX; let prev = null;
  for (const n of ['xtree', 'xlightA', 'xlightB']) {
    const el = document.createElement('div');
    el.className = 'xmasLayer ' + n;
    el.style.cssText = `height:${H}vh;bottom:${XTREE.bottom}vh;background-image:url("img/titlebg/${n}.png?v=${TRAV_V}");background-size:${W}vh ${H}vh;--pan:-${(W * XTREE.loops).toFixed(2)}vh;animation-duration:${XTREE.sec}s${n === 'xtree' ? '' : ', 1.2s'}`;
    if (prev) prev.after(el); else document.body.prepend(el); prev = el; // 나무 → 불빛 차례 (불빛이 위)
  }
  snowStart();
}
// 첫 화면이면 크리스마스판을 켜고 끈다. 사람이 이미 지나가는 중이면 그 사람은 그대로 (다음 사람부터 옷이 바뀐다)
function xmasApply() {
  document.body.classList.toggle('xmas', document.body.classList.contains('titleAnim') && XMAS_ON);
  if (document.body.classList.contains('xmas')) xmasStart(); else xmasStop();
}
function xmasStop() { document.querySelectorAll('.xmasLayer, #snowCv').forEach(e => e.remove()); cancelAnimationFrame(xmasRaf); xmasRaf = 0; }
// 눈 (2026-12-22): 네모난 도트 눈송이. 가까운 눈은 크고 빠르게, 먼 눈은 작고 느리게. 미니게임 중(bgPause)·창이 숨으면 멈춘다
function snowStart() {
  const cv = document.createElement('canvas'); cv.id = 'snowCv'; document.body.append(cv); // 맨 뒤에 넣어 사람·나무보다 앞에 (첫 화면 글·단추는 z-index 1이라 그 위)
  const g = cv.getContext('2d'); let W = 0, H = 0, px = 1, last = 0;
  const fit = () => { W = cv.width = innerWidth; H = cv.height = innerHeight; px = Math.max(1, Math.round(H * TRAV_PX / 100)); };
  fit(); addEventListener('resize', fit);
  const flakes = Array.from({ length: 220 }, () => { const z = Math.random(); const land = 0.62 + Math.random() * 0.09; return { x: Math.random(), y: Math.random() * land, land, z, s: z < 0.5 ? 1 : z < 0.85 ? 2 : 3, ph: Math.random() * 6.3 }; });
  const step = t => {
    if (!cv.isConnected) return;
    xmasRaf = requestAnimationFrame(step);
    const dt = Math.min(0.05, (t - (last || t)) / 1000); last = t;
    if (document.body.classList.contains('bgPause')) return;
    g.clearRect(0, 0, W, H);
    for (const f of flakes) {
      const v = 0.03 + f.z * 0.09; // 화면 높이 비율 / 초
      f.y += v * dt; f.ph += dt * (0.6 + f.z);
      f.x += (Math.sin(f.ph) * 0.004 - (0.004 + f.z * 0.02)) * dt * H / W; // 살랑살랑 + 땅 흐름 쪽(왼쪽)으로 조금
      if (f.y > f.land) { f.y = -0.02; f.x = Math.random() * 1.1; f.land = 0.62 + Math.random() * 0.09; } // 길가쯤에서 사라진다 (2026-12-22 기획자: 땅 아래로는 안 내리게)
      if (f.x < -0.02) f.x += 1.04;
      g.fillStyle = `rgba(200,210,228,${(0.3 + f.z * 0.35) * Math.min(1, (f.land - f.y) / 0.05)})`; // 닿기 직전 옅어진다 // 2026-12-22 기획자: 살짝 어둡게
      const sz = f.s * px; g.fillRect(Math.round(f.x * W / px) * px, Math.round(f.y * H / px) * px, sz, sz);
    }
  };
  xmasRaf = requestAnimationFrame(step);
}

// 첫 화면 흐르는 배경 (2026-11-29 기획자): 'admin' = 관리자만 시험 · 'all' = 모두 · 'off' = 끔. 그림·CSS는 tools/titlebg_process.ps1 · tools/titlebg_css.js
const TITLE_BG = 'all'; // 2026-11-29 기획자: 모두에게 공개 (그 전엔 'admin')
function showScreen(id) {
  hideLoader();
  ['title', 'hofPage', 'leavePage', 'adminPage', 'create', 'trait', 'join', 'game', 'tourPage'].forEach(s => { $('#' + s).hidden = s !== id; });
  document.body.classList.toggle('tourTabMode', id === 'tourPage');
  adminPrev = null; // 관리 페이지가 열려 있었으면 닫힌 셈 (2026-11-06)
  closeModal();
  // 오른쪽 위 접속 정보: 로그인 화면이 아니면 보인다
  // 메인(첫) 화면도 로그인했으면 ☰ 메뉴를 보인다: 정보·음악·순위·로그아웃만 (2026-11-07). 명예의 전당 화면은 그대로 숨김
  $('#who').hidden = (id === 'title' && !(ME && ME.nickname)) || id === 'hofPage' || id === 'leavePage';
  document.body.classList.toggle('onTitle', id === 'title');
  document.body.classList.toggle('titleAnim', id === 'title' && !matchMedia('(max-width: 700px)').matches && (TITLE_BG === 'all' || (TITLE_BG === 'admin' && IS_ADMIN))); // 휴대폰(폭 700px 이하)은 끔 (2026-11-29 기획자) // 첫 화면 흐르는 배경 (2026-11-29)
  xmasApply(); // 크리스마스판 (2026-12-22, 관리 → 공지에서 켜고 끈다)
  if (document.body.classList.contains('titleAnim')) travStart(); else travStop(); // 지나가는 사람 (2026-11-29)

  $('#miniLink').hidden = id !== 'title';
  $('#mTabs').hidden = id !== 'game'; // 휴대폰 아래 탭은 게임 화면에서만
  $('#refreshBtn').hidden = id !== 'game'; // 새로고침 단추도 게임 화면에서만
  document.body.classList.toggle('inGame', id === 'game'); // 휴대폰: 게임 화면은 앱처럼 (화면 고정, 가운데만 스크롤)
  if (id !== 'game') { $('#nowDate').textContent = ''; $('#nowSeason').textContent = ''; $('#nowScenario').textContent = ''; }
  $('#whoName').textContent = ME ? ME.nickname : '';
  syncPrepBtns(); // 도움말·제갈량에게 묻기: 문이 닫혀 있으면 관리자만 (2026-11-24)
  try { bgmSync(); } catch (e) { /* 음악 준비 전 */ } // 화면이 바뀌면 곡도 (첫 화면 곡 ↔ 게임 곡, 2026-11-07)
}

// ===== 1. 메인 / 로그인 =====
// 구글 로그인 (2026-10-26 시즌 3부터). 만 14세 이상·처리방침·약관에 동의해야 단추를 누를 수 있다.
// 구글로 처음 들어온 사람은 게임 아이디를 정한다. 로그인해 두면 다음에 열 때 바로 들어간다
const AGREE_KEY = 'ddang-agreed'; // 한 번 동의했으면 다음엔 체크가 미리 되어 있다 (이 브라우저에서만)

// 첫 화면 패치노트 (patchnotes.js). 단추는 하나, 팝업에서 좌우로 넘겨 지난 업데이트를 본다 (2026-10-31, 그 전엔 업데이트마다 단추)
let NOTE_NEW = false; // 패치노트 NEW 표시 (서버 status의 noteNew)
// 숨긴 패치노트 (hidden: true, 2026-11-27): 관리자만 본다. 공개하려면 patchnotes/sN.js에서 hidden 줄을 지운다
const shownNotes = () => (typeof PATCH_NOTES === 'undefined' ? [] : PATCH_NOTES.filter(n => !n.hidden || IS_ADMIN));
function renderNotes() {
  const box = $('#notes');
  if (!shownNotes().length) { box.innerHTML = ''; return; }
  // 빨간 NEW: 관리 페이지의 'NEW 표시' 체크가 켜져 있는 동안 보인다 (2026-11-11, 그 전엔 patchnotes.js의 isNew). 서버 status가 알려 준다
  box.innerHTML = `<div class="titleBtns"><button class="noteBtn">📜 패치노트${NOTE_NEW ? ' <span class="newMark">NEW</span>' : ''}</button><button class="boardBtn">💬 게시판</button></div>`;
  box.querySelector('.noteBtn').onclick = () => noteDialog(0);
  box.querySelector('.boardBtn').onclick = () => { boardCache = {}; boardDialog(); }; // 게시판을 새로 열 때는 늘 새로 받는다
}
// ===== 게시판 (2026-10-31): 건의·자유 글과 댓글. 서버는 index.ts의 boardAction =====
// kind: '' 전체, '자유', '건의' (2026-11-17 기획자: 자유가 먼저, 글쓰기 기본 말머리도 자유). 다시 그릴 때 쓰던 글이 지워지지 않게 쓰기가 성공한 뒤에만 다시 불러온다
// 2026-11-17 기획자: 일반 게시판처럼 전체 화면 · 목록(말머리 · 제목 [댓글 수])만 보이고, 글을 누르면 본문과 댓글이 열린다.
// 제목 칸은 따로 없고 본문 첫 줄을 제목으로 쓴다 (BOARD_TITLE_MAX자 넘으면 …). 목록이 댓글까지 같이 받아 와서 글 보기는 따로 부르지 않는다
// 공지 (2026-11-17): 관리자만 말머리 '공지'. 고정(📌, 맨 위)은 관리자가 글 보기에서 직접 켜고 끈다 (공지도 처음엔 고정 아님)
// 게시판 전용 이름 옆 도트 아이콘 (2026-11-17 기획자): 게임 아이디 → 도트 그림. 게시판에서만 보인다
const BOARD_ICON_ART = {
  // zilioner: 빨간 야구 모자 (흰 글씨 패치)
  cap: { rows: ['.....KKKKK...', '...KKMMMLLK..', '..KMMMMMMMLK.', '..KMMMMMMMMLK', '..KWWWWWMMMMK', '..KWWWWWMMMMK', 'KKKMMMMMMMMMK', 'KDDDDDDKKKKKK', '.KKKKKK......'], // 2026-11-17 다시: 옆모습 (둥근 머리 + 왼쪽 챙)
    col: { K: '#1a0e08', M: '#d8382a', L: '#f2644a', D: '#9c1e14', W: '#ffffff' } }, // 2026-11-18 기획자: 챙 1픽셀 길게 (회색 점은 취소). 갈색 바탕에서 안 보여 밝은 빨강 + 테두리 빛(style.css .boardIcon)
};
const BOARD_ICONS = { zilioner: 'cap' };
const boardIcon = name => {
  const art = BOARD_ICON_ART[BOARD_ICONS[name]];
  if (!art) return '';
  const w = art.rows[0].length, h = art.rows.length;
  const px = art.rows.flatMap((r, y) => [...r].map((c, x) => (art.col[c] ? `<rect x="${x}" y="${y}" width="1" height="1" fill="${art.col[c]}"/>` : ''))).join('');
  return `<svg class="boardIcon" viewBox="0 0 ${w} ${h}" width="${w * 1.6}" height="${h * 1.6}" shape-rendering="crispEdges" aria-hidden="true">${px}</svg>`;
};
const BOARD_TITLE_MAX = 30;
const boardTitle = text => { const line = String(text || '').trim().split('\n')[0].trim(); return line.length > BOARD_TITLE_MAX ? line.slice(0, BOARD_TITLE_MAX) + '…' : line || '(제목 없음)'; };
// 게시판이 이미 열려 있으면 (글쓰기·댓글·지우기·탭·쪽 넘기기) 창을 그대로 두고 반투명 검정으로 덮는다 (2026-11-03: 창 크기가 들썩이지 않게)
function boardCover(on) {
  const old = document.getElementById('boardCover');
  if (old) old.remove();
  if (!on) return;
  const r = $('#modalBox').getBoundingClientRect(), c = document.createElement('div');
  c.id = 'boardCover';
  c.textContent = '불러오는 중…';
  Object.assign(c.style, { top: r.top + 'px', left: r.left + 'px', width: r.width + 'px', height: r.height + 'px' });
  $('#modal').appendChild(c);
}
// open: 열어 볼 글 id (없으면 목록). 그 글이 이번에 받은 목록에 없으면 (지워졌으면) 목록을 보여 준다
// 목록 캐시 (2026-11-17): 받은 쪽·탭 목록을 1분 동안 기억해서 글 열기·목록으로 돌아가기·탭 오가기는 바로 그린다. 글·댓글을 쓰거나 지우면 비운다 (boardCache = {})
let boardCache = {};
// 게시판 유튜브 (2026-12-25 기획자): 글에 있는 첫 유튜브 주소를 본문 아래 영상 칸으로. 처음엔 미리보기 그림만, 누르면 그 자리에서 재생한다 (글을 열 때마다 유튜브를 통째로 불러오지 않게)
// 영상 번호(11자)와 시작 초만 꺼내 쓰고, 글에 적힌 주소를 그대로 넣지 않는다
function youtubeOf(text) {
  for (const hit of String(text || '').match(/(?:^|[^\w.-])(?:https?:\/\/)?(?:www\.|m\.|music\.)?(?:youtube\.com|youtu\.be)\/[^\s<>"']+/gi) || []) {
    const raw = hit.replace(/^[^\w]+/, ''); // 앞에 붙은 괄호·띄어쓰기·한글은 뗀다
    let u; try { u = new URL(/^https?:/i.test(raw) ? raw : 'https://' + raw); } catch (e) { continue; }
    const p = u.pathname.split('/');
    const id = (/youtu\.be$/i.test(u.hostname) ? p[1] : p[1] === 'watch' ? u.searchParams.get('v') : ['shorts', 'live', 'embed'].includes(p[1]) ? p[2] : '') || '';
    const m = id.match(/^[\w-]{11}(?![\w-])/);
    if (!m) continue;
    const t = (u.searchParams.get('t') || u.searchParams.get('start') || '').match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/);
    return { id: m[0], start: t ? (+t[1] || 0) * 3600 + (+t[2] || 0) * 60 + (+t[3] || 0) : 0 };
  }
  return null;
}
const youtubeBox = v => (v ? `<div class="boardYt"><button type="button" class="boardYtPlay" data-yt="${v.id}" data-start="${v.start}" title="영상 재생"><img src="https://i.ytimg.com/vi/${v.id}/hqdefault.jpg" alt="유튜브 영상 미리보기" loading="lazy"><span>▶</span></button></div><p class="boardYtLink"><a href="https://www.youtube.com/watch?v=${v.id}${v.start ? '&amp;t=' + v.start + 's' : ''}" target="_blank" rel="noopener">유튜브에서 보기 ↗</a></p>` : '');
const BOARD_CACHE_MS = 60 * 1000;
// 글 그림 (2026-12-05 기획자: 글에만 1장). 고른 그림을 화면에서 긴 쪽 1,280px jpg로 줄여 보낸다 (서버 한도 900KB)
const BOARD_IMG = { side: 1280, fileMax: 20 * 1024 * 1024, sendMax: 880 * 1024 };
async function boardShrink(file) {
  if (!/^image\//.test(file.type)) throw new Error('그림 파일만 올릴 수 있어요.');
  if (file.size > BOARD_IMG.fileMax) throw new Error('20MB 넘는 그림은 올릴 수 없어요.');
  const url = URL.createObjectURL(file);
  try {
    const im = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('그림을 읽지 못했어요.')); i.src = url; });
    for (const side of [BOARD_IMG.side, 1024, 800]) {
      const k = Math.min(1, side / Math.max(im.naturalWidth, im.naturalHeight));
      const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height); // 투명한 곳은 흰색
      for (const q of [0.85, 0.7]) { const d = c.toDataURL('image/jpeg', q); if (d.length * 0.75 <= BOARD_IMG.sendMax) return d; }
    }
    throw new Error('그림이 너무 커요.');
  } finally { URL.revokeObjectURL(url); }
}
async function boardDialog(page = 0, kind = '', open = null) {
  const key = page + '|' + kind, hit = boardCache[key] && Date.now() - boardCache[key].at < BOARD_CACHE_MS ? boardCache[key].d : null;
  let d = hit;
  if (!d) {
    const reopen = !$('#modal').hidden && $('#modalBox').querySelector('.boardWrap');
    if (reopen) boardCover(true);
    else {
      openModal('<h2>💬 게시판</h2><p class="dim">불러오는 중…</p><div class="modalBtns"><button data-close class="main">닫기</button></div>');
      $('#modalBox').classList.add('wideBox', 'boardBox');
    }
    try { d = await api('boardList', { page, kind }); } catch (e) { d = { error: e.message }; }
    boardCover(false);
    if ($('#modal').hidden) return; // 불러오는 사이에 닫았다
    if (!d.error) boardCache[key] = { d, at: Date.now() };
  }
  if (d.error) { openModal(`<h2>💬 게시판</h2><p>${esc(d.error)}</p><div class="modalBtns"><button data-close class="main">닫기</button></div>`); return; }
  const canWrite = d.me && !d.me.banned, isAdmin = !!(d.me && d.me.admin);
  const who = x => `<span class="who${x.admin ? ' boardAdmin' : ''}${BOARD_ICONS[x.name] ? ' boardVip' : ''}">${esc(x.name)}${boardIcon(x.name)}${medalBadge(x.medals)}${x.admin ? ' <small>관리자</small>' : ''}</span>`;
  const delBtn = (x, what) => (x.del ? ` <button class="mini x" data-bdel="${esc(x.id)}" data-what="${what}" title="지우기">✕</button>` : '');
  const tag = p => `<span class="tTag${p.kind === '공지' ? ' boardNoticeTag' : ''}">${p.pinned ? '📌' : ''}[${esc(p.kind)}]</span>`;
  const post = open ? d.posts.find(p => p.id === String(open)) : null;
  // 대댓글 (2026-12-06): 한 단계만. 댓글 밑에 답글을 들여 쓴다. 위 댓글이 지워졌으면 그 자리에 '지워진 댓글이에요.'
  const cmtLi = (c, reply) => `<li class="${reply ? 'boardReplyItem' : ''}" data-cid="${esc(c.id)}"><p class="boardHead">${reply ? '<span class="boardReplyMark">↳</span>' : ''}${who(c)} <span class="dim small">${fmtTime(c.t)}</span>${canWrite ? ` <button type="button" class="mini" data-creply="${esc(c.id)}" data-cname="${esc(c.name)}">답글</button>` : ''}${delBtn(c, 'comment')}</p><p class="boardText">${esc(c.text)}</p></li>`;
  const cmtTree = cs => {
    const ids = new Set(cs.map(c => c.id)), kids = {};
    cs.filter(c => c.parent).forEach(c => { (kids[c.parent] = kids[c.parent] || []).push(c); });
    const roots = [...cs.filter(c => !c.parent), ...Object.keys(kids).filter(p => !ids.has(p)).map(p => ({ id: p, gone: true }))].sort((a, b) => Number(a.id) - Number(b.id));
    return roots.map(r => (r.gone ? `<li class="boardGone dim small">지워진 댓글이에요.</li>` : cmtLi(r, false)) + (kids[r.id] || []).map(c => cmtLi(c, true)).join('')).join('');
  };
  let body;
  if (post) {
    // 글 보기: 제목 · 글쓴이 / 본문 / 댓글 / 댓글 쓰기
    body = `<div class="boardWrap boardView">
      ${isAdmin ? '<div class="boardTop">' : ''}${isAdmin ? `<button type="button" id="boardPin" class="mini">${post.pinned ? '📌 고정 해제' : '📌 상단 고정'}</button>` : ''}${isAdmin ? '</div>' : ''}
      <p class="boardViewTitle">${tag(post)} ${esc(boardTitle(post.text))}</p>
      <p class="boardHead">${who(post)} <span class="dim small">${fmtTime(post.t)}</span>${post.mine && canWrite ? ' <button type="button" class="mini" id="boardEditBtn">✏ 수정</button>' : ''}${delBtn(post, 'post')}</p>
      <div class="boardScroll">
        <div class="boardBody"><p class="boardText">${esc(post.text)}</p>${post.img ? `<a href="${esc(post.img)}" target="_blank" rel="noopener"><img class="boardImg" src="${esc(post.img)}" alt="첨부 그림" loading="lazy"></a>` : ''}${youtubeBox(youtubeOf(post.text))}</div>
        ${post.mine && canWrite ? `<form class="boardEdit" autocomplete="off" hidden><select aria-label="말머리">${(isAdmin ? ['자유', '건의', '공지'] : ['자유', '건의']).map(k => `<option${k === post.kind ? ' selected' : ''}>${k}</option>`).join('')}</select><textarea maxlength="${d.postMax}" rows="6">${esc(post.text)}</textarea><p class="boardEditBtns"><button type="button" class="boardEditCancel">취소</button><button type="submit" class="main">저장</button></p></form>` : ''}
        <p class="boardCmtHead">댓글 ${post.comments.length}</p>
        ${post.comments.length ? `<ul class="boardComments">${cmtTree(post.comments)}</ul>` : '<p class="dim small">아직 댓글이 없어요.</p>'}
      </div>
      ${canWrite ? `<form class="boardReply" data-post="${esc(post.id)}" autocomplete="off"><input type="text" maxlength="${d.commentMax}" placeholder="댓글 달기 (${d.commentMax}자까지)"><button type="submit">등록</button></form>` : `<p class="dim small">${d.me ? '정지된 계정은 댓글을 쓸 수 없어요.' : '로그인하면 댓글을 쓸 수 있어요.'}</p>`}
    </div>`;
  } else {
    // 목록: 고정 글(공지)이 맨 위, 그 아래 일반 글. 한 줄 = 말머리 · 제목 [댓글 수] / 글쓴이 · 시간
    const row = p => `<li class="boardRow${p.pinned ? ' pinned' : ''}" data-open="${esc(p.id)}" tabindex="0">
        <span class="boardRowTitle">${tag(p)} ${esc(boardTitle(p.text))}${p.img ? ' <span class="boardCnt" title="그림">📷</span>' : ''}${p.comments.length ? ` <span class="boardCnt">[${p.comments.length}]</span>` : ''}</span>
        <span class="boardRowMeta">${who(p)} <span class="dim small">${fmtTime(p.t)}</span></span>
      </li>`;
    const pins = d.posts.filter(p => p.pinned), rest = d.posts.filter(p => !p.pinned);
    const rows = pins.map(row).join('') + (rest.map(row).join('') || '<li class="dim center boardEmpty">아직 글이 없어요. 첫 글을 남겨 보세요.</li>');
    const pages = Math.max(1, Math.ceil(d.total / d.pageSize));
    const kinds = [['', '전체'], ['자유', '자유'], ['건의', '건의'], ['공지', '공지']].map(([k, t]) => `<button data-kind="${k}" class="${k === kind ? 'on' : ''}">${t}</button>`).join('');
    body = `<div class="boardWrap">
      <div class="boardTop"><div class="helpTabs">${kinds}</div><span class="boardTopBtns">${canWrite ? '<button type="button" id="boardWriteBtn" class="main">✏ 글쓰기</button>' : ''}</span></div>
      ${canWrite ? `<form class="boardWrite" autocomplete="off" hidden>
        <select aria-label="말머리"><option>자유</option><option>건의</option>${isAdmin ? '<option>공지</option>' : ''}</select>
        <textarea maxlength="${d.postMax}" rows="4" placeholder="첫 줄이 제목이 돼요 (${d.postMax}자까지)"></textarea>
        <span class="boardImgPick"><label class="btnLike">📷 그림<input type="file" accept="image/*" hidden></label><span class="boardImgPrev" hidden><img alt="고른 그림"><button type="button" class="mini x" title="그림 빼기">✕</button></span></span>
        <button type="submit" class="main">등록</button></form>` : `<p class="dim">${d.me ? '정지된 계정은 글을 쓸 수 없어요.' : '로그인하면 글과 댓글을 쓸 수 있어요.'}</p>`}
      <ul class="boardList">${rows}</ul>
      <div class="notePager">
        <button id="boardPrev"${page > 0 ? '' : ' disabled'}>◀ 이전</button>
        <span class="dim">${page + 1} / ${pages}</span>
        <button id="boardNext"${page + 1 < pages ? '' : ' disabled'}>다음 ▶</button>
      </div>
    </div>`;
  }
  openModal(`<h2>💬 게시판</h2>${body}<div class="modalBtns boardBtns"><button data-close class="main">닫기</button>${post ? '<button type="button" id="boardBack">◀ 목록</button>' : ''}</div>`, box => { // 2026-11-19 기획자: 닫기 왼쪽 아래, 목록 오른쪽 아래
    // 쓰기: 실패하면 쓰던 글을 그대로 두고 이유만 알려 준다
    const send = async (action, payload, btn, after) => {
      btn.disabled = true;
      try {
        const r = await api(action, payload);
        if (r.error) alert(r.error); else { boardCache = {}; await after(); } // 바뀌었으니 새로 받는다
      } catch (e) { alert(e.message); }
      btn.disabled = false;
    };
    box.querySelectorAll('[data-bdel]').forEach(b => { b.onclick = () => {
      if (!confirm('지울까요? 되돌릴 수 없어요.')) return;
      const isPost = b.dataset.what === 'post';
      send('boardDel', { id: b.dataset.bdel, what: b.dataset.what }, b, () => boardDialog(page, kind, isPost ? null : open)); // 글을 지우면 목록으로
    }; });
    if (post) {
      box.querySelector('#boardBack').onclick = () => boardDialog(page, kind);
      const yt = box.querySelector('.boardYtPlay');
      if (yt) yt.onclick = () => {
        const f = document.createElement('iframe');
        f.src = `https://www.youtube-nocookie.com/embed/${yt.dataset.yt}?autoplay=1&playsinline=1${+yt.dataset.start ? '&start=' + yt.dataset.start : ''}`;
        f.title = '유튜브 영상'; f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; f.allowFullscreen = true;
        f.referrerPolicy = 'strict-origin-when-cross-origin'; // 이게 없으면 유튜브가 재생을 막을 수 있다
        yt.replaceWith(f);
      };
      // 글 수정 (2026-11-17): 누르면 본문 자리에 입력칸이 열린다. 저장해야 다시 그린다 (입력 중엔 안 그림)
      const eb = box.querySelector('#boardEditBtn'), ef = box.querySelector('.boardEdit');
      if (eb && ef) {
        const toggle = on => { ef.hidden = !on; box.querySelector('.boardBody').hidden = on; eb.hidden = on; if (on) ef.querySelector('textarea').focus(); };
        eb.onclick = () => toggle(true);
        ef.querySelector('.boardEditCancel').onclick = () => toggle(false);
        ef.onsubmit = e => { e.preventDefault(); send('boardEdit', { id: post.id, kind: ef.querySelector('select').value, text: ef.querySelector('textarea').value }, ef.querySelector('[type=submit]'), () => boardDialog(page, kind, post.id)); };
      }
      const pin = box.querySelector('#boardPin');
      if (pin) pin.onclick = () => send('boardPin', { id: post.id, on: !post.pinned }, pin, () => boardDialog(page, kind, post.id));
      const f = box.querySelector('.boardReply');
      if (f) f.onsubmit = e => {
        e.preventDefault();
        send('boardComment', { post: f.dataset.post, text: f.querySelector('input').value }, f.querySelector('button[type=submit]'), () => boardDialog(page, kind, post.id));
      };
      // 답글 (2026-12-06): 누른 댓글 바로 밑에 입력칸을 연다. 답글의 답글은 '@이름 '을 앞에 넣어 준다 (서버가 맨 위 댓글 밑으로 붙임)
      box.querySelectorAll('[data-creply]').forEach(b => { b.onclick = () => {
        const old = box.querySelector('.boardSubReply');
        const same = old && old.dataset.parent === b.dataset.creply;
        if (old) old.remove();
        if (same) return; // 한 번 더 누르면 닫기
        const li = b.closest('li'), isReply = li.classList.contains('boardReplyItem');
        const rf = document.createElement('form');
        rf.className = 'boardSubReply'; rf.autocomplete = 'off'; rf.dataset.parent = b.dataset.creply;
        rf.innerHTML = `<input type="text" maxlength="${d.commentMax}" placeholder="${esc(b.dataset.cname)}님에게 답글"><button type="submit">등록</button><button type="button" class="mini x" title="닫기">✕</button>`;
        li.after(rf);
        const inp = rf.querySelector('input');
        if (isReply) inp.value = '@' + b.dataset.cname + ' ';
        inp.focus();
        rf.querySelector('.x').onclick = () => rf.remove();
        rf.onsubmit = e => { e.preventDefault(); send('boardComment', { post: post.id, parent: rf.dataset.parent, text: inp.value }, rf.querySelector('button[type=submit]'), () => boardDialog(page, kind, post.id)); };
      }; });
      return;
    }
    box.querySelector('#boardPrev').onclick = () => boardDialog(page - 1, kind);
    box.querySelector('#boardNext').onclick = () => boardDialog(page + 1, kind);
    box.querySelectorAll('[data-kind]').forEach(b => { b.onclick = () => boardDialog(0, b.dataset.kind); });
    box.querySelectorAll('.boardRow').forEach(li => {
      li.onclick = () => boardDialog(page, kind, li.dataset.open);
      li.onkeydown = e => { if (e.key === 'Enter') boardDialog(page, kind, li.dataset.open); };
    });
    const write = box.querySelector('.boardWrite'), wb = box.querySelector('#boardWriteBtn');
    // 2026-11-20 기획자: 글 쓰는 동안은 목록·말머리 탭·쪽 넘김을 숨기고 글칸을 창 가득 (모바일이 답답해서)
    // 아래 단추는 글 보기처럼 [닫기](왼쪽) + [◀ 목록](오른쪽). 목록을 누르면 쓰던 글은 남긴 채 목록으로
    const setWriting = on => {
      write.hidden = !on; wb.hidden = on;
      box.querySelector('.boardWrap').classList.toggle('writing', on);
      const btns = box.querySelector('.boardBtns'), old = btns.querySelector('#boardWriteBack');
      if (on && !old) { const b = document.createElement('button'); b.type = 'button'; b.id = 'boardWriteBack'; b.textContent = '◀ 목록'; b.onclick = () => setWriting(false); btns.appendChild(b); }
      if (!on && old) old.remove();
      if (on) write.querySelector('textarea').focus();
    };
    if (wb) wb.onclick = () => setWriting(true);
    let img = ''; // 줄인 그림 (data:image/jpeg;base64,...)
    if (write) {
      const fi = write.querySelector('input[type=file]'), pv = write.querySelector('.boardImgPrev');
      const setImg = v => { img = v; pv.hidden = !v; pv.querySelector('img').src = v || ''; fi.value = ''; };
      fi.onchange = async () => { const file = fi.files && fi.files[0]; if (!file) return; try { setImg(await boardShrink(file)); } catch (err) { setImg(''); alert(err.message); } };
      pv.querySelector('button').onclick = () => setImg('');
      write.onsubmit = e => {
        e.preventDefault();
        send('boardPost', { kind: write.querySelector('select').value, text: write.querySelector('textarea').value, img }, write.querySelector('button[type=submit]'), () => boardDialog(0, kind));
      };
    }
  });
  $('#modalBox').classList.add('wideBox', 'boardBox');
}
// 지운 글·댓글 기록 (2026-11-17 기획자): 관리자만. 누가 지웠는지와 원래 내용, ↩ 되살리기. 30일 지나면 기록도 지워진다
// 2026-11-18 기획자: 게시판 단추에서 관리 페이지 '🗑 지운 글' 메뉴로 옮김
async function adminTrashDialog() {
  adminShow('trash', '<p class="dim">불러오는 중…</p>');
  let d;
  try { d = await api('boardTrash', {}); } catch (e) { d = { error: e.message }; }
  if ($('#adminPage').hidden || adminTab !== 'trash') return; // 불러오는 사이에 닫았거나 다른 메뉴로 갔다
  const rows = (d.rows || []).map(r => `<li>
      <div class="trHead"><span class="trTag">${r.what === 'post' ? esc(r.kind || '글') : '댓글'}</span><b class="trTitle">${esc(boardTitle(r.text))}</b><button type="button" class="mini" data-restore="${esc(r.id)}">↩ 되살리기</button></div>
      ${r.what === 'comment' ? `<div class="dim small">← ${r.postTitle ? esc(r.postTitle) : '(지워진 글)'}에 단 댓글</div>` : ''}
      <div class="trMeta">쓴 사람 <b>${esc(r.name)}</b> <span class="dim">${fmtTime(r.t)}</span> · 지운 사람 <b>${esc(r.by)}</b>${r.byAdmin ? ' <span class="dim">관리자</span>' : ''} <span class="dim">${fmtTime(r.dt)}</span></div>
      <div class="trashBody">${esc(r.text)}</div>${r.img ? `<a href="${esc(r.img)}" target="_blank" rel="noopener"><img class="boardImg trashImg" src="${esc(r.img)}" alt="첨부 그림" loading="lazy"></a>` : ''}</li>`).join('');
  adminShow('trash', d.error ? `<p>${esc(d.error)}</p>` : `<div class="adminCard wide"><div class="acHead"><h3>🗑 게시판 지운 글</h3><p class="acDesc">누가 지웠는지와 원래 내용 · 30일 보관 · ↩ 되살리면 게시판에 다시 보여요</p></div>
    ${rows ? `<ul class="trashList">${rows}</ul>` : '<p class="dim">지난 30일 동안 지운 글이 없어요.</p>'}</div>`, box => {
    box.querySelectorAll('[data-restore]').forEach(b => { b.onclick = async () => {
      b.disabled = true;
      try { const r = await api('boardRestore', { id: b.dataset.restore }); if (r.error) { alert(r.error); b.disabled = false; return; } } catch (e) { alert(e.message); b.disabled = false; return; }
      boardCache = {}; // 되살렸으니 게시판 목록을 새로 받는다
      adminTrashDialog();
    }; });
  });
}
// 관리 → 🪶 공명 (2026-11-19 기획자): 플레이어가 공명의 조언에 물은 질문과 답. 최근 300건, 계정·질문으로 찾기, 답은 눌러서 펼친다
// 제재 기록 (2026-11-21 기획자: 내가 보낸 경고 목록). 경고·강제 하야·채팅 금지·계정 정지, 시즌과 상관없이 최근 500건
const SANCTION_LABEL = { warn: '⚠ 경고', kick: '🚪 강제 하야', mute: '🔇 채팅 금지', ban: '⛔ 계정 정지' };
async function adminSanctionsDialog() {
  adminShow('sanctions', '<p class="dim">불러오는 중…</p>');
  let d;
  try { d = await api('adminSanctions', {}); } catch (e) { d = { error: e.message }; }
  if ($('#adminPage').hidden || adminTab !== 'sanctions') return;
  const list = d.rows || [];
  const rows = list.map(r => `<tr data-kind="${r.kind}" data-find="${esc((r.name + ' ' + r.gname + ' ' + r.faction + ' ' + r.text).toLowerCase())}">
      <td class="dim">${fmtTime(r.t)}</td><td>${SANCTION_LABEL[r.kind] || esc(r.kind)}</td><td>${esc(r.name)}</td>
      <td>${esc(r.gname || '-')}${r.faction ? ` <span class="dim">${esc(r.faction)}</span>` : ''}</td><td>${esc(r.text)}</td><td class="dim">${r.season ? 'S' + r.season : ''}</td></tr>`).join('');
  const count = k => list.filter(r => !k || r.kind === k).length;
  adminShow('sanctions', d.error ? `<p>${esc(d.error)}</p>` : `<div class="adminCard wide"><div class="acHead"><h3>⚠ 제재 기록</h3><p class="acDesc">관리자가 보낸 경고·강제 하야·채팅 금지·계정 정지 · 최근 500건 · 2026-11-21부터 쌓여요</p></div>
    <p><button type="button" data-skind="" class="on">전체 ${count('')}</button> ${Object.keys(SANCTION_LABEL).map(k => `<button type="button" data-skind="${k}">${SANCTION_LABEL[k]} ${count(k)}</button>`).join(' ')}
      <input type="text" id="sFind" placeholder="계정·장수·내용 검색" autocomplete="off"> <span class="dim" id="sFindCount"></span></p>
    ${rows ? `<div class="adminScroll"><table class="stats rank"><tr><th>시각</th><th>종류</th><th>계정</th><th>장수</th><th>내용</th><th>시즌</th></tr>${rows}</table></div>` : '<p class="dim">아직 기록이 없어요.</p>'}</div>`, box => {
    let kind = '';
    const f = box.querySelector('#sFind'), cnt = box.querySelector('#sFindCount');
    const apply = () => { const k = f ? f.value.trim().toLowerCase() : ''; let n = 0; box.querySelectorAll('tr[data-find]').forEach(tr => { const on = (!kind || tr.dataset.kind === kind) && (!k || tr.dataset.find.includes(k)); tr.hidden = !on; if (on) n++; }); if (cnt) cnt.textContent = k || kind ? `${n}건` : ''; };
    if (f) f.oninput = apply;
    box.querySelectorAll('[data-skind]').forEach(b => { b.onclick = () => { kind = b.dataset.skind; box.querySelectorAll('[data-skind]').forEach(x => x.classList.toggle('on', x === b)); apply(); }; });
  });
}
async function adminAiAsksDialog() {
  adminShow('aiasks', '<p class="dim">불러오는 중…</p>');
  let d;
  try { d = await api('adminAiAsks', {}); } catch (e) { d = { error: e.message }; }
  if ($('#adminPage').hidden || adminTab !== 'aiasks') return; // 불러오는 사이에 닫았거나 다른 메뉴로 갔다
  const st = d.stats || {}, list = d.rows || [];
  const rows = list.map(r => `<li data-find="${esc((r.name + ' ' + r.q).toLowerCase())}">
      <div class="trMeta"><b>${esc(r.name)}</b> <span class="dim">${fmtTime(r.t)}</span></div>
      <details class="aiAskItem"><summary>${esc(r.q)}</summary><div class="trashBody">${esc(r.a)}</div></details></li>`).join('');
  adminShow('aiasks', d.error ? `<p>${esc(d.error)}</p>` : `<div class="adminCard wide"><div class="acHead"><h3>🪶 공명의 조언 질문</h3><p class="acDesc">오늘 ${st.today || 0}건 · ${st.people || 0}명 · 모두 ${st.total || 0}건 · 최근 300건까지 · 질문을 누르면 답이 펼쳐져요</p></div>
    <p><input type="text" id="aiFind" placeholder="계정·질문 검색" autocomplete="off"> <span class="dim" id="aiFindCount"></span></p>
    ${rows ? `<ul class="trashList">${rows}</ul>` : '<p class="dim">아직 질문이 없어요.</p>'}</div>`, box => {
    const f = box.querySelector('#aiFind'), cnt = box.querySelector('#aiFindCount');
    if (f) f.oninput = () => { const k = f.value.trim().toLowerCase(); let n = 0; box.querySelectorAll('[data-find]').forEach(li => { const on = !k || li.dataset.find.includes(k); li.hidden = !on; if (on) n++; }); cnt.textContent = k ? `${n}건` : ''; };
  });
}
// 개발자 노트 (2026-11-13): patchnotes.js에서 { dev: '글' }을 항목 사이(items 안)나 파트 사이(groups 안) 아무 데나 넣으면 작은 상자로 보인다
const devNoteHtml = (t, fold) => fold ? `<details class="devNote devFold"><summary>제작자 의견</summary>${t}</details>` : `<div class="devNote">${t}</div>`; // fold: 긴 글은 눌러서 펼치기 (2026-12-09 기획자) // 머리글 없이 글만 (2026-11-13 기획자)
const noteGroupsHtml = groups => groups.map(gr => gr.dev ? `<div class="notePaper devPaper">${devNoteHtml(gr.dev, gr.fold)}</div>`
  : `<div class="notePaper"><p class="noteHead">${gr.head}</p><ul>${gr.items.map(t => (t && t.dev ? `<li class="devLi">${devNoteHtml(t.dev, t.fold)}</li>` : `<li>${t}</li>`)).join('')}</ul></div>`).join('');
// i: PATCH_NOTES 순서 (0이 최신). ◀ 더 옛날, ▶ 더 최신
function noteDialog(i, scroll = 0) { // scroll: 도움말에서 돌아올 때 읽던 자리 (2026-11-27)
  const NL = shownNotes(), n = NL[i], older = NL[i + 1], newer = NL[i - 1];
  const short = x => x.title.replace(' 주요 업데이트', '').replace(' 대규모 개편 안내', '');
  openModal(`
    <h2>📜 ${n.title} <span class="dim small">(${n.date})${n.hidden ? ' · 숨김 (관리자만)' : ''}</span></h2>
    <div class="help notesPop">${noteGroupsHtml(n.groups.slice(0, n.introAt || 0))}${n.intro ? `<div class="notePaper noteIntro">${n.intro}</div>` : ''}${noteGroupsHtml(n.groups.slice(n.introAt || 0))}</div>
    <div class="notePager">
      <button id="noteOlder"${older ? '' : ' disabled'}>◀ ${older ? short(older) : ''}</button>
      <span class="dim">${NL.length - i} / ${NL.length}</span>
      <button id="noteNewer"${newer ? '' : ' disabled'}>${newer ? short(newer) : ''} ▶</button>
    </div>
    <div class="modalBtns"><button data-close class="main">닫기</button></div>`, box => {
    box.querySelector('#noteOlder').onclick = () => noteDialog(i + 1);
    box.querySelector('#noteNewer').onclick = () => noteDialog(i - 1);
    box.querySelectorAll('[data-odds="explore"]').forEach(b => { b.onclick = () => exploreOddsDialog(() => noteDialog(i), '패치노트로'); }); // 패치노트 안의 '확률표' 링크 (2026-11-07)
    const pop = box.querySelector('.notesPop'); if (pop && scroll) pop.scrollTop = scroll;
    box.querySelectorAll('[data-help]').forEach(b => { b.onclick = () => { if (!HELP_PUBLIC && !IS_ADMIN) return; /* 도움말을 숨긴 동안은 패치노트 링크도 막는다 (2026-12-16) */ const at = pop ? pop.scrollTop : 0; closeModal(); helpDialog2(b.dataset.help || -1, { back: () => noteDialog(i, at), label: '패치노트로' }); }; }); // 안내문 속 도움말 바로가기 (2026-11-26, 시즌 9 개편 안내). 2026-11-27: 도움말에서 ◀ 패치노트로 돌아온다
    box.querySelectorAll('[data-odds="trait"]').forEach(b => { b.onclick = () => traitOddsDialog(() => noteDialog(i), '패치노트'); }); // 특성 확률표 링크 (2026-11-08)
  });
  $('#modalBox').classList.add('wideBox');
}
// 미니게임 일기당천: 첫 화면 상자 아래의 작은 글자로 여는 팝업. 게임 본체와 분리된 minigame.html을 띄우고, 서버와 주고받는 것은 없다 (2026-11-01)
window.miniBridge = { api: (a, p) => api(a, p), name: () => (ME && ME.nickname) || '', close: () => closeMinigame() }; // 미니게임 창에서 랭킹을 부를 때 쓴다. close: 맹장집결 안의 닫기 단추 (2026-11-17)
function closeMinigame() { const w = $('#miniWrap'); if (w) { w.remove(); bgmHold(false); titleBgPause(false); } }
// 맹장집결 (2026-11-17): 무술대회 카드 대결로 맹장들과 연전하는 미니게임 (rogue.html). 처음엔 관리자만 — 공개할 때 true
const ROGUE_PUBLIC = true; // 2026-11-17 기획자: 모두에게 공개
function openMinigame() {
  if (!(ROGUE_PUBLIC || IS_ADMIN)) return openMiniPage('minigame.html', '미니게임');
  closeMinigame();
  const w = document.createElement('div');
  w.id = 'miniWrap';
  w.innerHTML = `<div class="win miniPick"><button class="miniClose" aria-label="닫기">✕</button><h3>미니게임</h3>
    <button id="mpIlgi" class="main">⚔ 일기당천</button><button id="mpRogue" class="main">🐎 맹장집결${ROGUE_PUBLIC ? '' : ' <span class="small">(관리자)</span>'}</button></div>`;
  w.querySelector('.miniClose').onclick = closeMinigame;
  w.querySelector('#mpIlgi').onclick = () => openMiniPage('minigame.html', '미니게임');
  w.querySelector('#mpRogue').onclick = () => openMiniPage('rogue.html', '맹장집결', 'rogue');
  outsideClose(w, closeMinigame);
  document.body.appendChild(w);
}
function openMiniPage(src, title, cls, hash = '') {
  closeMinigame();
  const w = document.createElement('div');
  bgmHold(true); // 미니게임 전투곡과 겹치지 않게 배경음악을 잠시 멈춘다 (2026-11-08)
  titleBgPause(true); // 첫 화면 흐르는 배경·지나가는 사람도 멈춘다 (2026-11-29 기획자)
  w.id = 'miniWrap';
  if (cls) w.className = cls; // rogue: 맹장집결은 넓은 창
  w.innerHTML = '<div class="miniBox"><button class="miniClose" aria-label="닫기">✕</button><iframe src="' + src + '?t=' + Date.now() + hash + '" title="' + title + '"></iframe></div>';
  w.querySelector('.miniClose').onclick = closeMinigame;
  const f = w.querySelector('iframe');
  f.onload = () => f.contentWindow.focus(); // 바로 화살표 키가 먹게
  document.body.appendChild(w);
}
$('#miniLink').onclick = openMinigame;

// ===== 무술대회 (2026-11-14, 기획서 "무술대회") =====
// 관리자가 대회를 열면 📜 도움말 옆에 [🏟 무술대회] 단추가 생긴다 (신청 중엔 반짝). 창: 신청 · 신청자 · 대진표 · 경기 보기.
// 경기 화면은 duel.html을 iframe으로 띄운다 (서버와는 duelBridge로 이 창의 로그인을 그대로 쓴다)
window.duelBridge = { tourColors: id => { // 경기장 이름 옆 세력 색 (2026-11-15): 경기 id → [자리0 색, 자리1 색]. 재야는 회색
    const T = tourT(), slot = String(id).split('-')[1], m = T && (T.matches || []).find(x => x.slot === slot);
    return m ? m.p.map(uid => { const e = (T.entries || []).find(x => x.uid === uid); return e && e.faction && factionById(e.faction) ? factionById(e.faction).color : '#777'; }) : null;
  }, api: (a, p) => api(a, p), sb, bgmOn: () => BGM.on, close: () => tourCloseDuel(), tourRules: () => tourCfg(tourT()), ended: () => [2500, 6000].forEach(ms => setTimeout(() => { if (TOUR_TAB) tourPoll(); else if (!busy) refresh(); }, ms)) }; // ended: 경기가 끝나면 대진표를 곧바로 새로 (2026-11-15)
const TOUR_SHOW_DONE = 2 * 3600e3; // 대회가 끝나고 2시간 동안은 단추를 남겨 결과를 볼 수 있게 (2026-11-15 기획자: 3 → 2시간, 관리 탭에서 먼저 내릴 수 있음)
const tourT = () => (S && S.tourney) || null;
const tourVisible = T => !!T && (T.phase === 'entry' || T.phase === 'run' || (T.phase === 'done' && !T.hidden && Date.now() - (T.doneAt || 0) < TOUR_SHOW_DONE));
const tourMatchName = slot => ({ m0: '8강 1경기', m1: '8강 2경기', m2: '8강 3경기', m3: '8강 4경기', s0: '4강 1경기', s1: '4강 2경기', f: '결승' })[slot];
let tourAdminKey = null; // 관리 탭을 마지막으로 그린 대회 상태
let tourAlerted = {}; // 내 경기 알림을 이미 띄운 경기
// 대회 진행 상황 한마디 (2026-11-15, 단추 왼쪽): 신청 중 3/8 · 8강 진행 중 · 4강 21:30 · 대회 끝. 휴대폰은 짧게 (.mHide)
function tourStatusHtml(T) {
  if (!T) return '';
  if (T.phase === 'entry') return `📝<span class="mHide"> 접수 중</span> ${(T.entries || []).length}/${tourCfg(T).max}`;
  if (T.phase === 'run') {
    const ms = (T.matches || []).filter(m => m.at && m.win == null && !m.bye), t = Date.now();
    const live = ms.find(m => m.at <= t), next = ms.filter(m => m.at > t).sort((a, b) => a.at - b.at)[0];
    if (live) return `⚔ ${TOUR_STAGE(live.slot)}<span class="mHide"> 진행 중</span>`;
    if (next) return `⏳ ${TOUR_STAGE(next.slot)} ${fmtClock(next.at)}`;
    return '⚔<span class="mHide"> 경기 진행 중</span>';
  }
  if (T.phase === 'done') return '🏆<span class="mHide"> 대회 끝</span>';
  return '';
}
function tourSync() {
  const T = tourT(), b = $('#tourBtn');
  if (!b) return;
  b.hidden = !tourVisible(T);
  if (T) { const lb = `${tourIcon(T)}<span class="mHide"> ${tourName(T)}</span>`; if (b.innerHTML !== lb) b.innerHTML = lb; b.title = tourName(T); } // 무술대회 · 설전대회 (2026-11-15)
  b.classList.toggle('glow', !!T && T.phase === 'entry' && !(T.entries || []).some(e => e.uid === MY_ID));
  // 내 다음 경기 (2026-11-15 기획자): 아직 탈락하지 않은 참가자면 단추 왼쪽에 시각을 보여 준다. 상대가 아직 안 정해졌으면 '시간 미정'
  const tm = $('#tourMy');
  if (tm) {
    const next = T && T.phase === 'run' && !b.hidden && (T.matches || []).find(m => m.win == null && !m.bye && m.p.includes(MY_ID));
    const lost = T && (T.matches || []).some(m => m.win != null && m.p.includes(MY_ID) && m.p[m.win] !== MY_ID);
    const mineAlive = !!next || !!(T && T.phase === 'run' && !lost && (T.entries || []).some(e => e.uid === MY_ID) && !T.champ);
    tm.hidden = b.hidden; // 2026-11-15 기획자: 참가자가 아니어도 대회 진행 상황을 짧게 (예: 8강 진행 중)
    tm.classList.toggle('now', !!next && next.at && next.at <= Date.now());
    tm.innerHTML = mineAlive
      ? (!next || !next.at ? '⏰<span class="mHide"> 다음 경기 시간</span> 미정' : next.at <= Date.now() ? '⚔<span class="mHide"> 내 경기</span> 진행 중' : `⏰<span class="mHide"> 내 경기</span> ${fmtClock(next.at)}`) // 휴대폰은 짧게 (2026-11-15: ☰ 메뉴가 밀려 안 보였음)
      : tourStatusHtml(T);
  }
  if ($('#tourBox')) tourRender(); // 창이 열려 있으면 새로
  // 관리 → 무술대회 탭이 열려 있으면 대회 상태가 바뀔 때만 다시 그린다 (입력 중인 칸을 지우지 않게, 2026-11-15)
  const key = T ? T.id + T.phase + (T.hidden ? 'h' : '') + (T.entries || []).length + (T.matches || []).filter(m => m.win != null).length : '';
  if (key !== tourAdminKey) { tourAdminKey = key; if ($('#adminPage') && !$('#adminPage').hidden && (adminTab === 'tourney' || adminTab === 'debate')) tourneyAdminDialog(adminTab === 'debate' ? 'debate' : 'martial'); }
  // 내 경기가 3분 안에 시작하면 한 번 알려 준다 (게임 화면에 있을 때)
  const my = T && T.phase === 'run' && T.matches.find(m => m.at && m.win == null && m.p.includes(MY_ID));
  if (my && my.at - Date.now() < 3 * 60e3 && my.at - Date.now() > -60e3 && !tourAlerted[T.id + my.slot] && !$('#duelWrap') && !$('#game').hidden) {
    tourAlerted[T.id + my.slot] = true;
    if (confirm(`${tourIcon(T)} ${tourName(T)} ${tourMatchName(my.slot)}이(가) 곧 시작해요 (${fmtClock(my.at)}).\n지금 경기장에 들어갈까요?\n(시작할 때 경기 화면에 없으면 컴퓨터가 대신 참가하고 ${tourStatName(T)} -15)`)) tourOpenDuel(T, my);
  }
}
if ($('#tourBtn')) $('#tourBtn').onclick = () => tourDialog();
// ===== 대회 탭 (2026-11-19 기획자: 시작 시각을 놓칠까 봐 게임과 대회 창을 오가기 번거롭다는 의견) =====
// index.html?tour: 대진표 + 내 경기 시계. 서버에서는 대회 정보만(tourView) 5초마다(내 경기 1분 전부터 3초마다) 받는다.
// 내 경기 20초 전에 경기장을 저절로 연다. 1분 전에 소리(🔔를 켰으면)와 탭 제목으로 알린다. 다른 탭(게임)에는 BroadcastChannel로 결과가 바뀐 걸 알린다
const TOUR_CH = (() => { try { return new BroadcastChannel('ddang-tour'); } catch (e) { return null; } })();
const TOUR_TITLE = document.title;
let tourLastPoll = 0, tourKeyLast = '', tourAuto = {}, tourWarned = {}, tourBellCtx = null;
function enterTourTab() {
  const pb = $('#tourBoxPage'); if (pb) pb.id = 'tourBox'; // 이 탭에서만 대회 창 자리로 쓴다 (2026-11-19: 게임 탭에서 이름이 겹쳐 대회 창이 비어 보였다)
  showScreen('tourPage');
  tourSync();
  tourClockTick();
}
async function tourPoll() {
  tourLastPoll = Date.now();
  try {
    const d = await api('tourView');
    if (!d || d.error) return;
    if (S) S.tourney = d.tourney || null;
    const T = tourT(), key = T ? T.id + T.phase + (T.entries || []).length + (T.matches || []).map(m => (m.win == null ? '' : m.win) + (m.at || '')).join() : '';
    if (key !== tourKeyLast) { if (tourKeyLast && TOUR_CH) TOUR_CH.postMessage('changed'); tourKeyLast = key; }
    tourSync();
  } catch (e) { /* 다음에 다시 */ }
}
const tourMyNext = T => T && T.phase === 'run' && (T.matches || []).find(m => m.win == null && !m.bye && m.p.includes(MY_ID));
function tourBeep() {
  if (!tourBellCtx) return;
  try { const t = tourBellCtx.currentTime; [0, 0.25].forEach(d => { const o = tourBellCtx.createOscillator(), g = tourBellCtx.createGain(); o.frequency.value = 880; g.gain.setValueAtTime(0.15, t + d); g.gain.exponentialRampToValueAtTime(0.001, t + d + 0.2); o.connect(g).connect(tourBellCtx.destination); o.start(t + d); o.stop(t + d + 0.2); }); } catch (e) { /* 소리 없이 */ }
}
function tourClockTick() {
  if (!TOUR_TAB || $('#tourPage').hidden) return;
  const T = tourVisible(tourT()) ? tourT() : null, my = tourMyNext(T), left = my && my.at ? my.at - Date.now() : null; // 내린 대회는 없는 셈 (2026-11-19)
  $('#tourBell').parentElement.hidden = !T; // 대회가 없으면 안내·알림 단추도 숨김
  if (Date.now() - tourLastPoll > (left != null && left < 60e3 && left > -120e3 ? 3e3 : 5e3) && !document.hidden) tourPoll();
  const c = $('#tourClock');
  if (my && my.at) {
    const name = tourMatchName(my.slot);
    c.className = 'tourClock' + (left <= 0 ? ' now' : left < 60e3 ? ' soon' : '');
    c.innerHTML = left > 0 ? `⏰ 내 ${name}까지 <b>${fmtLeft(left)}</b> <span class="dim small">(${fmtClock(my.at)})</span>` : `⚔ 내 ${name} 진행 중`;
    if (left < 60e3 && !tourWarned[T.id + my.slot]) { tourWarned[T.id + my.slot] = true; tourBeep(); }
    if (left < 20e3 && !$('#duelWrap') && !tourAuto[T.id + my.slot]) { tourAuto[T.id + my.slot] = true; tourOpenDuel(T, my); } // 경기장을 저절로
    document.title = left < 60e3 ? (Math.floor(Date.now() / 1000) % 2 ? '⚔ 내 경기 시작! · ' : '⚔⚔⚔ · ') + TOUR_TITLE : `⏰ ${fmtLeft(Math.max(0, left))} · ${TOUR_TITLE}`;
  } else if (my) { c.className = 'tourClock'; c.innerHTML = '⏰ 내 다음 경기 시각은 아직 미정이에요'; document.title = TOUR_TITLE; }
  else { c.className = 'tourClock'; c.innerHTML = T ? tourStatusHtml(T).replace(/<span class="mHide">|<\/span>/g, '') || '' : ''; document.title = TOUR_TITLE; } // 대회가 없으면 시계 자리는 비우고 아래 상자에서 알린다
}
if (TOUR_TAB) {
  setInterval(tourClockTick, 1000);
  $('#tourBell').onclick = () => { try { tourBellCtx = tourBellCtx || new (window.AudioContext || window.webkitAudioContext)(); tourBellCtx.resume(); tourBeep(); $('#tourBell').textContent = '🔔 알림 소리 켜짐'; $('#tourBell').disabled = true; } catch (e) { /* 소리를 못 낸다 */ } };
} else if (TOUR_CH) TOUR_CH.onmessage = () => { if (S && !busy && !$('#game').hidden) refresh(); }; // 게임 탭: 대회 탭에서 결과가 바뀌었다고 알리면 새로 받는다
function tourDialog() {
  openModal(`<div id="tourBox"></div><div class="modalBtns"><button data-close class="main">닫기</button></div>`);
  $('#modalBox').classList.add('wideBox', 'tourModal');
  tourRender();
}
function tourRender() {
  const box = $('#tourBox'), T0 = tourT(), T = TOUR_TAB && !tourVisible(T0) ? null : T0, R = tourCfg(T); // 그 대회의 참가비·보상 (2026-11-15). 대회 탭은 🏟 단추와 같은 기준 (내렸거나 끝난 지 2시간 지난 대회는 안 보임, 2026-11-19)
  if (!box) return;
  if (!T) {
    box.innerHTML = `<h2>🏟 대회</h2><p class="dim">지금 열린 대회가 없어요.</p>${TOUR_TAB ? '<p class="center"><button id="tourToGame" class="main">‹ 게임으로</button></p>' : ''}`;
    if ($('#tourToGame')) $('#tourToGame').onclick = () => { location.href = location.pathname; };
    return;
  }
  const g = me(), mine = T.entries.some(e => e.uid === MY_ID);
  const PH = { entry: `📝 참가 접수 중 · ${fmtTime(T.entryEnd)}까지 (${R.max}명이 차면 바로 마감)`, run: '⚔ 경기 진행 중', done: '🏆 대회 끝', cancel: '✖ 취소된 대회' };
  let html = `<h2>${tourIcon(T)} ${tourName(T)}${T.test ? ' <span class="hi small">(시험)</span>' : ''}</h2><p class="tourPh">${PH[T.phase] || ''} <button id="tourRules" class="mini">📖 규칙</button>${TOUR_TAB ? '' : ' <button id="tourNewTab" class="mini" title="대회만 따로 새 탭에서 보기. 내 경기가 시작되면 경기장이 저절로 열려요">↗ 새 탭으로</button>'}</p>`;
  if (T.phase === 'entry') {
    const war = g ? effStats(g)[tourStatKey(T)] : 0, sameFac = g && g.faction ? T.entries.filter(e => e.faction === g.faction).length : 0;
    const why = !g ? '장수가 있어야 나갈 수 있어요.' : war < R.minWar ? `${tourStatName(T)} ${R.minWar} 이상만 나갈 수 있어요. (지금 ${war})` : g.gold < R.fee ? `참가비 금 ${fmt(R.fee)}이 모자라요.` : R.factionMax && g.faction && sameFac >= R.factionMax ? `우리 세력은 이미 ${R.factionMax}명이 신청했어요.` : R.majority && g.faction && sameFac * 2 > T.entries.length ? `지금 신청자 ${T.entries.length}명 중 우리 세력이 ${sameFac}명으로 과반이에요. 다른 세력이나 재야가 더 신청하면 돼요.` : '';
    html += `<div class="tourEntry">
      <p>참가비 <b>금 ${fmt(R.fee)}</b> · ${tourStatName(T)} ${R.minWar} 이상${R.factionMax ? ` · 한 세력 ${R.factionMax}명까지` : ''}${R.majority ? ' · 신청자 중 우리 세력이 과반이면 신청 불가' : ''} · 마감 전에는 취소할 수 있어요</p>
      <p class="dim small">우승 금 ${fmt(R.prize[0].gold)} · 명성 ${R.prize[0].merit} · ${tourStatName(T)} 경험치 ${R.prize[0].warExp} / 준우승 금 ${fmt(R.prize[1].gold)} · 명성 ${R.prize[1].merit} · ${tourStatName(T)} 경험치 ${R.prize[1].warExp}</p>
      ${mine ? '<p class="hi">✔ 신청했어요. 대진이 정해지면 경기 시각이 나와요. <button id="tourLeave" class="mini">신청 취소</button></p>' : `<p><button id="tourEnter" class="main"${why ? ' disabled' : ''}>참가 신청 (금 ${fmt(R.fee)})</button> ${why ? `<span class="dim small">${why}</span>` : ''}</p>`}
    </div>
    <p class="sub">신청한 장수 ${T.entries.length} / ${R.max}</p>
    <div class="tourList">${T.entries.map(e => `<span class="tourWho${e.uid === MY_ID ? ' me' : ''}">${tourChip(e.faction)}${esc(e.name)}</span>`).join('') || '<span class="dim">아직 없어요</span>'}</div>`;
  } else if (T.matches && T.matches.length) {
    const fin = T.matches.find(m => m.slot === 'f');
    html += tourBracketHtml(T);
    if (T.champ) html += `<p class="tourChamp">👑 우승 <b>${esc(T.champ.name)}</b> · 준우승 ${esc(T.runner.name)}</p>`;
    else if (fin) html += `<p class="dim small center">우승 금 ${fmt(R.prize[0].gold)} · 명성 ${R.prize[0].merit} · ${tourStatName(T)} 경험치 ${R.prize[0].warExp} / 준우승 금 ${fmt(R.prize[1].gold)} · 명성 ${R.prize[1].merit} · ${tourStatName(T)} 경험치 ${R.prize[1].warExp}</p>`;
    html += '<p class="dim small center">경기를 누르면 경기장이 열려요 (내 경기는 직접 참가하고, 다른 경기는 관전).</p>';
  }
  box.innerHTML = html;
  if ($('#tourEnter')) $('#tourEnter').onclick = async () => {
    if (!confirm(`${tourName(T)}에 참가할까요?\n참가비 금 ${fmt(R.fee)}을 내요. 신청 마감 전에는 취소하고 돌려받을 수 있어요.`)) return;
    if (await call('tourneyEnter')) tourRender();
  };
  if ($('#tourLeave')) $('#tourLeave').onclick = () => gameConfirm(`${tourIcon(T)} 신청 취소`, `<p>${tourName(T)} 참가 신청을 취소할까요?</p><p>참가비 금 ${fmt(R.fee)}을 돌려받아요.</p>`, '신청 취소', async () => { closeModal(); if (await call('tourneyLeave')) tourDialog(); }, tourDialog); // 신청 취소 (2026-11-15)
  if ($('#tourRules')) $('#tourRules').onclick = () => tourOpenRules();
  if ($('#tourNewTab')) $('#tourNewTab').onclick = () => { window.open(location.pathname + '?tour', 'ddangTour'); closeModal(); }; // 같은 이름이라 여러 번 눌러도 탭 하나
  box.querySelectorAll('[data-slot]').forEach(el => { el.onclick = () => { const m = T.matches.find(x => x.slot === el.dataset.slot); if (m && m.at && !m.bye) tourOpenDuel(T, m); }; });
  if (box.querySelector('.tbLines')) requestAnimationFrame(() => tourLines(T));
}
function tourChip(fid) { return `<span class="tbChip" style="background:${fid ? factionById(fid).color : '#777'}" title="${fid ? esc(factionById(fid).name) : '재야'}"></span>` }
// 대진표 (lab/bracket.html 모양): 8강 왼쪽 2경기 · 4강 · 가운데 결승 · 4강 · 8강 오른쪽 2경기. 휴대폰은 위에서 아래로
function tourBracketHtml(T) {
  const M = slot => T.matches.find(m => m.slot === slot);
  const facOf = uid => { const e = T.entries.find(x => x.uid === uid); return e ? e.faction : null; };
  const warOf = (m, k) => (m.wars ? m.wars[k] : (T.entries.find(x => x.uid === m.p[k]) || {}).war);
  const slotHtml = (m, k) => {
    if (m.bye && k === 1) return '<div class="tbSlot bye"><span class="tbChip" style="background:#3a2a1a"></span><span class="tbNm">부전승</span></div>';
    if (!m.p[k]) return '<div class="tbSlot empty"><span class="tbChip" style="background:#3a2a1a"></span><span class="tbNm">미정</span></div>';
    const cls = m.win != null && !m.bye ? (m.win === k ? 'won' : 'lost') : '';
    const hp = m.hp && !m.bye ? (m.hp[k] === 0 ? 'KO' : m.hp[k]) : '';
    return `<div class="tbSlot ${cls}${m.p[k] === MY_ID ? ' me' : ''}">${tourChip(facOf(m.p[k]))}<span class="tbNm">${esc(m.names[k])}</span><span class="tbWar">${tourStatName(T)[0]}${warOf(m, k) || ''}</span><span class="tbHp">${hp}</span></div>`;
  };
  const matchHtml = slot => {
    const m = M(slot);
    if (!m) return '';
    const live = m.at && m.win == null && m.at <= Date.now();
    const badge = m.bye ? '<span class="tbBadge bye">부전승</span>' : m.win != null ? '<span class="tbBadge done">끝</span>' : live ? '<span class="tbBadge live">● LIVE</span>' : m.at ? `<span class="tbBadge wait">${fmtClock(m.at)}</span>` : '';
    const click = m.at && !m.bye;
    return `<div class="tbMatch${live ? ' live' : ''}${click ? ' click' : ''}${m.p.includes(MY_ID) ? ' mine' : ''}" id="tb-${slot}"${click ? ` data-slot="${slot}"` : ''}>${badge}${slotHtml(m, 0)}${slotHtml(m, 1)}</div>`;
  };
  if (T.size === 8) return `<div class="tbWrap" style="grid-template-columns:1fr 1fr 1.15fr 1fr 1fr">
    <div class="tbCol c8l"><div class="tbHead">8강</div>${matchHtml('m0')}${matchHtml('m1')}</div>
    <div class="tbCol c4l"><div class="tbHead">4강</div>${matchHtml('s0')}</div>
    <div class="tbFin"><div class="tbTrophy">🏆</div><div class="tbHead">결승</div>${matchHtml('f')}</div>
    <div class="tbCol c4r"><div class="tbHead">4강</div>${matchHtml('s1')}</div>
    <div class="tbCol c8r"><div class="tbHead">8강</div>${matchHtml('m2')}${matchHtml('m3')}</div>
    <svg class="tbLines"></svg></div>`;
  if (T.size === 2) return `<div class="tbWrap" style="grid-template-columns:1fr 1.15fr 1fr"><div></div><div class="tbFin"><div class="tbTrophy">🏆</div><div class="tbHead">결승</div>${matchHtml('f')}</div><div></div><svg class="tbLines"></svg></div>`; // 2명 대회 (2026-12-18)
  return `<div class="tbWrap" style="grid-template-columns:1fr 1.15fr 1fr">
    <div class="tbCol c4l"><div class="tbHead">4강</div>${matchHtml('s0')}</div>
    <div class="tbFin"><div class="tbTrophy">🏆</div><div class="tbHead">결승</div>${matchHtml('f')}</div>
    <div class="tbCol c4r"><div class="tbHead">4강</div>${matchHtml('s1')}</div>
    <svg class="tbLines"></svg></div>`;
}
// 경기 칸을 잇는 선 (넓은 화면만): 이긴 쪽이 올라간 선은 금색
function tourLines(T) {
  const svg = document.querySelector('#tourBox .tbLines'), wrap = document.querySelector('#tourBox .tbWrap');
  if (!svg || !wrap || innerWidth <= 700) return;
  const box = wrap.getBoundingClientRect();
  const pairs = T.size === 8 ? [['m0', 's0'], ['m1', 's0'], ['m2', 's1'], ['m3', 's1'], ['s0', 'f'], ['s1', 'f']] : T.size === 4 ? [['s0', 'f'], ['s1', 'f']] : [];
  svg.innerHTML = pairs.map(([from, to]) => {
    const ea = document.getElementById('tb-' + from), eb = document.getElementById('tb-' + to);
    if (!ea || !eb) return '';
    const a = ea.getBoundingClientRect(), b = eb.getBoundingClientRect(), left = a.left < b.left;
    const x1 = (left ? a.right : a.left) - box.left, y1 = a.top + a.height / 2 - box.top, x2 = (left ? b.left : b.right) - box.left, y2 = b.top + b.height / 2 - box.top, mx = (x1 + x2) / 2;
    const m = T.matches.find(x => x.slot === from);
    return `<path class="${m && m.win != null ? 'hot' : ''}" d="M${x1} ${y1} H${mx} V${y2} H${x2}"/>`;
  }).join('');
}
// 경기장 (duel.html): 게임 위에 크게 띄운다. 게임 배경음악은 잠시 멈춘다
function tourOpenDuel(T, m) {
  tourCloseDuel();
  const w = document.createElement('div');
  w.id = 'duelWrap';
  w.innerHTML = `<div class="duelBox"><div class="duelBar"><span>${tourIcon(T)} ${tourMatchName(m.slot)} · ${esc(m.names[0])} vs ${esc(m.names[1])}</span><button class="duelClose">✕ 대진표로</button></div><iframe src="duel.html?v=20261228204333&kind=${tourKind(T)}#web&id=${T.id}-${m.slot}" title="무술대회 경기"></iframe></div>`;
  w.querySelector('.duelClose').onclick = tourCloseDuel;
  document.body.appendChild(w); fitDuel(w);
  bgmHold(true);
}
// ===== 재야 의뢰판 (2026-12-17 기획자) =====
// 성마다 의뢰 3장 (서버가 view.questBoard로 내 성 것만 보낸다). 맡기·포기는 턴을 쓰지 않고 바로
const QUEST_POP_KEY = 'ddang-quest-pop';
const questQ = k => questKind(k, !!me() && !isRonin(me())); // 일반 장수는 일반 장수판 값 (2026-12-20)
function questBtns(p, btn) {
  if (!cmdOn('quest', p)) return '';
  const q = p.quest, Q = q && questQ(q.k);
  let h = btn('quest', '의뢰', '금·명성 획득'); // 2026-12-18 기획자: 예약 명령 칸으로 옮기고 아래 글은 고정
  // 설득·산적 제압 단추는 맡은 의뢰 칸 안으로 옮김 (2026-12-19 기획자)
  return h;
}
const questRateText = Q => `${statLabel(Q.stat)} ${Q.rate.plus < 0 ? '- ' + -Q.rate.plus : '+ ' + Q.rate.plus}%${Q.rate.perTroop ? ` + 병력 1,000명당 ${Math.round(Q.rate.perTroop * 1000 * 10) / 10}%` : ''}`;
function questGoal(c, taken) { // 카드·맡은 의뢰의 성공 조건 한 줄
  const Q = questQ(c.k), to = c.to && cityById(c.to), rateBy = Q.rate && `${statLabel(Q.stat)}${Q.rate.perTroop ? ', 병력' : ''} 영향`, rate = Q.rate ? `<br>성공률 <b>${c.rate != null ? c.rate + '%' : questRateText(Q)}</b>${c.rate != null ? ` (${rateBy})` : ''}` : '<br>항상 성공'; // 성공 조건은 모두 아랫줄 (2026-12-18 기획자) // 성공률은 아랫줄 + 영향 요소 (2026-12-18 기획자)
  if (Q.reserve) return (Q.desc ? `${esc(Q.desc)}<br>` : '') + (taken ? `예약 칸의 <b class="hi">의뢰(${Q.name})</b>로 수행${rate}` : `맡으면 다음 턴에 <b class="hi">의뢰(${Q.name})</b> 자동 예약${rate}`); // 짐 나르기·상단 호위·글자 교육 (2026-12-18)
  if (Q.food) return `개인 군량 <b class="hi">${fmt(c.food || 0)}</b> 납품<br>맡으면 바로 성공`; // 군량 납품 (2026-12-19)
  if (c.k === 'letter') return `<b class="hi">${esc(to.name)}</b>에 문서 전달<br>도착하면 성공`;
  if (Q.duel) return `<b class="hi">${esc(c.foeName)}</b>(${Q.stat === 'int' ? '지력' : '무력'} ${c.foe})과 ${Q.duel === 'debate' ? '설전' : '결투'}<br>이기면 성공`;
  if (Q.kills) return `미니게임 <b class="hi">일기당천</b>에서 <b class="hi">${c.kills}명</b> 처치<br>1회 도전 · 달성하면 바로 성공`; // 일당백 (2026-12-23)
  if (c.k === 'search') return `${c.what ? `<b class="hi">${esc(c.what)}</b> 찾기: ` : ''}<b class="hi">${esc(c.region)}</b>의 숨은 성<br>그 성에서 탐색하면 성공`; // 찾는 것 (2026-12-18)
  if (c.army) { const A = c.army; return `<b class="hi">${esc(A.name)}</b> (${A.unit} ${fmt(A.troops)} · 대장 통${A.lea} 무${A.war} 지${A.int})<br>${Q.army.rounds}합 안에 전멸시키거나 ${fmt(Q.army.flee)}명 이하로 줄이면 성공`; } // 잔당 토벌 (2026-12-19)
  if (c.k === 'raid') { const f = factionById(c.fac); return `${f ? `<span class="swatch" style="background:${f.color}"></span><b class="hi">${esc(f.name)}</b>` : '?'} 세력의 성에서 약탈<br>약탈하면 성공`; }
  return '';
}
const questReward = (Q, c) => `<span class="qRewL">보상:</span> 금 ${c && c.gold ? fmt(c.gold) : Q.gold[0] === Q.gold[1] ? Q.gold[0] : Q.gold[0] + '~' + Q.gold[1]}${Q.fame ? ` · 명성 ${Q.fame > 0 ? '+' : ''}${Q.fame}` : ''}${Q.exp ? ` · ${statLabel(Q.stat || Q.expStat)} 경험 +${Q.exp}` : ''}${Q.expAll ? ` · 통무지 경험 +${Q.expAll}` : ''}`;
function questDialog() {
  const p = me(), at = cityById(p.city), q = p.quest && questQ(p.quest.k) ? p.quest : null, board = (S.questBoard || []).filter(c => questQ(c.k)); // 화면이 모르는 종류는 건너뛴다 (서버만 먼저 바뀐 경우, 2026-12-18)
  // 모든 카드에 같은 이유(맡은 의뢰가 있음·이번 턴에 끝냄)는 위에 한 번만, 카드에는 짧은 표시만 (2026-12-17 기획자: 줄바꿈·정돈)
  const doneNow = board.some(c => /이번 턴/.test(c.why || ''));
  const note = q ? '' : doneNow ? '이번 턴엔 의뢰를 끝냈어요. 다음 턴부터 맡을 수 있어요.' : '';
  const meta = (Q, extra) => `<span class="qMeta">${Q.stat ? `<span class="qTag">${statLabel(Q.stat)}</span>` : ''}<span class="qTag">${extra}</span></span>`;
  const mineIn = q && board.find(c => c.why === '맡는 중'); // 맡은 의뢰가 이 성 의뢰판에 있으면 그 칸에서 진행 (2026-12-18 기획자)
  const takenCard = c => { const Q = questQ(q.k), left = Math.max(0, q.until - S.turn); return `<div class="qCard qCur qk-${q.k}"><div class="qHead"><span class="qName">${Q.icon} ${Q.name}</span>${meta(Q, `${left}개월 남음`)}${Q.reserve && !(p.queue || []).some(o => o && o.cmd === 'questDo') ? `<button class="main qReBtn" id="qRe" title="예약표에서 고른 칸에 다시 넣어요">${dateOf(S.turn + 1 + slot).month}월 칸에 예약</button>` : '<span class="qSide qOn">맡은 의뢰</span>'}</div>${Q.reserve && !(p.queue || []).some(o => o && o.cmd === 'questDo') ? `<div class="qNote">예약 칸에 의뢰(${Q.name})이 없어요. 단추를 누르면 예약표에서 고른 칸에 다시 넣어요.</div>` : ''}
      <div class="qGoal">${questGoal({ ...q, rate: Q.rate ? questRate(p, Q) : null }, true)}</div><div class="qRew"${Q.duel || Q.army || Q.kills ? ' style="display:flex;align-items:center;gap:8px"' : ''}><span>${questReward(Q, q)}</span>${Q.duel ? '<button class="main" id="qDuel" style="margin-left:auto;padding:3px 10px;white-space:nowrap" title="맡은 의뢰의 대결을 바로 시작해요">의뢰 수행</button>' : ''}${Q.kills ? `<button class="main" id="qKill" style="margin-left:auto;padding:3px 10px;white-space:nowrap"${q.run ? ' disabled' : ''} title="일기당천에 도전해요 (1회)">${q.run ? '도전 중' : '의뢰 수행'}</button>` : ''}${Q.army ? (() => { const queued = (p.queue || []).some(o => o && o.cmd === 'questDo'), why = queued ? '예약됨' : !(p.troops > 0) ? '병력 없음' : ''; return `<button class="main" id="qFight" style="margin-left:auto;padding:3px 10px;white-space:nowrap"${why ? ' disabled' : ''} title="예약표에서 고른 칸에 '의뢰(잔당 토벌)'을 넣어요">${why || '의뢰 수행'}</button>`; })() : ''}</div></div>`; }; // 설득·산적 제압 = 우하단 [의뢰 수행] (2026-12-19 기획자)
  const cur = q && !mineIn ? takenCard() : ''; // 다른 성에서 맡았거나 의뢰판이 바뀐 뒤
  const side = c => c.why === '맡는 중' ? '<span class="qSide qOn">맡는 중</span>' : /맡았던/.test(c.why || '') ? '<span class="qSide">끝난 의뢰</span>' : (c.why && !/이번 턴|이미 맡은 의뢰/.test(c.why) ? `<button class="qTake" disabled title="${esc(c.why)}">${esc(c.why)}</button>` : `<button class="main qTake" data-i="${c.i}" data-key="${questKey(p.city, c.i, questPeriod(), !isRonin(p))}"${c.why ? ' disabled' : ''}>수락</button>`); // 2026-12-19 기획자: 막힌 이유(예: 호족 비호 명성 20 미만)를 단추 자리에 짧게
  const cards = board.map(c => { const Q = questQ(c.k); if (c === mineIn) return takenCard(c); return `<div class="qCard qk-${c.k}"><div class="qHead"><span class="qName">${Q.icon} ${Q.name}</span>${meta(Q, `기한 ${Q.turns}개월`)}${side(c)}</div>
      <div class="qGoal">${questGoal(Q.rate ? { ...c, rate: questRate(p, Q) } : c)}</div><div class="qRew">${questReward(Q, c)}</div></div>`; }).join('') || '<p class="dim">이 성에는 지금 의뢰가 없어요.</p>';
  openModal(`<h2>📜 의뢰 <span class="dim small">· ${esc(at.name)}</span></h2>
    ${cur}<p class="sub subRow"><span>${esc(at.name)} 의뢰판</span><span class="dim small">${S.questLeft || '-'}턴 뒤 갱신</span></p>
    ${note ? `<p class="qNote">${note}</p>` : ''}${cards}
    <p class="dim small">1개씩 수락 가능·<span style="white-space:nowrap">포기 시 명성 -${RULES.quest.dropFame}</span></p>
    <div class="modalBtns" style="justify-content:space-between">${q ? '<button id="qDrop">포기</button>' : '<span></span>'}<span style="display:inline-flex;gap:8px">${IS_ADMIN ? '<button id="qReroll" title="관리자 전용 (시험용): 이 성 의뢰판을 새로 뽑아요">🔄 의뢰 새로고침</button>' : ''}<button data-close>닫기</button></span></div>`, box => {
    const rr = box.querySelector('#qReroll');
    if (rr) rr.onclick = async () => { closeModal(); if (await call('questReroll')) { renderAll(); questDialog(); } };
    box.querySelectorAll('.qTake').forEach(b => { b.onclick = async () => { const i = +b.dataset.i, key = b.dataset.key; closeModal(); if (await call('questAccept', { i, key })) { renderAll(); questDialog(); } }; });
    const re = box.querySelector('#qRe'); // 자동 예약을 지웠으면 다시 넣기 (2026-12-18 기획자)
    if (re) re.onclick = async () => { closeModal(); await reserve({ cmd: 'questDo', type: q.k }); renderAll(); };
    const fb = box.querySelector('#qFight'); // 잔당 토벌 [의뢰 수행] (2026-12-19 [출진]에서 이름 바꿈,  기획자): 고른 예약 칸에 넣기
    if (fb) fb.onclick = async () => { closeModal(); await reserve({ cmd: 'questDo', type: q.k }); renderAll(); };
    const du = box.querySelector('#qDuel'); // 설득·산적 제압 (2026-12-19 기획자: 의뢰 칸 안)
    if (du) du.onclick = () => { closeModal(); questDuelGo(); };
    const kl = box.querySelector('#qKill'); // 일당백 (2026-12-23)
    if (kl) kl.onclick = () => { closeModal(); questKillGo(); };
    const d = box.querySelector('#qDrop');
    if (d) d.onclick = async () => { if (!confirm(`맡은 의뢰를 포기할까요? 명성 -${RULES.quest.dropFame}`)) return; closeModal(); if (await call('questDrop')) renderAll(); };
  });
}
async function questDuelGo() {
  const p = me(), q = p.quest, Q = q && questQ(q.k);
  if (!Q || !Q.duel) return;
  if (!q.duel && !confirm(`${josa(q.foeName, '과와')} ${Q.duel === 'debate' ? '설전' : '결투'}을 시작할까요? 지면 의뢰는 실패해요.`)) return;
  if (!(await call('questDuel'))) return;
  const id = me().quest && me().quest.duel;
  if (id) questOpenDuel(id, Q, q.foeName);
}
function questOpenDuel(id, Q, foe) {
  tourCloseDuel();
  const w = document.createElement('div');
  w.id = 'duelWrap';
  w.innerHTML = `<div class="duelBox"><div class="duelBar"><span>${Q.icon} ${Q.name} 의뢰 · ${esc(me().name)} vs ${esc(foe)}</span><button class="duelClose">✕ 닫기</button></div><iframe src="duel.html?v=20261228204333&kind=${Q.duel}#web&id=${id}" title="의뢰 대결"></iframe></div>`;
  w.querySelector('.duelClose').onclick = () => { tourCloseDuel(); if (!busy) refresh(); };
  document.body.appendChild(w); fitDuel(w);
  bgmHold(true);
}
// 일당백 (2026-12-23 기획자): 일기당천 창을 의뢰용(#quest=목표)으로 연다. 창 안의 [도전 시작]을 눌러야 도전이 시작된다 (그 전에 닫으면 아무 일 없음)
let KILL_ID = null; // 도전 중인 id (결과를 보내면 null)
window.killBridge = {
  start: async () => { if (!(await call('questKillStart'))) return false; const r = me() && me().quest && me().quest.run; KILL_ID = r ? r.id : null; return !!r; },
  end: async score => { // 연결이 끊기면 몇 번 다시 보낸다
    const id = KILL_ID;
    if (!id) return { ok: false, text: '이미 끝난 도전이에요.' };
    KILL_ID = null;
    for (let n = 0; n < 4; n++) {
      try {
        const d = await api('questKillEnd', { id, score });
        applyView(d);
        const pop = me() && me().questPop;
        return pop && pop.id === id ? { ok: pop.ok, text: pop.text } : { ok: false, text: d.error || '결과를 확인하지 못했어요.' };
      } catch (e) { await new Promise(r => setTimeout(r, 1500)); }
    }
    return { ok: false, text: '서버와 연결하지 못했어요. 잠시 뒤 의뢰 창에서 확인해 주세요.' };
  },
  close: () => questKillClose(0),
};
async function questKillClose(score) {
  if (KILL_ID) { if (!confirm('지금 닫으면 의뢰는 실패해요. 닫을까요?')) return; if (KILL_ID) await killBridge.end(score); }
  closeMinigame(); renderAll();
}
function questKillGo() {
  const q = me() && me().quest;
  if (!q || !q.kills || q.run) return;
  KILL_ID = null;
  openMiniPage('minigame.html', '일당백', '', '#quest=' + q.kills);
  $('#miniWrap .miniClose').onclick = () => { let n = 0; try { n = +$('#miniWrap iframe').contentDocument.getElementById('score').textContent || 0; } catch (e) { /* 0 */ } questKillClose(n); };
}
// 결과는 서버에 계속 남아 있어서, 저장이 안 되는 브라우저나 다른 기기·다른 계정으로 들어오면 로그인할 때마다 다시 떴다 (2026-12-27 제보).
// 장수마다 따로 기억하고, 시작한 지 30분이 지난 결과는 띄우지 않는다 (장수 기록에는 남아 있다)
const QUEST_POP_MS = 30 * 60 * 1000;
let questPopShown = ''; // 이번 접속에서 이미 띄운 결과 (저장이 막힌 브라우저용)
function questPopCheck() {
  const p = me(), pop = p && p.questPop;
  if (!pop || !$('#modal').hidden || document.getElementById('duelWrap') || document.getElementById('miniWrap')) return;
  const key = QUEST_POP_KEY + ':' + p.id, at = +String(pop.id).slice(1, 14) || 0; // id = q·k + 시작 시각(13자리) + 무작위 3자리
  let seen = ''; try { seen = localStorage.getItem(key) || localStorage.getItem(QUEST_POP_KEY) || ''; } catch (e) { /* 없음 */ }
  if (seen === pop.id || questPopShown === pop.id || Date.now() - at > QUEST_POP_MS) return;
  questPopShown = pop.id;
  try { localStorage.setItem(key, pop.id); } catch (e) { /* 이번만 */ }
  openModal(`<h2>${pop.ok ? '🎉 의뢰 성공!' : pop.retry ? '💧 대결 패배' : '💧 의뢰 실패'}</h2><p>${esc(pop.text)}</p><div class="modalBtns"><button class="main" data-close>확인</button></div>`);
}
// 무술대회 연습 경기 (2026-11-15 기획자 시험): 컴퓨터와 무력 100 대 100. 서버와 상관없고 기록·보상 없음
function tourOpenPractice(kind = 'martial') { // kind: 'debate'면 설전 연습 (2026-11-15)
  tourCloseDuel();
  const w = document.createElement('div');
  w.id = 'duelWrap';
  w.innerHTML = `<div class="duelBox"><div class="duelBar"><span>${kind === 'debate' ? '🗣 설전 연습' : '🥋 연습 경기'}</span><button class="duelClose">✕ 닫기</button></div><iframe src="duel.html?v=20261228204333&kind=${kind}#practice" title="연습 경기"></iframe></div>`;
  w.querySelector('.duelClose').onclick = tourCloseDuel;
  document.body.appendChild(w); fitDuel(w);
  bgmHold(true);
}
// 무술대회 규칙 (2026-11-15): 경기장과 같은 글을 같은 창 모양으로 (duel.html#rules)
function tourOpenRules() {
  tourCloseDuel();
  const w = document.createElement('div');
  w.id = 'duelWrap';
  w.innerHTML = `<div class="duelBox"><div class="duelBar"><span>📖 ${tourName(tourT())} 규칙</span><button class="duelClose">✕ 대진표로</button></div><iframe src="duel.html?v=20261228204333&kind=${tourKind(tourT())}#rules" title="대회 규칙"></iframe></div>`;
  w.querySelector('.duelClose').onclick = tourCloseDuel;
  document.body.appendChild(w); fitDuel(w);
}
// 경기장 창 높이를 내용에 맞춘다 (2026-11-15 기획자: PC에서 아래 여백이 너무 많음). 휴대폰은 화면 가득 그대로.
// 손패가 생기면 내용이 길어지니 늘어날 때만 따라 늘린다 (창 위쪽은 고정: #duelWrap.fit)
function fitDuel(w) {
  if (matchMedia('(max-width: 700px)').matches) return;
  const box = w.querySelector('.duelBox'), bar = w.querySelector('.duelBar'), fr = w.querySelector('iframe');
  let best = 0;
  fr.addEventListener('load', () => {
    try {
      const d = fr.contentDocument; if (!d || !d.body) return;
      const fit = () => {
        const els = [...d.querySelectorAll('.lab, .rulesBody')], bottom = Math.max(0, ...els.map(e => e.getBoundingClientRect().bottom + (d.defaultView.scrollY || 0)));
        if (!bottom) return;
        const h = Math.ceil(bottom + 10 + bar.offsetHeight + 4);
        if (h <= best) return; best = h;
        box.style.height = `min(${h}px, 98vh)`; box.style.height = `min(${h}px, 98dvh)`;
        w.classList.add('fit');
      };
      fit();
      const ro = new d.defaultView.ResizeObserver(fit); ro.observe(d.body); d.querySelectorAll('.lab, .rulesBody').forEach(e => ro.observe(e));
    } catch (e) { /* 못 재면 원래 크기 */ }
  });
}
// 새 시즌을 열 지도 (2026-11-15): 올려 둔 지도 → 이전 시나리오 유지 체크면 지금 시즌 지도 → 서버 기본 지도. 서버 newSeason과 같은 순서
function seasonMap() {
  if (S && S.nextMap) return { map: S.nextMap, how: '올려 둔 지도' };
  if (S && S.keepMap) return { map: { scenario: S.scenario || MAP.scenario, year: MAP.year }, how: '지금 시나리오 그대로' };
  return { map: MAP_DATA, how: '기본 지도' };
}
function tourCloseDuel() {
  const w = $('#duelWrap');
  if (!w) return;
  w.querySelector('iframe').src = 'about:blank'; // 실시간 알림 끊기
  w.remove(); bgmHold(false);
  if (!busy) refresh(); // 대진표로 돌아오면 결과를 바로 새로
}

function showTitle(msg) {
  showScreen('title');
  renderHof();
  renderNotes();
  renderSeasonBadge();
  const needNick = !!(ME && !ME.nickname);
  $('#tGoogleBox').hidden = needNick;
  $('#tNickBox').hidden = !needNick;
  // 로그인한 채로 첫 화면에 왔으면 (제목줄 낙관·로고를 눌러서) 로그인 대신 "입장하기" (2026-10-27, 2026-11-03 "게임으로 들어가기"에서 바꿈)
  const inGame = !!(ME && ME.nickname);
  $('#tEnter').hidden = !inGame;
  $('#tLogout').hidden = !inGame;
  $('#tAdmin').hidden = !(inGame && IS_ADMIN); // 관리자만 (2026-10-28)
  $('#adminBtn').hidden = !(inGame && IS_ADMIN); // 첫 화면 ☰ 메뉴에도 관리 (2026-11-19 기획자, 로그아웃 옆 단추는 그대로)
  $('#tWithdraw').hidden = !inGame;
  $('#tRename').hidden = !inGame;
  if (inGame) $('#tGoogleBox').hidden = true;
  applyLoginGate();
  let agreed = false;
  try { agreed = localStorage.getItem(AGREE_KEY) === '1'; } catch (e) { /* 저장소를 못 쓰면 매번 체크 */ }
  $('#tAge').checked = $('#tAgree').checked = agreed;
  updateGoogleBtn();
  $('#tMsg').hidden = !msg;
  $('#tMsg').textContent = msg || '';
}
const sayTitle = m => { $('#tMsg').hidden = false; $('#tMsg').textContent = m; };

// 두 칸을 다 체크하면 구글 공식 로그인 단추를 보여 준다 (구글 스크립트가 늦게 오면 올 때까지 잠깐 기다린다)
let googleReady = false;
async function updateGoogleBtn() {
  const ok = $('#tAge').checked && $('#tAgree').checked;
  $('#tGoogle').hidden = !ok;
  $('#tGoogleHint').hidden = ok;
  if (!ok) return;
  try { localStorage.setItem(AGREE_KEY, '1'); } catch (e) { /* 무시 */ }
  if (googleReady) return;
  if (!(window.google && google.accounts && google.accounts.id)) { setTimeout(updateGoogleBtn, 300); return; }
  google.accounts.id.initialize({ client_id: GOOGLE_CLIENT_ID, nonce: await googleNonceHash(), callback: onGoogleCredential });
  google.accounts.id.renderButton($('#tGoogle'), { theme: 'outline', size: 'large', text: 'continue_with', shape: 'rectangular', locale: 'ko', width: 260 });
  googleReady = true;
}

// 구글 팝업에서 계정을 고르면 불린다
async function onGoogleCredential(resp) {
  if (!sb) { sayTitle('서버에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.'); return; }
  try {
    await signInWithGoogleCredential(resp.credential);
    if (ME && ME.nickname) enterFlow(); else showTitle(); // 처음이면 아이디 정하기
  } catch (e) {
    sayTitle('구글 로그인에 실패했어요: ' + (e.message || e));
    googleReady = false; // 일회용 값을 새로 만들어 다시 시도할 수 있게
    $('#tGoogle').innerHTML = '';
    updateGoogleBtn();
  }
}

async function submitNick() {
  const nick = $('#tNick').value.trim();
  if (!ID_RULE.test(nick)) { sayTitle('아이디는 2~8자의 한글·영문·숫자로 정해 주세요.'); return; }
  $('#tNickGo').disabled = true;
  try {
    await registerNickname(nick);
    enterFlow();
  } catch (e) {
    sayTitle(e.message || String(e));
  } finally {
    $('#tNickGo').disabled = false;
  }
}

async function logout() {
  try { await serverSignOut(); } catch (e) { /* 무시 */ }
  S = null;
  syncChatChannel(); // 채팅 채널을 끊는다
  showTitle();
}

// 아이디 변경 (2026-10-31): 30일에 1번. 규칙 검사는 서버가 다시 한다
function renameDialog() {
  openModal(`<h2>아이디 변경</h2>
    <p>지금 아이디: <b class="hi">${esc(ME.nickname)}</b></p>
    <form id="renameForm" autocomplete="off">
      <p><input type="text" id="renameInput" maxlength="8" placeholder="새 아이디 (2~8자)"></p>
      <p class="dim">30일에 1번만 바꿀 수 있어요. 지금 아이디는 30일 동안 다른 사람이 쓸 수 없고, 이미 쓴 게시판 글은 예전 아이디로 남아요.</p>
      <p id="renameMsg" class="hi" hidden></p>
      <div class="modalBtns"><button type="submit" id="renameGo" class="main">바꾸기</button> <button type="button" data-close>취소</button></div>
    </form>`, box => {
    const say = t => { const m = box.querySelector('#renameMsg'); m.textContent = t; m.hidden = false; };
    box.querySelector('#renameForm').onsubmit = async e => {
      e.preventDefault();
      const nick = box.querySelector('#renameInput').value.trim();
      if (!ID_RULE.test(nick)) { say('아이디는 2~8자의 한글·영문·숫자로 정해 주세요.'); return; }
      if (!confirm(`아이디를 '${nick}'(으)로 바꿀까요?\n앞으로 30일 동안 다시 바꿀 수 없어요.`)) return;
      const go = box.querySelector('#renameGo');
      go.disabled = true;
      try {
        const d = await api('rename', { nickname: nick });
        if (d.error) { say(d.error); return; }
        ME.nickname = d.name;
        closeModal();
        showTitle(`아이디를 '${d.name}'(으)로 바꿨어요.`);
      } catch (err) {
        say('바꾸지 못했어요: ' + (err.message || err));
      } finally {
        go.disabled = false;
      }
    };
  });
}

// 회원 탈퇴: 장수와 계정을 지운다 (되돌릴 수 없음). 이미 쓴 채팅은 처리방침대로 3개월 뒤 지워지고, 게시판 글은 남고 글쓴이만 탈퇴한 사용자로 (2026-11-17)
// 2026-11-17 기획자: 바로 묻지 않고 탈퇴 안내 페이지(#leavePage)로 → 내용 확인 체크 → [탈퇴하기]
function openLeavePage() {
  showScreen('leavePage');
  $('#leaveName').textContent = (ME && ME.nickname) || '';
  $('#leaveAgree').checked = false; $('#leaveGo').disabled = true; $('#leaveGo').textContent = '탈퇴하기';
}
$('#leaveAgree').onchange = e => { $('#leaveGo').disabled = !e.target.checked; };
$('#leaveBack').onclick = $('#leaveCancel').onclick = () => showTitle();
$('#leaveGo').onclick = async () => {
  if (!$('#leaveAgree').checked) return;
  $('#leaveGo').disabled = true; $('#leaveGo').textContent = '탈퇴하는 중…';
  await withdraw();
  if (!$('#leavePage').hidden) { $('#leaveGo').disabled = false; $('#leaveGo').textContent = '탈퇴하기'; } // 실패하면 다시 누를 수 있게
};
async function withdraw() {
  try {
    const d = await api('leave');
    if (d.error) { alert(d.error); return; }
  } catch (e) { alert('탈퇴하지 못했어요: ' + (e.message || e)); return; }
  try { await serverSignOut(); } catch (e) { /* 무시 */ }
  S = null;
  syncChatChannel();
  showTitle('탈퇴했어요. 그동안 고마웠어요!');
}

// ===== 7. 장수 생성 화면 =====
const draft = { face: 'c1', base: null, bonus: {} }; // base: 주사위로 나온 통/무/지. 처음 골라 둔 얼굴은 문관 1 (윗줄 첫째, 2026-10-28)
const bonusLeft = () => RULES.startBonus - STATS.reduce((s, st) => s + (draft.bonus[st.key] || 0), 0);

function showCreate() {
  showScreen('create');
  STATS.forEach(st => { draft.bonus[st.key] = 0; });
  draft.base = rollStats();
  renderFacePick();
  renderCreateStats();
  // 장수를 지운 뒤 기다리는 중이면 알려 준다 (그때까지 결정 단추는 서버가 막는다)
  const wait = S && S.myRecreateUntil ? S.myRecreateUntil - now() : 0; // 2026-11-11: 턴 → 실제 시간 (게임 시각 ms)
  $('#cWait').hidden = wait <= 0;
  $('#cWait').textContent = wait > 0 ? `장수를 지운 뒤라 약 ${Math.ceil(wait / MIN)}분 뒤(${fmtClock(S.myRecreateUntil)})부터 새 장수를 만들 수 있어요.` : '';
}

// 얼굴 고르기: 큰 미리보기 + 작은 얼굴 목록
function renderFacePick() {
  const big = $('#cFaceBig');
  big.innerHTML = '';
  big.appendChild(faceCanvas(draft.face));
  const list = $('#cFaces');
  list.innerHTML = '';
  [...FACES].sort((a, b) => (a.style === '문관' ? 0 : 1) - (b.style === '문관' ? 0 : 1)).forEach(f => { // 문관이 윗줄 (2026-10-28)
    const b = document.createElement('button');
    b.className = f.id === draft.face ? 'on' : '';
    b.title = f.name;
    b.appendChild(faceCanvas(f.id));
    b.onclick = () => { draft.face = f.id; renderFacePick(); };
    list.appendChild(b);
  });
}

// 능력치 표만 다시 그린다 (이름 입력칸은 건드리지 않아서 한글 입력이 안 깨진다)
function renderCreateStats() {
  const base = draft.base;
  $('#cLeft').textContent = bonusLeft();
  const noBonus = RULES.startBonus <= 0; // 시즌 8 시험: 보너스 포인트 없음 (2026-11-16) → 줄과 +− 단추를 숨긴다
  $('#cLeftRow').hidden = noBonus;
  $('#cBonusNote').textContent = noBonus ? '' : `보너스 ${RULES.startBonus}포인트는 원하는 곳에 직접 나눠 줘요. `;
  // 개국공신 훈장: 개수만큼 통솔·무력·지력 +medalBonus (서버도 만들 때 똑같이 더한다). 숫자·합계에 미리 더해 보여 준다 (2026-10-27)
  const medals = (S && S.myMedals) || 0, mb = medalStatBonus(medals); // 시즌 8부터 +10까지 (2026-11-16)
  const final = st => Math.min(RULES.statMax, base[st.key] + (draft.bonus[st.key] || 0) + mb);
  $('#cStats').innerHTML = (mb ? `<tr><th></th><td></td><td></td><td></td><td class="medalCol"><span class="medal" title="훈장 ${medals}개">${MEDAL}</span></td></tr>` : '') + STATS.map(st => {
    const b = draft.bonus[st.key] || 0;
    return `<tr><th>${st.name}</th>
      <td class="num">${final(st)}</td>
      <td class="plus">${b ? `+${b}` : ''}</td>
      <td>${noBonus ? '' : `<button class="mini" data-k="${st.key}" data-d="-1"${b ? '' : ' disabled'}>−</button>
          <button class="mini" data-k="${st.key}" data-d="1"${bonusLeft() ? '' : ' disabled'}>+</button>`}</td>${mb ? `<td class="medalCol">+${mb}</td>` : ''}</tr>`;
  }).join('') + `<tr class="sum"><th>합계</th><td class="num">${STATS.reduce((s, st) => s + final(st), 0)}</td><td></td><td></td>${mb ? '<td></td>' : ''}</tr>`;
  $('#cStats').querySelectorAll('button').forEach(b => {
    b.onclick = () => {
      const k = b.dataset.k, d = +b.dataset.d;
      const next = (draft.bonus[k] || 0) + d;
      if (next < 0 || (d > 0 && bonusLeft() <= 0) || draft.base[k] + next > RULES.statMax) return;
      draft.bonus[k] = next;
      renderCreateStats();
    };
  });
}

async function createGeneral() {
  const name = $('#cName').value.trim();
  if (!name) { alert('장수 이름을 적어 주세요.'); $('#cName').focus(); return; }
  if (bonusLeft() > 0 && !confirm(`보너스 포인트가 ${bonusLeft()}점 남았어요. 남은 포인트는 사라져요. 결정할까요?`)) return;
  const stats = {};
  STATS.forEach(st => { stats[st.key] = draft.base[st.key] + (draft.bonus[st.key] || 0); });
  if (await call('create', { name, face: draft.face, stats })) showTrait(); // 다음은 금낭(특성 고르기)
}

// ===== 3.5 금낭 (장수 특성 고르기, 2026-10-27) =====
// 제갈량의 금낭묘계 패러디: 비단 주머니를 누르면 열리면서 종이 3장이 나온다. 하나를 고르면 이 장수의 특성이 된다 (영구). 다시 뽑기 1번.
// 뽑기는 서버가 한다 (traitOpen·traitReroll·traitPick). 주머니 그림은 글자 지도로 찍은 도트 (한 글자 = 한 칸)
const POUCH_COLORS = { O: '#4a2c14', B: '#ead9ae', S: '#c9ad78', H: '#fbf1d2', R: '#b8231c', r: '#7a1410', G: '#f2c230', K: '#2a160c' };
const POUCH_CLOSED = [
  '........................',
  '.........OOOOOO.........',
  '........OBHBBBSO........',
  '.......OBHBBBBBSO.......',
  '........OBBBBBSO........',
  '.........RRGGRR.........',
  '........RrRGGRrR........',
  '.......OBBBBBBBSOr......',
  '......OBHBBBBBBBSOr.....',
  '.....OBHBBBBBBBBBSOr....',
  '....OBHBBBBBBBBBBSSO....',
  '....OBHBBBBRBBBBBBSO....',
  '...OBBHBBBRRRBBBBBSSO...',
  '...OBBBBBRRRRRBBBBSSO...',
  '...OBBBBBBRRRBBBBSSSO...',
  '...OBBBBBBBRBBBBBSSSO...',
  '...OSBBBBBBBBBBBBSSSO...',
  '....OSBBBBBBBBBBSSSO....',
  '....OSSBBBBBBBBSSSSO....',
  '.....OSSSSSSSSSSSSO.....',
  '......OOOOOOOOOOOO......',
];
const POUCH_OPEN = [
  '........................',
  '.....OO.........OO......',
  '....OBHO.......OBSO.....',
  '....OBBHOOOOOOOBBSO.....',
  '.....OBKKKKKKKKKBO......',
  '......OKKKKKKKKKO.......',
  '.......RRRRRRRRR........',
  '.......OBBBBBBBSOR......',
  '......OBHBBBBBBBSOR.....',
  '.....OBHBBBBBBBBBSOr....',
  '....OBHBBBBBBBBBBSSO....',
  '....OBHBBBBRBBBBBBSO....',
  '...OBBHBBBRRRBBBBBSSO...',
  '...OBBBBBRRRRRBBBBSSO...',
  '...OBBBBBBRRRBBBBSSSO...',
  '...OBBBBBBBRBBBBBSSSO...',
  '...OSBBBBBBBBBBBBSSSO...',
  '....OSBBBBBBBBBBSSSO....',
  '....OSSBBBBBBBBSSSSO....',
  '.....OSSSSSSSSSSSSO.....',
  '......OOOOOOOOOOOO......',
];
const pixelSvg = rows => `<svg viewBox="0 0 ${rows[0].length} ${rows.length}" shape-rendering="crispEdges">${rows.map((row, y) => [...row].map((ch, x) => POUCH_COLORS[ch] ? `<rect x="${x}" y="${y}" width="1" height="1" fill="${POUCH_COLORS[ch]}"/>` : '').join('')).join('')}</svg>`;

// 특성 종이 한 장. 티어마다 종이가 다르다: 하 보통 종이, 중 하늘색 고급 종이, 상 빛나는 금빛 종이
function slipHtml(id, i, animate, on) {
  const t = GENERAL_TRAITS[id] || { name: id, desc: '' };
  const tierCls = { SSR: ' tBest', SR: ' tTop', R: ' tMid' }[t.tier] || ''; // SSR은 보랏빛 (2026-10-28)
  return `<button class="trSlip${tierCls}${animate ? ' rise' : ''}${on ? ' on' : ''}" data-id="${id}" style="--i:${i}">
      <span class="trSeal">${pixelSvg(['RRR', 'RGR', 'RRR'])}</span>
      <b>${esc(t.name)}</b><span class="trDesc">${esc(t.desc)}</span></button>`;
}

// 보물을 가진 채 또 찾은 보물 (2026-11-10, 시즌 7부터): 바꿀지 팔지 고른다. 처음 한 번 저절로 뜨고, 고르기 전까지 장수 창 단추로 다시 연다
let treasureShown = '';
// 보물을 새로 손에 넣으면 (탐색·함락·빼앗기, 보물이 없던 장수) 축하 창을 한 번 띄운다 (2026-11-14).
// 본 보물 목록은 이 브라우저에 장수별로 기억한다. 처음 보는 브라우저에서는 지금 가진 것을 본 것으로 치고 띄우지 않는다
let trSeenMem = {};
const trSeenKey = g => 'trSeen_' + g.id;
function trSeenGet(g) { try { const v = localStorage.getItem(trSeenKey(g)); return v === null ? null : JSON.parse(v); } catch (e) { return g.id in trSeenMem ? trSeenMem[g.id] : null; } }
function trSeenSet(g, list) { trSeenMem[g.id] = list; try { localStorage.setItem(trSeenKey(g), JSON.stringify(list)); } catch (e) {} }
function treasureGotCheck() {
  const g = me(); if (!g) return;
  const now = treasuresOf(g), seen = trSeenGet(g);
  if (seen === null) { trSeenSet(g, now); return; }
  const fresh = now.find(n => !seen.includes(n));
  if (now.join() !== seen.join()) trSeenSet(g, now);
  if (!fresh) return;
  openModal(`
    <h2>💎 전설의 보물을 손에 넣었다!</h2>
    <div class="trCards"><div class="trCard new"><div class="nm${fresh.length >= 6 ? ' long' : ''}">💎 ${esc(fresh)}</div><div>${trLabel(fresh).replace(' · ', '<br>')}</div></div></div>
    <div class="modalBtns"><button data-close class="main">확인</button></div>`);
}
function treasureFoundDialog() {
  const g = me(), f = g && g.treasureFound;
  if (!f || !TREASURES[f.name]) return;
  treasureShown = f.name + f.until;
  const nu = TREASURES[f.name], old = treasuresOf(g)[0], ot = old && TREASURES[old], es = effStats(g);
  // 바꾸면 능력치가 얼마나 바뀌는지: '통솔 -1, 무력 +3, 지력 +3' (새 보물 가점 − 원래 보물 가점, 안 바뀌는 능력치는 뺀다. 2026-11-14 기획자)
  const after = STATS.map(st => [st.name, (trKeys(f.name).includes(st.key) ? nu.bonus : 0) - (ot && trKeys(old).includes(st.key) ? ot.bonus : 0)]).filter(x => x[1]).concat((() => { const d = (nu.stat === 'move' ? nu.bonus : 0) - (ot && ot.stat === 'move' ? ot.bonus : 0); return d ? [['이동', d]] : []; })()).map(([n, d]) => `<span class="nw">${n} ${d > 0 ? '+' : ''}${d}${n === '이동' ? '칸' : ''}</span>`).join(', ') || '그대로';
  const gold = trSell(f.name), got = Math.max(0, Math.min(gold, RULES.playerGoldMax - g.gold)); // 새 보물을 팔 때
  const oGold = ot ? trSell(old) : 0, oGot = Math.max(0, Math.min(oGold, RULES.playerGoldMax - g.gold)); // 원래 보물을 팔고 바꿀 때 (2026-11-14)
  openModal(`
    <h2>💎 또 다른 보물을 발견했다!</h2>
    <p>보물은 장수 한 명당 1개까지예요. 하나를 갖고, 다른 하나는 상인에게 팔아요.</p>${f.until != null ? `<p class="dim small">${Math.max(0, f.until - S.turn)}턴 안에 고르지 않으면 새로 찾은 보물을 저절로 팔아요.</p>` : ""}
    <div class="trCards">
      <div class="trCard"><span class="tTag">지금 가진 보물</span>${ot ? `<div class="nm${old.length >= 6 ? " long" : ""}">💎 ${esc(old)}</div><div>${trLabel(old).replace(' · ', '<br>')}</div><div class="dim small">팔면 금 +${fmt(oGold)}</div>` : '<div class="nm dim">없음</div><div class="dim small">(그새 잃었어요)</div>'}</div>
      <div class="trArrow">⇄</div>
      <div class="trCard new"><span class="tTag">새로 찾은 보물</span><div class="nm${f.name.length >= 6 ? " long" : ""}">💎 ${esc(f.name)}</div><div>${trLabel(f.name).replace(' · ', '<br>')}</div><div class="dim small">바꾸면 ${after}</div><div class="dim small">팔면 금 +${fmt(gold)}</div></div>
    </div>
    <p class="trGold">💰 지금 금 <b>${fmt(g.gold)}</b>${got < gold || oGot < oGold ? `<br><span class="bad small">(금 최대치 ${fmt(RULES.playerGoldMax)}을 넘는 만큼은 못 받아요)</span>` : ''}</p>
    <div class="modalBtns trBtns"><button data-close>나중에</button><button id="tfSell">${ot ? `${esc(old)} 선택<br><span class="sub">(${esc(f.name)} 판매)</span>` : `${esc(f.name)} 판매`}</button><button id="tfSwap" class="main">${esc(f.name)} 선택${ot ? `<br><span class="sub">(${esc(old)} 판매)</span>` : ""}</button></div>`, box => {
    box.querySelector('#tfSell').onclick = async () => {
      if (!confirm(ot ? `「${old}」${josa(old, '을를').slice(-1)} 갖고, 「${f.name}」${josa(f.name, '을를').slice(-1)} 금 ${fmt(got)}에 팔까요?
되돌릴 수 없어요.` : `「${f.name}」${josa(f.name, '을를').slice(-1)} 금 ${fmt(got)}에 팔까요?
되돌릴 수 없어요.`)) return; // 어느 단추든 한 번 더 묻는다 (2026-11-14)
      if (await call('treasureFound', { pick: 'sell' })) { closeModal(); renderAll(); }
    };
    box.querySelector('#tfSwap').onclick = async () => {
      if (!confirm(ot ? `「${f.name}」${josa(f.name, '을를').slice(-1)} 갖고, 「${old}」${josa(old, '을를').slice(-1)} 금 ${fmt(oGot)}에 팔까요?
되돌릴 수 없어요.` : `「${f.name}」${josa(f.name, '을를').slice(-1)} 가질까요?`)) return;
      if (await call('treasureFound', { pick: 'swap' })) { trSeenSet(me(), treasuresOf(me())); closeModal(); renderAll(); }
    };
  });
}

// 탐색에서 주운 특성 주머니 (2026-10-28): 3장 중 하나로 바꾸거나 지금 특성 유지. 다시 뽑기 없음.
// 주운 뒤 처음 화면을 그릴 때 한 번 저절로 뜨고, 고르기 전까지는 장수 창의 단추로 다시 열 수 있다
let pouchShown = '';
function pouchDialog(pick = null, animate = true) {
  const g = me(), offer = g.traitFound || [];
  if (!offer.length) return;
  pouchShown = offer.join();
  const rerolls = IS_ADMIN ? 1 : g.traitFoundRerolls || 0; // 다시 뽑기 남은 수 (2026-10-30, 관리자는 무제한)
  const now = GENERAL_TRAITS[g.trait];
  openModal(`
    <h2>🧧 특성 주머니를 열었다!</h2>
    <p>3장 중 하나로 특성을 바꾸거나, 지금 특성을 그대로 둘 수 있어요. 다시 뽑기는 1번이에요.</p>
    ${now ? `<p class="traitLine myTrait"><span class="tTag">지금</span> <b>${esc(now.name)}</b><br>${esc(now.desc)}</p>` : ''}
    <div class="trSlips">${offer.map((id, i) => slipHtml(id, i, animate, pick === id)).join('')}</div>
    <p class="center"><button id="pfReroll"${rerolls ? '' : ' disabled'}>${IS_ADMIN ? '🔄 다시 뽑기 (관리자: 무제한)' : rerolls ? `🔄 다시 뽑기 (${rerolls}번 남음)` : '다시 뽑기를 썼어요'}</button></p>
    <div class="modalBtns"><button id="pfOdds" class="btnLeft">📋 확률표</button><button data-close>나중에</button><button id="pfKeep">지금 특성 유지</button>
      <button id="pfPick" class="main"${pick ? '' : ' disabled'}>이 특성으로 바꾸기</button></div>`, box => {
    box.querySelectorAll('.trSlip').forEach(b => { b.onclick = () => pouchDialog(b.dataset.id, false); });
    $('#pfOdds').onclick = () => traitOddsDialog(() => pouchDialog(pick, false)); // 돌아오면 고른 종이는 그대로
    $('#pfReroll').onclick = async () => {
      if (!IS_ADMIN && !confirm('종이 3장을 다시 뽑을까요? 다시 뽑기는 한 번뿐이에요.')) return;
      if (await call('traitFoundReroll', {})) pouchDialog();
    };
    $('#pfKeep').onclick = async () => {
      if (!confirm('지금 특성을 그대로 둘까요? 주머니는 사라져요.')) return;
      if (await call('traitFound', {})) { closeModal(); renderAll(); }
    };
    $('#pfPick').onclick = async () => {
      const t = GENERAL_TRAITS[pick];
      if (!t || !confirm(`「${t.name}」 특성으로 바꿀까요?${now ? ` 지금 특성 「${now.name}」은 사라져요.` : ''}\n(${t.desc})`)) return;
      if (await call('traitFound', { id: pick })) { closeModal(); renderAll(); }
    };
  });
  $('#modalBox').classList.add('wideBox');
}

// 특성 확률표 (2026-10-28): 등급·이름·성능·확률을 모두 공개. 확률은 종이 한 장에 그 특성이 나올 확률 (TRAIT_TIER_WEIGHT로 계산)
// back: 돌아갈 곳, backName: 돌아가기 단추에 쓸 이름 (2026-10-31). 특성 주머니는 R 이상 1장이 꼭 나온다
// 명성표 (2026-11-19 기획자): 명성을 얻고 잃는 경우를 한눈에. 숫자는 모두 rules.js에서 읽는다 (시즌별 값은 getter가 알아서)
function meritTableDialog(back = null, backName = '도움말') {
  const M = RULES.merit, row = (what, n, note = '') => `<tr><th>${what}</th><td class="num">${n}</td><td class="dim">${note}</td></tr>`;
  const sec = t => `<tr><td colspan="3" class="mtSec">${t}</td></tr>`;
  const H = RULES.destroyMerit.heads, byHeads = seasonNow() >= H.fromSeason;
  const ex = RULES.expand.merit, gName = { 1: '소성 → 중성', 2: '중성 → 대도시', 3: '대도시 → 수도' };
  const B = RULES.bandit, C = RULES.commander, F = RULES.fullDev;
  const gain = [
    sec('⚔ 전투'),
    row('성 함락 (공격)', '+' + M.win, '함락하면 금 +' + fmt(RULES.battleReward) + '도' + (seasonNow() >= RULES.recaptureGold.fromSeason ? ` (${RULES.recaptureGold.turns}턴 안에 주인이 바뀐 성이면 금 절반)` : '')),
    row('공백지 점령', '+' + M.blank),
    row('출진했지만 함락 못 함', '+' + M.lose),
    row('적 병력 피해', '+1', `없앤 병력 ${fmt(RULES.meritPerKill)}명당 (공격·수비 모두)`),
    row('성벽 피해', '+1', `깎은 방어 ${RULES.meritPerWall}당`),
    row('단기접전 승리 · 책략 · 돌격', '+' + M.duel, '한 번마다'),
    seasonNow() >= RULES.destroyS9.fromSeason // 2026-11-23 시즌 9: 0명 세력은 보상 없음, 장수 2명부터 +3씩, 우리 세력 인원 배율
      ? row('정복 (적 세력 멸망)', `+${H.base.merit}~${H.base.merit + H.per.merit * (RULES.destroyS9.maxN - 1)}`, '세력 장수 모두 · 망한 세력 장수가 많을수록 크고, 우리 세력 장수가 많을수록 작아요')
      : row('정복 (적 세력 멸망)', byHeads ? `+${H.base.merit}~${H.base.merit + H.per.merit * H.max}` : '+' + RULES.destroyMerit.member, byHeads ? `세력 장수 모두 · 망한 세력 장수 1명당 +${H.per.merit} (${H.max}명까지)` : '세력 장수 모두'),
    sec('🏘 내정 · 군사'),
    row('내정 (농업 · 상업 · 축성 · 치안)', '+' + M.domestic, F && seasonNow() >= F.fromSeason ? `최대치에서 하는 초과내정은 +${F.merit}` : ''),
    row('징병 (수비대 징병 포함)', '+' + M.draft),
    reliefOn() ? row('구휼', '+1', `쓴 군량 ${fmt(Math.round(1000 / RULES.relief.meritPer1000))}당 (1,000당 +${RULES.relief.meritPer1000})`) : '', // 2026-12-18 표 검수: 빠져 있었음
    row('군량 수송 · 보급', '+' + M.transport, GENERAL_TRAITS.logistic.off ? '' : '보급관 특성은 +' + (M.transport + GENERAL_TRAITS.logistic.transportMerit)),
    row('군량 구매', '+1', `낸 금 ${fmt(RULES.meritBuyGold)}당 (최소 1)`),
    row('병기 제작', '+' + M.siege),
    seasonNow() >= 9 ? row('승급 (정예 병종)', '+' + RULES.tier2.upMerit) : '', // 2026-11-25 표 검수
    row('이동', '+' + M.move),
    cmdOn('gift') ? row('증여', '+' + RULES.gift.merit, '주는 장수만') : '', // 2026-12-07
    row('증축', Object.keys(ex).filter(k => k < 3 || capitalOn()).map(k => '+' + ex[k]).join(' / '), Object.keys(ex).filter(k => k < 3 || capitalOn()).map(k => gName[k]).join(' / ')),
    sec('🕵️ 계략 · 탐색'),
    row('계략 시도 (첩보 · 파괴 · 유언)', '+' + M.plot), // 요술은 히든이라 일부러 안 적음 (2026-12-18 기획자)
    row('계략 성공', '+' + M.plotOk, `시도와 합쳐 +${M.plot + M.plotOk}`),
    seasonNow() >= RULES.s9cmd.fromSeason ? row('첩자 색출', '+' + RULES.s9cmd.counterSpyMerit, '최대치 치안 내정에서') : row('탐색', '+' + M.explore),
    seasonNow() >= RULES.rise.fromSeason ? row('거병', '+' + RULES.rise.merit + ' / +' + RULES.rise.meritEmpty, '재야가 새 세력을 세우면 (도적군 성 / 공백지)') : '',
  ];
  gain.push(row('무술대회 · 설전대회', '대회마다', '우승 · 준우승 상금 (재야도 받아요)')); // 2026-12-18 표 검수
  if (roninOn()) { const h = RONIN_EXPLORE.find(e => e.key === 'help'); if (RULES.ronin.questFame) { const fs = Object.values(RULES.quest.kinds).map(Q => Q.fame).filter(n => n > 0); gain.push(row(RULES.quest.gen.public ? '의뢰' : '재야 의뢰', `+${Math.min(...fs)}~${Math.max(...fs)}`, `포기하면 -${RULES.quest.dropFame}`)); } if (h) gain.push(row("재야 탐색: 주민 돕기", `+${h.min}~${h.max}`)); if (cmdOn('chore')) gain.push(row('재야 소일', `+${RULES.chore.fame}`)); /* 2026-12-19 소일 */ /* 비고 없앰 (2026-12-18 기획자) */ } // 의뢰 명성 (2026-11-25, 시즌 9부터)
  const lose = [
    row('스스로 하야', `-${Math.round(RULES.resignMeritCut * 100)}%`, '대도독에게 해고되면 없음'),
  ];
  if (roninOn() && RULES.ronin.questFame) for (const Q of Object.values(RULES.quest.kinds)) if (Q.fame < 0) lose.push(row(`${RULES.quest.gen.public ? '의뢰' : '재야 의뢰'}: ${Q.name}`, `${Q.fame}`, (n => (RULES.quest.gen.public && n && n.fame != null && n.fame !== Q.fame ? `성공하면 (세력 장수는 ${n.fame})` : '성공하면'))(Object.entries(RULES.quest.gen.kinds).filter(([k]) => RULES.quest.kinds[k] === Q).map(e => e[1])[0]))); // 호족 비호 (2026-12-19)
  if (emptyMode()) lose.push(row('거병 무효', '거병 명성 반납', freeForever() ? '혼자인 세력을 해체하면' : '혼자인 세력을 해체하거나 자유 거병 기간 끝에 흩어지면')); // 2026-12-18 표 검수
  if (RULES.fallenMeritLoss > 0) lose.push(row('세력 멸망', `-${Math.round(RULES.fallenMeritLoss * 100)}%`));
  if (seasonNow() >= B.fromSeason) lose.push(row('도적에게 성을 잃음', `-${B.merit}`, `그 세력 장수 모두 · 대도독 -${B.meritCmd}`));
  if (!RULES.raid.off && seasonNow() >= RULES.raid.fromSeason) lose.push(row('약탈 (재야)', `-${RULES.raid.merit}`, '시도할 때마다')); // 2026-11-25
  if (commanderOn()) lose.push(row('동맹 파기', `-${C.allyBreakMerit}`, `파기한 세력 장수 모두 · 대도독 -${C.allyBreakMeritCmd}`));
  openModal(`<h2>📋 명성표</h2>
    <p class="dim">한 턴에 얻는 명성은 최대 ${RULES.meritTurnMax}이에요. (정복 보상·증축·대회 상금은 예외)</p>
    <div class="oddsScroll"><table class="oddsTable meritTable">
      <tr><th>얻는 경우</th><th class="num">명성</th><th>참고</th></tr>${gain.join('')}
      <tr><td colspan="3" class="mtSec mtLose">잃는 경우</td></tr>${lose.join('')}
    </table></div>
    <div class="modalBtns">${back ? `<button id="meritBack" class="main">◀ ${backName}로</button>` : '<button data-close class="main">닫기</button>'}</div>`, box => {
    if (back) box.querySelector('#meritBack').onclick = back;
  });
  $('#modalBox').classList.add('wideBox');
}
// 경험치표 (2026-12-10 기획자): 행동마다 얻는 경험치 + 능력치를 1 올리는 데 필요한 경험치. 숫자는 rules.js에서 읽는다
function expTableDialog(back = null, backName = '도움말') {
  const R = RULES, X = R.statExp, row = (what, n, note = '') => `<tr><th>${what}</th><td class="num">${n}</td><td class="dim">${note}</td></tr>`;
  const sec = t => `<tr><td colspan="3" class="mtSec">${t}</td></tr>`;
  const s9 = seasonNow() >= R.s9cmd.fromSeason, H = R.destroyMerit.heads, F = R.fullDev;
  const sage = EXPLORE.find(e => e.key === 'sage'), ex = R.expand.exp, gName = { 1: '소성 → 중성', 2: '중성 → 대도시', 3: '대도시 → 수도' };
  const exKeys = Object.keys(ex).filter(k => k < 3 || capitalOn());
  const gain = [
    sec('🏘 내정 · 군사'),
    row('내정', '+' + X.domestic, `농업·상업 → 지력 · 축성 → 무력 · 치안 → 통솔${F && seasonNow() >= F.fromSeason && F.exp !== X.domestic ? ` · 최대치에서 하면 +${F.exp}` : ''}`),
    row('징병 · 모병', '+' + X.draft, '통솔'),
    cmdOn('train') ? row('수련', `+${X.train.min}~${X.train.max}`, `고른 능력치 · 금 ${RULES.myGoldCost.train}${RULES.trainCool ? ` · ${RULES.trainCool}턴에 한 번` : ''}`) : '',
    seasonNow() >= 9 ? row('승급 (정예 병종)', '+' + R.tier2.upExp, '병종의 능력치') : '',
    row('증축', exKeys.map(k => '+' + ex[k]).join(' / '), `세 능력치 모두 · ${exKeys.map(k => gName[k]).join(' / ')}`),
    sec('⚔ 전투'),
    row(RULES.raid.off ? '싸움 (출진 · 수비)' : '싸움 (출진 · 수비 · 약탈)', '+' + X.battle, '병종의 능력치'),
    row('적 장수 부대를 물리침', '+' + X.win, '하나마다 · 병종의 능력치'),
    row('성 점령 · 거병', '+' + X.capture, '통솔 · 함께 공격한 우리 장수도'),
    row('단기접전 승리', '+' + R.duel.exp, '무력'),
    row('돌격', '+' + R.charge.statExp, '무력'),
    row('책략', '+' + R.scheme.statExp, '지력'),
    seasonNow() >= R.destroyS9.fromSeason
      ? row('정복 (적 세력 멸망)', `+${H.base.exp}~${H.base.exp + H.per.exp * (R.destroyS9.maxN - 1)}`, '세 능력치 모두 · 세력 장수 모두')
      : row('정복 (적 세력 멸망)', `+${H.base.exp}~${H.base.exp + H.per.exp * H.max}`, '세 능력치 모두 · 세력 장수 모두'),
    sec('🕵️ 계략 · 탐색'),
    row('계략 성공 (파괴 · 유언)', '+' + PLOT.exp, '지력 · 대성공 +' + PLOT.critExp),
    cmdOn('spy') ? row('첩보 성공', '+' + PLOT.spyExp, '지력') : '',
    row('계략 실패', '+' + PLOT.failExp, '지력'),
    sage ? row(s9 ? '탐색 이벤트: 현인의 가르침' : '탐색: 현인의 가르침', `+${sage.min}~${sage.max}`, '무작위 능력치 하나') : '',
  ];
  const need = [];
  for (let v = 30; v < R.statMax; v += 10) need.push(`<tr><th>${v}</th><td class="num">${fmt(expNeed(v))}</td><th>${v + 5}</th><td class="num">${v + 5 < R.statMax ? fmt(expNeed(v + 5)) : '-'}</td></tr>`);
  openModal(`<h2>📋 경험치표</h2>
    <p class="dim">세력·개인 특성, 성장 보너스가 있으면 더 받아요.</p>
    <div class="oddsScroll"><table class="oddsTable meritTable">
      <tr><th>얻는 경우</th><th class="num">경험치</th><th>참고</th></tr>${gain.join('')}
    </table>
    <h3>능력치 1 올리는 데 필요한 경험치</h3>
    <p class="dim">${R.expNeedBase} + 지금 능력치 × ${R.expNeedPer} · 최대 ${R.statMax}</p>
    <table class="oddsTable meritTable"><tr><th>능력치</th><th class="num">필요</th><th>능력치</th><th class="num">필요</th></tr>${need.join('')}</table></div>
    <div class="modalBtns">${back ? `<button id="expBack" class="main">◀ ${backName}로</button>` : '<button data-close class="main">닫기</button>'}</div>`, box => {
    if (back) box.querySelector('#expBack').onclick = back;
  });
  $('#modalBox').classList.add('wideBox');
}
function traitOddsDialog(back = null, backName = '주머니') {
  const weight = k => TRAIT_TIER_WEIGHT[GENERAL_TRAITS[k].tier] || 1;
  const ids = traitIds(), total = ids.reduce((s, k) => s + weight(k), 0);
  const order = { SSR: 0, SR: 1, R: 2, N: 3 };
  const rows = ids.sort((a, b) => order[GENERAL_TRAITS[a].tier] - order[GENERAL_TRAITS[b].tier]).map(k => {
    const t = GENERAL_TRAITS[k];
    return `<tr><td class="oddsTier t${order[t.tier]}">${t.tier}</td><th>${esc(t.name)}</th><td class="dim">${esc(t.oddsDesc || t.desc)}</td><td class="num">${(weight(k) / total * 100).toFixed(1)}%</td></tr>`;
  }).join('');
  openModal(`<h2>📋 특성 확률표</h2>
    <p class="dim">종이 한 장에 그 특성이 나올 확률이에요. 한 번에 서로 다른 3장이 나와요.${back ? (seasonNow() >= 7 ? '<br>탐색으로 발견한 특성 주머니는 R 이상이 최소 1장 나와요. (다시 뽑기 포함)' : '<br>탐색으로 발견한 특성 주머니는 R 이상이 적어도 1장은 나와요.') : ''}</p>
    <div class="oddsScroll"><table class="oddsTable"><tr><th>등급</th><th>이름</th><th>성능</th><th class="num">확률</th></tr>${rows}</table>
    <p class="dim center trNote">높은 등급이라도 무조건 좋은 성능을 보장하지 않아요!<br>대신 더 '재밌는' 플레이를 할 수 있어요.</p></div>
    <div class="modalBtns">${back ? `<button id="oddsBack" class="main">◀ ${backName}로</button>` : '<button data-close class="main">닫기</button>'}</div>`, box => {
    if (back) box.querySelector('#oddsBack').onclick = back;
  });
  $('#modalBox').classList.add('wideBox');
}
$('#trOdds').onclick = () => traitOddsDialog();

let trChoice = null; // 고른 종이 (특성 id)
function showTrait() {
  showScreen('trait');
  trChoice = null;
  renderTrait(false);
}
// 주머니·종이·단추를 지금 상태대로 그린다. animate = 방금 열었거나 다시 뽑았으면 종이가 올라오며 펼쳐진다
function renderTrait(animate) {
  const g = me(), offer = g.traitOffer || [];
  const open = offer.length > 0;
  $('#trPouch').innerHTML = pixelSvg(open ? POUCH_OPEN : POUCH_CLOSED);
  $('#trPouch').classList.toggle('open', open);
  $('#trPouch').disabled = open;
  $('#trHint').textContent = open ? '종이 한 장을 골라 주세요. 고른 특성은 이 장수에게 부여돼요.' : '비단 주머니를 눌러 열어 보세요.';
  $('#trSlips').innerHTML = offer.map((id, i) => slipHtml(id, i, animate, trChoice === id)).join('');
  $('#trSlips').querySelectorAll('.trSlip').forEach(b => { b.onclick = () => { trChoice = b.dataset.id; renderTrait(false); }; });
  $('#trReroll').hidden = !open;
  $('#trReroll').disabled = !(IS_ADMIN || g.traitRerolls > 0); // 관리자는 무제한 (2026-10-30)
  $('#trReroll').textContent = IS_ADMIN ? '🔄 다시 뽑기 (관리자: 무제한)' : g.traitRerolls > 0 ? `🔄 다시 뽑기 (${g.traitRerolls}번 남음)` : '다시 뽑기를 썼어요';
  $('#trPick').hidden = !open;
  $('#trPick').disabled = !trChoice;
}
$('#trPouch').onclick = async () => {
  $('#trPouch').classList.add('shake'); // 흔들리다가 열린다
  const ok = await call('traitOpen');
  setTimeout(() => { $('#trPouch').classList.remove('shake'); if (ok) renderTrait(true); }, 450);
};
$('#trReroll').onclick = async () => {
  if (!IS_ADMIN && !confirm('종이 3장을 다시 뽑을까요? 다시 뽑기는 한 번뿐이에요.')) return; // 관리자는 묻지 않고 바로
  trChoice = null;
  if (await call('traitReroll')) renderTrait(true);
};
$('#trPick').onclick = async () => {
  const t = GENERAL_TRAITS[trChoice];
  if (!t || !confirm(`「${t.name}」 특성으로 정할까요?\n(${t.desc})`)) return;
  if (await call('traitPick', { id: trChoice })) showJoin();
};

// ===== 4. 세력 선택 화면 =====
let joinPick = null;  // 고른 세력
let joinCity = null;  // 시작할 성 (고른 세력의 성 가운데 하나)

function showJoin() {
  showScreen('join');
  joinPick = null;
  joinCity = null;
  renderJoin();
  fallenDialog();
}
// 내 세력이 멸망해서 세력 선택으로 왔으면 알려 준다 (2026-10-30). 서버가 g.fallen에 적어 두고, 새 세력에 들어가면 지운다. 한 번 열면 이번 접속에서는 다시 안 띄운다
let fallenShown = false;
function fallenDialog() {
  const f = S && me() && me().fallen;
  if (!f || fallenShown) return;
  fallenShown = true;
  // 2026-11-20 기획자: 재야는 g.fallen이 임관할 때까지 남아서 들어올 때마다 떴다 → 이 브라우저에서 한 번 본 멸망은 다시 안 띄운다
  const key = `${MY_ID}|${S.season || 1}|${f.turn}|${f.faction}`;
  try { if (localStorage.getItem('fallenSeen') === key) return; localStorage.setItem('fallenSeen', key); } catch (e) { /* 저장 못 하는 브라우저는 이번 접속에만 한 번 */ }
  openModal(`<h2>⚔ ${esc(f.faction)} 세력 멸망</h2>
    <p>${dateText(f.turn)}, 마지막 성 <b>${esc(f.city)}</b>${f.by ? `${josa(f.city, '이가').slice(-1)} <b>${esc(f.by)}</b> 세력에게 함락되어` : `${josa(f.city, '을를').slice(-1)} 잃어`}${esc(f.faction)} 세력이 멸망했어요.${f.meritLost ? ` 명성이 ${fmt(f.meritLost)} 줄었어요.` : ''}${f.troopsLost ? ` 거느리던 병사 ${fmt(f.troopsLost)}명은 해산했어요.` : ''}</p>
    ${isRonin(me()) ? `<p>${esc(cityById(me().city).name)}에 재야로 남았어요. 들어갈 세력의 성으로 가서 [임관]하세요.</p>
    <div class="modalBtns"><button data-close class="main">확인</button></div>` : `<p>새 세력을 골라 다시 천하를 노려 보세요.</p>
    <div class="modalBtns"><button data-close class="main">세력 고르기</button></div>`}`); // 시즌 8부터 재야 (2026-11-16)
}

function renderJoin() {
  $('#jScenario').textContent = `📜 시즌 ${S.season || 1} · ${S.scenario || MAP.scenario || RULES.scenario}`; // 시나리오 이름 (2026-11-08, 연도는 뺌)
  drawMap($('#joinMap'), {
    focusFaction: joinPick,
    homeId: joinCity,
    // 지도에서 성을 누르면 그 성의 세력과 그 성을 함께 고른다
    // 이미 고른 성을 다시 누르면 선택을 해제한다
    onClick: c => {
      if (joinCity === c.id) { joinPick = null; joinCity = null; renderJoin(); return; }
      if (playable().some(f => f.id === c.faction)) { joinPick = c.faction; joinCity = c.id; renderJoin(); }
      else if (emptyMode() && !c.faction) { joinPick = null; joinCity = c.id; renderJoin(); } // 빈 땅 시작: 공백지를 고르면 재야로 시작 (2026-12-15)
    },
  });
  $('#jList').innerHTML = playable().map(f =>
    `<button class="pick${f.id === joinPick ? ' on' : ''}" data-f="${esc(f.id)}">
      <span class="swatch" style="background:${f.color}"></span>${esc(f.name)}
      <span class="dim">${citiesOfFaction(f.id).length}성${rejoinLeft(me(), f.id) ? ` · ${rejoinLeft(me(), f.id)}턴 뒤` : ''}${(S.joinFull || []).includes(f.id) ? ' · 임관 불가' : ''}</span></button>`).join('');
  $('#jList').querySelectorAll('button').forEach(b => {
    b.onclick = () => { joinPick = b.dataset.f; joinCity = startCity(joinPick).id; renderJoin(); };
  });
  renderJoinInfo();
}

// 세력 정보의 동맹 줄 (2026-11-14): 그 세력이 지금 맺은 동맹 · 남은 턴 (파기 선언이면 💔)
const factionAllyText = fid => {
  const al = (S.alliances || []).filter(x => (x.a === fid || x.b === fid) && S.turn < x.end);
  return al.length ? al.map(x => `<b>${esc(fName(x.a === fid ? x.b : x.a))}</b> <span class="dim">(${x.breaker ? `💔 ${allyLeft(x)}턴 뒤 풀림` : `${allyLeft(x)}턴 남음`})</span>`).join('<br>') : '<span class="dim">없음</span>';
};

function renderJoinInfo() {
  const box = $('#jInfo');
  if (emptyMode() && !joinPick && joinCity) { // 빈 땅 시작 (2026-12-15 기획자): 공백지에서 재야로
    const c = cityById(joinCity);
    box.innerHTML = `<h2>${esc(c.name)} <span class="grade">${gradeStarText(c.grade)}</span></h2>
      <p>공백지예요. 이곳에서 재야로 시작해요.</p>
      ${freeRise() ? `<p class="dim small">${freeForever() ? '' : `${dateText(RULES.empty.freeTurns)} 전까지는 `}공백지에서 금 ${fmt(RULES.empty.freeGold)}으로 바로 거병할 수 있어요.</p>` : ''}
      <button id="jRonin" class="btn big">${esc(c.name)}에서 재야로 시작하기</button>`;
    $('#jRonin').onclick = async () => { if (await call('startRonin', { city: joinCity })) enterGame(); };
    return;
  }
  if (!joinPick) { box.innerHTML = `<h2>세력 정보</h2><p class="dim">${emptyMode() ? '공백지를 고르면 재야로, 세력의 성을 고르면 그 세력으로 시작해요.' : '세력을 고르면 정보가 나와요.'}</p>`; return; }
  const f = factionById(joinPick);
  const cities = citiesOfFaction(f.id);
  box.innerHTML = `
    <h2>${esc(f.name)}</h2>
    ${f.intro ? `<p class="fIntro">${esc(f.intro)}</p>` : ''}
    <table class="stats">
      <tr><th>장수</th><td>${memberCount(f.id)}명 <span class="dim">(소속한 유저 수)</span></td></tr>
      <tr><th>성</th><td>${cities.length}개</td></tr>
      ${traitOf(f.id).name ? `<tr><th>특성</th><td><b class="hi">${traitOf(f.id).name}</b><br>${traitOf(f.id).desc}</td></tr>` : ''}
      ${seasonNow() >= RULES.commander.fromSeason ? `<tr><th>동맹</th><td>${factionAllyText(f.id)}</td></tr>` : ''}
    </table>
    <p class="sub">시작할 성 <span class="dim">(지도에서 눌러도 돼요)</span></p>
    <div class="picks" id="jCities">${cities.map(c =>
      `<button class="pick${c.id === joinCity ? ' on' : ''}" data-c="${esc(c.id)}">${esc(c.name)} <span class="grade">${gradeStarText(c.grade)}</span></button>`).join('')}</div>
    ${(S.joinFull || []).includes(f.id)
      ? `<p class="bad">장수가 많은 세력이라 ${joinCapUntil(joinCapStep(S.turn || 0))}는 임관할 수 없어요. (세력에 든 장수의 ${Math.round(((joinCapStep(S.turn || 0) || {}).rate || 0) * 100)}% 이상)</p>
    <button id="jOk" class="btn big" disabled>${esc(f.name)} 세력에 소속하기</button>`
      : rejoinLeft(me(), f.id)
      ? `<p class="bad">${me().leftFaction.all ? '얼마 전에 하야해서' : '얼마 전에 하야한 세력이라'} ${rejoinLeft(me(), f.id)}턴 뒤(${dateText(me().leftFaction.until)})부터 ${me().leftFaction.all ? '임관할' : '다시 들어갈'} 수 있어요.</p>
    <button id="jOk" class="btn big" disabled>${esc(f.name)} 세력에 소속하기</button>`
      : `<button id="jOk" class="btn big">${esc(f.name)} 세력에 소속하기</button>`}`;
  $('#jOk').onclick = pickFaction;
  box.querySelectorAll('#jCities button').forEach(b => { b.onclick = () => { joinCity = b.dataset.c; renderJoin(); }; });
}

async function pickFaction() {
  if (await call('join', { faction: joinPick, city: joinCity })) enterGame();
}

// ===== 5. 메인 화면 =====
// 휴대폰: 게임 화면을 탭(지도·장수·명령·예약·채팅) 하나씩 보여 준다. 넓은 화면에서는 탭이 숨겨져 네 칸이 다 보인다 (2026-10-27)
function setTab(t) {
  $('#game').dataset.tab = t;
  document.querySelectorAll('#mTabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
  $('#game').scrollTop = 0;
  if (t === 'chat') { const ul = $('#chat .chatList'); if (ul) ul.scrollTop = ul.scrollHeight; } // 숨어 있다 나오면 맨 아래(새 글)로
  if (t === 'chat') document.querySelector('#mTabs [data-tab=chat]').classList.remove('dot'); // 받은 서신 빨간 점을 지운다
  if (t === 'chat' && S && me() && me().faction) markChatSeen(chatOf(me().faction), me()); // 못 본 멘션도 본 것으로 (2026-11-18)
}
document.querySelectorAll('#mTabs button').forEach(b => { b.onclick = () => setTab(b.dataset.tab); });
// 휴대폰: 옆으로 밀어 탭 넘기기 (2026-11-07). 왼쪽 = 다음 탭, 오른쪽 = 이전 탭.
// 옆으로 60px 넘게, 위아래보다 옆으로 더 움직였을 때만. 입력칸·창(dialog)·옆으로 스크롤되는 곳에서 시작하면 넘기지 않는다
{
  let sx = null, sy = 0;
  const sideScroll = el => {
    for (; el && el !== document.body; el = el.parentElement) {
      const ox = getComputedStyle(el).overflowX;
      if ((ox === 'auto' || ox === 'scroll') && el.scrollWidth > el.clientWidth + 1) return true;
    }
    return false;
  };
  $('#game').addEventListener('touchstart', e => {
    sx = null;
    if (e.touches.length !== 1 || $('#mTabs').hidden || getComputedStyle($('#mTabs')).display === 'none') return;
    const t = e.target;
    if (t.closest('input, textarea, select, dialog, [contenteditable]') || sideScroll(t)) return;
    sx = e.touches[0].clientX; sy = e.touches[0].clientY;
  }, { passive: true });
  $('#game').addEventListener('touchend', e => {
    if (sx === null) return;
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    sx = null;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    if (window.getSelection && String(window.getSelection())) return; // 글자를 고르던 중
    const tabs = [...document.querySelectorAll('#mTabs button')].map(b => b.dataset.tab);
    const i = tabs.indexOf($('#game').dataset.tab), j = i + (dx < 0 ? 1 : -1);
    if (i >= 0 && j >= 0 && j < tabs.length) setTab(tabs[j]);
  }, { passive: true });
}
// 새로고침 단추: 페이지를 다시 열지 않고 서버에서 최신 상태만 받아 온다 (2026-10-31)
$('#refreshBtn').onclick = async () => {
  const b = $('#refreshBtn');
  b.disabled = true;
  try { await refresh(); } finally { b.disabled = false; }
};

function enterGame() {
  showScreen('game');
  setTab('map'); // 휴대폰: 게임 화면에 들어올 때는 언제나 지도 탭부터 (2026-10-30, 그 전엔 같은 페이지에서 마지막 탭을 기억)
  selected = null;
  slot = 0;
  render();
  renderLegend();
  renderAll();
  showWarns();
}

// 알림 팝업 (2026-11-11): 관리자가 올린 알림을 게임 화면에서 창으로. [닫기]는 이번 접속만, [다시 보지 않기]는 이 브라우저에서 이 알림을 다시 띄우지 않는다
let popupShown = 0; // 이번 접속에서 이미 띄운 알림 id
function showPopup() {
  const p = S && S.popup;
  if (!p || popupShown === p.id || $('#game').hidden || !$('#modal').hidden || !$('#adminPage').hidden) return;
  let hidden = 0;
  try { hidden = +localStorage.getItem('popupHide') || 0; } catch (e) { /* 저장 못 하는 브라우저 */ }
  if (hidden === p.id) return;
  popupShown = p.id;
  openModal(`<h2>알림</h2>
    <div class="notePaper popPaper">${esc(p.text).replace(/\n/g, '<br>')}</div>
    <div class="modalBtns popBtns"><button id="popHide" class="hideBtn">다시 보지 않기</button><button data-close class="main">닫기</button></div>`, () => {
    $('#popHide').onclick = () => { try { localStorage.setItem('popupHide', p.id); } catch (e) { /* 저장 못 해도 닫기는 된다 */ } closeModal(); };
  });
}

// 첫 화면 알림 (2026-11-16 기획자): 첫 화면에 들어오면 창으로. [다시 보지 않기]는 이 브라우저에서 이 알림을 다시 띄우지 않고, [확인]은 이번만 닫는다
let titlePopupShown = 0, lastTitlePopup = null;
// force: 첫 화면 [📢 공지] 단추로 다시 열 때 ('다시 보지 않기'를 눌렀어도 연다, 2026-11-16)
function showTitlePopup(p, force = false) {
  if (!p || !$('#modal').hidden) return;
  if (!force) {
    if (titlePopupShown === p.id || $('#title').hidden) return;
    let hidden = 0;
    try { hidden = +localStorage.getItem('titlePopupHide') || 0; } catch (e) { /* 저장 못 하는 브라우저 */ }
    if (hidden === p.id) return;
  }
  titlePopupShown = p.id;
  openModal(`<h2>알림</h2>
    <div class="notePaper popPaper">${esc(p.text).replace(/\n/g, '<br>')}</div>
    <div class="modalBtns popBtns"><button id="tPopHide" class="hideBtn">다시 보지 않기</button><button data-close class="main">확인</button></div>`, () => {
    $('#tPopHide').onclick = () => { try { localStorage.setItem('titlePopupHide', p.id); } catch (e) { /* 저장 못 해도 닫기는 된다 */ } closeModal(); };
  });
}

// 안 읽은 관리자 경고 (2026-11-02): 게임 화면에 있을 때 알림 창으로 하나씩 띄운다. [확인했어요]를 누르면 서버에서 읽음으로 지운다
let warnOpen = false;
function showWarns() {
  const w = S && (S.myWarns || [])[0];
  if (!w || warnOpen || $('#game').hidden || !$('#modal').hidden) return;
  warnOpen = true;
  openModal(`<h2>⚠ 관리자 경고</h2>
    <p class="dim small">${fmtTime(w.t)}${me() ? ` · 받은 장수: ${esc(me().name)}` : ''}</p>
    <p class="warnText">${esc(w.text)}</p>
    <p class="dim small">이 경고는 장수 기록에도 남아 있어요. 문의는 metal926@naver.com</p>
    <div class="modalBtns"><button id="warnOk" class="main">확인했어요</button></div>`, () => {
    $('#warnOk').onclick = async () => {
      closeModal();
      S.myWarns = S.myWarns.filter(x => x.t > w.t); // 서버 답을 기다리지 않고 다음 경고로
      await call('warnSeen', { t: w.t });
      warnOpen = false;
      showWarns();
    };
  });
}

function renderAll() {
  // 성을 모두 잃어 세력이 없어졌으면 세력 선택부터 다시 (시즌 8부터 재야는 게임 화면 그대로, 2026-11-16)
  if (!me().faction && !isRonin(me())) { showJoin(); return; }
  if (isRonin(me()) && $('#modal').hidden) fallenDialog(); // 멸망해서 재야가 됐으면 한 번 알린다 (2026-11-16)
  questPopCheck(); // 의뢰 미니게임 결과 팝업 (2026-12-17)
  renderGeneral();
  renderMembers();
  renderCommander();
  renderCommands();
  renderInfo();
  renderLog();
  renderChat();
  renderTestCol();
  if (S.unified && !celebrated) { celebrated = true; if (!unifyHidden()) unifyDialog(); }
  // 탐색에서 특성 주머니를 주웠으면 한 번 저절로 연다 (다른 창이 떠 있으면 다음에)
  if (me().traitFound && pouchShown !== me().traitFound.join() && $('#modal').hidden) pouchDialog();
  const tf = me().treasureFound; // 또 찾은 보물 (2026-11-10): 한 번 저절로 연다
  if (tf && treasureShown !== tf.name + tf.until && $('#modal').hidden) treasureFoundDialog();
  else if ($('#modal').hidden) treasureGotCheck();
}

// 우리 세력 장수: 누가 어디에 얼마나 있는지 (명성 순). 남의 예약·금은 서버가 보내 주지 않는다
// 대도독 칸 (2026-11-13, 시즌 7부터): 지금 대도독 · 넘겨받기 수락 · 도독직 수락 · 해고 · 위임 · 반납
let cmdPerkOpen = false; // 대도독 혜택 줄 펼침 (2026-11-25)
function renderCommander() {
  const box = $('#cmdr'), p = me();
  if (!box) return;
  if (!commanderOn() || !p || !p.faction) { box.hidden = true; return; }
  box.hidden = false;
  const R = RULES.commander, c = commanderOf(p.faction), h = (S.cmdHand || {})[p.faction], t = now();
  const hand = h && h.until > t ? h : null, left = hand ? Math.max(1, Math.ceil((hand.until - t) / MIN)) : 0;
  const name = g => `<button class="link" data-gid="${esc(g.id)}">${esc(g.name)}</button>`;
  let body = emptyMode() ? (() => { // 군주 칸 다듬기 (2026-12-18 기획자: 나열이 멋없음) → 군주·보좌관 명단 + 단추 묶음
    const am = (S.aides || {})[p.faction] || {}, who = id => id && S.generals[id] ? name(S.generals[id]) : '<span class="dim">공석</span>';
    const rows = (aideOn() ? Object.entries(AIDES).filter(([k]) => am[k] && S.generals[am[k]]).map(([k, A]) => `<div class="csRow"><span class="csRole">${A.icon} ${A.name}</span><span class="csName">${who(am[k])}</span></div>`).join('') : '') /* 공석이면 줄 자체를 안 보임 (2026-12-18 기획자) */;
    return rows ? `<div class="cmdrStaff">${rows}</div>` : ''; // 군주 이름 줄은 없앰 (2026-12-18 기획자)
  })() : `<p>${cmdTitle()}: ${c ? `🚩 ${name(c)}` : '<span class="dim">없음</span>'}</p>`;
  if (aideOn() && !emptyMode()) { const am = (S.aides || {})[p.faction] || {}; body += `<p class="small">${Object.entries(AIDES).map(([k, A]) => `${A.icon} ${A.name}: ${am[k] && S.generals[am[k]] ? name(S.generals[am[k]]) : '<span class="dim">없음</span>'}`).join('<br>')}</p>`; } // 보좌관 (2026-12-18)
  if (hand && hand.to === p.id) body += `<p>${esc(S.generals[hand.from] ? josa(S.generals[hand.from].name, '이가') : '')} 대도독을 ${handWord()}하려 해요. <span class="dim">(${left}분 남음)</span></p>
    <p class="cmds two"><button data-cmdr="cmdAccept" class="main">수락</button><button data-cmdr="cmdDecline">사양</button></p>`;
  else if (c === p && emptyMode()) {
    const grp = (t, cls, btns) => `<p class="cmdrGrp">${t}</p><p class="cmds ${cls}">${btns}</p>`;
    body += grp('군령', (edictOn() ? 'two' : 'three') + ' cg-mil', '<button data-cmdr="notice">📌 공지</button><button data-cmdr="policy">🧭 방침</button><button data-cmdr="ally">🤝 동맹</button>' + edictBtn('rally'))
      + grp('내정', (edictOn() ? 'three' : 'two') + ' cg-dom', '<button data-cmdr="supply" title="어디에 있든 우리 성끼리 군량을 옮겨요. 예약표의 고른 칸에 들어가요">🚚 보급</button>' + (reliefOn() ? '<button data-cmdr="relief" title="치안 ' + RULES.relief.peaceMax + ' 이하인 우리 성의 군량을 풀어 치안을 올려요. 예약표의 고른 칸에 들어가요">🍚 구휼</button>' : '') + edictBtn('develop'))
      + grp('인사', 'two cg-etc', (officeOn() ? '<button data-cmdr="office">🎖 관직</button><button data-cmdr="aide">👥 보좌</button>' : '') + '<button data-cmdr="fire">🚪 해고</button>' + (hand ? '<button data-cmdr="cmdHandCancel">📜 양도 취소</button>' : `<button data-cmdr="cmdHandPick">📜 ${handWord()}</button>`));
    if (hand) body += `<p class="dim small">${esc(S.generals[hand.to] ? S.generals[hand.to].name : '')}에게 ${handWord()}하는 중 (${left}분 남음)</p>`;
    if (IS_ADMIN && riseRec(p.faction)) body += '<p class="cmds one"><button data-cmdr="adminDissolve">🧪 세력 해체 (관리자 임시)</button></p>'; // 테스트용 (2026-12-16 기획자)
  } else if (c === p) {
    // 단추 배열 (2026-11-18 기획자): 공지 방침 / 동맹 보급 / 해고 위임 반납
    body += '<p class="cmds"><button data-cmdr="notice">📌 공지</button><button data-cmdr="policy">🧭 방침</button><button data-cmdr="ally">🤝 동맹</button>' +
      (seasonNow() >= R.supplyFromSeason ? '<button data-cmdr="supply" title="어디에 있든 우리 성끼리 군량을 옮겨요. 예약표의 고른 칸에 들어가요">🚚 보급</button>' : '') + (reliefOn() ? '<button data-cmdr="relief" title="치안 ' + RULES.relief.peaceMax + ' 이하인 우리 성의 군량을 풀어 치안을 올려요. 예약표의 고른 칸에 들어가요">🍚 구휼</button>' : '') + '</p>'; // 구휼 (2026-12-18, 시즌 10부터) // 보급 (2026-11-16, 시즌 8부터)
    body += hand ? `<p class="dim">${esc(S.generals[hand.to] ? S.generals[hand.to].name : '')}에게 ${handWord()}하는 중 (${left}분 남음)</p><p class="cmds three"><button data-cmdr="fire">🚪 해고</button><button data-cmdr="cmdHandCancel">📜 취소</button><button data-cmdr="cmdResign">🏳 반납</button></p>`
      : `<p class="cmds three"><button data-cmdr="fire">🚪 해고</button><button data-cmdr="cmdHandPick">📜 ${handWord()}</button><button data-cmdr="cmdResign">🏳 반납</button></p>`;
    if (emptyMode()) body = body.replace(/<button data-cmdr="cmdResign">🏳 반납<\/button>/, '').replace('<button data-cmdr="fire">', (officeOn() ? '<button data-cmdr="office">🎖 관직</button><button data-cmdr="aide">👥 보좌</button>' : '') + '<button data-cmdr="fire">') /* 2026-12-16 기획자: 관직 / 해고 / 양도 */.replace('cmds three', 'cmds two'); // 보좌관 단추가 생겨 관직·보좌관 / 해고·양도 2줄 (2026-12-18) // 빈 땅 시작: 군주는 반납 없음 (2026-12-15), 그 자리에 관직 임명 (2026-12-16)
    if (IS_ADMIN && riseRec(p.faction)) body += '<p class="cmds one"><button data-cmdr="adminDissolve">🧪 세력 해체 (관리자 임시)</button></p>'; // 테스트용 (2026-12-16 기획자)
  } else if (aideOf(p)) { // 보좌관 (2026-12-18 기획자): 군사 = 방침·동맹, 내정 = 보급·구휼
    body += `<p class="cmdrGrp">${aideOf(p) === 'mil' ? '군령' : '내정'}</p>`;
    body += aideOf(p) === 'mil' ? `<p class="cmds ${edictOn() ? 'three' : 'two'} cg-mil"><button data-cmdr="policy">🧭 방침</button><button data-cmdr="ally">🤝 동맹</button>${edictBtn('rally')}</p>`
      : '<p class="cmds ' + (edictOn() ? 'three' : 'two') + ' cg-dom"><button data-cmdr="supply" title="어디에 있든 우리 성끼리 군량을 옮겨요. 예약표의 고른 칸에 들어가요">🚚 보급</button>' + (reliefOn() ? '<button data-cmdr="relief" title="치안 ' + RULES.relief.peaceMax + ' 이하인 우리 성의 군량을 풀어 치안을 올려요. 예약표의 고른 칸에 들어가요">🍚 구휼</button>' : '') + edictBtn('develop') + '</p>';
  } else if (!c && emptyMode()) {
    body += '<p class="dim small">군주가 없어요.</p>';
  } else if (!c) {
    // 조건을 모두 보여 준다 (2026-11-13 기획자): 맞으면 ✔, 아니면 ✘ + 지금 값
    const mates = membersOf(p.faction), rank = mates.filter(o => o.merit > p.merit).length + 1;
    const req = [...(riseRec(p.faction) ? [] : [[mates.length >= R.minMembers, `세력 장수 ${R.minMembers}명 이상 (지금 ${mates.length}명)`]]), // 거병한 세력은 장수 수 조건 없음 (2026-11-27)
      [(p.merit || 0) >= R.minMerit, `명성 ${fmt(R.minMerit)} 이상 (지금 ${fmt(p.merit || 0)})`],
      ...(!(S.cmdEver || {})[p.faction] ? [[rank === 1, `첫 대도독은 세력 명성 1위 (지금 ${rank}위)`]] : [])];
    body += `<p class="small">${req.map(([ok, t]) => `<span class="${ok ? '' : 'dim'}">${ok ? '✔' : '✘'} ${t}</span>`).join('<br>')}</p>`;
    if (!commanderBlock(p)) body += '<p class="cmds one"><button data-cmdr="cmdAccept" class="main">도독직 수락</button></p>';
  }
  body += edictBoxHtml(p);
  body += allyBoxHtml(p, c === p || aideOf(p) === 'mil');
  if (officeOn() && c !== p && Object.keys((S.offices || {})[p.faction] || {}).length) body += '<p style="text-align:right;margin:4px 0 0"><button class="mini" data-oflist>🎖 관직표</button></p>'; // 관직표 (2026-12-20 기획자: 장수 창이 아니라 군주 칸에, 관직이 1명 이상 있을 때만. 군주는 🎖 관직 임명 창을 씀)
  if (emptyMode() && c && c !== p && !aideOf(p) && !(hand && hand.to === p.id) && !body.trim()) { box.hidden = true; return; } // 2026-12-19 기획자: 일반 장수는 보좌관·동맹 등 보여 줄 게 있을 때만 군주 칸을 띄운다
  // 대도독 혜택 작은 툴팁 (2026-11-25 기획자): PC는 마우스를 올리면, 폰은 누르면 제목 아래 한 줄
  const perk = seasonNow() >= R.perkFromSeason ? `대도독 혜택: 병력 상한 +${fmt(R.perkTroops)} · 금 수입 +${Math.round(R.perkGold * 100)}%` : '';
  box.innerHTML = cmdWord(`<h2>🚩 대도독${perk ? ` <button class="perkTip" data-perktip title="${perk}" aria-label="대도독 혜택">?</button>` : ''}</h2>${perk && cmdPerkOpen ? `<p class="dim small">${perk}</p>` : ''}${body}`);
  box.onclick = async e => {
    if (e.target.closest('[data-perktip]')) { cmdPerkOpen = !cmdPerkOpen; renderCommander(); return; }
    const gb = e.target.closest('[data-gid]'); if (gb) { memberDialog(gb.dataset.gid); return; }
    const b = e.target.closest('[data-cmdr]'); if (!b || busy) return;
    const a = b.dataset.cmdr;
    if (a === 'cmdAccept' && !confirm(cmdWord(hand && hand.to === p.id ? '대도독을 넘겨받을까요?' : '대도독을 맡을까요?'))) return;
    if (a === 'cmdResign' && !confirm('대도독을 반납할까요?')) return;
    if (a === 'adminDissolve') { if (!confirm(`${fName(p.faction)} 세력을 해체할까요? 장수는 모두 재야, 성은 공백지가 돼요.`)) return; if (await call('adminDissolve')) { render(); renderAll(); } return; }
    if (a === 'cmdHandCancel') { await call('cmdHand', { to: '' }); renderAll(); return; }
    if (a === 'cmdHandPick') { commanderHandDialog(); return; }
    if (a === 'notice') { noticeDialog(); return; }
    if (a === 'office') { officeDialog(); return; }
    if (a === 'aide') { aideDialog(); return; }
    if (a === 'fire') { fireDialog(); return; }
    if (a === 'ally') { allyDialog(); return; }
    if (a === 'allyAccept' || a === 'allyReject') { const from = b.dataset.from; if (a === 'allyAccept' && !confirm(`${fName(from)} 세력과 동맹을 맺을까요?`)) return; await call(a, { from }); renderAll(); return; }
    if (a === 'policy') { policyDialog(); return; }
    if (a === 'supply') { supplyDialog(); return; }
    if (a === 'relief') { reliefDialog(); return; }
    if (a === 'rally' || a === 'develop') { edictDialog(a); return; }
    await call(a);
    renderAll(); // 누르자마자 칸·🚩가 바뀌게 (2026-11-13)
  };
}
// 보급 (2026-11-16 기획자, 시즌 8부터): 대도독만. 보내는 성 A와 받는 성 B(A에서 우리 땅 moveRange칸 안)를 골라 예약표의 고른 칸에 넣는다. 양은 수송과 같다
function supplyDialog() {
  if (seasonOver()) return;
  const p = me(), mine = citiesOfFaction(p.faction), noCap = !!gTrait(p).transportNoCap, max = noCap ? Math.max(...Object.values(RULES.foodMax)) : RULES.transportMax;
  if (mine.length < 2) { alert('우리 성이 두 개 이상 있어야 보급할 수 있어요.'); return; }
  const food = c => { const cs = S.cities[c.id] || {}; return `군량 ${fmt(cs.food || 0)} / ${fmt(foodMax(c.grade))}`; };
  const opt = c => `<option value="${esc(c.id)}">${esc(c.name)} · ${food(c)}</option>`;
  openModal(`<h2>🚚 보급</h2>
    <p class="dim small">${commanderOf(p.faction) === p ? '대도독' : aideOf(p) === 'dom' ? '내정 보좌관' : '보급관'}은 어디에 있든 우리 성끼리 군량을 옮길 수 있어요. 받는 성은 보내는 성에서 우리 땅으로 ${gTrait(p).transportRange ? `${gTrait(p).transportRange}칸 (보급관)` : `${RULES.moveRange}칸`} 안이어야 해요${capitalOn() && !gTrait(p).transportRange ? ` (수도가 끼면 ${RULES.capital.transportRange}칸)` : ''}. 예약표의 ${slot + 1}번째 칸에 들어가고 한 턴을 써요.</p>
    <div class="pickHead"><span class="dim small">지도에서 보내는 성 → 받는 성 순서로 골라요</span><button type="button" id="sMapBtn">지도</button></div>
    <p class="sub">보내는 성</p><p><select id="sFrom" style="width:100%"><option value="">(지도에서 누르거나 고르기)</option>${mine.map(opt).join('')}</select></p>
    <p class="sub">받는 성</p><p><select id="sTo" style="width:100%"></select></p>
    <p class="sub">양 <span class="dim">(${noCap ? '보급관: 제한 없음' : `1~${fmt(max)}`})</span></p>
    <p><input type="number" id="sAmount" min="1" max="${max}" step="1" value="1000" style="width:110px">
      ${[1000, 2000, 5000, max].map(n => `<button type="button" class="mini" data-samt="${n}">${fmt(n)}</button>`).join(' ')}</p>
    <p class="dim small">실행할 때 보내는 성에 있는 만큼만, 받는 성에 들어가는 만큼만 옮겨요.</p>
    <div class="modalBtns"><button data-close>닫기</button><button id="sOk" class="main">예약</button></div>`, box => {
    // 지도로 고르기 (2026-11-18 기획자): [지도] → 보내는 성을 누르면 그 성에서 보낼 수 있는 성만 밝게 다시 뜨고, 받는 성을 누른다. 받는 성 지도에서 보내는 성(흰 테두리)을 누르면 처음부터
    const targetsOf = a => { const ac = cityById(a); return a ? linkedOwnCities(a, p.faction, transportReachOf(p)).filter(c => c.id !== a && transportLinked(ac, c, p.faction, p)) : []; }; /* 수도가 끼면 3칸 */
    const fill = () => { const a = box.querySelector('#sFrom').value, list = targetsOf(a); box.querySelector('#sTo').innerHTML = !a ? '<option value="">(보내는 성을 먼저 고르세요)</option>' : list.length ? '<option value="">(지도에서 누르거나 고르기)</option>' + list.map(opt).join('') : `<option value="">(${RULES.moveRange}칸 안에 우리 성이 없어요)</option>`; }; // 받는 성은 미리 고르지 않는다 (지도로 고르게, 2026-11-18)
    box.querySelector('#sFrom').onchange = fill; fill();
    const pickFrom = () => pickMap('보급 · 보내는 성', mine.map(c => c.id), null, box.querySelector('#sFrom').value, id => { box.querySelector('#sFrom').value = id; fill(); pickTo(id); });
    const pickTo = a => pickMap('보급 · 받는 성', targetsOf(a).map(c => c.id), a, box.querySelector('#sTo').value, id => { box.querySelector('#sTo').value = id; }, { homeLabel: '보내는 성 (누르면 다시 고르기)', onHome: pickFrom });
    box.querySelector('#sMapBtn').onclick = pickFrom;
    box.querySelectorAll('[data-samt]').forEach(b => { b.onclick = () => { box.querySelector('#sAmount').value = b.dataset.samt; }; });
    box.querySelector('#sOk').onclick = () => {
      const from = box.querySelector('#sFrom').value, to = box.querySelector('#sTo').value, amount = Math.floor(+box.querySelector('#sAmount').value);
      if (!from) { alert('보내는 성을 골라 주세요.'); return; }
      if (!to) { alert('받는 성을 골라 주세요.'); return; }
      if (!(amount >= 1 && amount <= max)) { alert(`양은 1~${fmt(max)} 사이로 적어 주세요.`); return; }
      closeModal(); reserve({ cmd: 'supply', from, to, amount: String(amount) });
    };
  });
}
// 구휼 (2026-12-18 기획자, 시즌 10부터): 군주만. 치안 50 이하인 우리 성 하나를 골라 그 성 군량 1,000~5,000을 예약표의 고른 칸에 넣는다
function reliefDialog() {
  if (seasonOver()) return;
  const R = RULES.relief, p = me(), mine = citiesOfFaction(p.faction), ok = c => (S.cities[c.id] || {}).peace <= R.peaceMax, left = reliefLeft(p.faction);
  const info = c => { const cs = S.cities[c.id] || {}; return `치안 ${cs.peace} · 군량 ${fmt(cs.food || 0)}`; };
  const list = mine.filter(ok);
  openModal(`<h2>🍚 구휼</h2>
    <p class="dim small">치안 ${R.peaceMax} 이하인 우리 성의 군량을 풀어 치안을 올려요. 군량 ${R.foodPerPeace}당 치안 +1 (100까지 필요한 만큼만 써요). 명성은 쓴 군량 1,000당 +${R.meritPer1000}. 한 턴을 쓰고, 성공하면 세력 전체가 ${R.cooldown}턴 동안 다시 못 해요.</p>
    ${left ? `<p class="bad small">구휼은 ${left}턴 뒤부터 할 수 있어요. 그 전 칸에 넣으면 실패해요.</p>` : ''}
    ${list.length ? `<div class="pickHead"><span class="dim small">성을 골라요</span><button type="button" id="rMapBtn">지도</button></div>
    <p><select id="rTo" style="width:100%"><option value="">(지도에서 누르거나 고르기)</option>${list.map(c => `<option value="${esc(c.id)}">${esc(c.name)} · ${info(c)}</option>`).join('')}</select></p>
    <p class="sub">군량 <span class="dim">(${fmt(R.foodMin)}~${fmt(R.foodMax)})</span></p>
    <p><input type="number" id="rAmount" min="${R.foodMin}" max="${R.foodMax}" step="100" value="${R.foodMin}" style="width:110px">
      ${[1000, 2000, 3000, 5000].map(n => `<button type="button" class="mini" data-ramt="${n}">${fmt(n)}</button>`).join(' ')}</p>
    <p class="dim small" id="rWhat"></p>
    <p class="dim small">실행할 때 치안이 ${R.peaceMax}를 넘었거나 그 성 군량이 모자라면 실패해요 (군량은 안 쓰고, 쿨타임도 안 걸려요).</p>
    <div class="modalBtns"><button data-close>닫기</button><button id="rOk" class="main">예약</button></div>`
    : `<p class="dim">치안이 ${R.peaceMax} 이하인 우리 성이 없어요.</p><div class="modalBtns"><button data-close>닫기</button></div>`}`, box => {
    if (!list.length) return;
    const sel = box.querySelector('#rTo'), amt = box.querySelector('#rAmount');
    const what = () => { const c = cityById(sel.value), n = Math.floor(+amt.value); if (!c || !(n >= R.foodMin && n <= R.foodMax)) { box.querySelector('#rWhat').textContent = ''; return; } const cs = S.cities[c.id], use = Math.min(n, (devMax(c.grade, 'peace') - cs.peace) * R.foodPerPeace); box.querySelector('#rWhat').textContent = `지금 기준: 군량 ${fmt(use)}을 써서 치안 ${cs.peace} → ${Math.min(devMax(c.grade, 'peace'), cs.peace + Math.floor(use / R.foodPerPeace))}, 명성 +${Math.floor(use * R.meritPer1000 / 1000)}${(cs.food || 0) < use ? ' (지금은 군량이 모자라요)' : ''}`; };
    sel.onchange = what; amt.oninput = what;
    box.querySelector('#rMapBtn').onclick = () => pickMap('구휼 · 성', list.map(c => c.id), null, sel.value, id => { sel.value = id; what(); });
    box.querySelectorAll('[data-ramt]').forEach(b => { b.onclick = () => { amt.value = b.dataset.ramt; what(); }; });
    box.querySelector('#rOk').onclick = () => {
      const to = sel.value, amount = Math.floor(+amt.value);
      if (!to) { alert('성을 골라 주세요.'); return; }
      if (!(amount >= R.foodMin && amount <= R.foodMax)) { alert(`군량은 ${fmt(R.foodMin)}~${fmt(R.foodMax)} 사이로 적어 주세요.`); return; }
      closeModal(); reserve({ cmd: 'relief', to, amount: String(amount) });
    };
  });
}
// 집결·개발 (2026-12-25 기획자, 시즌 11부터): 군주·보좌관이 우리 성 하나를 골라 바로 건다 (턴 안 씀)
const EDICT = { rally: { icon: '📯', name: '집결' }, develop: { icon: '🏗', name: '개발' } };
const edictBtn = k => (edictOn() ? `<button data-cmdr="${k}">${EDICT[k].icon} ${EDICT[k].name}</button>` : '');
const edictBoxHtml = p => Object.keys(EDICT).map(k => { const n = edictRun(p.faction, k), c = n && cityById(edictCity(p.faction, k)); return c ? `<p>${EDICT[k].icon} ${EDICT[k].name}: <b>${esc(c.name)}</b> <span class="dim">(${n}턴 남음)</span></p>` : ''; }).join('');
function edictDialog(k) {
  if (seasonOver()) return;
  const p = me(), E = RULES.edict, dev = k === 'develop', D = E.develop, T = EDICT[k], run = edictRun(p.faction, k), wait = edictWait(p.faction, k);
  const list = citiesOfFaction(p.faction), info = c => { const cs = S.cities[c.id] || {}; return dev ? ` · 농업 ${cs.agri} · 상업 ${cs.comm} · 방어 ${cs.wall} · 군량 ${fmt(cs.food || 0)}` : ''; };
  openModal(`<h2>${T.icon} ${T.name}</h2>
    <p class="dim small">${dev ? `우리 성 하나의 농업·상업·축성이 ${D.turns}턴 동안 +${Math.round(D.mul * 100)}%. 그 성 군량 ${fmt(D.food)}을 써요.` : `${E.rally.turns}턴 동안 고른 성으로는 우리 땅을 따라 ${E.rally.steps}칸까지 한 번에 이동할 수 있어요(먼 길 예외).`} 턴을 쓰지 않고, 다음 턴부터 적용돼요. 취소는 못 해요. 끝나고 ${E[k].cooldown}턴 뒤에 다시 할 수 있어요.</p>
    ${run ? `<p>지금 <b>${esc(cityById(edictCity(p.faction, k)).name)}</b> ${T.name} 중 <span class="dim">(${run}턴 남음)</span></p>` : wait ? `<p class="bad small">${wait}턴 뒤부터 할 수 있어요.</p>` : `<div class="pickHead"><span class="dim small">성을 골라요</span><button type="button" id="eMap">지도</button></div>
    <p><select id="eTo" style="width:100%"><option value="">(지도에서 누르거나 고르기)</option>${list.map(c => `<option value="${esc(c.id)}"${dev && ((S.cities[c.id] || {}).food || 0) < D.food ? ' disabled' : ''}>${esc(c.name)}${info(c)}</option>`).join('')}</select></p>`}
    <div class="modalBtns"><button data-close>닫기</button>${wait ? '' : '<button id="eOk" class="main">시작</button>'}</div>`, box => {
    if (wait) return;
    const sel = box.querySelector('#eTo'), ids = list.filter(c => !dev || ((S.cities[c.id] || {}).food || 0) >= D.food).map(c => c.id);
    box.querySelector('#eMap').onclick = () => pickMap(`${T.name} · 성`, ids, null, sel.value, id => { sel.value = id; });
    box.querySelector('#eOk').onclick = async () => { const to = sel.value; if (!to) { alert('성을 골라 주세요.'); return; } closeModal(); await call('edictSet', { key: k, to }); render(); renderAll(); };
  });
}
// 공지 (2026-11-13): 50자, 비우고 저장하면 내린다
function noticeDialog() {
  const p = me(), cur = (S.notices || {})[p.faction];
  openModal(`<h2>📌 공지</h2>
    <p class="dim small">세력 채팅창 위에 고정돼요. ${RULES.commander.noticeLen}자까지 · 비우고 저장하면 내려요.</p>
    <p><input id="nText" maxlength="${RULES.commander.noticeLen}" value="${cur ? esc(cur.text) : ''}" style="width:100%;box-sizing:border-box"></p>
    <div class="modalBtns"><button id="nSave" class="main">저장</button>${cur ? '<button id="nDel" class="danger">공지 내리기</button>' : ''}<button data-close>닫기</button></div>`, box => {
    const del = box.querySelector('#nDel'); if (del) del.onclick = async () => { closeModal(); await call('noticeSet', { text: '' }); renderAll(); }; // 공지 내리기 단추 (2026-11-13 기획자)
    box.querySelector('#nSave').onclick = async () => { const t = box.querySelector('#nText').value; closeModal(); await call('noticeSet', { text: t }); renderAll(); };
  });
}
// 방침 (2026-11-13): 방어할 성(우리 성) 1 · 공격 목표(다른 세력·공백지) 1. 안내일 뿐 강제 없음
function policyDialog() {
  const p = me(), cur = (S.policy || {})[p.faction] || {};
  const opt = (list, sel) => '<option value="">없음</option>' + list.map(c => `<option value="${esc(c.id)}"${c.id === sel ? ' selected' : ''}>${esc(c.name)}${c.faction ? '' : ' (공백지)'}</option>`).join('');
  const own = MAP.cities.filter(c => c.faction === p.faction), other = MAP.cities.filter(c => c.faction !== p.faction).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  openModal(`<h2>🧭 방침</h2>
    <p class="dim small">우리 세력 지도에만 표시돼요. ${policyFxOn() ? `🛡 방어할 성은 수비 쪽 받는 피해 -${Math.round(RULES.commander.policyFx.def * 100)}%, 🗡 공격 목표로 출진하면 공격력 +${Math.round(RULES.commander.policyFx.atk * 100)}% (야전 포함). 효과는 바꾼 뒤 ${RULES.commander.policyFx.delay}턴이 지나야 켜져요. 대도독이 없어지면 방침도 사라져요.` : '안내일 뿐 강제는 없어요.'}</p>
    <p>🛡 방어할 성 <select id="pDef">${opt(own, cur.def)}</select> <button type="button" class="mini" data-pmap="def">지도</button>${cur.def ? ' <button class="mini" data-pclear="def">해제</button>' : ''}${policyFxText('def', cur) ? ` <span class="dim small">${policyFxText('def', cur)}</span>` : ''}</p>
    <p>🗡 공격 목표 <select id="pAtk">${opt(other, cur.atk)}</select> <button type="button" class="mini" data-pmap="atk">지도</button>${cur.atk ? ' <button class="mini" data-pclear="atk">해제</button>' : ''}${policyFxText('atk', cur) ? ` <span class="dim small">${policyFxText('atk', cur)}</span>` : ''}</p>
    <div class="modalBtns"><button id="pSave" class="main">저장</button><button data-close>닫기</button></div>`, box => {
    box.querySelector('#pSave').onclick = async () => { const def = box.querySelector('#pDef').value, atk = box.querySelector('#pAtk').value; closeModal(); await call('policySet', { def, atk }); render(); renderAll(); };
    // 지도로 고르기 (2026-11-19 기획자): 방어할 성 · 공격 목표 각각 [지도] → 고를 수 있는 성만 밝게, 누르면 목록에 들어간다 (저장은 따로)
    box.querySelectorAll('[data-pmap]').forEach(b => { b.onclick = () => { const def = b.dataset.pmap === 'def', sel = box.querySelector(def ? '#pDef' : '#pAtk'); pickMap(def ? '방침 · 🛡 방어할 성' : '방침 · 🗡 공격 목표', (def ? own : other).map(c => c.id), null, sel.value, id => { sel.value = id; }); }; });
    // 해제 (2026-11-14 기획자): 그 방침 하나만 바로 지운다. 다른 하나는 지금 저장된 값 그대로
    box.querySelectorAll('[data-pclear]').forEach(b => { b.onclick = async () => { const k = b.dataset.pclear, def = k === 'def' ? '' : cur.def || '', atk = k === 'atk' ? '' : cur.atk || ''; if (await call('policySet', { def, atk })) { render(); renderAll(); policyDialog(); } }; }); // 창은 닫지 않고 새 상태로 다시 그린다
  });
}
// ===== 동맹 (2026-11-13, 3단계) =====
const allyLeft = x => x.end - S.turn; // 남은 턴
const myAllies = () => { const fid = me() && me().faction; return (S.alliances || []).filter(x => (x.a === fid || x.b === fid) && S.turn < x.end).map(x => ({ ...x, other: x.a === fid ? x.b : x.a })); };
const allyTag = c => (c.faction && me() && allied(me().faction, c.faction) ? ' <span class="allyTag">🤝 동맹</span>' : ''); // 출진·계략 창: 지금 동맹이면 표시 (예약은 되지만 실행 때 막힌다)
// 대도독 칸 아래: 우리 세력 동맹 (모두 보임) + 받은 제안 (대도독은 수락·거절 단추)
function allyBoxHtml(p, isCmd) {
  const al = myAllies(), now0 = now();
  const got = (S.allyOffers || []).filter(o => o.to === p.faction && o.until > now0);
  let h = al.length ? `<p>🤝 동맹: ${al.map(x => `<b>${fName(x.other)}</b> <span class="dim">(${x.breaker ? `💔 ${allyLeft(x)}턴 뒤 풀림` : `${allyLeft(x)}턴 남음`})</span>`).join(', ')}</p>` : '';
  for (const o of got) h += `<p class="allyOffer">🤝 <b>${fName(o.from)}</b> 세력이 ${o.turns}턴 동맹을 제안했어요 <span class="dim">(${Math.max(1, Math.ceil((o.until - now0) / MIN))}분 남음)</span>${isCmd ? ` <button class="mini" data-cmdr="allyAccept" data-from="${esc(o.from)}">수락</button> <button class="mini" data-cmdr="allyReject" data-from="${esc(o.from)}">거절</button>` : ' <span class="dim small">· 대도독이 정해요</span>'}</p>`;
  return h;
}
// 🤝 동맹 창 (대도독): 지금 동맹(파기) · 보낸 제안(취소) · 새 제안(세력 + 기간 숫자)
function allyDialog() {
  const p = me(), R = RULES.commander, al = myAllies(), now0 = now();
  const sent = (S.allyOffers || []).filter(o => o.from === p.faction && o.until > now0);
  const others = playable().filter(f => f.id !== p.faction && !allied(p.faction, f.id));
  openModal(`<h2>🤝 동맹</h2>
    <p class="dim small">양쪽 대도독이 있어야 맺을 수 있어요. 동맹 중에는 서로 출진·파괴·유언을 못 해요 (첩보는 돼요). 세력당 ${R.allyMax2}개까지.</p>
    <p class="sub">지금 동맹</p>
    ${al.length ? al.map(x => `<p><b>${fName(x.other)}</b> <span class="dim">${x.breaker ? `💔 파기됨 · ${allyLeft(x)}턴 뒤(${dateText(x.end)}) 풀림` : `${allyLeft(x)}턴 남음 · ${dateText(x.end)}에 풀림`}</span>${x.breaker || !isCommander(p) ? '' : allyLeft(x) <= R.allyBreakTurns ? ' <span class="dim small">(곧 끝나서 파기 불가)</span>' : ` <button class="mini danger" data-break="${esc(x.other)}">파기</button>`}</p>`).join('') : '<p class="dim">없음</p>'}
    ${sent.length ? `<p class="sub">보낸 제안</p>${sent.map(o => `<p><b>${fName(o.to)}</b> ${o.turns}턴 <span class="dim">(${Math.max(1, Math.ceil((o.until - now0) / MIN))}분 남음)</span> <button class="mini" data-cancel="${esc(o.to)}">취소</button></p>`).join('')}` : ''}
    <p class="sub">새 제안</p>
    ${al.length >= R.allyMax2 ? `<p class="dim">동맹이 이미 ${R.allyMax2}개예요.</p>` : `<p><select id="aTo">${others.map(f => `<option value="${esc(f.id)}"${commanderOf(f.id) && !allyNoEnemy(p.faction, f.id) ? '' : ' disabled'}>${esc(f.name)}${!commanderOf(f.id) ? ' (대도독 없음)' : allyNoEnemy(p.faction, f.id) ? ' (적대 세력이 안 남음)' : ''}</option>`).join('')}</select>
      <input id="aTurns" type="number" min="${R.allyMin}" max="${R.allyMax}" value="24" style="width:4em">턴 <span class="dim small">(${R.allyMin}~${R.allyMax})</span> <button id="aSend" class="main">제안</button></p>`}
    <div class="modalBtns"><button data-close>닫기</button></div>`, box => {
    const done = async (action, body) => { closeModal(); await call(action, body); renderAll(); };
    const send = box.querySelector('#aSend');
    if (send) send.onclick = () => { const to = box.querySelector('#aTo').value; if (!to) return; done('allyPropose', { to, turns: +box.querySelector('#aTurns').value }); };
    box.querySelectorAll('[data-cancel]').forEach(b => { b.onclick = () => done('allyCancel', { to: b.dataset.cancel }); });
    box.querySelectorAll('[data-break]').forEach(b => { b.onclick = () => { const w = b.dataset.break; gameConfirm('💔 동맹 파기', `<p><b>${fName(w)}</b> 세력과의 동맹을 파기할까요?</p><ul><li>${R.allyBreakTurns}턴 뒤에 풀려요 (그때까지는 동맹)</li><li>우리 세력 장수 모두 명성 <b class="bad">-${R.allyBreakMerit}</b>, 대도독은 <b class="bad">-${R.allyBreakMeritCmd}</b></li></ul>`, '파기', async () => { closeModal(); await call('allyBreak', { with: w }); renderAll(); }, allyDialog, true); }; }); // 브라우저 확인 창 대신 게임 창 (2026-11-15 기획자)
  });
}
// 게임 안 확인 창 (2026-11-15): 브라우저 confirm 대신. onNo가 있으면 [취소]를 눌렀을 때 그 창으로 돌아간다 (없으면 그냥 닫기). danger면 확인 단추를 빨갛게
function gameConfirm(title, html, okText, onOk, onNo = null, danger = false) {
  openModal(`<h2>${title}</h2>${html}<div class="modalBtns"><button id="gcNo">취소</button><button id="gcOk" class="${danger ? 'danger' : 'main'}">${okText}</button></div>`, box => {
    box.querySelector('#gcNo').onclick = () => (onNo ? onNo() : closeModal());
    box.querySelector('#gcOk').onclick = () => onOk();
  });
}
// 지도 방침 표시 (2026-11-13): 우리 세력 방침만 (서버도 우리 것만 보낸다)
const policyMark = c => { const pol = S && me() && (S.policy || {})[me().faction]; return !pol ? '' : c.id === pol.def ? '🛡' : c.id === pol.atk ? '🗡' : ''; };
const edictMark = c => (S && me() && me().faction ? Object.keys(EDICT).filter(k => edictRun(me().faction, k) && edictCity(me().faction, k) === c.id).map(k => EDICT[k].icon).join('') : ''); // 집결 📯 · 개발 🏗 (2026-12-25)
const cityMark = c => policyMark(c) + edictMark(c); // 지도 표시
// 방침 효과 글 (2026-11-27, 시즌 9부터): '받는 피해 -3%' + 켜지기 전이면 '(n턴 뒤)'. 효과가 없는 시즌이면 ''
const policyFxText = (key, pol) => { if (!policyFxOn() || !pol || !pol[key]) return ''; const P = RULES.commander.policyFx, left = (pol[key + 'On'] || 0) - S.turn; return `${key === 'def' ? '받는 피해 -' : '공격력 +'}${Math.round(P[key] * 100)}%${left > 0 ? ` (${left}턴 뒤 켜짐)` : ''}`; };
const policyAtkTag = c => { const pol = S && me() && (S.policy || {})[me().faction]; return pol && pol.atk === c.id && policyFxOn() ? ` <span class="small">🗡 ${policyFxText('atk', pol)}</span>` : ''; }; // 출진 창
// 💤 해고 창 (2026-11-13 기획자: 대도독 칸에서): 세력 장수를 오래 접속 안 한 순으로. fireOffline(18시간, 2026-11-16 24에서) 넘은 장수만 [해고]
function fireDialog() {
  const p = me(), R = RULES.commander;
  const list = membersOf(p.faction).filter(fireable).sort((a, b) => a.seenAt - b.seenAt); // fireOffline 넘은 장수만 (2026-11-13 기획자)
  openModal(`<h2>🚪 해고</h2>
    <p class="dim small">${R.fireOffline / HOUR}시간 넘게 접속하지 않은 장수만 해고할 수 있어요.${awayNote()} 해고되면 재야가 되고 거느리던 병력은 해산해요. (명성은 그대로)</p>
    ${list.length ? `<div class="adminScroll"><table class="stats rank members"><tr><th>장수</th><th>마지막 접속</th><th></th></tr>${list.map(g => `<tr><td>${esc(g.name)}</td><td>${agoText(g.seenAt)} 💤</td><td><button class="mini danger" data-fire="${esc(g.id)}">해고</button></td></tr>`).join('')}</table></div>`
      : `<p class="dim">${R.fireOffline / HOUR}시간 넘게 접속하지 않은 장수가 없어요.</p>`}
    <div class="modalBtns"><button data-close>닫기</button></div>`, box => {
    box.onclick = async e => {
      const b = e.target.closest('[data-fire]'); if (!b) return;
      const g = S.generals[b.dataset.fire];
      if (!g || !confirm(`${g.name}을(를) 해고할까요?\n재야가 되고 거느리던 병력은 해산해요. 명성은 그대로예요.`)) return;
      if (await call('cmdFire', { to: g.id })) { renderAll(); fireDialog(); }
    };
  });
}
// 넘길 장수 고르기: 같은 세력 명성 500 이상 (명성 순)
// 🎖 관직 임명 (2026-12-16 기획자, 빈 땅 시작 시즌): 군주가 명성 1,000 이상 자리에 장수를 임명·해임한다. 계열(무관·문관)은 초상화대로
let officeStyle = '무관';
// 관직 창 효과 줄임말 (2026-12-16 기획자): 통+3 무+3 병+1,000
const officeFxShort = fx => [['lea', '통'], ['war', '무'], ['int', '지'], ['troops', '병']].filter(([k]) => fx[k]).map(([k, n]) => `<span style="white-space:nowrap">${n}+${fmt(fx[k])}</span>`).join(' ');
// 2026-12-16 기획자: 자리마다 드롭다운(명성 조건 맞는 장수만) → [적용]으로 한꺼번에 저장. 바뀐 게 있으면 적용·닫기 때 한 번 확인
let officeDraft = null;
const officeNow = () => ({ ...((S.offices || {})[me().faction] || {}) });
const officeChanges = () => { if (!officeDraft) return {}; const cur = officeNow(), out = {}; for (const k of new Set([...Object.keys(cur), ...Object.keys(officeDraft)])) if ((cur[k] || '') !== (officeDraft[k] || '')) out[k] = officeDraft[k] || ''; return out; };
const officeDirty = () => !!document.getElementById('ofApply') && Object.keys(officeChanges()).length > 0;
// 관직 창 [정보] (2026-12-16 기획자): 관직 창 위에 뜨는 작은 팝업. 세력 장수 목록 참고용 (명성 순, 이름·통무지·명성), [닫기]만 오른쪽 아래
function officeInfoDialog() {
  closeOfficeInfo();
  const p = me(), list = membersOf(p.faction).slice().sort((a, b) => (b.merit || 0) - (a.merit || 0));
  const pop = document.createElement('div');
  pop.id = 'ofPop';
  pop.innerHTML = `<div class="win ofPopBox"><h2>🎖 세력 장수 <span class="dim small">· ${list.length}명 · 명성 순</span></h2>
    <div class="adminScroll ofBox"><table class="stats rank members ofTable"><tr><th>장수</th><th>통</th><th>무</th><th>지</th><th>명성</th></tr>${list.map(g => { const st = effStats(g); return `<tr><td>${esc(g.name)}</td><td class="num">${st.lea}</td><td class="num">${st.war}</td><td class="num">${st.int}</td><td class="num">${fmt(g.merit || 0)}</td></tr>`; }).join('')}</table></div>
    <div class="modalBtns"><button id="ofPopClose">닫기</button></div></div>`;
  pop.onclick = e => { if (e.target === pop || e.target.id === 'ofPopClose') closeOfficeInfo(); };
  document.body.appendChild(pop);
}
function closeOfficeInfo() { const x = document.getElementById('ofPop'); if (x) { x.remove(); return true; } return false; }
// 장수 창 관직 줄 (2026-12-16 기획자): "대도독 (통+3·무+3·병+1,000)", 효과가 다음 턴부터면 "대도독 (효과 다음 턴 적용)". 바뀌기 전 관직 효과는 그 턴까지 남는다
const officeFxPlain = fx => [['lea', '통'], ['war', '무'], ['int', '지'], ['troops', '병']].filter(([k]) => fx[k]).map(([k, n]) => `${n}+${fmt(fx[k])}`).join('·');
function officeRow(p) {
  if (!officeOn() || !p.faction || isCommander(p)) return ''; // 군주는 관직 줄 없음 (2026-12-16 기획자)
  const seat = officeOf(p), on = p.ofx || null;
  const plain = esc(p.rankTitle || ''); // 관직이 없으면 군주·공통 직위 (명성 줄에서 옮김)
  const olb = ''; // 관직표 단추는 군주 칸으로 옮김 (2026-12-20 기획자)
  if (!seat) return `<tr><th>관직</th><td>${olb}${plain || '<span class="dim">없음</span>'}${on ? ` <span class="dim">(${esc(seatLabel(on))} 효과는 이번 턴까지)</span>` : ''}</td></tr>`; // 해임·강등: 효과만 다음 턴에 빠진다
  const s = officeSeat(seat);
  const ai = aideOf(p); // 보좌관 (2026-12-18)
  return `<tr><th>관직</th><td>${olb}${esc(seatLabel(seat))} <span class="dim">(${on === seat ? officeFxPlain(s.fx) : '효과 다음 턴 적용'})</span>${ai ? `<br>${AIDES[ai].icon} ${AIDES[ai].name}` : ''}</td></tr>`;
}
// 관직표 (2026-12-20 기획자): 우리 세력 관직을 읽기만 (임명은 군주 칸 🎖 관직). 무관·문관 탭, 자리·명성·효과·장수
const OFLIST_BTN = '<button class="mini" data-oflist style="float:right;margin-left:6px">관직표</button>';
let officeListStyle = '무관';
function officeListDialog() {
  const p = me(); if (!p || !p.faction) return;
  const cur = (S.offices || {})[p.faction] || {}, seats = officeSlots(officeListStyle);
  const who = s => { const g = cur[s.name] && S.generals[cur[s.name]]; return g ? (g.id === p.id ? `<b>${esc(g.name)}</b>` : esc(g.name)) : '<span class="dim">공석</span>'; };
  openModal(`<h2>🎖 관직표 <span class="dim small">· ${esc(factionById(p.faction).name)}</span></h2>
    <p class="cmds two"><button data-olst="무관" class="${officeListStyle === '무관' ? 'main' : ''}">무관</button><button data-olst="문관" class="${officeListStyle === '문관' ? 'main' : ''}">문관</button></p>
    <div class="adminScroll ofBox"><table class="stats rank members ofTable"><tr><th>관직</th><th>명성</th><th>효과</th><th>장수</th></tr>${seats.map((s, i) => `<tr class="${i % 4 === 3 && i < seats.length - 1 ? 'ofSep' : ''}${cur[s.name] ? ' ofFilled' : ''}"><td>${esc(seatLabel(s.name))}</td><td class="num">${fmt(s.min)}</td><td class="small" style="white-space:normal;min-width:7em">${officeFxShort(s.fx)}</td><td>${who(s)}</td></tr>`).join('')}</table></div>
    <p class="dim small">임명은 군주가 해요. 명성이 조건 이상이어야 그 자리에 오를 수 있어요.</p>
    <div class="modalBtns"><span style="flex:1"></span><button data-close>닫기</button></div>`, box => {
    box.querySelectorAll('[data-olst]').forEach(b => { b.onclick = () => { officeListStyle = b.dataset.olst; officeListDialog(); }; });
  });
}
document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-oflist]'); if (b) { e.preventDefault(); officeListDialog(); } });
function officeDialog(keep, keepScroll) {
  const p = me(), fid = p.faction, sc = keepScroll ? (document.querySelector('#modalBox .adminScroll') || {}).scrollTop || 0 : 0;
  if (!keep || !officeDraft) officeDraft = officeNow();
  const seats = officeSlots(officeStyle), mem = membersOf(fid).filter(g => g !== p).sort((a, b) => (b.merit || 0) - (a.merit || 0));
  const sel = s => { const v = officeDraft[s.name] || ''; const ok = mem.filter(g => (g.merit || 0) >= s.min || g.id === v);
    if (!ok.length) return '<span class="dim">공석</span>'; // 2026-12-16 기획자: 명성 조건에 맞는 장수가 없으면 드롭다운 없이 글자만
    return `<select data-oseat="${esc(seatLabel(s.name))}"><option value="">공석</option>${ok.map(g => `<option value="${esc(g.id)}"${g.id === v ? ' selected' : ''}>${esc(g.name)}</option>`).join('')}</select>`; };
  openModal(`<h2>🎖 관직 임명</h2>
    <p class="dim small">명성이 조건 이상인 장수를 관직에 임명할 수 있어요. 효과는 임명 다음 턴부터 활성화되고, 해임하면 다음 턴에 빠져요.</p>
    <p class="cmds two"><button data-ost="무관" class="${officeStyle === '무관' ? 'main' : ''}">무관</button><button data-ost="문관" class="${officeStyle === '문관' ? 'main' : ''}">문관</button></p>
    <div class="adminScroll ofBox"><table class="stats rank members ofTable"><tr><th>관직</th><th>명성</th><th>효과</th><th>장수</th></tr>${seats.map((s, i) => `<tr class="${i % 4 === 3 && i < seats.length - 1 ? 'ofSep' : ''}${officeDraft[s.name] ? ' ofFilled' : ''}"><td>${esc(seatLabel(s.name))}</td><td class="num">${fmt(s.min)}</td><td class="small" style="white-space:normal;min-width:7em">${officeFxShort(s.fx)}</td><td>${sel(s)}</td></tr>`).join('')}</table></div>
    <div class="modalBtns"><button id="ofInfo">정보</button><span style="flex:1"></span><button id="ofClose">닫기</button><button id="ofApply" class="main">적용</button></div>`, box => {
    box.querySelectorAll('select[data-oseat]').forEach(el => { el.onchange = () => {
      const seat = el.dataset.oseat.replace('\u2060', ''), v = el.value;
      if (v) for (const k of Object.keys(officeDraft)) if (officeDraft[k] === v) delete officeDraft[k]; // 한 사람 한 자리: 다른 자리에서 빼고
      if (v) officeDraft[seat] = v; else delete officeDraft[seat];
      officeDialog(true, true);
    }; });
    if (sc) box.querySelector('.adminScroll').scrollTop = sc;
    box.querySelectorAll('[data-ost]').forEach(b => { b.onclick = () => { officeStyle = b.dataset.ost; officeDialog(true); }; });
    box.querySelector('#ofInfo').onclick = officeInfoDialog;
    box.querySelector('#ofClose').onclick = () => { if (officeDirty() && !confirm('바뀐 내용을 저장하지 않고 닫을까요?')) return; officeDraft = null; closeModal(); };
    box.querySelector('#ofApply').onclick = async () => {
      const ch = officeChanges();
      if (!Object.keys(ch).length) { officeDraft = null; closeModal(); return; }
      if (!confirm('관직을 변경할까요?')) return;
      if (await call('officeApply', { set: ch })) { officeDraft = null; closeModal(); renderAll(); }
    };
  });
}
// 보좌관 임명 창 (2026-12-18 기획자): 군주만. 자리마다 그 계열 관직에 앉은 장수 중에서 고른다
function aideDialog() {
  const p = me(), am = (S.aides || {})[p.faction] || {};
  const row = (k, A) => { const ok = membersOf(p.faction).filter(g => !aideWhy(g, k)).sort((a, b) => (b.merit || 0) - (a.merit || 0));
    return `<p class="sub">${A.icon} ${A.name} <span class="dim small">(${k === 'mil' ? '방침·동맹 제안/수락/거절' + (edictOn() ? '·집결' : '') : '보급·구휼' + (edictOn() ? '·개발' : '')})</span></p>
    <p>${ok.length || am[k] ? `<select data-aide="${k}"><option value="">없음</option>${ok.map(g => `<option value="${esc(g.id)}"${g.id === am[k] ? ' selected' : ''}>${esc(g.name)} · ${esc(seatLabel(officeOf(g)))}</option>`).join('')}</select>` : `<span class="dim">${A.style} 관직에 임명된 장수가 없어요.</span>`}</p>`; };
  openModal(`<h2>👥 보좌관</h2>
    ${membersOf(p.faction).length < RULES.aide.minMembers ? `<p class="bad small">세력 장수가 ${RULES.aide.minMembers}명 이상이어야 임명할 수 있어요. (지금 ${membersOf(p.faction).length}명)</p>` : ''}
    <p class="dim small">세력마다 한 명씩, 금 수입 +${Math.round(RULES.aide.gold * 100)}%. 군사 보좌관은 무관 관직, 내정 보좌관은 문관 관직에 임명된 장수만 맡을 수 있어요. 관직을 잃거나 세력을 떠나면 자리도 빠져요. 동맹 파기는 군주만 해요.</p>
    ${Object.entries(AIDES).map(([k, A]) => row(k, A)).join('')}
    <div class="modalBtns"><button data-close>닫기</button><button id="aiApply" class="main">적용</button></div>`, box => {
    box.querySelector('#aiApply').onclick = async () => {
      for (const el of box.querySelectorAll('select[data-aide]')) { const k = el.dataset.aide, v = el.value; if ((am[k] || '') === v) continue; if (!(await call('aideSet', { kind: k, to: v }))) return; }
      closeModal(); renderAll();
    };
  });
}
function commanderHandDialog() {
  const p = me(), list = membersOf(p.faction).filter(g => g !== p && (emptyMode() || (g.merit || 0) >= RULES.commander.minMerit)).sort((a, b) => b.merit - a.merit); // 빈 땅 시작: 명성 조건 없음
  openModal(`<h2>📜 대도독 ${handWord()}</h2>
    <p class="dim small">받는 장수가 ${RULES.commander.handWait / MIN}분 안에 수락하면 넘어가요.</p>
    ${list.length ? `<div class="adminScroll"><table class="stats rank members"><tr><th>장수</th><th>명성</th><th></th></tr>${list.map(g => `<tr><td>${esc(g.name)}</td><td class="num">${fmt(g.merit)}</td><td><button class="mini" data-hand="${esc(g.id)}">${handWord()}</button></td></tr>`).join('')}</table></div>`
      : `<p class="dim">명성 ${fmt(RULES.commander.minMerit)} 이상인 장수가 없어요.</p>`}
    <div class="modalBtns"><button data-close>닫기</button></div>`, box => {
    box.onclick = async e => { const b = e.target.closest('[data-hand]'); if (!b) return; const g = S.generals[b.dataset.hand]; if (!g || !confirm(cmdWord(`${g.name}에게 대도독을 넘길까요?`))) return; closeModal(); await call('cmdHand', { to: g.id }); renderAll(); };
  });
}
function renderMembers() {
  const p = me(), f = p.faction ? factionById(p.faction) : null; // 재야는 재야 장수 목록 (2026-11-16)
  const list = allGenerals().filter(g => (f ? g.faction === p.faction : isRonin(g))).sort((a, b) => b.merit - a.merit);
  $('#membersTitle').textContent = `· ${f ? f.name : '재야'} ${list.length}명`;
  if ($('#membersHead')) $('#membersHead').textContent = f ? '우리 세력 장수' : '재야 장수';
  $('#members').innerHTML = `<table class="stats rank members"><tr><th>장수</th><th>위치</th><th>병력</th><th>명성</th></tr>${list.map(g => `
      <tr class="${g.id === MY_ID ? 'mine' : ''}"><td class="name" title="${esc(g.name)}"><button class="link" data-gid="${esc(g.id)}">${esc(g.name)}</button>${flagOf(g.id)}${medalOf(g.id)}${fireable(g) ? '<span title="오래 접속하지 않음 (해고할 수 있어요)">💤</span>' : ''}</td><td>${esc(cityById(g.city).name)}</td>
        <td class="num">${g.stats ? `${g.unitType ? `${g.unitType[0]} ` : ''}${fmt(g.troops)}` : '<span class="dim" title="비공개">?</span>'}</td><td class="num">${fmt(g.merit)}</td></tr>`).join('')}</table>`; // 정보를 못 받은 장수(다른 성 재야)는 병력 ? (2026-12-19, 그 전엔 있음·없음 표시용 1이 보였음)
  $('#members').onclick = e => { const b = e.target.closest('[data-gid]'); if (b) memberDialog(b.dataset.gid); };
}
// 우리 세력 장수의 이름을 누르면 뜨는 정보 창 (2026-11-01). 금·예약·활동 기록은 보여 주지 않는다 (서버도 보내지 않는다)
// 같은 세력 장수의 앞 5칸 예약 한 줄 (시즌 7부터, 2026-11-10). 서버가 nextOrders로 보내 준다 (관리자·나는 queue에서)
function allyOrders(g) {
  if (seasonNow() < 7 || !me() || !g.faction || (g.faction !== me().faction && !seeAll())) return ''; // 관리자는 다른 세력 장수도 앞 5턴 (2026-11-20)
  const list = g.nextOrders || (g.queue ? g.queue.slice(0, ALLY_QUEUE_SHOW).map(shortOrder) : null);
  return list ? list.map(t => (t === '대기' ? '<span class="dim">대기</span>' : esc(t))).join(', ') : '';
}
// 해고 (2026-11-13): 대도독에게만 세력 장수의 마지막 접속(seenAt)이 오고, fireOffline(18시간) 넘게 접속하지 않은 장수를 해고할 수 있다
const amCommander = () => !!(me() && me().faction && commanderOf(me().faction) === me());
const fireable = g => amCommander() && g !== me() && g.faction === me().faction && g.seenAt > 0 && awayMs(g.seenAt, Date.now()) >= RULES.commander.fireOffline;
const agoText = t => { const m = Math.floor((Date.now() - t) / MIN); return m < 60 ? `${Math.max(1, m)}분 전` : m < 24 * 60 ? `${Math.floor(m / 60)}시간 전` : `${Math.floor(m / 60 / 24)}일 ${Math.floor(m / 60) % 24}시간 전`; };
function memberDialog(id) {
  const g = S.generals[id];
  if (!g) return;
  const seenRow = amCommander() && g !== me() && g.faction === me().faction ? `<tr><th>마지막 접속</th><td>${g.seenAt ? `${agoText(g.seenAt)}${fireable(g) ? ' 💤' : ''}` : '<span class="dim">기록 없음</span>'}</td></tr>` : '';
  const f = factionById(g.faction), t = GENERAL_TRAITS[g.trait], none = '<span class="dim">없음</span>';
  const tierNo = t ? { SSR: 0, SR: 1, R: 2, N: 3 }[t.tier] : 3; // 색은 특성 확률표(.oddsTier)와 같다
  const eff = g.stats ? effStats(g) : null;
  const gear = Object.keys(SHOP).filter(k => gearCount(g, k)).map(k => `${k} ${gearCount(g, k)}`).join(' · ');
  const siege = Object.keys(SIEGE).filter(k => g.siege && g.siege[k]).map(k => k + siegeDurText(g) + (g.siegeFix && !siegeDurOn() ? '(강화)' : '')).join(' · '); // 기술자 강화 (2026-11-15), 내구도 (시즌 9)
  const guarding = g.defense && g.troops > 0; // 장수 창과 같이 병력이 없으면 꺼짐
  const priv = !g.stats, hid = '<span class="dim">비공개</span>'; // 서버가 정보를 안 보낸 장수 (다른 성 재야·남의 세력): 능력치 등은 비공개 (2026-12-19 기획자, 그 전엔 NaN)
  openModal(`<div class="mHead"><span id="mFace"></span><div><div class="mName">${esc(g.name)}${flagOf(g.id)}</div><div>${f ? `<span class="swatch" style="background:${f.color}"></span>${esc(f.name)}` : '<span class="dim">재야</span>'}</div></div></div>
    <table class="mTable">
      <tr><th>위치</th><td>${esc(cityById(g.city).name)}</td></tr>
      <tr><th>특성</th><td>${priv ? hid : t ? `<span class="oddsTier t${tierNo}">${esc(t.name)}</span> <span class="dim">(${t.tier})</span><span class="mDesc">${esc(t.desc)}</span>` : none}</td></tr>
      <tr><th>능력치</th><td>${priv ? hid : STATS.map(s => `${s.name} ${eff[s.key]}`).join(' · ')}</td></tr>
      <tr><th>장비</th><td>${priv ? hid : gear ? esc(gear) : none}</td></tr>
      ${treasuresOf(g).length ? `<tr><th>보물</th><td>${treasuresOf(g).map(n => `<span class="treasure">💎${esc(n)} <span class="dim">${trLabel(n)}</span></span>`).join(' ')}</td></tr>` : ''}<!-- 보물 (2026-11-07) -->
      <tr><th>병력</th><td>${priv ? hid : `${g.unitType ? `${g.unitType} ` : ''}${fmt(g.troops)}`}</td></tr>
      <tr><th>병기</th><td>${priv ? hid : siege ? esc(siege) : none}</td></tr>
      ${g.faction ? `<tr><th>수비</th><td class="${guarding ? 'mOn' : 'dim'}">${guarding ? '켜짐' : '꺼짐'}</td></tr>` : ''}<!-- 재야는 수비 없음 (2026-12-19) -->
      <tr><th>명성</th><td>${fmt(g.merit)}${rankTag(g)}</td></tr>
      <tr><th>훈장</th><td>${(S.medals && S.medals[id]) || 0}개</td></tr>
      ${allyOrders(g) ? `<tr><th>예약</th><td>${allyOrders(g)}</td></tr>` : ''}
      ${seenRow}
    </table>
    <div class="modalBtns"><button data-close class="main">닫기</button></div>`);
  $('#mFace').replaceWith(faceCanvas(g.face || FACES[0].id));
  $('#modalBox').classList.add('memberBox');
}

function bar(v, max) {
  return `<span class="bar"><span style="width:${Math.min(100, (v / max) * 100)}%"></span></span>`;
}
// 능력치 막대: 기본 능력치는 노랑, 상점 아이템으로 오른 만큼은 초록으로 이어 붙인다 (숫자는 합친 값 하나만)
function statBar(base, eff, max) {
  const w = v => Math.min(100, (v / max) * 100);
  return `<span class="bar stat"><span style="width:${w(Math.min(base, eff))}%"></span><span class="item" style="width:${Math.min(100 - w(Math.min(base, eff)), w(Math.max(0, eff - base)))}%"></span></span>`;
}

// 장수 창의 세력·개인 특성 칸: 접고 펼 수 있다. 처음엔 펼친 채, 고른 상태는 이 브라우저에 기억한다 (2026-10-28)
const TRAITS_KEY = 'ddang-traits-open';
let traitsOpen = true;
try { traitsOpen = localStorage.getItem(TRAITS_KEY) !== '0'; } catch (e) { /* 저장소를 못 쓰면 늘 펼친 채 */ }
function renderGeneral() {
  const p = me(), f = p.faction ? factionById(p.faction) : null, city = cityById(p.city); // 재야는 f 없음 (2026-11-16)
  $('#general').innerHTML = `
    <h2>장수</h2>
    <div class="gHead"><div class="gFaceCol"><span id="gFace"></span>${medalOf(p.id)}</div><div>
      <p class="gname">${esc(p.name)}${flagOf(p.id)}</p>
      <table class="stats">
        <tr><th>세력</th><td>${f ? `<span class="swatch" style="background:${f.color}"></span>${esc(f.name)}` : '<span class="dim">재야</span>'}</td></tr>
        <tr><th>위치</th><td>${esc(city.name)}</td></tr>
        ${isRonin(p) && roninArmyOn() ? `<tr><th>군량</th><td>${fmt(p.food || 0)} <span class="dim">/ ${fmt(RULES.roninArmy.foodMax)} (개인)</span></td></tr>` : `<tr><th>군량</th><td>${S.cities[p.city].food === undefined ? '?' : fmt(S.cities[p.city].food)} <span class="dim">/ ${fmt(foodMax(city.grade))}</span></td></tr>`}<!-- 재야 개인 군량 (2026-11-24) -->
        <tr><th>병력</th><td>${p.unitType ? `${p.unitType} ` : ''}${fmt(p.troops)} <span class="dim">/ ${fmt(troopsMax(p))}</span></td></tr>
        ${p.faction ? `<tr><th>방어</th><td><button id="gDefense" class="mini${p.defense && p.troops > 0 ? ' on' : ''}"${p.troops > 0 ? '' : ' disabled title="병력이 없으면 켤 수 없어요"'}>${p.defense && p.troops > 0 ? '켜짐' : '꺼짐'}</button></td></tr>` : ''} <!-- 재야는 방어 없음 (2026-12-19 기획자) -->
        ${RULES.features.siege ? '' : '<!--'}<tr><th>병기</th><td>${Object.keys(SIEGE).filter(t => p.siege && p.siege[t]).map(t => t + siegeDurText(p) + (p.siegeFix && !siegeDurOn() ? '(강화)' : '')).join(' · ') || '<span class="dim">없음</span>'}${siegeModeOn() && Object.values(p.siege || {}).some(Boolean) ? ` <span class="dim">· ${siegeModeLabel(p)}</span> <button id="gSiegeMode" class="mini">설정</button>` : ''}</td></tr>${RULES.features.siege ? '' : '-->'}
        ${RULES.features.shop ? '' : '<!--'}<tr><th>장비</th><td>${Object.keys(SHOP).filter(t => gearCount(p, t)).map(t => `<span class="gear">${t} ${gearCount(p, t)}</span>`).join('') || '<span class="dim">없음</span>'} <button id="gShop" class="mini">상점</button></td></tr>${RULES.features.shop ? '' : '-->'}
        ${treasuresOf(p).length ? `<tr><th>보물</th><td>${treasuresOf(p).map(n => `<span class="treasure">💎${esc(n)} <span class="dim">${trLabel(n)}</span></span> <button class="mini gSell" data-sell="${esc(n)}">팔기</button>`).join(' ')}</td></tr>` : ''}<!-- 보물 (2026-11-07) -->
        <tr><th>금</th><td>${fmt(p.gold)}</td></tr>
        <tr><th>명성</th><td>${fmt(p.merit)}${officeOn() && p.faction ? '' : rankTag(p)}</td></tr>
        ${officeRow(p)}
      </table>
    </div></div>
    <details id="gTraits" class="traitFold"${traitsOpen ? ' open' : ''}><summary>특성</summary>
    ${f && traitOf(f.id).name ? `<p class="traitLine"><span class="tTag">세력</span> <b>${traitOf(f.id).name}</b><br>${traitOf(f.id).desc}</p>` : ''}
    ${p.trait && GENERAL_TRAITS[p.trait] ? `<p class="traitLine myTrait"><span class="tTag">개인</span> <b>${GENERAL_TRAITS[p.trait].name}</b><br>${GENERAL_TRAITS[p.trait].desc}</p>` : ''}
    ${p.traitFound ? '<p><button id="gPouch" class="main">🧧 특성 주머니 열기</button></p>' : ''}
    ${p.treasureFound ? '<p><button id="gTreasureFound" class="main">💎 보물 고르기</button></p>' : ''}
    </details>
    <table class="statbars">${STATS.map(st => `
      <tr><th>${st.name}</th><td class="num" title="기본 ${p.stats[st.key]} + 아이템 ${effStats(p)[st.key] - p.stats[st.key]}">${effStats(p)[st.key]}</td><td>${statBar(p.stats[st.key], effStats(p)[st.key], RULES.statMax)}</td>
        <td class="xp dim" title="경험치 / 다음 1까지">${p.stats[st.key] >= RULES.statMax ? '최대' : `${(p.statExp && p.statExp[st.key]) || 0}/${expNeed(p.stats[st.key])}`}</td></tr>`).join('')}
      ${(() => { const m = catchUpMul(p); if (m <= 1) return ''; const tip = '능력치 합이 낮아 경험치를 더 받아요 (매 턴 다시 계산)'; return `<tr class="cuRow"><th><button class="link capIcon" data-cutip title="${tip}">📈</button></th><td colspan="3" style="text-align:left">성장 보너스 경험치 ×${m}</td></tr>${cuTipOpen ? `<tr><td colspan="4" class="dim capTip" style="text-align:left">📈 ${tip}</td></tr>` : ''}`; })()}<!-- 성장 보너스 (2026-11-24, 시즌 9): 능력치 줄 아래 (2026-11-26 기획자). 구간(%)은 보이지 않는다 -->
    </table>`;
  $('#gFace').replaceWith(faceCanvas(p.face || FACES[0].id)); // 2026-11-17 기획자: 초상화를 누르면 설전 연습이 열리던 시험 연결은 뺌 (연습 경기는 관리 → 대회 탭에)
  if ($('#gPouch')) $('#gPouch').onclick = () => pouchDialog();
  if ($('#gTreasureFound')) $('#gTreasureFound').onclick = () => treasureFoundDialog();
  $('#gTraits').ontoggle = e => { traitsOpen = e.target.open; try { localStorage.setItem(TRAITS_KEY, traitsOpen ? '1' : '0'); } catch (err) { /* 저장 못 해도 이번엔 그대로 */ } };
  if ($('#gDefense')) $('#gDefense').onclick = onDefense;
  if ($('#gSiegeMode')) $('#gSiegeMode').onclick = siegeModeDialog; // 병기 사용 모드 (2026-11-29)
  if ($('#gShop')) $('#gShop').onclick = () => shopDialog();
  $('#general').querySelectorAll('[data-sell]').forEach(b => { b.onclick = async () => { // 보물 팔기 (2026-11-08)
    const n = b.dataset.sell, bonus = TREASURES[n].bonus, gold = trSell(n);
    const got = Math.max(0, Math.min(gold, RULES.playerGoldMax - me().gold)); // 장수 금 최대치를 넘는 만큼은 못 받는다
    const warn = got < gold ? `\n\n⚠ 지금 금이 ${fmt(me().gold)}이라 최대치 ${fmt(RULES.playerGoldMax)}을 넘는 ${fmt(gold - got)}은 받지 못해요. (실제로 +${fmt(got)})` : '';
    if (!confirm(`보물 「${n}」${josa(n, '을를').slice(-1)} 상인에게 팔까요?
${TREASURES[n].sell ? `금 ${fmt(gold)}에 팔려요.` : `보물은 가점 1당 금 ${fmt(TREASURE_RULES.sellPer)}에 팔려요. (가점 +${bonus} → 금 ${fmt(gold)})`}
판 보물은 세상으로 돌아가 다시 탐색에서 나올 수 있어요. 되돌릴 수 없어요.${warn}`)) return;
    await call('sellTreasure', { name: n });
  }; });
  if (S.unified && !IS_ADMIN) ['#gPouch', '#gTreasureFound', '#gDefense', '#gSiegeMode', '#gShop', '.gSell'].forEach(sel => document.querySelectorAll(sel).forEach(x => { x.disabled = true; x.onclick = null; })); // 시즌이 끝나면 구경·채팅만 (2026-11-02)
}

// 1초마다 바뀌는 부분만 고친다 (버튼을 다시 만들지 않아서 클릭이 씹히지 않는다)
function updateTurn() {
  const el = $('#turnLeft');
  if (el && (S.unified || S.paused)) el.parentElement.textContent = S.unified ? '(턴 멈춤)' : '(⏸ 관리자가 턴을 멈춤)';
  else if (el) el.textContent = fmtLeft(nextTurn(now()) - now());
}

// 명령 창 = 예약표. 칸을 고르고 아래 명령 버튼을 누르면 그 칸에 예약된다
// 증축 확인 창 (2026-11-08): 금이 많이 드는 명령이라 바로 예약하지 않고, 비용·바뀌는 것·얻는 것을 보여 준 뒤 예약한다
function expandConfirm() {
  const p = me(), at = cityAtSlot(p, slot), g0 = at.grade, g1 = g0 + 1, name = ['', '소성', '중성', '대도시', '수도'], E = RULES.expand;
  const head = `<h2>🏗 증축 <span class="dim small">· ${dateText(S.turn + 1 + slot)} (${fmtClock(slotTime(slot))}) 턴에 예약</span></h2>`;
  // 증축할 수 없는 성 (2026-11-08: 버튼이 늘 보이므로 이유를 알려 준다)
  if (at.faction !== p.faction || g0 >= expandTop(at)) {
    const cap = capitalOf(p.faction); // 수도 (2026-11-16, 시즌 8부터): 대도시 → 수도는 세력당 하나
    openModal(`${head}<p><b class="hi">${esc(at.name)}</b>: ${name[g0] || '?'}</p>
      <p>${at.faction !== p.faction ? '우리 세력 성이 아니라서 증축할 수 없어요.' : g0 >= 4 ? '이미 <b class="hi">수도</b>라서 더 증축할 수 없어요.' : capitalOn() && cap ? `우리 세력에 이미 수도(<b class="hi">${esc(cap.name)}</b>)가 있어서 수도로 증축할 수 없어요. 수도는 세력당 하나예요.` : '이미 <b class="hi">대도시</b>라서 더 증축할 수 없어요.'}</p>
      <p class="dim small exNote">농업·상업·방어·치안이 모두 최대치의 ${Math.round(E.ready * 100)}% 이상인 우리 소성·중성${capitalOn() ? '·대도시' : ''}을 한 단계 키울 수 있어요.${capitalOn() ? ' 수도는 세력당 하나라서, 수도가 있을 때 다른 대도시를 키우면 수도를 옮겨요(천도).' : ''}</p>
      <div class="modalBtns"><button data-close class="main">닫기</button></div>`);
    return;
  }
  const cs = S.cities[at.id] || {}, need = k => Math.ceil(devMax(g0, k) * E.ready), keys = expandKeys();
  const ready = expandReady(at);
  const cost = E.cost[g0], short = p.gold < cost;
  const moveCap = g0 === 3 && capitalOf(p.faction) && capitalOf(p.faction).id !== at.id; // 천도
  const again = g0 === 3 && (S.capitalBuilt || {})[p.faction], rw = again ? RULES.capital.moveReward : 1; // 세력의 두 번째 수도부터 보상 절반 (2026-11-17)
  const row = (label, a, b) => `<tr><th>${label}</th><td>${fmt(a)} → <b class="hi">${fmt(b)}</b></td></tr>`;
  const cond = keys.map(k => { const v = cs[k] || 0, ok = v >= need(k); return `<tr><th>${DOMESTIC[k].label}</th><td>${fmt(v)} / ${fmt(need(k))} ${ok ? '<span class="hi">✓</span>' : '<span class="bad">모자라요</span>'}</td></tr>`; }).join('');
  openModal(`${head}
    <p><b class="hi">${esc(at.name)}</b>: ${name[g0]} → <b class="hi">${name[g1]}</b></p>
    ${g0 === 3 && capitalOf(p.faction) && capitalOf(p.faction).id !== at.id ? `<p class="bad">👑 <b>천도</b>: 지금 수도 <b>${esc(capitalOf(p.faction).name)}</b>${josa(capitalOf(p.faction).name, '은는').slice(-1)} 대도시가 돼요. 대도시 최대치를 넘는 농업·상업·방어·치안·군량·수비대는 깎여요.</p>` : ''}
    <p class="exHead">조건 <span class="dim small">(최대치의 ${Math.round(E.ready * 100)}% 이상)</span></p><div class="exBody">
    <table class="stats exTable">${cond}</table></div>
    <p class="exHead">비용</p><div class="exBody">
    <p>내 금 <b class="hi">${fmt(cost)}</b> <span class="dim">(지금 ${fmt(p.gold)})</span>${short ? ' <span class="bad">· 모자라요</span>' : ''}</p></div>
    <p class="exHead">바뀌는 것(최대치)</p><div class="exBody">
    <table class="stats exTable">
      ${row('농업', devMax(g0, 'agri'), devMax(g1, 'agri'))}${row('상업', devMax(g0, 'comm'), devMax(g1, 'comm'))}
      ${row('방어', devMax(g0, 'wall'), devMax(g1, 'wall'))}${row('군량 창고', foodMax(g0), foodMax(g1))}
      ${row('수비대', RULES.guardMax[g0], RULES.guardMax[g1])}
    </table></div>
    <p class="exHead">보상</p><div class="exBody">
    <p>명성 <b class="hi">+${fmt(Math.round(E.merit[g0] * rw))}</b><br>통솔·무력·지력 경험치 각각 <b class="hi">+${Math.round(E.exp[g0] * rw)}</b>${again ? ' <span class="dim small">(우리 세력은 수도를 세운 적이 있어서 절반)</span>' : ''}</p></div>
    ${ready ? '' : '<p class="bad">지금은 조건이 모자라요. 예약은 할 수 있고, 실행하는 턴까지 채우면 증축돼요.</p>'}
    <p class="dim small exNote">실행하는 턴에도 내정이 모두 최대치의 ${Math.round(E.ready * 100)}% 이상이어야 하고, 금이 있어야 해요. 아니면 실패하고 금은 들지 않아요. 성을 빼앗겨도 등급은 그대로예요.</p>
    <div class="modalBtns"><button data-close>취소</button><button id="exOk" class="main">예약</button></div>`, () => {
    $('#exOk').onclick = () => { closeModal(); reserve({ cmd: 'expand' }); };
  });
}
// 명령 단추에 커서를 올리면 뜨는 짧은 요약 (2026-11-29 기획자). r_ = 재야일 때
const CMD_TIPS = {
  agri: '농업을 올려 군량 수확을 늘려요', comm: '상업을 올려 금 수입을 늘려요', tech: '기술을 올려요', wall: '성 방어를 올려요', peace: '치안을 올려요',
  draft: '병사를 모아요', attack: '이웃 성을 공격해요', move: '다른 성으로 옮겨요', siege: '병기를 만들어 부대에 갖춰요',
  destroy: '적 성 방어를 깎아요', rumor: '적 성 치안을 깎아요', spy: '적 성 사정을 엿봐요', sorcery: '적 성에 재해를 일으켜요',
  explore: '주변을 둘러보며 금·보물 등을 찾아요', train: '능력치 경험을 쌓아요', buyFood: '금으로 군량을 사요', transport: '다른 우리 성과 군량을 주고받아요',
  gift: '우리 세력 장수에게 금·보물을 줘요', expand: '성을 한 단계 키워요', levy: '백성에게서 금을 거둬요 (치안 하락)', supply: '어디에 있든 우리 성끼리 군량을 옮겨요', adminPouch: '관리자 · 특성을 바로 뽑아요',
  r_draft: '재야 병사를 모아요', chore: '소량의 금·명성과 무작위 능력치 경험을 얻어요', quest: '이 성 의뢰판에서 의뢰를 골라 맡아요', questDuel: '맡은 의뢰의 대결을 바로 시작해요', raid: '성을 약탈해 금·군량을 빼앗아요', enlist: '이 성 세력에 들어가요', rise: '빈 땅이나 도적 성에서 새 세력을 세워요',
};
function renderCommands() {
  const p = me();
  { const d = dateOf(S.turn); $('#nowDate').innerHTML = d.year < 0 ? `<span class="eraLong">${dateText(S.turn)}</span><span class="eraShort">${d.year}년 ${d.month}월</span>` : dateText(S.turn); $('#nowDate').innerHTML += `<span class="turnNo"> (${S.turn}턴)</span>`; } // 상단 (턴 수: 2026-12-13 기획자): 게임 속 지금 연월 (모바일은 기원전을 -203년처럼 짧게, 2026-11-07)
  $('#nowSeason').textContent = `시즌 ${S.season || 1}`; // 상단: 몇 번째 시즌
  $('#nowScenario').textContent = S.scenario || MAP.scenario || RULES.scenario; // 상단: 시나리오 이름 (예: 관도대전)
  const statName = k => STATS.find(s => s.key === k).name;
  // 명령 단추 아래 작은 글씨에는 금을 쓰지 않는다 (2026-11-03, 14px로 키우면서 한 줄에 들어가게). 금은 각 명령 창에 보인다 탐색만 예외: 창이 없어 단추에 금을 쓴다 (2026-11-04)
  const COOL = '이 칸은 쿨타임'; // 이 글씨가 붙은 단추는 휴대폰에서 흐리게 (작은 글씨를 숨기므로, 2026-11-07)
  const btn = (cmd, name, sub, dim = false) => (cmdOn(cmd, p) ? `<button data-cmd="${cmd}"${sub === COOL || dim ? ' class="cool"' : ''}>${name}${sub ? `<small>${sub}</small>` : ''}</button>` : '');
  const rows = p.queue.map((o, i) => `<li data-i="${i}" class="${i === slot ? 'sel' : ''}${o ? '' : ' idle'}${isNightTurn(slotTime(i)) ? ' night' : ''}${slowTurn(S.turn + 1 + i) ? ' slow' : ''}">
      <span class="t">${dateOf(S.turn + 1 + i).month}월${RULES.goldMonths.includes(dateOf(S.turn + 1 + i).month) ? '💰' : ''}${RULES.harvestMonths.includes(dateOf(S.turn + 1 + i).month) ? '🌾' : ''}</span>
      <span class="clock">${fmtClock(slotTime(i))}</span>
      <span class="what">${o ? esc(orderLabel(o, p)) : '대기'}</span>
      ${o ? `<button class="mini x" data-x="${i}" title="이 칸 비우기">✕</button>` : ''}</li>`).join('');
  const at = cityAtSlot(me(), slot);
  // 이 칸 때 가지고 있을 병종: 앞 칸에 징병 예약이 있으면 그 병종, 없으면 지금 병사가 있을 때만 지금 병종 ('병과 고정'은 이때만 보인다)
  const lockUnit = draftLockUnit(p, slot); // 수비대도 고정 대상 (2026-11-14)
  const lockStat = trainLockStat(p, slot); // '능력 고정'은 고정할 능력치가 있을 때만 보인다
  // 기타 명령: 모두 꺼져 있으면 제목도 숨긴다
  const plot = [btn('destroy', '파괴', '방어 낮추기'), btn('rumor', '유언', '치안 낮추기'), btn('spy', '첩보', '적 성 엿보기'),
    hasSorcery(p) ? btn('sorcery', '요술', sorceryBlocked(p, slot) ? COOL : `금 ${RULES.sorcery.gold}`) : ''].join(''); // 보물 태평요술서 (2026-12-07)
  const etc = [btn('explore', '탐색', `금 ${RULES.myGoldCost.explore}`),
    btn('train', '수련', trainBlocked(p, slot) ? COOL : trainLock && lockStat ? `${statName(lockStat)} 고정` : '능력치 경험'), btn('gift', '증여', giftBlocked(p, slot) ? COOL : '금·보물'), btn('buyFood', '군량 구매', `금 1 → 군량 ${foodPriceOf(p)}`), btn('transport', '군량 수송', '가져오기·보내기'), // 증여 (2026-11-28, 시즌 9부터)
    // 증축 (2026-11-08): 늘 보인다 (눌러서 조건·비용·보상을 언제든 볼 수 있게). 조건이 안 되면 흐리게, 예약은 확인 창에서 막는다
    (() => { const ok = at.faction === p.faction && expandReady(at), can = at.faction === p.faction && at.grade < expandTop(at); return btn('expand', '증축', ok ? `금 ${fmt(RULES.expand.cost[at.grade])}` : at.grade >= 4 ? '수도' : at.grade >= expandTop(at) ? '대도시' : '조건 부족', !can); })(), // 2026-11-16: 시즌 8부터 대도시 → 수도 (세력당 하나) // 2026-11-15 기획자: 조건이 모자라도 예약은 된다 (실행하는 턴에 확인)
    gTrait(p).supplyCmd && seasonNow() >= RULES.commander.supplyFromSeason ? btn('supply', '보급', isCommander(p) ? '대도독 칸에서' : '어디서든 성끼리', isCommander(p)) : '', // 보급관 (2026-12-13 기획자): 대도독 보급과 같음. 대도독이면 흐리게 (대도독 칸 단추를 쓴다, 위임·반납하면 다시 켜짐)
    (RULES.quest.gen.public || IS_ADMIN) ? `<button data-cmd="quest">의뢰<small>${RULES.quest.gen.public ? '금·명성 획득' : '관리자 · 시험'}</small></button>` : '', // 일반 장수 의뢰 (2026-12-20): 공개 전엔 관리자에게만
    IS_ADMIN ? btn('adminPouch', '특성 뽑기', '관리자 · 바로') : ''].join('');
  const oldQ = $('#queueBox .queue'), qTop = oldQ ? oldQ.scrollTop : 0; // 다시 그려도 예약표 스크롤 위치는 그대로
  // 칸 비우기·채우기 단추: PC는 예약표 아래, 휴대폰은 명령 단추 아래 (휴대폰은 예약표를 위에 붙여 두므로, 2026-11-07)
  const qBtns = `<p class="cmds two"><button class="qClear">칸 비우기</button><button class="qClearAll danger">모두 비우기</button></p>
    <p class="cmds one"><button class="qFill"${lastOrder ? '' : ' disabled'}>빈 칸 모두 채우기<small>${lastOrder ? `마지막 명령: ${esc(orderLabel(lastOrder, p))}` : '명령을 하나 넣으면 쓸 수 있어요'}</small></button></p>`;
  $('#queueBox').innerHTML = `
    <h2>명령 예약<button id="qTop" class="mini qTopBtn" title="바로 다음 턴 칸으로">▲ 다음 턴</button></h2>
    <p class="turnInfo">다음 턴 ${fmtClock(slotTime(0))} <span class="dim">(<b id="turnLeft"></b> 남음)</span>
      <span class="dim tiRule">· ${slowTurn(S.turn + 1) ? `첫 1년은 1턴 ${RULES.openSlow.turnLength / MIN}분` : `1턴 ${RULES.turnLength / MIN}분 = 1달 (밤 ${RULES.night.from}~${RULES.night.to}시는 ${RULES.night.turnLength / MIN}분)`}</span></p> <!-- 2026-12-05: 첫 1년엔 짧게 (넘침 방지) -->
    <ol class="queue">${rows}</ol>
    <div class="qBtnsWide">${qBtns}</div>
`;
  const ronin = isRonin(p); // 재야 명령 칸 (2026-11-16, 시즌 8부터)
  $('#cResign').hidden = ronin; // 재야는 떠날 세력이 없으니 하야 단추를 숨긴다 (2026-11-25)
  $('#commands').innerHTML = ronin ? `
    <h2>명령 <span class="dim small">· 재야</span></h2>
    <p class="sub">${dateText(S.turn + 1 + slot)} (${fmtClock(slotTime(slot))}) 에 넣을 명령 <span class="dim atCity">(${esc(at.name)}에서)</span></p>
    <p class="sub subRow">📜 예약 명령<span style="display:inline-flex;gap:10px">${roninArmyOn() && roninLockUnit(p, slot) ? `<label class="lockSw" title="켜 두면 모병을 누르자마자 지금 병종으로 예약해요"><input type="checkbox" id="draftLock"${draftLock ? ' checked' : ''}> 병과 고정</label>` : ''}</span></p>
    <div class="cmds cg-etc">
      ${(() => { // 능력 고정 체크박스 (2026-12-23 기획자): 맨 끝 오른쪽 칸. 자유 거병 기간엔 수련 바로 밑(군량 구매와 같은 줄), 아닐 땐 거병 밑 (style.css .trainLockCell)
        const cells = [btn('move', '이동', ''), roninArmyOn() ? btn('draft', '모병', draftLock && roninLockUnit(p, slot) ? `${roninLockUnit(p, slot)} 고정` : `금 ${RULES.myGoldCost.draft}`) : '', btn('explore', '탐색', `금 ${RULES.myGoldCost.explore}`), questBtns(p, btn), btn('chore', '소일', '소량의 금·명성'), btn('train', '수련', trainBlocked(p, slot) ? COOL : trainLock && lockStat ? `${statName(lockStat)} 고정` : "능력치 경험"), roninArmyOn() ? btn('buyFood', '군량 구매', `금 1 → 군량 ${foodPriceOf(p)}`) : '', (RULES.raid.off ? '' : btn('raid', '약탈', `명성 -${RULES.raid.merit}`)), freeRise() ? '' : btn('rise', '거병', emptyMode() && p.rose ? '이미 거병함' : `금 ${fmt(RULES.rise.gold)}`, emptyMode() && p.rose)].filter(Boolean) /* 2026-12-20 기획자: 거병을 같은 칸 묶음에 (능력 고정은 제목 줄로) */, ti = cells.findIndex(h => h.includes('data-cmd="train"'));
        if (ti >= 0 && lockStat) cells.push(`<label class="lockSw trainLockCell" title="켜 두면 수련을 누르자마자 지금 능력치로 예약해요"><input type="checkbox" id="trainLock"${trainLock ? ' checked' : ''}> 능력 고정</label>`);
        return cells.join('');
      })()}
    </div>

    <p class="sub">⚡ 즉시 실행</p>
    <div class="cmds cg-now">
      ${(() => { const here = cityById(p.city); return btn('enlist', '임관', here && here.faction ? esc(factionById(here.faction).name) : '빈 땅'); })()}${freeRise() ? btn('rise', '거병', p.rose ? '이미 거병함' : `금 ${fmt(freeForever() && (cityAtSlot(p, slot) || {}).faction === BANDIT.id ? RULES.rise.gold : RULES.empty.freeGold)}`, !!p.rose) : ''}${gTrait(p).levy ? btn('levy', '갈취', levyLeft(p) ? `${levyLeft(p)}턴 뒤` : `금 ${levyRange(p).map(fmt).join('~')}`, !!levyLeft(p)) : ''}
    </div>
    <div class="qBtnsM">${qBtns}</div>
` : `
    <h2>명령</h2>
    <p class="sub">${dateText(S.turn + 1 + slot)} (${fmtClock(slotTime(slot))}) 에 넣을 명령 <span class="dim atCity">(${esc(at.name)}에서)</span></p>
    <p class="sub">🌾 내정</p>
    <div class="cmds cg-dom">${Object.entries(DOMESTIC).map(([k, d]) => btn(k, d.name, statName(d.stat))).join('')}</div>
    <p class="sub subRow">⚔️ 군사${lockUnit ? `<label class="lockSw" title="켜 두면 징병을 누르자마자 지금 병종(수비대 포함)으로 예약해요"><input type="checkbox" id="draftLock"${draftLock ? ' checked' : ''}> 병과 고정</label>` : ''}</p>
    <div class="cmds cg-mil">
      ${btn('draft', '징병', draftLock && lockUnit ? `${lockUnit} 고정` : '통솔')}
      ${btn('attack', '출진', attackBlocked(p, slot) ? COOL : '이웃 성 공격')}
      ${btn('move', '이동', '')}
      ${btn('siege', '병기', '')}
    </div>
    <p class="sub">🎭 계략</p>
    <div class="cmds cg-plot">${plot}</div>
    ${etc ? `<p class="sub subRow">🎒 기타${lockStat && cmdOn('train', p) ? `<label class="lockSw" title="켜 두면 수련을 누르자마자 지금 능력치로 예약해요"><input type="checkbox" id="trainLock"${trainLock ? ' checked' : ''}> 능력 고정</label>` : ''}</p>
    <div class="cmds cg-etc">${etc}</div>` : ''}
    ${gTrait(p).levy ? `<p class="sub">⚡ 즉시 실행</p>
    <div class="cmds cg-now">${btn('levy', '갈취', levyLeft(p) ? `${levyLeft(p)}턴 뒤` : `금 ${levyRange(p).map(fmt).join('~')}`, !!levyLeft(p))}</div>` : ''}
    <div class="qBtnsM">${qBtns}</div>
`;
  if (freeRise() && !freeForever()) { const left = RULES.empty.freeTurns - S.turn; $('#commands h2').insertAdjacentHTML('afterend', `<p class="freeRiseBar${left <= 6 ? ' soon' : ''}" title="${dateText(RULES.empty.freeTurns)}까지">🚩 자유 거병 ${left}턴 남음</p>`); } // 자유 거병 남은 턴 (2026-12-19 기획자): 명령 제목과 날짜 줄 사이에 한 줄 + 얇은 구분선
  const dialogs = { quest: questDialog, questDuel: questDuelGo, levy: levyNowConfirm, raid: raidDialog, rise: riseDialog, enlist: enlistDialog, expand: expandConfirm, adminPouch: async () => { if (await call('adminPouch')) pouchDialog(); }, buyFood: buyFoodDialog, transport: transportDialog, supply: supplyDialog, gift: giftDialog, sorcery: sorceryDialog, siege: siegeDialog, shop: shopDialog, draft: draftDialog, attack: attackDialog, move: moveDialog, spy: spyDialog, train: trainDialog, destroy: () => plotDialog('destroy'), rumor: () => plotDialog('rumor') };
  if ($('#draftLock')) $('#draftLock').onchange = e => {
    draftLock = e.target.checked;
    try { localStorage.setItem(DRAFT_LOCK_KEY, draftLock ? '1' : '0'); } catch (err) { /* 이번만 */ }
    renderCommands();
  };
  if ($('#trainLock')) $('#trainLock').onchange = e => {
    trainLock = e.target.checked;
    try { localStorage.setItem(TRAIN_LOCK_KEY, trainLock ? '1' : '0'); } catch (err) { /* 이번만 */ }
    renderCommands();
  };
  $('#commands').querySelectorAll('button[data-cmd]').forEach(b => {
    const k = b.dataset.cmd;
    b.onclick = () => (dialogs[k] ? dialogs[k]() : reserve({ cmd: k }));
    if (k === 'supply' && isCommander(me())) b.disabled = true; // 보급관이 대도독이면 기타 → 보급은 끔 (대도독 칸 단추를 쓴다, 2026-12-13 기획자)
    const sk = keyOf(isRonin(me()) ? (EXTRA_CMDS.includes(k) ? 'r_extra' : 'r_' + k) : EXTRA_CMDS.includes(k) ? 'extra' : PLOT_EXTRA.includes(k) ? 'plotExtra' : k), tip = (isRonin(me()) && CMD_TIPS['r_' + k]) || CMD_TIPS[k]; b.title = tip || ''; // 2026-11-29 기획자: 커서를 올리면 짧은 요약만 (단축키는 단추 왼쪽 위에 보이니까) // PC 단축키 (☰ ⌨ 단축키에서 바꾼다)
    keyHint(b, sk);
  });
  for (const [c, id] of [['qFill', 'fill'], ['qClearAll', 'clearAll'], ['qClear', 'clear']]) document.querySelectorAll('.' + c).forEach(b => keyHint(b, keyOf(id))); // 예약표 단추도
  const q = $('#queueBox .queue'), sel = q.querySelector('li.sel');
  q.scrollTop = qTop;
  if (sel && sel.offsetTop < q.scrollTop) q.scrollTop = sel.offsetTop; // 고른 칸이 가려지면 보이게
  else if (sel && sel.offsetTop + sel.offsetHeight > q.scrollTop + q.clientHeight) q.scrollTop = sel.offsetTop + sel.offsetHeight - q.clientHeight;
  $('#queueBox').querySelectorAll('.queue li').forEach(li => { li.onclick = () => { slot = +li.dataset.i; renderCommands(); }; });
  $('#queueBox').querySelectorAll('[data-x]').forEach(b => { b.onclick = e => { e.stopPropagation(); clearSlot(+b.dataset.x); }; });
  const onAll = (sel, fn) => document.querySelectorAll(sel).forEach(b => { b.onclick = fn; });
  onAll('.qClear', () => clearSlot(slot, true));
  onAll('.qFill', () => { if (lastOrder) queueCall('fill', { order: lastOrder }, q => q.forEach((o, i) => { if (!o) q[i] = lastOrder; })); });
  onAll('.qClearAll', () => {
    if (!confirm('예약한 명령을 모두 비울까요?')) return;
    slot = 0;
    queueCall('clear', {}, q => q.fill(null));
  });
  $('#qTop').onclick = () => { slot = 0; renderCommands(); }; // PC·휴대폰: 바로 다음 턴 칸으로 (PC는 2026-11-10부터) (고른 칸이 보이게 예약표도 맨 위로)
  // 천하통일로 시즌이 끝나면: 단추는 평소 모양 그대로. 명령 단추는 창까지 열리지만 [예약]을 눌러도 아무 일도 없다 (seasonOver, 2026-11-11)
  // 예약표 단추(모두 비우기·빈 칸 채우기 등)는 눌러도 반응이 없다
  if (S.unified) {
    $('#queueBox').querySelectorAll('button').forEach(b => { b.onclick = null; });
    $('#queueBox').querySelectorAll('.queue li').forEach(li => { li.onclick = null; });
    $('#commands h2').insertAdjacentHTML('afterend', `<p class="hi">🏆 ${esc(factionById(S.unified.faction).name)} 세력 천하통일! 시즌이 끝나 턴이 멈췄어요. <button id="cResult" class="mini">결과 보기</button></p>`);
    $('#cResult').onclick = () => unifyDialog();
  }
  updateTurn();
}

// ===== 세력 채팅 (기획서 10장) =====
// 우리 세력끼리만, 최근 50개. 서버의 세계에 함께 저장된다 (화면은 1분마다 새로 받아 온다)
const CHAT_MAX = 50, CHAT_LEN = 100;
const chatOf = fid => (S.chat && S.chat[fid]) || [];
// 개국공신 훈장 (2026-10-27): 그 계정이 받은 횟수만큼 🎖 (서버가 S.medals에 { 계정 id: 개수 }로 준다)
// 훈장 그림: 금메달 + 빨강·흰색·파랑 끈 (8×9 도트, 2026-10-27 기획자가 고름)
const MEDAL = '<svg viewBox="0 0 8 9" shape-rendering="crispEdges"><rect x="1" y="0" width="2" height="3" fill="#c0392b"/><rect x="3" y="0" width="2" height="3" fill="#f0e0b0"/><rect x="5" y="0" width="2" height="3" fill="#2c4a8a"/><rect x="2" y="3" width="4" height="1" fill="#8a5a10"/><rect x="1" y="4" width="6" height="4" fill="#f2c230"/><rect x="2" y="8" width="4" height="1" fill="#b07a10"/><rect x="3" y="5" width="2" height="2" fill="#fff3a0"/><rect x="6" y="5" width="1" height="3" fill="#c08a10"/></svg>';
// 훈장 표시: 2개까지는 그림 그대로, 3개부터는 그림 하나에 개수 (자리를 덜 차지하게, 2026-10-31. 2026-11-11 × 뺌)
const medalBadge = n => (n ? `<span class="medal" title="훈장 ${n}개">${n >= 3 ? `${MEDAL}<small>${n}</small>` : MEDAL.repeat(n)}</span>` : '');
const medalOf = id => medalBadge((S && S.medals && S.medals[id]) || 0);
// 대도독 깃발 (2026-11-13, 시즌 7부터): 이름 바로 뒤에 🚩
const flagOf = id => (S && S.commanders && commanderOn() && Object.values(S.commanders).includes(id) && S.generals[id] && S.commanders[S.generals[id].faction] === id ? `<span class="cmdFlag" title="${cmdTitle()}">🚩</span>` : '');
// 채팅에 보이는 이름: 장수 이름(보낼 때 있던 성). 성이 적혀 있지 않은 예전 글은 그 장수가 지금 있는 성으로
// linkFaction을 주면, 그 세력에 이름이 같은 장수가 딱 한 명 있을 때만 이름을 눌러 정보 창을 볼 수 있다 (2026-11-01. 채팅에는 이름만 저장되어 있다)
const chatWho = (m, linkFaction) => {
  const g = allGenerals().find(x => x.name === m.name); // 훈장도 지금 장수에서 찾는다
  const c = cityById(m.city || (g && g.city));
  const f = g && FACES.find(x => x.id === g.face); // 닉네임은 장수 얼굴 색 (2026-10-30). 장수를 못 찾으면 기본 색
  const nm = f ? `<span style="color:${f.chat}">${esc(m.name)}</span>` : esc(m.name);
  const same = linkFaction ? allGenerals().filter(x => x.faction === linkFaction && x.name === m.name) : [];
  return (same.length === 1 ? `<button class="link chatName" data-gid="${esc(same[0].id)}">${nm}</button>` : nm) + (g ? flagOf(g.id) + medalOf(g.id) : '') + (c ? `<span class="dim">(${esc(c.name)})</span>` : '');
};
async function sendChat(text) {
  text = text.trim().slice(0, CHAT_LEN);
  if (!text || !(me().faction || isRonin(me()))) return;
  await call('chat', { text });
  renderChatList();
}
// 실시간 채팅: 우리 세력의 비밀 채널(S.chatTopic)을 듣고 있다가, 누가 글을 보내면 곧바로 채팅 목록에 붙인다.
// 글은 서버에도 저장되므로, 새로고침하거나 늦게 들어와도 지난 글이 보인다
let chatChannel = null, chatTopicNow = null;
function syncChatChannel() {
  const topic = (S && S.chatTopic) || null;
  if (topic === chatTopicNow) return;
  if (chatChannel) { sb.removeChannel(chatChannel); chatChannel = null; }
  chatTopicNow = topic;
  if (!topic || !sb) return;
  chatChannel = sb.channel(topic).on('broadcast', { event: 'msg' }, ({ payload: m }) => {
    if (!S || !me() || me().faction !== m.faction) return;
    S.chat = S.chat || {};
    const list = S.chat[m.faction] || (S.chat[m.faction] = []);
    if (list.some(x => x.t === m.t && x.name === m.name && x.text === m.text)) return; // 이미 받아 온 글
    list.push({ t: m.t, name: m.name, city: m.city, text: m.text, ...(m.letter ? { letter: m.letter } : {}) });
    const cap = IS_ADMIN ? 100 : CHAT_MAX; // 관리자는 서버가 100개씩 주므로 실시간 글이 와도 100개 유지 (2026-11-15: 새 글이 오면 50개로 줄던 문제)
    if (list.length > cap) list.splice(0, list.length - cap);
    if (!$('#game').hidden) renderChatList();
    if (m.letter && m.letter.dir === 'in') letterAlert();
    if (!m.letter && m.name !== me().name && mentionsMe(m.text, me())) letterAlert(); // @ 멘션 (2026-11-18): 서신과 같은 빨간 점·제목 (개수)
    if (m.letter && m.letter.dir === 'out') LETTER_UNTIL[m.letter.toGid ? 'G:' + m.letter.toGid : m.letter.other] = Date.now() + LETTER_GAP; // 같은 세력 누가 보냈으면 간격 동안 그 세력은 못 보낸다
  }).subscribe();
}
// 틀(입력칸)은 한 번만 만든다. 다시 그리면 한글 입력 중이던 글자가 깨지므로 그 뒤로는 목록만 고친다
function renderChat() {
  const box = $('#chat');
  if (!box.querySelector('.chatForm')) {
    box.innerHTML = `<h2>세력 채팅 <span class="dim" id="chatFaction"></span></h2>
      <p class="chatPin" hidden></p>
      <ul class="chatList"></ul>
      <form class="chatForm" autocomplete="off">
        <input type="text" id="chatInput" maxlength="${CHAT_LEN}" placeholder="우리 세력에게 한마디">
        <button type="submit">보내기</button>
        <button type="button" class="letterBtn" title="다른 세력에 외교 서신 보내기" aria-label="외교 서신">📜</button>
      </form>
      <p class="note">같은 세력 장수들끼리만 보여요. 새 글은 곧바로 떠요. (최근 ${CHAT_MAX}개)</p>`;
    box.querySelector('.chatList').onclick = e => {
      const r = e.target.closest('[data-reply]'); if (r) { letterDialog(r.dataset.reply, r.dataset.rname); return; }
      const b = e.target.closest('[data-gid]'); if (b) memberDialog(b.dataset.gid);
    };
    box.querySelector('.letterBtn').onclick = () => letterDialog();
    box.querySelector('.chatForm').onsubmit = e => {
      e.preventDefault();
      const input = $('#chatInput');
      sendChat(input.value);
      input.value = '';
    };
  }
  $('#chatFaction').textContent = me().faction ? `· ${factionById(me().faction).name}` : '· 재야'; // 재야 채팅 (2026-11-16)
  box.querySelector('.letterBtn').hidden = !me().faction && !(isRonin(me()) && roninOn()); // 재야도 세력에 개인 서신 (2026-12-19)
  const pin = (S.notices || {})[me().faction], pinEl = box.querySelector('.chatPin'); // 대도독 공지 (2026-11-13)
  if (pinEl) { pinEl.hidden = !pin; pinEl.innerHTML = pin ? `📌 ${esc(pin.text)} <span class="dim small">· 🚩 ${esc(pin.by)}</span>${isCommander(me()) ? ' <button class="mini x pinDel" title="공지 내리기">✕</button>' : ''}` : ''; }
  if (pinEl && !pinEl.onclick) pinEl.onclick = async e => { if (!e.target.closest('.pinDel') || !confirm('공지를 내릴까요?')) return; await call('noticeSet', { text: '' }); renderAll(); }; // 대도독은 고정 줄의 ✕로도 내린다 (2026-11-13)
  renderChatList();
}
// @ 멘션 (2026-11-18, 세력 채팅만): "@우리 세력 장수 이름"을 색으로 표시. 나를 부른 글은 줄 전체를 칠하고, 채팅 탭이 아니면 탭에 빨간 점
const mentionNames = p => (p && p.faction ? allGenerals().filter(x => x.faction === p.faction).map(x => x.name).sort((a, b) => b.length - a.length) : []);
const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const mentionRe = names => new RegExp('@(' + names.map(reEsc).join('|') + ')', 'g'); // 긴 이름부터: @두릅맨2가 @두릅맨으로 잘리지 않게
const mentionsMe = (text, p) => {
  const names = mentionNames(p);
  if (!names.length || !text || !text.includes('@')) return false;
  for (const m of text.matchAll(mentionRe(names))) if (m[1] === p.name) return true;
  return false;
};
function mentionHtml(text, p) {
  const names = mentionNames(p);
  if (!names.length || !text.includes('@')) return esc(text);
  let out = '', last = 0; // 원문에서 찾고, 조각마다 따로 esc (이름에 &·< 같은 글자가 있어도 안전)
  for (const m of text.matchAll(mentionRe(names))) {
    out += esc(text.slice(last, m.index)) + `<span class="mention${m[1] === p.name ? ' me' : ''}">${esc(m[0])}</span>`;
    last = m.index + m[0].length;
  }
  return out + esc(text.slice(last));
}
function renderChatList() {
  const ul = $('#chat .chatList'), p = me(), base = chatOf(p.faction || (isRonin(p) ? RULES.ronin.chat : null)); // 재야 채팅 (2026-11-16)
  const priv = !p.faction ? (p.log || []).filter(l => l.ltr).map(l => ({ t: l.ltr.at, name: p.name, text: l.ltr.text, letter: { priv: true, dir: l.ltr.dir, other: l.ltr.other, who: l.ltr.who } })) : []; // 재야 개인 서신 사본·답장: 내 채팅 목록에만 (2026-12-19)
  const list = priv.length ? [...base, ...priv].sort((a, b) => a.t - b.t) : base;
  if (priv.length) { const k = 'ltrSeen:' + p.id, last = Math.max(...priv.filter(m => m.letter.dir === 'in').map(m => m.t), 0); let seen = 0; try { seen = +localStorage.getItem(k) || 0; } catch (e) { /* */ } if (last > seen) { if (chatVisible()) { try { localStorage.setItem(k, String(last)); } catch (e) { /* */ } } else document.querySelector('#mTabs [data-tab=chat]').classList.add('dot'); } }
  ul.innerHTML = list.length
    ? list.map(m => m.letter ? letterLine(m, p) : `<li class="${m.name === p.name ? 'mine' : mentionsMe(m.text, p) ? 'atMe' : ''}"><span class="t">${fmtClock(m.t)}</span><span class="who">${chatWho(m, p.faction)}</span>${mentionHtml(m.text, p)}</li>`).join('')
    : '<li class="empty">아직 아무 말도 없어요. 첫마디를 남겨 보세요.</li>';
  ul.scrollTop = ul.scrollHeight; // 새 글이 보이게 맨 아래로
  checkMissedMentions(list, p);
}
// 못 본 멘션 (2026-11-18): 마지막으로 채팅을 본 뒤에 나를 부른 글이 목록(최근 50개)에 남아 있으면 들어왔을 때도 빨간 점.
// "본 시각"은 이 브라우저에 장수별로 적는다. 채팅이 보이는 동안(휴대폰 채팅 탭, PC는 늘) 맨 끝 글 시각으로 고친다
const chatSeenKey = p => 'chatSeen:' + p.id;
const chatVisible = () => !$('#game').hidden && ($('#mTabs').hidden || getComputedStyle($('#mTabs')).display === 'none' || $('#game').dataset.tab === 'chat');
function markChatSeen(list, p) {
  const last = list.length ? list[list.length - 1].t : 0;
  try { if (last > (+localStorage.getItem(chatSeenKey(p)) || 0)) localStorage.setItem(chatSeenKey(p), String(last)); } catch (e) { /* 저장 못 하는 브라우저 */ }
}
function checkMissedMentions(list, p) {
  if (!p || !p.faction) return;
  if (chatVisible()) { markChatSeen(list, p); return; }
  let seen = 0;
  try { seen = +localStorage.getItem(chatSeenKey(p)) || 0; } catch (e) { return; }
  if (list.some(m => !m.letter && m.t > seen && m.name !== p.name && mentionsMe(m.text, p))) document.querySelector('#mTabs [data-tab=chat]').classList.add('dot');
}

// 외교 서신 간격 (2026-11-05): 세력 id → 다시 보낼 수 있는 시각. 서버가 남은 ms를 주고, 같은 세력이 보낸 서신이 오면 새로 잰다
const LETTER_GAP = 3 * 60 * 1000; // 서버 api.js와 같게 (2026-11-05 5분 → 3분)
let LETTER_UNTIL = {};
// 외교 서신 (2026-11-03): 채팅 목록 안에 양피지 줄로. 받은 서신에는 [답장]
const fName = fid => { const f = factionById(fid); return f ? esc(f.name) : '?'; };
// 서신의 이름: 얼굴 색만 (어느 성에 있는지는 적지 않는다)
const letterWho = m => { const g = allGenerals().find(x => x.name === m.name), f = g && FACES.find(x => x.id === g.face); return f ? `<span style="color:${f.chat}">${esc(m.name)}</span>` : esc(m.name); };
function letterLine(m, p) {
  if (m.letter.admin) return `<li class="adminNote"><span class="t">${fmtClock(m.t)}</span><span class="who"><b class="adminName">부기</b></span>${esc(m.text)}</li>`; // 관리자 글 (2026-11-15)
  if (m.letter.sys) return `<li class="sysNote"><span class="t">${fmtClock(m.t)}</span>${esc(m.text)}</li>`; // 세력 알림 한 줄 (2026-11-13 대도독)
  const other = m.letter.other, sw = factionById(other) ? `<span class="swatch" style="background:${factionById(other).color}"></span>` : '';
  // 재야 개인 서신 (2026-12-19): priv = 재야 본인 목록에만 보이는 사본·답장, gid = 세력이 받은 재야의 서신, toGid = 군주가 재야에게 보낸 답장
  if (m.letter.priv) return m.letter.dir === 'in' ? `<li class="letter"><span class="t">${fmtClock(m.t)}</span>📜 ${sw}<b>${fName(other)}</b> 세력 ${esc(m.letter.who || '')}의 답장: ${esc(m.text)}</li>` : `<li class="letter out"><span class="t">${fmtClock(m.t)}</span>📜 ${sw}<b>${fName(other)}</b> 세력에 보낸 서신: ${esc(m.text)}</li>`;
  if (m.letter.gid) return `<li class="letter"><span class="t">${fmtClock(m.t)}</span>📜 <b>재야</b> ${letterWho(m)}의 서신: ${esc(m.text)}${isCommander(me()) || aideOf(me()) ? ` <button class="mini" data-reply="G:${esc(m.letter.gid)}" data-rname="${esc(m.name)}">답장</button>` : ''}</li>`;
  if (m.letter.toGid) return `<li class="letter out"><span class="t">${fmtClock(m.t)}</span>📜 <b>재야</b> ${esc(m.letter.toName || '')}에게 보낸 답장 (${letterWho(m)}): ${esc(m.text)}</li>`;
  return m.letter.dir === 'in'
    ? `<li class="letter"><span class="t">${fmtClock(m.t)}</span>📜 ${sw}<b>${fName(other)}</b> 세력 ${letterWho(m)}의 서신: ${esc(m.text)}${citiesOfFaction(other).length && me().faction ? ` <button class="mini" data-reply="${esc(other)}">답장</button>` : ''}</li>`
    : other === RULES.ronin.chat ? `<li class="letter out"><span class="t">${fmtClock(m.t)}</span>📜 <b>재야</b>에 보낸 서신 (${letterWho(m)}): ${esc(m.text)}</li>` // 재야 채팅에 보낸 서신 (2026-12-19)
    : `<li class="letter out"><span class="t">${fmtClock(m.t)}</span>📜 ${sw}<b>${fName(other)}</b> 세력에 보낸 서신 (${letterWho(m)}): ${esc(m.text)}</li>`;
}
// 받은 서신 알림 (2026-11-03): 휴대폰에서 채팅 탭이 아니면 탭에 빨간 점, 다른 브라우저 탭을 보고 있으면 제목에 (개수)
let unreadLetters = 0;
const BASE_TITLE = document.title;
function letterAlert() {
  if ($('#game').dataset.tab !== 'chat') document.querySelector('#mTabs [data-tab=chat]').classList.add('dot');
  if (document.hidden) document.title = `(${++unreadLetters}) ${BASE_TITLE}`;
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && unreadLetters) { unreadLetters = 0; document.title = BASE_TITLE; } });
// 서신 쓰기 창: 받을 세력(멸망하지 않은 다른 세력)을 고르고 100자까지. to를 주면 그 세력이 골라져 있다 (답장)
function letterDialog(to, toName) {
  const p = me(); if (!p) return;
  const ron = !p.faction && isRonin(p) && roninOn(); // 재야 개인 서신 (2026-12-19)
  if (!p.faction && !ron) return;
  const reply = to && to.startsWith('G:'); // 군주가 재야에게 답장
  const fs = reply ? [{ id: to, name: `재야 ${toName || ''}`, ron: true }] : MAP.factions.filter(f => f.id !== p.faction && citiesOfFaction(f.id).length);
  if (!reply && !ron && roninOn() && isCommander(p)) fs.push({ id: RULES.ronin.chat, name: '재야', ron: true }); // 재야 채팅에 서신 (2026-12-19 기획자): 군주만
  if (!fs.length) { alert('서신을 보낼 세력이 없어요.'); return; }
  openModal(`<h2>📜 외교 서신</h2>
    <p>${reply ? '이 재야 한 사람에게만 답장해요. 우리 세력 채팅에도 남아요.' : ron ? `세력에 서신을 보내요. 받는 세력 채팅에 남고, 내 채팅 목록에만 사본이 보여요 (재야 채팅엔 안 올라가요). 한 세력에는 ${LETTER_GAP / 60000}분, 전체로는 1분에 한 통이에요.` : ''}</p>${reply || ron ? '<p hidden>' : '<p>'}다른 세력에 서신을 보내요. 받는 세력 채팅과 우리 세력 채팅에 함께 남아요. 한 세력에는 우리 세력 전체에서 ${LETTER_GAP / 60000}분에 한 통만 보낼 수 있어요.</p>
    <div class="opts">${fs.map(f => { const left = (LETTER_UNTIL[f.id] || 0) - Date.now(), wait = left > 0; return `<label class="opt${wait ? ' dim' : ''}"><input type="radio" name="lto" value="${f.id}"${wait ? ' disabled' : f.id === to ? ' checked' : ''}>${f.ron ? '' : `<span class="swatch" style="background:${f.color}"></span>`}<b>${esc(f.name)}</b>${f.id === RULES.ronin.chat ? '<span class="dim small"> (재야 채팅, 군주만)</span>' : ''}${wait ? `<span class="r dim">${Math.ceil(left / 60000)}분 뒤</span>` : ''}</label>`; }).join('')}</div>
    <p><input type="text" id="letterText" maxlength="${CHAT_LEN}" placeholder="서신 내용 (${CHAT_LEN}자까지)" style="width:100%"></p>
    <div class="modalBtns"><button data-close>취소</button><button id="letterOk" class="main">보내기</button></div>`, box => {
    box.querySelector('#letterOk').onclick = async () => {
      const sel = box.querySelector('input[name=lto]:checked'), text = box.querySelector('#letterText').value.trim();
      if (!sel) { alert('받을 세력을 골라 주세요.'); return; }
      if (!text) { alert('서신 내용을 적어 주세요.'); return; }
      const fn = sel.value === RULES.ronin.chat ? '재야' : fName(sel.value);
      if (reply || ron ? !confirm(reply ? `${toName || '이 재야'}에게 답장을 보낼까요?` : `${fn} 세력에 서신을 보낼까요?`) : sel.value === RULES.ronin.chat ? !confirm(`재야 채팅에 서신을 보내면 ${LETTER_GAP / 60000}분 동안 우리 세력은 재야에 다시 서신을 보낼 수 없어요. 보낼까요?`) : !confirm(`${fn} 세력에 서신을 보내면 ${LETTER_GAP / 60000}분 동안 우리 세력 누구도 ${fn} 세력에 서신을 보낼 수 없어요. 보낼까요?`)) return;
      if (await call('letter', { to: sel.value, text })) { if (ron) for (const f of fs) LETTER_UNTIL[f.id] = Math.max(LETTER_UNTIL[f.id] || 0, Date.now() + 60000); /* 재야는 전체 1분에 한 통 */ LETTER_UNTIL[sel.value] = Date.now() + LETTER_GAP; closeModal(); renderChatList(); }
    };
  });
}

function renderLog() {
  $('#log').innerHTML = `<h2>기록</h2><ul>${(me().log || []).filter(l => !l.ltr).map(l => // 재야 개인 서신은 기록 창 말고 채팅 목록에 (2026-12-19)
    `<li class="${l.text.includes('\n') ? 'report' : ''}${l.all ? ' notice' : ''}"><span class="t">${fmtTime(l.t)}</span>${esc(l.text).replace(/\n/g, '<br>')}</li>`).join('')}</ul>`;
}

// map.js가 성 정보 창을 그릴 때 부르는 함수들
function homeCityId() { return S && MY_ID && me() ? me().city : null; }
// 최근 함락 아이콘 (2026-11-12, 시즌 7부터): 함락 뒤 captureRepeatTurns(5)턴 안에 다시 함락되면 농업·상업이 절반만 깎인다.
// 턴 T에 함락되면 T+1 ~ T+5 턴의 함락이 해당 → 지금 S.turn에서 남은 턴 = T + 5 - S.turn. PC는 마우스를 대면, 폰은 누르면 설명
let captureTipOpen = false;
function recentCaptureTip(c) {
  const rep = RULES.captureRepeatTurns, ct = S && S.cities[c.id] && S.cities[c.id].capturedTurn;
  const left = rep > 0 && ct != null ? ct + rep - S.turn : 0;
  return left > 0 ? `최근 함락된 성 · 앞으로 ${left}턴 안에 다시 함락되면 농업·상업이 절반만 깎여요` : '';
}
// 최근 계략 아이콘 (2026-11-16, 시즌 8부터): 유언·파괴를 맞고 3턴(RULES.plotRepeat.turns) 안이면 같은 계략 효과가 절반
const PLOT_TIP = [['rumorTurn', '유언', '💬'], ['destroyTurn', '파괴', '🔨']];
// 포위 아이콘 (2026-11-19, 시즌 8부터): 계략 아이콘과 같은 자리 · 같은 방식 (PC 마우스, 폰 누르기)
function besiegeTip(c) {
  const cs = S && S.cities[c.id], b = cs && cs.besieged, R = RULES.besiege;
  if (!b || !R || seasonNow() < R.fromSeason) return null;
  const hits = cs.besHits || [], last = hits.length ? Math.max(...hits) : b.since, left = Math.max(1, R.quiet - (S.turn - last));
  return { ic: '⛓', tip: `포위된 성 (${S.turn - b.since + 1}달째) · 모든 내정 효과 ×${R.devMul}, 매달 모든 부대 병사 -${Math.round(R.troopLoss[0] * 100)}~${Math.round(R.troopLoss[1] * 100)}% · ${left}달 더 공격받지 않으면 풀려요` };
}
function recentPlotTips(c) {
  const P = RULES.plotRepeat, cs = S && S.cities[c.id], bt = besiegeTip(c);
  if (!cs || !plotRepeatOn()) return bt ? [bt] : []; // 시즌 9부터 연속 감소가 없어서 아이콘도 안 띄움
  return (bt ? [bt] : []).concat(PLOT_TIP.map(([k, name, ic]) => { const left = cs[k] != null ? cs[k] + P.turns - S.turn : 0; return left > 0 ? { ic, tip: `최근 ${josa(name, '을를')} 맞은 성 · 앞으로 ${left}턴 안에 다시 ${josa(name, '을를')} 맞으면 효과가 절반이에요` } : null; }).filter(Boolean));
}
function recentCaptureIcon(c) { const tip = recentCaptureTip(c); return (tip ? ` <button class="link capIcon" data-captip title="${tip}">🔥</button>` : '') + recentPlotTips(c).map(t => ` <button class="link capIcon" data-captip title="${t.tip}">${t.ic}</button>`).join(''); }
// 폰에서 아이콘을 누르면 설명을 이웃 아래 한 줄로 (이름 칸은 좁아서)
// 성장 보너스 📈 설명 (2026-11-26 기획자): PC는 마우스를 올리면 툴팁, 폰은 누르면 아래 한 줄로 (🔥 아이콘과 같은 방식)
let cuTipOpen = false;
document.addEventListener('pointerdown', e => {
  if (!e.target.closest('[data-cutip]') || matchMedia('(hover: hover)').matches) return;
  cuTipOpen = !cuTipOpen;
  if (typeof renderGeneral === 'function') renderGeneral();
});
function recentCaptureRow(c) { if (!captureTipOpen) return ''; const tip = recentCaptureTip(c); return (tip ? `<tr class="wide"><td colspan="2" class="dim capTip">🔥 ${tip}</td></tr>` : '') + recentPlotTips(c).map(t => `<tr class="wide"><td colspan="2" class="dim capTip">${t.ic} ${t.tip}</td></tr>`).join(''); }
document.addEventListener('pointerdown', e => { // 성 정보는 1초마다 다시 그려져서 누르는 순간 처리 (📍와 같은 방식)
  if (!e.target.closest('[data-captip]') || matchMedia('(hover: hover)').matches) return; // PC는 툴팁(title)으로
  captureTipOpen = !captureTipOpen;
  if (typeof renderInfo === 'function') renderInfo();
});
function cityDetailRows(c) {
  if (!S) return '';
  const cs = S.cities[c.id];
  if (!cs) return '';
  const rows = [];
  const p = me();
  // 지키는 부대
  if (!c.faction) rows.push('<tr class="wide"><th>수비</th><td class="dim">없음 (공백지)</td></tr>');
  else {
    const defs = defendersOf(c);
    rows.push(`<tr class="wide"><th>수비</th><td>${defs.length ? defenseText(c, defs, '<br>', true) : '<span class="dim">방어부대 없음</span>'}</td></tr>`);
  }
  // 다른 세력 성의 지금 수치는 ? (서버가 보내지 않는다). 첩보가 유효하면 농업·상업·방어·치안이 온다
  // 치안이 낮으면 색으로 경고: 50 미만 주황 (수입·징병 감소), 20 미만 빨강 (징병 불가)
  const peaceCls = v => (v < RULES.peaceLow ? 'bad' : v < RULES.peaceOk ? 'warn' : '');
  // 복구 버프 (시즌 8부터, 2026-11-16): 농업·상업·방어가 성 처음 값보다 낮으면 색으로 (내정 효율 × 1.5)
  const RB = RULES.recoverBuff, recov = k => seasonNow() >= RB.fromSeason && RB.keys.includes(k) && cs[k] !== undefined && cs[k] < newCityState(c.grade)[k];
  const val = k => (cs[k] === undefined ? '?' : k === 'peace' && peaceCls(cs[k]) ? `<b class="${peaceCls(cs[k])}">${cs[k]}</b>` : recov(k) ? `<b class="recov" title="처음 값(${newCityState(c.grade)[k]})보다 낮아서 복구 중: 이 내정 효율 ×${RB.mult}">${cs[k]}</b>` : cs[k]);
  rows.push(...Object.keys(DOMESTIC).filter(cmdOn).map(k =>
    `<tr><th>${DOMESTIC[k].label}</th><td>${val(k)} <span class="dim">/ ${devMax(c.grade, k)}</span></td></tr>`));
  if (c.faction) rows.push(`<tr class="wide"><th>군량</th><td>${cs.food === undefined ? '?' : fmt(cs.food)} <span class="dim">/ ${fmt(foodMax(c.grade))}</span></td></tr>`);
  // 소속 장수 (2026-11-09): 그 성에 머무는 장수 목록, 눌러서 펼치고 접는다 (병력 많은 순, 이름을 누르면 장수 정보 창)
  // 우리 세력 성, 그리고 첩보가 유효한 다른 세력 성 (서버가 그 성 장수 정보를 모두 보내 준다)
  if (c.faction && ((p && p.faction && (c.faction === p.faction || cs.spied)) || cs.here || seeAll())) { // cs.here: 재야가 머무는 성 (2026-11-25) // 관리자는 모든 성 (2026-11-20)
    const list = allGenerals().filter(g => g.faction === c.faction && g.city === c.id).sort((a, b) => b.troops - a.troops || b.merit - a.merit);
    const ronins = allGenerals().filter(x => isRonin(x) && x.city === c.id).sort((a, b) => b.merit - a.merit); // 이 성의 재야 (2026-11-25 기획자: 목록 맨 끝에 '이름(재야)', 정원에는 안 셈)
    const open = cityMembersOpen && (list.length + ronins.length);
    const cap = seasonNow() >= RULES.crowdFromSeason ? RULES.crowdCap[c.grade] : 0, crowd = cap ? crowdRate(c.grade, list.length) : 1; // 성 정원 (2026-11-12, 시즌 7부터)
    // 표시는 전체 금 수입 기준 (2026-11-13 기획자): 기본 100은 안 줄어서 상업 몫 감소율보다 작다. 상업 수치를 모르면 상업 몫 기준
    // 시즌 8부터 금 수입 저점 (2026-11-16): 서버와 같은 식(goldIncome)으로, 그 세력 성의 상업을 모두 알 때만. 모르면 예전 식
    const facGold = () => { if (seasonNow() < RULES.goldFloor.fromSeason || !c.faction) return null; const v = citiesOfFaction(c.faction).map(x => (S.cities[x.id] || {}).comm); return v.length && v.every(x => x !== undefined) ? { n: v.length, avg: Math.round(v.reduce((s, x) => s + x, 0) / v.length) } : null; };
    const crowdCutPct = (comm, r) => { const fac = comm === undefined ? null : facGold(); if (fac) return Math.round((1 - goldIncome({ comm, peace: 100 }, 0, r, fac) / goldIncome({ comm, peace: 100 }, 0, 1, fac)) * 100); return Math.round((comm === undefined ? 1 - r : comm * RULES.goldPerComm * (1 - r) / (RULES.goldBase + comm * RULES.goldPerComm)) * 100); };
    const capText = cap ? ` <span class="${crowd < 1 ? 'warn' : 'dim'}" title="정원을 넘으면 이 성 장수 모두 금 수입(상업 몫)이 줄어요">/ 정원 ${cap}${crowd < 1 ? ` · 수입 -${crowdCutPct(cs.comm, crowd)}%` : ''}</span>` : '';
    rows.push(`<tr class="wide"><th>장수</th><td>${list.length + ronins.length ? `<button class="link" data-cm>${list.length}명${ronins.length ? ` · 재야 ${ronins.length}` : ''} ${open ? '▲' : '▼'}</button>` : '<span class="dim">없음</span>'}${capText}${open ? `<div class="cityMembers">${list.map(g =>
      `<button class="link${g.id === MY_ID ? ' mine' : ''}" data-gid="${esc(g.id)}">${esc(g.name)}</button>${flagOf(g.id)}`).concat(ronins.map(g => `<button class="link${g.id === MY_ID ? ' mine' : ''}" data-gid="${esc(g.id)}">${esc(g.name)}</button><span class="dim">(재야)</span>`)).join(' · ')}</div>` : ''}</td></tr>`); // 토글 바로 아랫줄에, 장수 이름끼리는 줄바꿈 없이 이어서 (2026-11-09 기획자)
  }
  { const mk = policyMark(c); if (mk) { const fx = policyFxText(mk === '🛡' ? 'def' : 'atk', (S.policy || {})[me().faction]); rows.push(`<tr class="wide"><th>방침</th><td>${mk} ${mk === '🛡' ? '방어할 성' : '공격 목표'}${fx ? ` <span class="dim">· ${fx}</span>` : ''}</td></tr>`); } } // 2026-11-13
  for (const k of Object.keys(EDICT)) if (edictMark(c).includes(EDICT[k].icon)) rows.push(`<tr class="wide"><th>${EDICT[k].name}</th><td>${EDICT[k].icon} ${k === 'rally' ? `${RULES.edict.rally.steps}칸까지 이동` : `농업·상업·축성 +${Math.round(RULES.edict.develop.mul * 100)}%`} <span class="dim">· ${edictRun(me().faction, k)}턴 남음</span></td></tr>`); // 2026-12-25
  if (cs.spied) rows.push(`<tr class="wide"><td colspan="2" class="dim">첩보 정보 · ${dateText(cs.spied)} 전까지</td></tr>`);
  if (seeAll() && S.intelAll && S.intelAll[c.id]) rows.push(...Object.entries(S.intelAll[c.id]).sort((x, y) => y[1] - x[1]).map(([fid, u]) => `<tr class="wide"><td colspan="2" class="dim">🔍 ${esc((factionById(fid) || {}).name || fid)} 첩보 · ${dateText(u)} 전까지</td></tr>`)); // 관리자: 모든 세력의 첩보 성공 (2026-11-22 기획자)
  return `<tr class="gap"><td colspan="2"></td></tr>${rows.join('')}`;
}
let cityMembersOpen = false; // 성 정보의 소속 장수 목록을 펼쳤는지 (다른 성을 눌러도 그대로)
// 📍 내 성 (2026-11-10): 성 정보는 1초마다 다시 그려져 click이 씹힐 수 있어서 누르는 순간(pointerdown) 처리한다
function goHomeCity() { const home = homeCityId() && MAP.cities.find(o => o.id === homeCityId()); if (home && selected !== home) { selected = home; render(); } }
document.addEventListener('pointerdown', e => { if (e.target.closest('#infoHome')) goHomeCity(); });
document.addEventListener('click', e => {
  if (!e.target.closest('#info')) return;
  if (e.target.closest('[data-cm]')) { cityMembersOpen = !cityMembersOpen; renderInfo(); return; }
  const b = e.target.closest('[data-gid]');
  if (b) memberDialog(b.dataset.gid);
});

// ===== 시작 =====
// map.js가 지도를 다 읽으면 부른다. 1. 들어와 있지 않으면 로그인 화면부터
async function onMapReady() {
  try { await serverInit(); } catch (e) { /* 서버가 안 되면 첫 화면에서 알려 준다 */ }
  // 로그인돼 있고 아이디도 정했으면 바로 게임으로, 아니면 첫 화면 (구글로 처음 왔으면 아이디 정하기)
  if (ME && ME.nickname) enterFlow(true); else showTitle(sb ? '' : '서버에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.');
}

// 2~5. 장수·세력이 있는지 보고 알맞은 화면으로 보낸다
// landing: 사이트에 막 들어왔을 때 (onMapReady). 이번 시즌 장수가 없으면 장수 만들기 대신 첫 화면에 머문다 (2026-11-20 기획자)
async function enterFlow(landing = false) {
  MY_ID = ME.id;
  try { localStorage.removeItem('sam2-save'); } catch (e) { /* 서버로 옮기기 전 브라우저 저장은 이제 안 쓴다 */ }
  const ok = await call('state');
  if (ok === null) return; // 시즌 준비 중: 이미 첫 화면으로 돌아갔다
  if (!ok) { showTitle('서버에서 세계를 받아 오지 못했어요. 잠시 뒤 다시 들어가 주세요.'); return; }
  renderLegend();
  if (ADMIN_TAB && IS_ADMIN) { showScreen('title'); openAdmin('ops'); return; } // showScreen: 로딩 그림을 내리고 메뉴를 보인다 (관리 페이지가 첫 화면을 덮는다) // 관리 탭: 관리자면 바로 관리 페이지 (아니면 평소처럼)
  if (TOUR_TAB) { enterTourTab(); return; } // 대회 탭: 장수가 없어도 관전은 된다
  // 2. 이번 시즌 내 장수가 없으면 → 7. 장수 생성
  if (!me()) { if (landing || resting) showTitle(); else showCreate(); return; }
  // 2.5 특성을 아직 안 골랐으면 → 금낭 (2026-10-27)
  if (!me().trait) { showTrait(); return; }
  // 3. 소속 세력이 없으면 → 4. 세력 선택 (재야는 게임 화면, 2026-11-16)
  if (!me().faction && !isRonin(me())) { showJoin(); return; }
  enterGame(); // 5. 메인 화면
}


$('#cStart').onclick = createGeneral;
$('#cRoll').onclick = () => { draft.base = rollStats(); renderCreateStats(); };
$('#tAge').onchange = $('#tAgree').onchange = updateGoogleBtn;
$('#tNickBox').onsubmit = e => { e.preventDefault(); submitNick(); };
$('#tNickCancel').onclick = logout;
// 제목줄 '땅' 낙관·'땅국지' 로고: 로그인한 채로 첫 화면으로 (2026-10-27)
const goMain = () => { if (ME && ME.nickname && $('#title').hidden) showTitle(); };
document.querySelectorAll('.toTitle').forEach(el => { el.onclick = goMain; });
$('#toMain').onclick = goMain; // 상단 바 [메인] 단추: 로고를 누르는 것과 같다
$('#tEnter').onclick = () => enterFlow();
$('#tLogout').onclick = logout;
$('#tWithdraw').onclick = openLeavePage; // 탈퇴: 안내 페이지부터 (2026-11-17)
$('#tRename').onclick = renameDialog;
$('#logout').onclick = logout;
$('#helpBtn').onclick = () => helpDialog2(); // 클릭 정보가 쪽 번호로 들어가지 않게. 새 도움말 전체 공개 (2026-11-27 기획자, 그 전엔 관리자만)
// 제목줄 ☰ 메뉴 (2026-10-28, 휴대폰·PC): 누르면 순위·관리·메인·로그아웃이 아래로 펼쳐진다. 메뉴 안 단추를 누르거나 바깥을 누르면 닫힌다
// 정보: 이번 시즌 장수가 없으면 흐리게 (2026-11-07, 그 전엔 숨김). 메인 화면에서 아직 세계를 안 받았으면 받아 와서 정한다
const menuRecordSync = () => { $('#adminBtn').hidden = !IS_ADMIN;  $('#keysBtn').hidden = !hotkeysOk(); syncPrepBtns(); $('#recordBtn').hidden = false; $('#recordBtn').disabled = !(S && me()); $('#rankBtn').disabled = !S || rankLocked(); };
const rankLocked = () => !!preparing && !IS_ADMIN; // 문이 닫혀 있으면 관리자 말고는 순위를 못 연다 (2026-11-13 기획자: 관리자 테스트가 보이지 않게)
$('#menuBtn').onclick = async e => {
  e.stopPropagation();
  menuRecordSync();
  const open = document.querySelector('header').classList.toggle('menuOpen');
  if (open && !S && !$('#title').hidden && ME && ME.nickname && !busy) { try { const d = await api('state'); if (d && d.view && !d.preparing && !d.banned) applyView(d); } catch (err) { /* 못 받으면 정보·순위는 흐린 채 */ } menuRecordSync(); }
};
// ☰ 메뉴 맨 위 [📊 정보] (2026-10-28): 누르면 내 장수의 기록 창 (서버가 g.record에 센다). 장수가 없으면 단추를 숨긴다
// 장수 기록 표의 줄 (내 기록 창·관리자 장수 창이 같이 쓴다). medals = 훈장 개수
const recordRows = (g, medals) => {
  const r = g.record || {}, n = k => fmt(r[k] || 0);
  return [['내정', `${n('domestic')}회`], ['징병', `${n('drafted')}명`], ['전투', `${n('battles')}회`], ['승전', `${n('wins')}회`], ['패전', `${n('losses')}회`],
    ['계략', `${n('plotOk')} / ${n('plotTry')}회 성공`], ['탐색', `${n('n_explore')}회`], ['사용한 금', `${n('goldSpent')}`], ['세력 변경', `${Math.max(0, (g.joins || 1) - 1)}회`], ['훈장', `${medals}개`]]
    .map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join('');
};
// 관리자: 장수 한 명의 정보와 제재 (2026-10-28). 관리자 보기 → 유저 목록에서 장수 이름을 누른다. back = 돌아갈 목록 (탭, 세력)
// 직위 (2026-12-11 기획자, 시즌 9부터): 서버가 계산해 준 이름을 명성 옆에 흐리게
const rankTag = g => (g && g.rankTitle ? ` <span class="dim">${esc(g.rankTitle)}</span>` : "");
function playerDialog(id, backTab = 'users', backF = null) { // 2026-11-08: 옆 칸 대신 가운데 팝업
  const g = S.generals[id];
  if (!g) return;
  const until = map => ((map || {})[id] > Date.now() ? map[id] : 0);
  const mute = until(S.mutes), ban = until(S.bans), t = GENERAL_TRAITS[g.trait], f = g.faction && factionById(g.faction);
  const queue = (g.queue || []).map((o, i) => o ? `<li><span class="dim">${i + 1}.</span> ${esc(orderLabel(o, g))}</li>` : '').join('') || '<li class="dim">없음</li>';
  const gear = Object.keys(SHOP).filter(k => gearCount(g, k)).map(k => `<span class="gear">${k} ${gearCount(g, k)}</span>`).join('') || '<span class="dim">없음</span>';
  const tre = treasuresOf(g).map(n => `<span class="treasure">💎${esc(n)} <span class="dim">${trLabel(n)}</span></span>`).join(' ');
  const statRows = STATS.map(st => `<tr><th>${st.name}</th><td class="num">${effStats(g)[st.key]}</td><td>${statBar(g.stats[st.key], effStats(g)[st.key], RULES.statMax)}</td><td class="dim small">${g.statExp && g.statExp[st.key] ? `경험 ${g.statExp[st.key]}/${expNeed(g.stats[st.key])}` : ''}</td></tr>`).join('');
  const sumStat = STATS.reduce((n, st) => n + effStats(g)[st.key], 0);
  // 제재한 뒤: 뒤의 목록(🔇·⛔ 표시)도 새로 그리고, 이 창도 새 상태로
  const again = () => { if (backTab === 'members') membersDialog(); else adminDialog(backTab, backF); playerDialog(id, backTab, backF); };
  const act = async (action, body, msg) => { if (!confirm(msg)) return; if (await call(action, { id, ...body })) again(); };
  openModal(`<div class="gHead"><div class="gFaceCol"><span id="pFace"></span>${medalOf(g.id)}</div><div>
      <p class="gname">${esc(g.name)}</p>
      <p class="dim">아이디 ${esc(ACCOUNTS[id] || '?')}</p>
      <table class="stats">
        <tr><th>세력</th><td>${f ? `<span class="swatch" style="background:${f.color}"></span>${esc(f.name)}` : '재야'} · ${g.city ? esc(cityById(g.city).name) : '-'}</td></tr>
        <tr><th>병력</th><td>${g.unitType ? `${g.unitType} ` : ''}${fmt(g.troops)} <span class="dim">/ ${fmt(troopsMax(g))}</span></td></tr>
        <tr><th>금</th><td>${fmt(g.gold || 0)}</td></tr>
        <tr><th>명성</th><td>${fmt(g.merit)}${rankTag(g)}</td></tr>
        <tr><th>특성</th><td>${t ? `${esc(t.name)} <span class="dim">(${t.tier})</span>` : '-'}</td></tr>
      </table>
    </div></div>
    <p class="exHead">능력치 <span class="dim small">· 합 ${sumStat}</span></p>
    <table class="stats pStats">${statRows}</table>
    <p class="exHead">장비 · 보물</p>
    <p>${gear}${tre ? ' ' + tre : ''}</p>
    <p class="exHead">예약</p>
    <ol class="pQueue">${queue}</ol>
    <p class="exHead">제재 <span class="dim small">(받은 사람의 기록에도 남아요)</span></p>
    <p>${mute ? `🔇 채팅 금지 ${fmtTime(mute)}까지` : ''}${mute && ban ? '<br>' : ''}${ban ? `⛔ 계정 정지 ${ban - Date.now() > 5 * 365 * 24 * HOUR ? '영구' : fmtTime(ban) + '까지'}` : ''}${mute || ban ? '' : '<span class="dim">없음</span>'}</p>
    <p><button id="pWarn">⚠ 경고</button> <button id="pKick"${g.faction ? '' : ' disabled'}>강제 하야</button></p>
    <p>채팅 금지: <button data-mute="1">1시간</button> <button data-mute="24">하루</button> <button data-mute="168">7일</button>${mute ? ' <button data-mute="0">풀기</button>' : ''}</p>
    <p>계정 정지: <button data-ban="1" class="danger">하루</button> <button data-ban="7" class="danger">7일</button> <button data-ban="3650" class="danger">영구</button>${ban ? ' <button data-ban="0">풀기</button>' : ''}</p>
    <details class="pRec"><summary class="exHead">기록</summary><table class="recTable">${recordRows(g, (S.medals || {})[id] || 0)}</table></details>
    <div class="modalBtns"><button data-close class="main">닫기</button></div>`, box => {
    box.classList.add('playerBox');
    box.querySelector('#pFace').replaceWith(faceCanvas(g.face || FACES[0].id));
    $('#pWarn').onclick = async () => {
      const text = prompt(`${g.name}에게 보낼 경고 (100자까지, 그 장수의 기록에 남아요)`, '비매너 행위로 경고합니다.');
      if (text && text.trim() && await call('adminWarn', { id, text })) again();
    };
    $('#pKick').onclick = () => act('adminKick', {}, `${g.name}을(를) 세력에서 쫓아낼까요?\n하야처럼 병력은 해산하고, 그 세력에는 한동안 다시 못 들어가요.`);
    box.querySelectorAll('[data-mute]').forEach(b => { b.onclick = () => act('adminMute', { hours: +b.dataset.mute }, +b.dataset.mute ? `${g.name}의 채팅을 ${b.textContent} 동안 막을까요?` : '채팅 금지를 풀까요?'); });
    box.querySelectorAll('[data-ban]').forEach(b => { b.onclick = async () => {
      const days = +b.dataset.ban;
      if (!days) return act('adminBan', { days }, '계정 정지를 풀까요?');
      const reason = askBanReason(g.name, b.textContent);
      if (reason !== null && await call('adminBan', { id, days, reason })) again();
    }; });
  });
}

function recordDialog() {
  const g = S && me();
  if (!g) return;
  openModal(`<h2>📊 ${esc(g.name)}의 기록</h2>
    <table class="recTable">${recordRows(g, S.myMedals || 0)}</table>
    <div class="modalBtns"><button data-close class="main">닫기</button></div>`);
  $('#modalBox').classList.add('recBox');
}
$('#recordBtn').onclick = recordDialog;
// ☰ 메뉴 [♪ 음악] (2026-11-07): 배경 음악 켜기·끄기. 내 장수 명성 1,000 미만 역사풍(history), 1,000~2,000 출정(march, 2026-11-07), 2,000 이상 웅장풍(epic).
// 곡은 audio/bgm_*.wav (preview/bgm/make_midi.js로 작곡 → tools/save_bgm.js로 녹음). 처음 켤 때만 받아 온다.
// 들어올 때마다 항상 꺼진 채로 시작한다 (2026-11-07 기획자: 켠 상태를 기억하지 않는다)
const BGM = { on: false, ctx: null, gain: null, src: null, song: null, bufs: {}, loading: null };
const BGM_MERIT = 2000, BGM_MARCH = 1000;
// 메인 화면~장수 생성·특성·세력 선택(과 명예의 전당)에서는 첫 화면 곡 title (2026-11-07). 게임 화면에서는 명성에 따라
const BGM_TITLE_SCREENS = ['title', 'hofPage', 'leavePage', 'create', 'trait', 'join'];
// 2026-11-08: 첫 화면 곡과 명성 0~1,000 곡을 맞바꿈 (첫 화면 → history, 게임 명성 1,000 미만 → title)
// 2026-11-08 파일 이름을 쓰임새대로: title(첫 화면들) · game1(명성 1,000 미만) · game2(1,000~2,000) · game3(2,000 이상) · mini(미니게임)
// 천하통일 곡 (2026-11-17 기획자): 통일되면 누구에게나 어느 화면에서든 audio/ending.mp3 (기획자 파일). 다른 곡보다 작게 녹음돼서 1.7배
const BGM_FILE = { ending: 'audio/ending.mp3' }, BGM_SONG_GAIN = { ending: 1.7 };
const bgmWant = () => { if (BGM.force) return BGM.force; if (resting || (S && S.unified)) return 'ending'; /* 시즌을 쉬는 동안에도 천통 곡 (2026-12-28 기획자) */ if (BGM_TITLE_SCREENS.some(id => $('#' + id) && !$('#' + id).hidden)) return 'title'; const m = S && me() ? me().merit : 0; return m >= BGM_MERIT ? 'game3' : m >= BGM_MARCH ? 'game2' : 'game1'; };
const bgmLabel = () => { $('#bgmBtn').textContent = BGM.on ? '♪ 음악 끄기' : '♪ 음악 켜기'; };
async function bgmPlay(song) {
  if (!BGM.ctx) {
    BGM.ctx = new (window.AudioContext || window.webkitAudioContext)();
    BGM.gain = BGM.ctx.createGain(); BGM.gain.gain.value = 0.15; /* 음량 15% (2026-11-14 기획자: 20 → 15, 미니게임 곡은 minigame.html BATTLE_VOL 그대로. 2026-11-08 모든 곡 20%로 통일. 2026-11-07 40% → 35% → 30% → 25%) */ BGM.gain.connect(BGM.ctx.destination);
  }
  if (BGM.ctx.state === 'suspended' && !BGM.hold) await BGM.ctx.resume(); // 미니게임 중에는 멈춘 채로
  if (BGM.song === song && BGM.src) return;
  BGM.song = song;
  if (!BGM.bufs[song]) BGM.bufs[song] = fetch(BGM_FILE[song] || `audio/bgm_${song}.wav`).then(r => r.arrayBuffer()).then(b => BGM.ctx.decodeAudioData(b));
  let buf;
  try { buf = await BGM.bufs[song]; } catch (e) { delete BGM.bufs[song]; BGM.song = null; return; }
  if (!BGM.on || BGM.song !== song) return; // 받는 동안 끄거나 곡이 바뀌었다
  const old = BGM.src, now = BGM.ctx.currentTime;
  if (old) { old.fade.gain.setValueAtTime(old.fade.gain.value, now); old.fade.gain.linearRampToValueAtTime(0, now + 1.5); old.stop(now + 1.6); } // 곡 바꿀 때 1.5초 겹쳐 넘긴다
  const s = BGM.ctx.createBufferSource(), fade = BGM.ctx.createGain();
  s.buffer = buf; s.loop = true; s.fade = fade;
  fade.gain.setValueAtTime(0, now); fade.gain.linearRampToValueAtTime(BGM_SONG_GAIN[song] || 1, now + (old ? 1.5 : 0.3));
  s.connect(fade).connect(BGM.gain); s.start(now);
  BGM.src = s;
}
function bgmStop() {
  if (BGM.src) { try { BGM.src.stop(); } catch (e) { /* 이미 멈춤 */ } BGM.src = null; }
  BGM.song = null;
}
function bgmSet(on) {
  BGM.on = on;
  bgmLabel();
  if (on) bgmPlay(bgmWant()); else bgmStop();
}
// 미니게임 창이 열려 있는 동안 배경음악을 멈췄다가, 닫으면 이어서 튼다 (2026-11-08)
function bgmHold(on) {
  BGM.hold = on;
  if (!BGM.ctx) return;
  if (on) BGM.ctx.suspend(); else if (BGM.on) BGM.ctx.resume();
}
function bgmSync() { if (BGM.on && BGM.ctx && BGM.song !== bgmWant()) bgmPlay(bgmWant()); }
$('#bgmBtn').onclick = () => bgmSet(!BGM.on);

// ☰ 메뉴 [🤖 물어보기] (2026-11-19): 규칙을 AI에게 묻는다. 서버(aiAsk)가 게임 안에서 찾을 수 있는 자료만 보고 대답한다. 하루 10번 (서버 AI.perDay)
// 채팅 모양 (2026-11-19 기획자): 말풍선으로 주고받고, 최근 3번의 질문·답을 같이 보내 이어서 물을 수 있다. 대화는 이 페이지를 연 동안만 남는다
// 제갈량 (2026-11-19 기획자): 초려에서 부채를 부치는 제갈량 도트 GIF 4장(img/ai/zhuge.gif, tools/make_zhuge_gif.js) + "~하오"체. 말투는 서버 index.ts AI_SYSTEM
// AI_PUBLIC(파일 맨 위): 모두에게 공개 여부. 서버 index.ts AI.public도 같이 바꾼다
const AI_SCENE = false; // 초려 제갈량 GIF (2026-11-19 기획자: 지금은 숨김). true로 바꾸면 창 위에 다시 보인다
const AI_CHAT = []; // { q, a } 주고받은 대화 (새로고침하면 비워진다)
$('#aiBtn').onclick = () => {
  document.querySelector('header').classList.remove('menuOpen');
  openModal(`<h2>🪶 제갈량에게 묻기</h2>
    ${AI_SCENE ? '<img class="aiScene" src="img/ai/zhuge.gif" alt="초려에서 부채를 부치는 제갈량">' : ''}
    <p class="dim small">도움말·패치노트를 읽은 AI 제갈량이에요. 틀릴 수 있으니 중요한 건 도움말에서 다시 확인해 주세요.</p>
    <div id="aiLog" class="aiLog"></div>
    <div class="aiInput"><textarea id="aiQ" maxlength="200" rows="2" placeholder="예) 치안이 낮으면 어떻게 돼?"></textarea><button id="aiGo" class="main">보내기</button></div>
    <div class="modalBtns"><span id="aiLeft" class="dim small btnLeft" style="align-self:center"></span><button data-close>닫기</button></div>`, box => {
    box.classList.add('aiBox');
    const log = box.querySelector('#aiLog'), q = box.querySelector('#aiQ'), go = box.querySelector('#aiGo'), left = box.querySelector('#aiLeft');
    // 제갈량 말풍선 왼쪽에 얼굴 (2026-12-09 기획자: img/ai/zhuge_bust2.png, 도트 그림에서 얼굴만 자름). 이름표는 CSS(.aiMsg.bot::before)
    const bubble = (who, text) => {
      const d = document.createElement('div'); d.className = 'aiMsg ' + who; d.textContent = text;
      if (who.startsWith('bot')) { const row = document.createElement('div'); row.className = 'aiRow'; row.innerHTML = '<img class="aiFace" src="img/ai/zhuge_bust2.png" alt="제갈량">'; row.appendChild(d); log.appendChild(row); }
      else log.appendChild(d);
      log.scrollTop = log.scrollHeight; return d;
    };
    const toSys = (d, text) => { const row = d.parentNode; if (row && row.classList.contains('aiRow')) row.replaceWith(d); d.className = 'aiMsg sys'; d.textContent = text; }; // 오류 문구는 얼굴 없이 가운데
    const setLeft = n => { if (typeof n === 'number') left.textContent = n < 0 ? '관리자 · 횟수 제한 없음' : `오늘 남은 질문 ${n}번`; }; // -1 = 관리자
    bubble('bot', '어서 오시오. 누추한 초려까지 걸음하였구려.\n규칙이든 셈이든, 궁금한 것이 있으면 물어보시오.');
    for (const m of AI_CHAT) { bubble('me', m.q); bubble('bot', m.a); }
    api('aiAsk', { peek: true }).then(d => { if (d && !d.error) setLeft(d.left); }).catch(() => {});
    const ask = async () => {
      const text = q.value.trim();
      if (!text || go.disabled) return;
      q.value = ''; go.disabled = true;
      bubble('me', text);
      const wait = bubble('bot wait', '(부채를 천천히 부치며 생각 중…)');
      try {
        const d = await api('aiAsk', { q: text, history: AI_CHAT.slice(-3) });
        if (d && !d.error) { wait.className = 'aiMsg bot'; wait.textContent = d.a; AI_CHAT.push({ q: text, a: d.a }); }
        else toSys(wait, (d && d.error) || '대답을 받지 못했어요.');
        if (d) setLeft(d.left);
      } catch (e) { toSys(wait, '서버에 연결하지 못했어요.'); }
      log.scrollTop = log.scrollHeight;
      go.disabled = false; q.focus();
    };
    go.onclick = ask;
    q.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); ask(); } }; // 엔터 = 보내기 (한글 조합 중엔 안 보냄), Shift+엔터 = 줄바꿈
    q.focus();
  });
};
// 관리자 임시 (2026-11-17 기획자): 천통이 아니어도 천하통일 곡을 게임과 같은 음량으로 듣기. 다시 누르면 원래 곡으로
$('#bgmTestBtn').onclick = () => {
  BGM.force = BGM.force ? null : 'ending';
  $('#bgmTestBtn').textContent = BGM.force ? '♪ 미리듣기 끄기' : '♪ 천통 음악 미리듣기';
  if (BGM.force && !BGM.on) bgmSet(true); else if (BGM.on) bgmPlay(bgmWant());
};
try { localStorage.removeItem('ddang-bgm'); } catch (e) { /* 예전 판이 기억해 둔 값 지우기 */ }
document.addEventListener('click', () => document.querySelector('header').classList.remove('menuOpen'));
// 휴대폰에서 PC 버전으로 보기 ↔ 모바일 버전으로 돌아오기 (2026-10-28). 고른 것은 이 브라우저에 기억하고 새로 연다 (index.html 맨 위에서 화면 너비를 정한다)
const setPcMode = on => { try { if (on) localStorage.setItem('ddang-pc', '1'); else localStorage.removeItem('ddang-pc'); } catch (e) { /* 저장 못 하면 이번만 */ } location.reload(); };
$('#pcBtn').onclick = () => setPcMode(true);
$('#mobileBtn').onclick = () => setPcMode(false);
$('#adminBtn').onclick = async () => { document.querySelector('header').classList.remove('menuOpen'); if (!S) await call('state'); if (IS_ADMIN) openAdmin('ops'); }; // 첫 화면에서는 세계를 먼저 받는다 (tAdmin과 같게, 2026-11-19)
$('#tAdmin').onclick = async () => { if (!S) await call('state'); if (IS_ADMIN) openAdmin('ops'); }; // 첫 화면의 관리 단추 (세계를 아직 안 받았으면 먼저 받는다)
$('#adminClose').onclick = () => { if (ADMIN_TAB) { location.href = location.pathname; return; } closeAdmin(); }; // 관리 탭에서는 이 탭을 게임 화면으로
if (ADMIN_TAB) { $('#adminNewTab').hidden = true; $('#adminClose').textContent = '‹ 게임으로'; }
$('#adminNewTab').onclick = () => window.open(location.pathname + '?admin', 'ddangAdmin'); // 같은 이름이라 여러 번 눌러도 탭 하나
$('#cResign').onclick = resignDialog;
$('#cDelete').onclick = deleteGeneralDialog;
$('#rankBtn').onclick = () => { if (RANK_PUBLIC || IS_ADMIN) rankDialog(); };
outsideClose($('#modal'), closeModal);
document.addEventListener('keydown', e => { if (e.key !== 'Escape' || keyWait) return; if (document.getElementById('pickMap')) closePickMap(); else if (closeOfficeInfo()) { /* 관직 창 위 세력 장수 팝업만 닫는다 */ } else if (!$('#modal').hidden) { if (officeDirty() && !confirm('바뀐 내용을 저장하지 않고 닫을까요?')) return; officeDraft = null; closeModal(); } }); // 관직 창: 바뀐 게 있으면 확인 (2026-12-16) // 지도 팝업이 열려 있으면 그것만 닫는다 (2026-11-10)

// ===== 단축키 (PC, 2026-11-07) =====
// 키는 e.code(자판 위치)로 본다: 한글 입력 상태여도 Q는 Q로 동작한다. ☰ 메뉴 [⌨ 단축키]에서 바꾸고, 이 브라우저에만 기억한다
// 단축키 기능 스위치 (2026-11-07 기획자: 더 다듬을 때까지 숨김). true로 바꾸면 ☰ 메뉴 단추와 키가 다시 살아난다
const HOTKEYS_PUBLIC = true; // 모두에게 켜기
const hotkeysOk = () => HOTKEYS_PUBLIC || IS_ADMIN; // 2026-11-22 기획자: 시험용으로 관리자 계정에만 켠다
const KEYS_KEY = 'ddang-keys';
const KEY_ACTIONS = [ // [이름, 기본 키, 그룹]
  ['up', '위 칸', 'ArrowUp', '예약표'], ['down', '아래 칸', 'ArrowDown', '예약표'], ['top', '다음 턴 칸으로', 'Home', '예약표'], ['clear', '칸 비우기', 'Delete', '예약표'], ['clearAll', '모두 비우기', 'KeyZ', '예약표'], ['fill', '빈 칸 모두 채우기', 'KeyC', '예약표'],
  ['agri', '농업', 'KeyQ', '내정'], ['comm', '상업', 'KeyW', '내정'], ['wall', '축성', 'KeyE', '내정'], ['peace', '치안', 'KeyR', '내정'],
  ['draft', '징병', 'KeyA', '군사'], ['attack', '출진', 'KeyS', '군사'], ['move', '이동', 'KeyD', '군사'], ['siege', '병기', 'KeyF', '군사'],
  ['destroy', '파괴', 'KeyT', '계략'], ['rumor', '유언', 'KeyY', '계략'], ['spy', '첩보', 'KeyU', '계략'], ['plotExtra', '추가 명령', 'KeyI', '계략'], // 2026-12-07 기획자: 계략 추가 명령 = 요술 (보물)
  ['train', '수련', 'KeyG', '기타'], ['gift', '증여', 'KeyH', '기타'], ['buyFood', '군량 구매', 'KeyJ', '기타'], ['transport', '군량 수송', 'KeyK', '기타'] /* 2026-12-19 기획자: 구매 J·수송 K (단추 순서대로) */, ['expand', '증축', 'KeyV', '기타'], ['quest', '의뢰', 'KeyB', '기타'], ['extra', '추가 명령', 'KeyN', '기타'], /* 2026-12-20 기획자: 증축 V·의뢰 B(일반 장수 의뢰)·추가 N */ /* 2026-12-10 기획자: 수련 G·증여 H·군량 구매 K·수송 J·증축 B·추가 N (단추 순서, 음악은 M 그대로) */ /* 2026-11-28 기획자: 기타 GHJKL = 단추 순서 (군량 구매·수송·증여·증축·추가 명령) */ // 2026-11-28 기획자: 기타 GHJK (시즌 9에 없어진 탐색·수련은 단축키 항목에서 뺌) // 특성으로 생기는 명령 (지금은 갈취). 새로 생기면 EXTRA_CMDS에 넣는다
  ['r_move', '이동', 'KeyQ', '재야'], ['r_draft', '모병', 'KeyW', '재야'], ['r_explore', '탐색', 'KeyE', '재야'], ['r_quest', '의뢰', 'KeyR', '재야'], ['r_chore', '소일', 'KeyA', '재야'], /* 2026-12-18 기획자: 이동Q 모병W 탐색E 의뢰R / 군량A 수련S 임관D 거병F */ // 재야 전용 (2026-11-25 기획자: QWERASDF, 2026-11-28 단추 순서 바꿈, 2026-12-10 수련 R 껴넣고 의뢰 T)
  ['r_train', '수련', 'KeyS', '재야'], ['r_buyFood', '군량 구매', 'KeyD', '재야'], ['r_enlist', '임관', 'KeyF', '재야'], ['r_rise', '거병', 'KeyG', '재야'], ['r_extra', '추가 명령', 'KeyH', '재야'] /* 2026-12-19 기획자: 의뢰R 소일A 수련S 군량D / 임관F 거병G 추가H */ /* 2026-12-19 기획자: 재야 갈취 */, ...(RULES.raid.off ? [] : [['r_raid', '약탈', '', '재야']]),
  ['home', '내 성 보기', 'Space', '기타 화면'], ['chat', '채팅 입력', 'Slash', '기타 화면'], ['letter', '외교 서신', 'Quote', '기타 화면'], ['music', '음악 켜기·끄기', 'KeyM', '기타 화면'], // 2026-11-22 기획자
];
const KEY_GROUP = Object.fromEntries(KEY_ACTIONS.map(a => [a[0], a[3]]));
const KEY_SHARED = ['예약표', '기타 화면'];
const keySide = id => (KEY_SHARED.includes(KEY_GROUP[id]) ? 'both' : KEY_GROUP[id] === '재야' ? 'ronin' : 'faction'); // 2026-11-25
const keysClash = (a, b) => { const x = keySide(a), y = keySide(b); return x === 'both' || y === 'both' || x === y; };
const EXTRA_CMDS = ['levy', 'supply']; // 보급관 보급 (2026-12-13)
const PLOT_EXTRA = ['sorcery']; // '계략 - 추가 명령' 키가 누르는 명령 (보물 태평요술서 → 요술, 2026-12-07) // '추가 명령' 키가 누르는 특성 명령 (이게 일상이야 → 갈취)
let KEYMAP = {}; // 동작 → 키
function loadKeys() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEYS_KEY) || '{}') || {}; } catch (e) { /* 기본값 */ }
  // 2026-11-28 기타 키 GHJK로 바꿈: 저장된 값이 옛 기본값 그대로면 새 기본값을 쓴다 (직접 바꾼 키는 그대로)
  // 2026-12-19 기획자: 군량 구매 K → J, 수송 J → K (옛 기본값 그대로면 새 기본값)
  const OLD_ETC = { buyFood: ['KeyG', 'KeyJ', 'KeyK'], transport: ['KeyV', 'KeyH', 'KeyB', 'KeyJ'], expand: ['KeyJ', 'KeyK', 'KeyN', 'KeyB'], extra: ['KeyK', 'KeyL', 'KeyM'], gift: ['KeyL', 'KeyJ'], music: ['KeyK'], r_quest: ['KeyT'], r_train: ['KeyR'], r_buyFood: ['KeyS', 'KeyA'], r_raid: ['KeyA'], r_enlist: ['KeyD'], r_rise: ['KeyF'], r_extra: ['KeyG'] }; // 2026-12-19 소일 A 껴넣음 // 2026-12-10 재야 수련 R 껴넣음 → 의뢰가 옛 기본값 R이면 T로 // 2026-12-10 한 번 더 바꿈 (수련 G·증여 H·구매 K·수송 J·증축 B·추가 N, 음악 M): 옛 기본값 그대로면 새 기본값으로 // 2026-11-28 GHJKL로 한 번 더 바꿈 (증축 J→K, 추가 명령 K→L, 증여 L→J)
  for (const [id, olds] of Object.entries(OLD_ETC)) if (olds.includes(saved[id])) delete saved[id];
  KEYMAP = Object.fromEntries(KEY_ACTIONS.map(([id, , def]) => [id, id in saved ? saved[id] : def]));
}
function saveKeys() { try { localStorage.setItem(KEYS_KEY, JSON.stringify(KEYMAP)); } catch (e) { /* 이번만 */ } }
loadKeys();
const KEY_NAMES = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Slash: '/', Quote: "'", Semicolon: ';', Comma: ',', Period: '.', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Minus: '-', Equal: '=', Backquote: '`', Space: 'Space', Backspace: 'Backspace', Delete: 'Del', Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown', Insert: 'Insert' };
const keyName = c => (!c ? '없음' : KEY_NAMES[c] || c.replace(/^Key/, '').replace(/^Digit/, '').replace(/^Numpad/, '숫자판 '));
// 단축키 쓰기 켜기·끄기 (2026-11-07): 처음엔 꺼져 있다. 켜 두면 이 브라우저에 기억
const KEYS_ON_KEY = 'ddang-keys-on';
let keysOn = false;
try { keysOn = localStorage.getItem(KEYS_ON_KEY) === '1'; } catch (e) { /* 꺼짐 */ }
const keyOf = id => hotkeysOk() && keysOn && KEYMAP[id] ? keyName(KEYMAP[id]) : '';
// 단추 좌상단에 키를 작게 보여 주기 (2026-11-22 기획자, 단축키 창 체크, 처음엔 켜짐)
const KEYS_HINT_KEY = 'ddang-keys-hint';
let keysHint = true;
try { keysHint = localStorage.getItem(KEYS_HINT_KEY) !== '0'; } catch (e) { /* 켜짐 */ }
function keyHint(b, k) {
  if (!b) return;
  const old = b.querySelector('.keyHint'); if (old) old.remove();
  if (!k || !keysHint) return;
  const h = document.createElement('span'); h.className = 'keyHint'; h.textContent = k; b.prepend(h);
}
// 선택 창 숫자 고르기 (2026-11-22 기획자): 단축키를 켜면 저절로. 1~9·0(10번째)으로 고르고, 이미 고른 번호를 한 번 더 누르면 확인. 키는 바꿀 수 없다
const pickRadios = () => [...$('#modalBox').querySelectorAll('.opts input[type=radio]')]; // 고르는 목록(.opts)의 선택지: 출진·병종·수련… + 외교 서신 받을 세력 (2026-11-22)
function numberPicks() {
  if (!(hotkeysOk() && keysOn)) return;
  pickRadios().slice(0, 10).forEach((r, i) => { const l = r.closest('label'); if (l && !l.querySelector('.pickNum')) { const n = document.createElement('span'); n.className = 'pickNum'; n.textContent = (i + 1) % 10; l.prepend(n); } });
}
let keyWait = null; // 단축키 창에서 새 키를 기다리는 동작
let keyDraft = null; // 단축키 창에서 고치는 중인 값 (2026-11-22 기획자: 기본값 / 취소 / 확인. 확인을 눌러야 저장, 취소·Esc·바깥 누르기는 저장 안 함)

function keysDialog() {
  const groups = [...new Set(KEY_ACTIONS.map(a => a[3]))];
  openModal(`
    <h2>⌨ 단축키 <span class="dim small">· PC 전용, 이 브라우저에만 저장</span></h2>
    <p><label><input type="checkbox" id="keysOn"${keyDraft.on ? ' checked' : ''}> 단축키 사용</label><br><label><input type="checkbox" id="keysHint"${keyDraft.hint ? ' checked' : ''}> 단추 왼쪽 위에 단축키 보이기</label></p>
    <p class="dim small">바꿀 칸을 누르고 새 키를 누르세요. 이미 쓰는 키면 그쪽은 비워져요. Esc는 취소, Backspace는 없음.</p>
    <div class="keysGrid">${groups.map(gname => `<div><h3>${gname}</h3>${KEY_ACTIONS.filter(a => a[3] === gname && (a[0] !== 'quest' || RULES.quest.gen.public || IS_ADMIN)).map(([id, name]) => `<p class="keyRow"><span>${name}</span><button class="mini keyBtn${keyWait === id ? ' on' : ''}" data-key="${id}">${keyWait === id ? '키를 누르세요' : keyName(keyDraft.map[id])}</button></p>`).join('')}</div>`).join('')}</div>
    <div class="modalBtns"><button id="keysReset" class="btnLeft">기본값</button><button data-close>취소</button><button id="keysOk" class="main">확인</button></div>`, box => {
    box.querySelectorAll('[data-key]').forEach(b => { b.onclick = () => { keyWait = b.dataset.key; keysDialog(); }; });
    box.querySelector('#keysOn').onchange = e => { keyDraft.on = e.target.checked; };
    box.querySelector('#keysHint').onchange = e => { keyDraft.hint = e.target.checked; };
    box.querySelector('#keysReset').onclick = () => { keyDraft.map = Object.fromEntries(KEY_ACTIONS.map(([id, , def]) => [id, def])); keyWait = null; keysDialog(); }; // 키만 기본으로 (확인을 눌러야 저장)
    box.querySelector('#keysOk').onclick = () => {
      KEYMAP = { ...keyDraft.map }; saveKeys();
      keysOn = keyDraft.on; keysHint = keyDraft.hint;
      try { localStorage.setItem(KEYS_ON_KEY, keysOn ? '1' : '0'); localStorage.setItem(KEYS_HINT_KEY, keysHint ? '1' : '0'); } catch (err) { /* 이번만 */ }
      keyDraft = null; keyWait = null; closeModal();
      if (S && me()) renderCommands(); // 단추 위 키 표시도 새 값으로
    };
  });
}
$('#keysBtn').onclick = () => { if (!hotkeysOk()) return; keyWait = null; keyDraft = { map: { ...KEYMAP }, on: keysOn, hint: keysHint }; document.querySelector('header').classList.remove('menuOpen'); keysDialog(); };
$('#keysBtn').hidden = !hotkeysOk(); // 숨김: 관리자가 아니면 메뉴에 단추가 없다 (로그인 뒤 menuRecordSync가 다시 맞춘다)

// 도움말이 열려 있으면 / 를 누르면 바로 검색창으로 (2026-11-29 기획자). 단축키를 안 켜도 되고, 채팅 열기(/)보다 먼저 받는다
document.addEventListener('keydown', e => {
  if (e.key !== '/' || e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return;
  const q = document.getElementById('helpQ'), t = e.target;
  if (!q || $('#modal').hidden || t === q) return;
  if (t && (t.isContentEditable || /^(TEXTAREA|SELECT)$/.test(t.tagName) || (t.tagName === 'INPUT' && !/^(radio|checkbox)$/.test(t.type)))) return; // 다른 칸에 글을 쓰는 중
  e.preventDefault(); e.stopImmediatePropagation();
  q.focus(); q.select();
}, true);
document.addEventListener('keydown', e => {
  // 단축키 창에서 새 키 정하기
  if (keyWait && keyDraft && !$('#modal').hidden) {
    e.preventDefault(); e.stopPropagation();
    if (e.code !== 'Escape') {
      const code = e.code === 'Backspace' ? '' : e.code;
      if (code) for (const id in keyDraft.map) if (keyDraft.map[id] === code && id !== keyWait && keysClash(id, keyWait)) keyDraft.map[id] = ''; // 재야 키와 세력 명령 키는 겹쳐도 된다 (2026-11-25)
      keyDraft.map[keyWait] = code; // 초안만 (확인을 눌러야 저장)
    }
    keyWait = null; keysDialog();
    return;
  }
  if (!hotkeysOk()) return; // 숨김 중에는 아무 키도 가로채지 않는다
  if (e.key === 'Escape' && e.target && e.target.id === 'chatInput') { e.target.blur(); return; } // 채팅칸에서 Esc: 빠져나와 단축키를 다시 쓴다 (마우스 없이, 2026-11-07)
  if (!keysOn || e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return;
  const t = e.target;
  if (t && (t.isContentEditable || /^(TEXTAREA|SELECT)$/.test(t.tagName) || (t.tagName === 'INPUT' && !/^(radio|checkbox)$/.test(t.type)))) return; // 글을 쓰는 중 (고르기 단추·체크칸을 누른 뒤에는 단축키가 된다, 2026-11-22)
  if (!$('#modal').hidden && !keyWait && !document.getElementById('pickMap')) { // 선택 창: 숫자로 고르기
    const m = /^(?:Digit|Numpad)([0-9])$/.exec(e.code);
    if (!m) return;
    const r = pickRadios()[(+m[1] + 9) % 10]; // 1 → 첫째, 0 → 열째
    if (!r || r.disabled) return;
    e.preventDefault();
    if (r.checked) { const ok = $('#mOk') || $('#modalBox').querySelector('.modalBtns .main'); if (ok && !ok.disabled) ok.click(); return; }
    r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); if ($('#mOk')) $('#mOk').disabled = false;
    (r.closest('.opt') || r).scrollIntoView({ block: 'nearest' });
    return;
  }
  if (!$('#modal').hidden || !S || !me() || $('#game').hidden || !$('#adminPage').hidden) return;
  const ronin = isRonin(me()), side = k => keySide(k) === 'both' || keySide(k) === (ronin ? 'ronin' : 'faction');
  let id = Object.keys(KEYMAP).find(k => KEYMAP[k] && KEYMAP[k] === e.code && side(k));
  if (!id) return;
  e.preventDefault();
  const last = RULES.queueSize - 1;
  if (id === 'up' || id === 'down' || id === 'top') { slot = id === 'top' ? 0 : Math.max(0, Math.min(last, slot + (id === 'up' ? -1 : 1))); renderCommands(); return; }
  if (id === 'clear') { if (me().queue[slot] && !S.unified) clearSlot(slot, true); return; }
  if (id === 'clearAll' || id === 'fill') { const b = document.querySelector(id === 'fill' ? '.qFill' : '.qClearAll'); if (b && !b.disabled && b.onclick) b.click(); return; } // 단추를 누른 것과 같다 (모두 비우기는 확인 창이 뜬다)
  if (id === 'home') { goHomeCity(); return; } // 📍 내 성과 같다 (2026-11-22)
  if (id === 'chat') { const i = $('#chatInput'); if (i) i.focus(); return; }
  if (id === 'music') { bgmSet(!BGM.on); return; } // ☰ ♪ 음악과 같다
  if (id === 'letter') { const b = document.querySelector('#chat .letterBtn'); if (b) b.click(); return; }
  if (id.startsWith('r_')) id = id.slice(2); // 재야 동작 → 그 명령 단추
  const b = id === 'plotExtra' ? PLOT_EXTRA.map(c => document.querySelector(`#commands button[data-cmd="${c}"]`)).find(Boolean) : id === 'extra' ? EXTRA_CMDS.map(c => document.querySelector(`#commands button[data-cmd="${c}"]`)).find(Boolean) : document.querySelector(`#commands button[data-cmd="${id}"]`);
  if (b && !b.disabled && b.onclick) b.click();
});

// 관리 → 채팅 자동 갱신 (2026-11-28 기획자): 관리 화면은 게임 화면을 숨겨서 아래 1분 갱신이 돌지 않는다.
// 새 글이 있을 때만 다시 그리고, 보내기 칸에 글을 쓰는 중이면 건드리지 않는다 (한글 입력이 깨지지 않게). 위로 올려 읽는 중이면 그 자리를 지킨다
let adminChatPoll = 0, adminChatFid = null;
async function adminChatPollNow() {
  adminChatPoll = Date.now();
  const sig = () => Object.values(S.chat || {}).reduce((n, l) => n + l.length + ':' + ((l[l.length - 1] || {}).t || 0) + ',', '');
  const before = sig();
  await call('state');
  if ($('#adminPage').hidden || adminTab !== 'chat' || sig() === before) return;
  const inp = $('#acText');
  if (inp && (inp.value || document.activeElement === inp)) return;
  const ul = $('#adminMain .adminChat'), atBottom = !ul || ul.scrollHeight - ul.scrollTop - ul.clientHeight < 40, keep = ul ? ul.scrollTop : 0;
  adminDialog('chat', adminChatFid);
  const ul2 = $('#adminMain .adminChat'); if (ul2 && !atBottom) ul2.scrollTop = keep;
}
// 1초마다: 남은 시간·시계 갱신. 턴이 넘어가고 1~6초 뒤(사람마다 무작위)이거나 1분이 지났으면 서버에서 새로 받아 온다
setInterval(() => {
  if (S && !$('#adminPage').hidden && adminTab === 'chat' && !busy && !document.hidden && Date.now() - adminChatPoll > 10 * 1000) { adminChatPollNow(); return; } // 관리 → 채팅: 10초마다 (2026-11-28)
  if (!S || $('#game').hidden) return;
  showPopup(); // 다른 창이 열려 있으면 닫힌 뒤에 뜬다
  const turnPassed = nextTurn(lastFetch + S.timeOffset) <= now() - turnWait; // 서버가 턴을 처리할 1초 여유 + 흩어 묻기 0~5초
  const tourWatch = $('#tourBox') && tourT() && (tourT().phase === 'entry' || tourT().phase === 'run'); // 무술대회 창을 보는 동안은 15초마다 (대진·결과가 바로 바뀌게, 2026-11-15)
  if (tourWatch && !busy && !document.hidden && Date.now() - tourLastPoll > 5000) tourPoll(); // 대회 창: 대회 정보만 5초마다 가볍게 (2026-11-19, 전엔 세계 전체를 15초마다)
  if (!busy && !document.hidden && (turnPassed || Date.now() - lastFetch > 60 * 1000)) { refresh(); return; }
  updateTurn();
}, 1000);
