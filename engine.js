'use strict';

// ===== 게임 계산 (엔진) =====
// 세계 상태 S와 지도 MAP만 보고 계산한다. 화면(document)은 건드리지 않는다.
// 나중에 서버에서도 이 파일을 그대로 돌려서 턴을 처리한다. 화면은 game.js에 있다.
// 장수는 여러 명: S.generals[계정id]. 명령 함수는 어느 장수가 하는지(g)를 받는다.

const SAVE_VERSION = 13; // 세계 모양이 바뀌면 올린다 (… 11: 1024 개편, 12: 능력치별 경험치, 13: 장수 여러 명)

let S = null; // 세계 상태 전체

const pad = n => String(n).padStart(2, '0');
const fmt = n => Math.floor(n).toLocaleString('ko-KR');
const now = () => Date.now() + S.timeOffset; // 빨리 감기한 만큼 앞당긴 게임 시각
const cityById = id => MAP.cities.find(c => c.id === id);
const factionById = id => (id === BANDIT.id ? BANDIT : MAP.factions.find(f => f.id === id)); // 도적군은 지도 세력 목록 밖 (2026-11-18)
const citiesOfFaction = fid => MAP.cities.filter(c => c.faction === fid);
const allGenerals = () => Object.values(S.generals);
// 군량 구매에 쓸 금: 1~goldMax (예약에 적힌 값, 없으면 첫 빠른 단추 값)
const buyFoodGold = o => Math.max(1, Math.min(RULES.foodBuy.goldMax, Math.floor(+(o && o.item)) || RULES.foodBuy.choices[0]));
// 이번 달 군량 시세 (금 1당 군량). 세계에 없으면 처음 값
const foodPrice = () => (S && S.foodPrice) || RULES.foodBuy.start;
const foodPriceOf = g => foodPrice() + (gTrait(g).foodPrice || 0); // 특성 시세 보너스 (보급관 시세 +1은 2026-12-13 없앰)
const transportMaxOf = g => (gTrait(g).transportNoCap ? Infinity : RULES.transportMax); // 특성 보급관: 양 제한 없음 (창고가 허락하는 만큼)
// 세력 특성 (rules.js의 FACTION_TRAITS). 세력이 없거나 특성이 없으면 빈 것
// 세력 특성: 지도 파일에 적힌 것(trait)이 먼저, 없으면 rules.js FACTION_TRAITS에서 이름으로 (2026-11-06)
const traitOf = fid => {
  const f = fid && factionById(fid);
  if (!f || f.extra) return {}; // 거병한 세력은 특성 없음 (2026-11-25)
  const t = f.trait && cleanTrait(f.trait);
  if (t) return { name: t.name, desc: traitDesc(t.fx), ...t.fx };
  if (typeof MAP !== 'undefined' && MAP && MAP.nameTraits === false) return {}; // 지도에서 '규칙 파일 특성'을 끈 경우 (2026-11-11 영웅집결: 특성 없이)
  return FACTION_TRAITS[f.name] || {};
};
// 특성이 붙은 경험치: 조조는 모두 +10%, 유표는 지력 +15%
// 성장 보너스 (2026-11-24 기획자, 시즌 9부터, RULES.catchUp): 명성 100 이상 장수끼리 능력치 합 하위 구간이면 경험치 배율. 턴마다 한 번 계산
// 비교는 기본 능력치로 (2026-11-26 기획자: 장비·보물을 넣으면 상점에서 사면 보너스가 줄어드는 문제)
const statSum = g => { const s = g.stats || {}; return (s.lea || 0) + (s.war || 0) + (s.int || 0); };
let catchUpMemo = null;
const catchUpMul = g => {
  const C = RULES.catchUp;
  if (S.myCatchUpId && S.myCatchUpId === g.id) return S.myCatchUp || 1; // 화면: 서버가 계산해 준 내 배율 (다른 장수 능력치를 모르니)
  if (seasonNow() < C.fromSeason || (S.turn || 0) < C.afterTurn || g.test || (g.merit || 0) < C.minMerit) return 1;
  if (!catchUpMemo || catchUpMemo.S !== S || catchUpMemo.turn !== S.turn) {
    const sums = allGenerals().filter(x => !x.test && (x.merit || 0) >= C.minMerit).map(statSum).sort((a, b) => a - b);
    catchUpMemo = { S, turn: S.turn, sums, at: {} };
  }
  const m = catchUpMemo;
  if (m.at[g.id] == null) {
    const v = statSum(g), n = m.sums.length;
    const below = m.sums.filter(x => x < v).length; // 동점은 유리하게: 나보다 낮은 사람 수만 센다
    const p = n ? below / n : 1, t = C.tiers.find(([lim]) => p < lim);
    m.at[g.id] = t ? t[1] : 1;
  }
  return m.at[g.id];
};
const traitExp = (g, key, amount) => { const t = traitOf(g.faction), m = gTrait(g).exp || {}, tr = treasuresOf(g).reduce((a, n) => a + (TREASURES[n].exp || 0), 0); return Math.round(amount * (1 + (t.exp || 0) + (key === 'int' ? t.expInt || 0 : 0) + (m[key] || 0) + tr) * catchUpMul(g)); }; // 개인 특성 차돌애호가 · 보물 옥새 경험치 (2026-11-14)
// 이동 거리: 보통 2칸, 개인 특성 뼈에게 닿기를은 4칸 (군량 수송은 그대로 2칸)
const moveRangeOf = g => Math.max(1, (gTrait(g).moveRange || RULES.moveRange) + (traitOf(g.faction).move || 0) + trMove(g)); // 보물 적토마 +1 (2026-11-26)
const roninMoveOf = g => Math.max(RULES.ronin.moveRange, gTrait(g).moveRange || 0) + trMove(g); // 뼈에게 닿기를: 재야도 4칸 (2026-12-20 기획자, 누누아 제보) // 재야 이동 칸 수 (적토마 +1, 2026-11-26) // 세력 특성 이동 거리 (2026-11-06)
// 시각은 언제나 한국 시간으로 적는다 (서버는 다른 나라 시간일 수 있다)
const kst = t => new Date(t + 9 * HOUR);
const fmtTime = t => { const d = kst(t); return `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };
const fmtClock = t => { const d = kst(t); return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };
// 숫자 뒤 을/를: 끝자리를 읽는 소리로 정한다 (2 이·4 사·5 오·9 구는 를, 나머지와 0으로 끝나면 을)
const numJosa = n => ([2, 4, 5, 9].includes(Math.floor(n) % 10) ? '를' : '을');
const josa = (word, pair) => { // josa('낙양', '을를') → '낙양을'
  const last = word[word.length - 1], digit = '영일이삼사오육칠팔구'['0123456789'.indexOf(last)]; // 숫자로 끝나면 읽는 소리로 (테스트1 → 일 → '이', 2026-11-13)
  const code = (digit || last || '').charCodeAt(0) - 0xac00;
  const jong = code >= 0 && code <= 11171 ? code % 28 : 0;
  if (pair === '으로') return word + (jong === 0 || jong === 8 ? '로' : '으로');
  return word + (jong ? pair[0] : pair[1]);
};

// 세력의 시작 성: 가장 큰 성
const startCity = fid => citiesOfFaction(fid).sort((a, b) => b.grade - a.grade)[0];
const playable = () => MAP.factions.filter(f => !RULES.npcOnly.includes(f.name) && citiesOfFaction(f.id).length > 0);

// 세력에 소속된 장수(계정) 수
const memberCount = fid => allGenerals().filter(g => g.faction === fid).length;
// 유저가 없는 세력의 성인지: 수비대장이 매달 병력을 되찾는다 (유저가 있으면 수비대장은 남은 병력으로 지키기만 하고 회복하지 않는다, 2026-10-28)
const hasGuard = c => !!c.faction && memberCount(c.faction) === 0;

// 기록은 장수마다 따로. 여러 줄이어도 된다 (전투 보고서)
function addLog(g, text, all = false) {
  if (!g.log) g.log = [];
  text = cmdWord(text); // 빈 땅 시작: 대도독 → 군주 (2026-12-15)
  g.log.unshift(all ? { t: now(), text, all: true } : { t: now(), text });
  if (g.log.length > RULES.logMax) g.log.length = RULES.logMax;
}
const logAll = text => allGenerals().forEach(g => addLog(g, text, true)); // 전체 메시지: 기록 창에 노란색으로 보인다 (2026-11-02)

// ===== 대도독 (2026-11-13, 시즌 7부터, 기획서 "대도독 · 동맹") =====
// S.commanders: 세력 id → 대도독 장수 id. S.cmdEver: 대도독이 한 번이라도 있었던 세력 (첫 대도독만 명성 1위여야 한다)
// S.cmdHand: 세력 id → { from, to, until } 넘기는 중 (받는 장수가 until(게임 시각 ms)까지 수락해야 넘어간다)
const commanderOn = () => seasonNow() >= RULES.commander.fromSeason;
const commanderOf = fid => { const id = fid && (S.commanders || {})[fid], g = id && S.generals[id]; return g && g.faction === fid ? g : null; };
// 대도독 방침 효과 (2026-11-27 기획자, 시즌 9부터): fid 세력의 방침 key('def'|'atk')가 cityId이고, 바꾼 지 delay턴이 지났고, 대도독이 있으면 효과 비율
const policyFxOn = () => commanderOn() && seasonNow() >= RULES.commander.policyFx.from;
const polNote = (u, key) => (u[key] ? ` · ${key === 'polAtk' ? `🗡 ${u.name} 방침 공격력 +` : `🛡 ${u.name} 방침 받는 피해 -`}${Math.round(u[key] * 100)}%` : ''); // 전투 기록 (2026-11-27)
const policyFx = (fid, key, cityId) => { const P = RULES.commander.policyFx, pol = fid && S.policy && S.policy[fid]; return policyFxOn() && pol && pol[key] === cityId && S.turn >= (pol[key + 'On'] || 0) && commanderOf(fid) ? P[key] : 0; };
const isCommander = g => !!(g && g.faction && commanderOf(g.faction) === g);
// 집결·개발 (2026-12-25 기획자, 시즌 11부터 RULES.edict): S.edicts[세력id] = { rally: { city, until }, develop: { city, until } }. until = 효과가 있는 마지막 턴, 쿨타임은 until부터 센다
const edictOn = () => commanderOn() && seasonNow() >= RULES.edict.fromSeason;
const edictRec = (fid, key) => (edictOn() && fid && S.edicts && S.edicts[fid] && S.edicts[fid][key]) || null;
const edictCity = (fid, key, turn = S.turn) => { const e = edictRec(fid, key); return e && turn <= e.until ? e.city : null; }; // turn에 효과가 있는 성 id
const edictRun = (fid, key) => { const e = edictRec(fid, key); return e ? Math.max(0, e.until - S.turn) : 0; }; // 남은 효과 턴
const edictWait = (fid, key) => { const e = edictRec(fid, key); return e ? Math.max(0, e.until + RULES.edict[key].cooldown - S.turn) : 0; }; // 다시 누를 수 있을 때까지 남은 턴
// 이동으로 갈 수 있는 우리 성: 보통 이동 거리 + 집결지는 4칸까지 (서버 이동과 이동 창이 같이 쓴다)
function moveReachOwn(g, fromId, turn = S.turn) {
  const free = !!gTrait(g).freePath, n = moveRangeOf(g), list = linkedOwnCities(fromId, g.faction, n, free), hub = edictCity(g.faction, 'rally', turn);
  if (hub && hub !== fromId && !list.some(c => c.id === hub)) { const c = linkedOwnCities(fromId, g.faction, Math.max(n, RULES.edict.rally.steps), free).find(x => x.id === hub); if (c) list.push(c); }
  return list;
}
// 직위 (2026-12-11 기획자, 시즌 9부터, RULES.rankTitle): 장수 id → 직위 이름. 재야·시즌 8 이전은 없음
const faceStyle = g => ((FACES.find(f => f.id === g.face) || {}).style === '문관' ? '문관' : '무관');
// 고유 자리 목록 (2026-12-11 기획자): 구간의 가장 낮은 자리 = 구간 시작 명성, 한 자리 오를 때마다 (다음 구간 시작 - 이 구간 시작) ÷ 자리 수 (반올림).
// 맨 위 구간(상한 없음)은 한 자리마다 topStep. 예) 고유 하 무관 10자리: 안국장군 1,000 · 진군장군 1,100 … 정로장군 1,900
function rankSlots(style) {
  const R = RULES.rankTitle, out = [];
  R.tiers.forEach((t, i) => {
    const names = t[style], n = names.length, span = i === 0 ? null : R.tiers[i - 1].min - t.min;
    names.forEach((name, j) => { const k = n - 1 - j; out.push({ name, min: t.min + (span == null ? k * R.topStep : Math.round(k * span / n)) }); });
  });
  return out;
}
// 관직 임명 (2026-12-16 기획자, 빈 땅 시작 시즌): 공통 5단계는 명성대로 저절로, 그 위(명성 1,000 이상 자리)는 군주가 [관직]으로 임명한다.
// S.offices[세력id][자리 이름] = 장수id. 자리마다 최소 명성 이상, 초상화 계열(문관·무관)과 같은 자리만, 한 사람 한 자리
const officeOn = () => emptyMode() && RULES.rankTitle && seasonNow() >= RULES.rankTitle.fromSeason;
// 관직 이름이 '대도독'이어도 군주로 바뀌지 않게 보이지 않는 표시를 붙인다 (2026-12-16, 시즌 10 무관 맨 위 자리)
const seatLabel = n => (n === '대도독' ? '\u2060대도독' : n);
const officeSlots = style => RULES.office10.seats[style]; // 시즌 10 관직표 (2026-12-16 기획자): 높은 순
const officeSeat = name => ['무관', '문관'].map(st => { const s = officeSlots(st).find(x => x.name === name); return s && { ...s, style: st }; }).find(Boolean) || null;
// 관직 효과 (2026-12-16 기획자): 임명 1턴 뒤 켜지고, 해임·강등(자리를 잃음)은 직위는 바로·효과는 1턴 뒤 빠진다. g.ofx = 지금 켜진 자리, g.ofxNext = { seat(null = 없음), at(턴) }
const officeFxOf = g => { const s = g && g.ofx && typeof S !== 'undefined' && S && emptyMode() && officeSeat(g.ofx); return (s && s.fx) || {}; };
const officeFxText = fx => [['lea', '통솔'], ['war', '무력'], ['int', '지력'], ['troops', '병력']].filter(([k]) => fx[k]).map(([k, n]) => `${n} +${fmt(fx[k])}`).join(' · ');
function setOfficeFx(g, seat) {
  if (!g) return;
  if ((g.ofx || null) === (seat || null)) { delete g.ofxNext; return; }
  g.ofxNext = { seat: seat || null, at: S.turn + 1 };
}
// 턴이 넘어갈 때(advance): 때가 된 관직 효과를 켜고 끈다. 병력 상한이 줄어 넘친 병력은 해산 (2026-12-16 기획자)
function applyOfficeFx() {
  for (const g of allGenerals()) {
    const n = g.ofxNext;
    if (!n || S.turn < n.at) continue;
    delete g.ofxNext;
    const old = g.ofx;
    if (n.seat) g.ofx = n.seat; else delete g.ofx;
    if (old === g.ofx) continue; // 2026-12-20 기획자: 효과 켜짐·사라짐은 기록에 안 남긴다 (임명·해임 때 '다음 턴부터/다음 턴에 빠진다'로 이미 알림)
    trimOver(g);
  }
}
// 병력 상한이 줄어 넘친 병력을 해산한다 (관직 효과가 빠질 때 · 빈 땅 시작 시즌 군주 혜택을 잃을 때, 2026-12-16 기획자)
function trimOver(g) {
  const max = troopsMax(g);
  if (!g || !(g.troops > max)) return;
  const lost = g.troops - max;
  g.troops = max;
  addLog(g, `병력 상한이 줄어 ${g.unitType || '병사'} ${fmt(lost)}명이 해산했다. (${fmt(g.troops)})`);
}
const officeOf = g => { const m = g && g.faction && (S.offices || {})[g.faction]; return m ? Object.keys(m).find(k => m[k] === g.id) || null : null; };
// 보좌관 (2026-12-18 기획자, 빈 땅 시작 시즌): 군주가 세력마다 군사 보좌관(무관 관직, 방침·동맹 제안/수락/거절) · 내정 보좌관(문관 관직, 보급·구휼) 1명씩 임명.
// S.aides[세력id] = { mil: 장수id, dom: 장수id }. 그 계열 관직(명성 500 이상 자리)에 앉아 있어야 하고, 관직을 잃거나 세력을 떠나거나 군주가 되면 빠진다. 군주가 바뀌어도 그대로
const AIDES = { mil: { name: '군사 보좌관', style: '무관', icon: '⚔' }, dom: { name: '내정 보좌관', style: '문관', icon: '📜' } };
const aideOn = () => officeOn();
const aideOf = g => { const m = aideOn() && g && g.faction && (S.aides || {})[g.faction]; return m ? Object.keys(AIDES).find(k => m[k] === g.id) || null : null; };
const aideCan = (g, kind) => isCommander(g) || (!!kind && aideOf(g) === kind); // 군주이거나 그 보좌관
// g가 kind 보좌관이 될 수 없는 이유 ('' = 된다)
function aideWhy(g, kind) {
  const A = AIDES[kind];
  if (!A) return '없는 자리예요.';
  if (!g || !g.faction) return '세력 장수가 아니에요.';
  if (isCommander(g)) return '군주는 보좌관이 될 수 없어요.';
  const seat = officeOf(g), s = seat && officeSeat(seat);
  if (!s || s.style !== A.style) return `${A.style} 관직에 임명된 장수만 ${A.name}이 될 수 있어요.`;
  return '';
}
const commonTitle = g => { const c = RULES.office10.common[faceStyle(g)]; let t = c[0][1]; for (const [min, name] of c) if ((g.merit || 0) >= min) t = name; return t; };
function rankTitles() {
  const R = RULES.rankTitle, out = {};
  if (!R || seasonNow() < R.fromSeason) return out;
  if (officeOn()) { for (const g of allGenerals()) if (g.faction) out[g.id] = commanderOf(g.faction) === g ? cmdTitle() : seatLabel(officeOf(g) || commonTitle(g)); return out; }
  const groups = {};
  for (const g of allGenerals()) if (g.faction) (groups[g.faction + '|' + faceStyle(g)] = groups[g.faction + '|' + faceStyle(g)] || []).push(g);
  for (const [key, list] of Object.entries(groups)) {
    const [fid, style] = key.split('|'), cmd = commanderOf(fid);
    // 명성 순, 같으면 이 세력에 먼저 들어온 장수 (joinedAt이 없으면 첫 임관 시각, 그다음 이 세력에 있던 턴 수가 많은 쪽)
    const joined = g => g.joinedAt || g.firstJoin || Infinity;
    list.sort((a, b) => (b.merit || 0) - (a.merit || 0) || joined(a) - joined(b) || ((b.factionTurns || {})[fid] || 0) - ((a.factionTurns || {})[fid] || 0));
    const slots = rankSlots(style), taken = new Set(); // 높은 자리부터, 자리마다 최소 명성
    const common = R.common[style];
    for (const g of list) {
      if (g === cmd) { out[g.id] = cmdTitle(); continue; }
      const m = g.merit || 0;
      const s = slots.find(x => !taken.has(x.name) && m >= x.min); // 내 명성으로 앉을 수 있는 빈자리 중 가장 높은 곳 (구간이 차면 아래 구간으로)
      if (s) { taken.add(s.name); out[g.id] = s.name; }
      else out[g.id] = common[Math.min(common.length - 1, Math.floor(m / R.step))];
    }
  }
  return out;
}
const membersOf = fid => allGenerals().filter(g => g.faction === fid);
// ===== 거병 (2026-11-25 기획자, 시즌 9부터, RULES.rise) =====
// S.extraFactions = [{ id, name, color, by(거병한 장수 id), at(턴), protectUntil, lockUntil }]: 시즌 도중 생긴 세력. 지도 세력 목록(MAP.factions)에 extra로 덧붙인다
// S.riseCount: 이번 시즌 성공한 거병 수
function applyExtraFactions() {
  if (typeof MAP === 'undefined' || !MAP || !MAP.factions) return;
  MAP.factions = MAP.factions.filter(f => !f.extra); // 화면은 지도를 계속 쓰므로 지난 세계의 거병 세력을 먼저 뺀다
  for (const x of (S && S.extraFactions) || []) MAP.factions.push({ id: x.id, name: x.name, color: x.color, extra: true });
}
const riseRec = fid => ((S && S.extraFactions) || []).find(x => x.id === fid) || null;
// 시즌 시작 보호 (2026-11-26, RULES.openProtect): turn(그 명령이 실행되는 턴)에 fid 세력 성이 보호 중인지. 공백지·도적군은 아님
const openProtected = (fid, turn = S.turn) => { const R = RULES.openProtect; return fid && fid !== BANDIT.id && seasonNow() >= R.fromSeason && turn <= R.turns; };
const openProtectText = () => `시즌 시작 보호 기간이라 ${dateText(RULES.openProtect.turns + 1)}부터 다른 세력 성을 공격할 수 있어요.`;
const riseProtected = fid => { const r = fid && riseRec(fid); return r && S.turn < r.protectUntil ? r.protectUntil - S.turn : 0; }; // 남은 보호 턴
const riseFounder = g => { const r = g && g.faction && riseRec(g.faction); return !!(r && r.by === g.id); };
// ===== 빈 땅 시작 (2026-12-15 기획자, 시즌 10 영웅난무, RULES.empty) =====
const cmdTitle = () => (emptyMode() ? '군주' : '대도독');
// 빈 땅 시작 시즌엔 글의 '대도독'을 '군주'로 (조사까지). 기록·세력 알림·오류·화면 창에 쓴다
// 자리 넘기기 이름은 handWord()로 따로 (2026-12-18 기획자: '위임'은 권한 위임에 쓰도록 양도와 구분. 그 전엔 '위임'을 모두 '양도'로 바꿨다)
const handWord = () => (emptyMode() ? '양도' : '위임');
const CMD_JOSA = { '이에요': '예요', '이가': '가', '이': '가', '을': '를', '은': '는', '으로': '로', '과': '와' };
const cmdWord = t => (typeof t !== 'string' || !emptyMode() ? t : t.replace(/(?<!\u2060)대도독(이에요|이가|이|을|은|으로|과)?/g, (m, j) => '군주' + (j ? CMD_JOSA[j] : ''))); // 빈 땅 시작 시즌엔 거병한 장수가 군주 (대도독 자리를 그대로 쓴다)
const freeRise = () => !!S && emptyMode() && (S.turn || 0) < RULES.empty.freeTurns; // 자유 거병 기간: 조건 없이, 턴을 쓰지 않고 바로
const freeForever = () => RULES.empty.freeTurns === Infinity; // 자유 거병 무제한 (시즌 11, 2026-12-26 기획자): 남은 턴·마감 날짜 문구를 뺀다
const rgbGap = (a, b) => { const rgb = h => [1, 3, 5].map(i => parseInt(String(h).slice(i, i + 2), 16)); const p = rgb(a), q = rgb(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
// 거병 색이 안 되는 이유 ('' = 된다): 살아 있는 세력(멸망한 세력 색은 다시 써도 된다, 2026-12-18 기획자)·도적군·공백지 색과 RGB 거리 colorGap 미만이면 막는다. 빈 땅 시작 시즌에만 색을 고른다
function riseColorWhy(color) {
  if (!emptyMode()) return '';
  const c = String(color || '').toLowerCase(), E = RULES.empty;
  if (!/^#[0-9a-f]{6}$/.test(c)) return '세력 색을 골라 주세요.';
  const near = [...MAP.factions.filter(f => f.id !== BANDIT.id && citiesOfFaction(f.id).length).map(f => [f.name + ' 세력', f.color]), [BANDIT.name, BANDIT.color], ['공백지', E.emptyColor]].find(([, x]) => rgbGap(c, x) < E.colorGap);
  return near ? `${near[0]} 색과 너무 비슷해요. 다른 색을 골라 주세요.` : '';
}
const unifyNeed = () => Math.ceil(MAP.cities.length * RULES.empty.unifyRate); // 빈 땅 시작 통일에 필요한 성 수 (지도 전체의 unifyRate(80%), 올림)
// 거병 보호 중인 세력이 to 성으로 출진할 수 없는지. 빈 땅 시작 시즌엔 공백지·도적군 성은 된다 (2026-12-15 기획자)
const riseBlocksAttack = (fid, to) => !!riseProtected(fid) && !(emptyMode() && to && (!to.faction || to.faction === BANDIT.id));
const riseLocked = g => { const r = riseFounder(g) && riseRec(g.faction); return r && S.turn < r.lockUntil ? r.lockUntil - S.turn : 0; }; // 남은 잠금 턴
// 새 세력 이름이 안 되는 이유 ('' = 된다): 1~nameMax글자 한글·영문·숫자, 지금 있는 세력(도적군 포함)과 겹치면 안 된다
function riseNameWhy(name) {
  const n = String(name || '').trim(), R = RULES.rise;
  if (!n || [...n].length > R.nameMax) return `세력 이름은 1~${R.nameMax}글자로 지어 주세요.`;
  if (!/^[가-힣A-Za-z0-9]+$/.test(n)) return '세력 이름은 한글·영문·숫자만 쓸 수 있어요.';
  if (n === BANDIT.name || MAP.factions.some(f => f.name === n)) return '이미 있는 세력 이름이에요.';
  return '';
}
// 거병 무효 (2026-12-18 기획자, 빈 땅 시작 시즌): 거병 세력이 침략으로 멸망한 게 아니라 1인 상태에서 끝나면(해체·기간 끝 정리·마지막 장수 이탈) 그 거병은 없던 일.
// 거병 수에서 빼고, (2026-12-19부터 다시 거병은 못 함) 거병으로 받은 명성·거병 기록도 되돌린다 (거병·해체를 되풀이해 명성을 쌓지 못하게). 돌려놓은 명성을 돌려준다
function riseUndo(fid) {
  const r = riseRec(fid);
  if (!emptyMode() || !r || r.undone) return 0;
  r.undone = true;
  S.riseCount = Math.max(0, (S.riseCount || 0) - 1);
  const g = S.generals[r.by];
  if (!g) return 0;
  // 2026-12-19 기획자: 해체·흩어져도 다시 거병은 못 한다 (g.rose 그대로, 거병을 신중하게). 거병 수에서만 빠진다
  const back = Math.min(g.merit || 0, r.merit || 0);
  g.merit = (g.merit || 0) - back;
  if (g.record && g.record.rises) g.record.rises--;
  return back;
}
// 거병한 세력에 장수가 하나도 안 남으면 세력이 사라지고 성은 공백지가 된다 (2026-11-25 기획자)
function riseVacate(fid) {
  if (!riseRec(fid) || membersOf(fid).length) return;
  const cities = citiesOfFaction(fid);
  if (!cities.length) return;
  const name = factionById(fid).name;
  riseUndo(fid); // 마지막 1명이 나가며 끝났으니 거병 무효 (2026-12-18)
  for (const c of cities) { S.cities[c.id].guard = 0; setOwner(c, null); }
  logAll(`🏳 ${name} 세력에 남은 장수가 없어 사라졌다. ${cities.map(c => c.name).join('·')}${josa(cities[cities.length - 1].name, '은는').slice(-1)} 공백지가 되었다.`);
}
// 1인 세력 해체 (2026-12-18 기획자, 빈 땅 시작 시즌): 장수가 1명뿐인 거병 세력을 흩는다. 성은 공백지, 군주는 그 성에 재야로 남는다.
// 명성 깎기·임관 대기 없음. 병사는 하야처럼 해산. 거병은 무효 (riseUndo). voluntary: 군주가 스스로 (언제든), 아니면 자유 거병 기간 끝 정리
const soloRise = fid => !!(emptyMode() && riseRec(fid) && citiesOfFaction(fid).length && membersOf(fid).length === 1);
function soloDisband(fid, voluntary) {
  if (!soloRise(fid)) return '장수가 1명뿐인 거병 세력만 해체할 수 있어요.';
  const g = membersOf(fid)[0], f = factionById(fid), cities = citiesOfFaction(fid);
  const left = g.troops > 0 ? ` 거느리던 ${g.unitType} ${fmt(g.troops)}명은 해산했다.` : '';
  Object.assign(g, { faction: null, troops: 0, unitType: null });
  delete g.leftFaction;
  clearOrders(g);
  const food0 = roninArmyOn() && g.city ? RULES.roninArmy.startFood : 0;
  if (food0) g.food = Math.min(RULES.roninArmy.foodMax, food0);
  if (S.commanders) delete S.commanders[fid];
  if (S.offices) delete S.offices[fid];
  const back = riseUndo(fid);
  for (const c of cities) { S.cities[c.id].guard = 0; setOwner(c, null); }
  const where = `${cities.map(c => c.name).join('·')}${josa(cities[cities.length - 1].name, '은는').slice(-1)} 공백지가 되었다.`;
  const undo = `${back ? ` 거병 명성 -${back} (${fmt(g.merit)})` : ''}`;
  addLog(g, voluntary ? `🏳 「${f.name}」 세력을 해체하고 재야로 돌아갔다. ${where}${left}${undo}` : `🏳 자유 거병 기간이 끝났는데 「${f.name}」 세력에 장수가 나 혼자라 세력이 흩어졌다. ${where}${left}${undo}`);
  logAll(`🏳 ${voluntary ? `${josa(g.name, '이가')} 「${f.name}」 세력을 해체했다.` : `장수가 1명뿐인 「${f.name}」 세력이 자유 거병 기간이 끝나 흩어졌다.`} ${where} (이번 시즌 거병 ${S.riseCount}/${RULES.rise.max})`);
  return '';
}
// 동맹 (2026-11-13, 3단계): S.alliances = [{ a, b, since, end, turns, breaker? }]. end 턴이 되면 풀린다 (그 턴부터 서로 칠 수 있다)
const allyRec = (a, b) => (S.alliances || []).find(x => ((x.a === a && x.b === b) || (x.a === b && x.b === a)) && S.turn < x.end);
const allied = (a, b) => !!(a && b && a !== b && allyRec(a, b));
const alliesOf = fid => (S.alliances || []).filter(x => (x.a === fid || x.b === fid) && S.turn < x.end).map(x => (x.a === fid ? x.b : x.a));
// a·b가 동맹을 맺으면 적대 세력이 하나도 안 남는 쪽 (2026-11-22 기획자, 시즌 9부터). 적대 세력 = 성이 있는 다른 지도 세력 가운데 동맹이 아닌 곳 (도적군은 안 셈). 없으면 null
const allyNoEnemy = (a, b) => {
  if (seasonNow() < RULES.commander.allyEnemyFromSeason) return null;
  const live = MAP.factions.filter(f => f.id !== BANDIT.id && citiesOfFaction(f.id).length > 0).map(f => f.id);
  return [a, b].find(x => !live.some(y => y !== x && y !== (x === a ? b : a) && !allied(x, y))) || null;
};
// 대도독이 될 수 없는 이유 ('' = 될 수 있다). hand: 넘겨받는 경우 (명성 1위 조건 없음)
function commanderBlock(g, hand = false) {
  const R = RULES.commander;
  if (!commanderOn()) return `대도독은 시즌 ${R.fromSeason}부터 있어요.`;
  if (!g || !g.faction) return '세력에 소속해야 해요.';
  if (emptyMode()) return hand ? '' : '군주 자리는 양도로만 넘겨받을 수 있어요.'; // 빈 땅 시작: 명성 조건 없음 (2026-12-15 기획자)
  const n = membersOf(g.faction).length;
  if (n < R.minMembers && !riseRec(g.faction)) // 거병한 세력은 장수 수 조건 없음, 명성 조건은 그대로 (2026-11-27 기획자, 그 전엔 거병한 장수만 둘 다 면제)
    return `세력 장수가 ${R.minMembers}명 이상이어야 해요. (지금 ${n}명)`;
  if ((g.merit || 0) < R.minMerit) return `명성이 ${fmt(R.minMerit)} 이상이어야 해요. (지금 ${fmt(g.merit || 0)})`;
  if (!hand && !(S.cmdEver || {})[g.faction] && membersOf(g.faction).some(o => o.merit > g.merit)) return '세력의 첫 대도독은 명성 1위여야 해요.';
  return '';
}

// ===== 세계 만들기 =====
function newWorld(season = 1) {
  const t = Date.now();
  S = {
    v: SAVE_VERSION,
    season,      // 몇 번째 시즌인지 (명예의 전당에 쓴다)
    timeOffset: 0,
    incomeAt: turnStart(t), // 마지막으로 처리한 턴 시각
    startYear: (MAP && MAP.year) || RULES.startYear, // 이 시즌이 시작한 해 (지도 파일의 year, 없으면 rules.js)
    scenario: (MAP && MAP.scenario) || RULES.scenario, // 시나리오 이름 (지도 파일의 scenario, 없으면 rules.js)
    turn: 0,      // 지난 턴 수. 게임 속 날짜 = 시작한 해 1월 + turn달
    foodPrice: RULES.foodBuy.start, // 군량 시세 (금 1당 군량)
    generals: {}, // 계정id → 장수
    cities: {},
    owners: {},
    emptyStart: !!(MAP && MAP.factions && !MAP.factions.some(f => !f.extra && f.id !== BANDIT.id)) || undefined, // 빈 땅 시작 (2026-12-15): 지도에 세력이 하나도 없으면
    ownerLog: [], // 세력 변화 기록 (2026-11-03, 시즌 5부터): [턴, 성id, 새 주인 세력id('' = 공백)]. 처음 주인은 지도 파일. 명예의 전당 다시 보기용
  };
  ensureCities();
  return S;
}

// 지도에 있는 모든 성에 상태를 만들어 둔다 (지도를 고쳐 새 성이 생겨도 채워 넣는다)
function ensureCities() {
  for (const c of MAP.cities) if (!S.cities[c.id]) S.cities[c.id] = newCityState(c.grade);
  // 최대치가 줄었으면 넘친 내정 수치를 깎는다
  for (const c of MAP.cities) for (const k of Object.keys(DOMESTIC)) S.cities[c.id][k] = Math.min(S.cities[c.id][k], devMax(c.grade, k));
}

// 세력별 장수 수 기록 (2026-11-19, 멸망 보상용): S.heads[fid] = 최근 window턴의 장수 수 (테스트 장수 빼고). advance에서 매턴 적는다
function recordHeads() {
  const W = RULES.destroyMerit.heads.window, cnt = {};
  for (const g of allGenerals()) if (g.faction && !g.test) cnt[g.faction] = (cnt[g.faction] || 0) + 1;
  S.heads = S.heads || {};
  for (const f of MAP.factions) {
    if (f.id === BANDIT.id) continue;
    const a = S.heads[f.id] = S.heads[f.id] || [];
    a.push(cnt[f.id] || 0);
    while (a.length > W) a.shift();
  }
}
const headsOf = fid => Math.max(0, ...((S.heads || {})[fid] || []), allGenerals().filter(g => g.faction === fid && !g.test).length);
// 멸망시킨 세력 보상 (2026-11-13 기획자, 시즌 7부터): 마지막 성을 빼앗은 세력의 장수 모두. 시즌 7은 명성 +50 · 금 +1,000 · 경험치 +30 고정, 시즌 8부터는 망한 세력 장수 수에 따라 (RULES.destroyMerit.heads, 2026-11-19)
function destroyReward(fid, gone) {
  if (seasonNow() < 7) return;
  const R0 = RULES.destroyMerit, cmd = commanderOf(fid), name = factionById(gone).name;
  // 시즌 8부터 (2026-11-19 기획자): 망한 세력의 최근 10턴 최대 장수 수에 따라 (headsOf)
  const H = R0.heads, byHeads = seasonNow() >= H.fromSeason, D9 = RULES.destroyS9, s9 = seasonNow() >= D9.fromSeason;
  // 시즌 9부터 (2026-11-23 기획자): 장수 0명 세력은 보상 없음, n = N - 1, 받는 세력 인원 배율
  const N = s9 ? Math.min(D9.maxN, headsOf(gone)) : 0;
  if (s9 && N <= 0) return;
  const n = s9 ? N - 1 : byHeads ? Math.min(H.max, headsOf(gone)) : 0;
  const size = membersOf(fid).filter(g => !g.test).length, mul = s9 ? D9.sizeMul.find(([upTo]) => size <= upTo)[1] : 1;
  const sc = v => Math.round(v * mul);
  const R = byHeads ? { member: sc(H.base.merit + H.per.merit * n), commander: sc(H.base.merit + H.per.merit * n), gold: sc(H.base.gold + H.per.gold * n), exp: sc(H.base.exp + H.per.exp * n) } : R0;
  const who = s9 ? ` (${name} 장수 ${N}${N >= D9.maxN ? '명 이상' : '명'}${mul < 1 ? ` · 우리 세력 ${size}명이라 ×${mul}` : ''})` : byHeads ? ` (${name} 장수 ${n}${n >= H.max ? '명 이상' : '명'})` : '';
  for (const g of membersOf(fid)) {
    const m = g === cmd ? R.commander : R.member;
    g.merit = (g.merit || 0) + m;
    const got = earnGold(g, R.gold); // 금 최대치를 넘는 만큼은 못 받는다
    addLog(g, `☆ ${name} 세력을 멸망시켰다${who}. 명성 +${m} (${fmt(g.merit)}) · 금 +${fmt(got)} · 통솔·무력·지력 경험치 +${R.exp}`);
    for (const k of ["lea", "war", "int"]) gainStatExp(g, k, R.exp); // 2026-11-14
  }
  if (typeof factionNotice === "function") factionNotice(fid, `☆ ${name} 세력을 멸망시켰다${who}! 우리 세력 장수 모두 명성 +${R.member} · 금 +${fmt(R.gold)} · 통솔·무력·지력 경험치 +${R.exp}${cmd && R.commander !== R.member ? ` (대도독 명성 +${R.commander})` : ""}`);
}
// 성의 주인. 처음엔 지도 파일대로, 점령하면 S.owners에 기록해서 지도에 덮어쓴다
function applyOwners() {
  applyExtraFactions();
  for (const c of MAP.cities) if (c.id in S.owners) c.faction = S.owners[c.id];
}
// 주고받기 (2026-11-22, 시즌 9부터): 이번 함락 바로 전에 주인이 바뀐 지 RULES.recaptureGold.turns 턴 안이면 true
function recaptured(c, fid) {
  const R = RULES.recaptureGold;
  if (seasonNow() < R.fromSeason) return false;
  const log = S.ownerLog || [];
  let skip = true; // 맨 끝의 이번 함락 기록은 건너뛴다
  for (let i = log.length - 1; i >= 0; i--) {
    const [t, id, f2] = log[i];
    if (id !== c.id) continue;
    if (skip && t === S.turn && f2 === fid) { skip = false; continue; }
    return S.turn - t <= R.turns;
  }
  return false;
}
// 여러 성 주인을 한꺼번에 바꾸는 동안 통일 판정을 미룬다 (2026-12-18: 36턴 1인 세력 정리 중간에 통일되면 처리 순서에 따라 승자가 바뀌었다). 다 바꾼 뒤 한 번 판정
let unifyHold = false;
function setOwner(c, fid) {
  const before = c.faction;
  c.faction = fid;
  S.owners[c.id] = fid;
  if (before !== fid) (S.ownerLog = S.ownerLog || []).push([S.turn, c.id, fid || '']);
  if (before !== fid && S.cities[c.id]) clearBesiege(S.cities[c.id]); // 주인이 바뀌면 포위 기록도 처음부터 (2026-11-19)
  const pol = fid && S.policy && S.policy[fid]; // 대도독 방침: 공격 목표 성을 차지하면 공격 목표만 저절로 풀린다 (2026-11-14 기획자)
  if (pol && pol.atk === c.id) { pol.atk = null; if (!pol.def) delete S.policy[fid]; }
  const lost = before && before !== fid && S.policy && S.policy[before]; // 방어 목표 성을 빼앗기면 방어 목표만 저절로 풀린다 (2026-11-14 기획자)
  if (lost && lost.def === c.id) { lost.def = null; if (!lost.atk) delete S.policy[before]; }
  if (before && before !== fid) for (const e of Object.values((S.edicts || {})[before] || {})) if (e.city === c.id && e.until > S.turn) e.until = S.turn; // 집결지·개발 중인 성을 빼앗기면 그 자리에서 끝나고 쿨타임이 시작된다 (2026-12-25)
  if (before && before !== BANDIT.id && citiesOfFaction(before).length === 0) logAll(`☆ ${factionById(before).name} 세력이 멸망했다.`);
  if (before && before !== BANDIT.id && fid && citiesOfFaction(before).length === 0) destroyReward(fid, before); // 도적군 성을 다 되찾아도 멸망 보상은 없다
  if (emptyMode() && !S.multiSeen && playable().length >= 2) S.multiSeen = true; // 빈 땅 시작: 세력이 둘 이상 있었던 적이 있어야 통일 (2026-12-15)
  if (!unifyHold) checkUnify(fid === BANDIT.id || (!fid && emptyMode()) ? soleFaction() : fid); // 도적군이 마지막 다른 세력을 무너뜨려도 남은 한 세력이 통일 (2026-11-22)
  if (!emptyMode() && before && before !== fid && before !== BANDIT.id && citiesOfFaction(before).length === 0) absorbFree(soleFaction()); // 빈 땅 시작 시즌엔 통일할 때만 흡수 (2026-12-15) // 남은 세력이 하나면 재야를 모두 그 세력으로 (멸망한 세력 장수는 retreatFrom에서)
}

// 불러온 세계를 지금 지도·규칙에 맞춘다 (지도를 고쳤거나 예약표 칸 수를 바꿨을 때)
function fixWorld() {
  ensureCities();
  applyOwners();
  trimDefense();
  // 세력별 몸담은 턴 수를 세기 전부터 있던 장수는, 지금 세력에 지금까지의 턴을 모두 준다 (2026-10-26, 한 번만)
  if (!S.factionTurnsInit) {
    for (const g of allGenerals()) if (g.faction && !g.factionTurns) g.factionTurns = { [g.faction]: S.turn };
    S.factionTurnsInit = true;
  }
  for (const g of allGenerals()) {
    if (!g.log) g.log = []; // 기록을 gen_logs 표로 옮긴 뒤의 세계에는 기록이 없다 (예전 서버로 되돌려도 깨지지 않게)
    if (g.log && g.log.length > RULES.logMax) g.log.length = RULES.logMax; // 기록 줄 수를 줄였을 때
    g.queue = (g.queue || []).slice(0, RULES.queueSize).map(o => (o && COMMANDS[o.cmd] ? o : null)); // 없어진 명령은 비운다
    while (g.queue.length < RULES.queueSize) g.queue.push(null);
    // 장수 특성 목록을 바꿔서 없어진 특성이면 다시 뽑게 한다 (2026-10-28 임시 목록 → 기획자 목록)
    if (g.trait && !GENERAL_TRAITS[g.trait]) delete g.trait;
    if (g.traitOffer && g.traitOffer.some(k => !GENERAL_TRAITS[k])) { delete g.traitOffer; delete g.traitRerolls; }
    // 지도를 고쳐서 내 세력이 사라졌으면 세력 없는 장수가 된다
    if (g.faction && !citiesOfFaction(g.faction).length) {
      g.faction = null;
      g.city = null;
      addLog(g, '소속 세력이 사라졌다. 새 세력을 찾아야 한다.');
    }
    // 지도를 고쳐서 내 성이 다른 세력 것이 됐으면 내 세력의 다른 성으로 옮긴다
    const city = g.faction && cityById(g.city);
    if (g.faction && (!city || city.faction !== g.faction)) {
      const home = startCity(g.faction);
      g.city = home.id;
      addLog(g, `지도가 바뀌어 ${josa(home.name, '으로')} 옮겼다.`);
    }
  }
}

// ===== 장수 만들기·세력 소속 (기획서 12장) =====
// 능력치는 주사위로 나올 수 있는 값(한 항목 30~70, 합 170)에 보너스를 더한 것만 받는다. 틀리면 이유를 돌려준다
function addGeneral(id, { name, face, stats }) {
  name = String(name || '').trim();
  if (!name || name.length > 8) return '장수 이름은 1~8자로 적어 주세요.';
  if (S.generals[id]) return '이미 장수가 있어요.';
  const nameKey = n => String(n || '').trim().toLowerCase(); // 앞뒤 공백과 영어 대소문자는 따지지 않는다 (2026-11-01)
  if (allGenerals().some(g => nameKey(g.name) === nameKey(name))) return '이미 있는 장수 이름이에요.';
  if (!FACES.some(f => f.id === face)) return '얼굴을 골라 주세요.';
  const vals = STATS.map(st => stats && stats[st.key]);
  const sum = vals.reduce((s, v) => s + v, 0);
  if (vals.some(v => !Number.isInteger(v) || v < ROLL.min || v > Math.min(ROLL.max + RULES.startBonus, RULES.statMax)) ||
      sum > ROLL.total + RULES.startBonus) return '능력치가 올바르지 않아요.';
  const g = S.generals[id] = {
    id, name, face, faction: null, city: null, // 세력은 다음 화면에서 고른다
    stats: Object.fromEntries(STATS.map(st => [st.key, stats[st.key]])),
    troops: 0, unitType: null, defense: true, createdAt: Date.now(), // 장수를 만든 시각 (관리 페이지 가입자 탭, 2026-11-06)
    // 병종은 첫 징병 때 고른다
    gold: RULES.startGold, merit: 0, statExp: {}, siege: {}, gear: {}, intel: {},
    queue: Array(RULES.queueSize).fill(null), // 앞으로 queueSize턴의 예약 명령 (null = 대기)
    log: [],
  };
  addLog(g, `${name}, 천하에 뜻을 품고 길을 나서다.`);
  return '';
}

// 하야한 세력에 다시 들어가려면 남은 턴 수 (0이면 들어갈 수 있음)
const rejoinLeft = (g, fid) => (g && g.leftFaction && (g.leftFaction.all || g.leftFaction.id === fid) ? Math.max(0, g.leftFaction.until - S.turn) : 0); // all: 스스로 하야 (시즌 8부터 모든 세력)

// 금낭: 장수 특성 TRAIT_DRAW개를 겹치지 않게 무작위로 (다시 뽑을 때는 방금 나온 것을 되도록 빼고)
// 티어마다 뽑힐 비율이 다르다: 상이 가장 드물고 하가 가장 흔하다 (TRAIT_TIER_WEIGHT, 2026-10-28)
// sure: 이 티어들 중 하나는 꼭 나오게 한다 (탐색 특성 주머니는 중 이상 1장 보장, 2026-10-28). 안 나왔으면 무작위 한 장을 그 티어에서 다시 뽑아 바꾼다
function drawTraits(prev = [], sure = null) {
  let pool = traitIds().filter(k => !prev.includes(k));
  if (pool.length < TRAIT_DRAW) pool = traitIds();
  const weight = k => TRAIT_TIER_WEIGHT[GENERAL_TRAITS[k].tier] || 1;
  const pick = list => { // 티어 비율대로 하나 (뽑은 것은 list에서 뺀다)
    let r = Math.random() * list.reduce((s, k) => s + weight(k), 0), i = 0;
    while (i < list.length - 1 && (r -= weight(list[i])) >= 0) i++;
    return list.splice(i, 1)[0];
  };
  const out = [];
  while (out.length < TRAIT_DRAW && pool.length) out.push(pick(pool));
  const good = k => sure.includes(GENERAL_TRAITS[k].tier);
  if (sure && !out.some(good)) {
    const better = pool.filter(good);
    if (better.length) out[Math.floor(Math.random() * out.length)] = pick(better);
  }
  return out;
}
// 임관 상한 (2026-11-15, RULES.joinCap): 지금 그 세력이 막혔는지. 관리자 장수도 플레이 장수라 센다 (기획자), 테스트 장수만 뺀다
function joinCapInfo(fid) {
  const R = RULES.joinCap;
  const st = R && joinCapStep(S.turn || 0); // 2026-12-13: 단계마다 비율이 다르다
  if (!st) return null;
  if (S.joinCapOff && (!emptyMode() || st === JOIN_CAP_TAIL)) return null; // 한번 꺼지면 끝 (2026-12-13 기획자)
  if (playable().length <= (st.offAt ?? R.offAt ?? 2)) return null; // 2026-11-26: 30%라 3개 이하에서 끔 (34·33·33이면 모두 막힘). 4개 이상이면 한 곳은 25% 이하라 늘 열린다. // 2026-11-20 기획자: 성 있는 세력이 2개 이하면 제한 끔 (둘 다 40%를 넘어 갈 곳이 없어지는 일 막기). 3개 이상이면 40%짜리는 많아야 2개라 늘 한 곳은 열린다
  const list = allGenerals().filter(x => x.faction && !x.test);
  if (list.length < R.minTotal) return null;
  const n = list.filter(x => x.faction === fid).length;
  if (n <= (R.free || 0)) return null; // 장수 free명 이하 세력은 늘 들어갈 수 있다 (2026-12-17 기획자, 빈 땅 시작)
  return n >= list.length * st.rate ? { n, total: list.length, rate: st.rate, until: joinCapUntil(st) } : null;
}
// 재야 (2026-11-16, 시즌 8부터): 세력은 없지만 성에 머무는 장수
const roninOn = () => seasonNow() >= RULES.ronin.fromSeason;
const isRonin = g => !!g && roninOn() && !g.faction && !!g.city;
// 재야 이동: 누구 땅이든 n칸 (먼 길 규칙은 이동과 같다)
function roninReach(fromId, steps) {
  const seen = new Set([fromId]);
  let ring = [cityById(fromId)];
  for (let step = 0; step < steps && ring.length; step++) {
    const next = [];
    for (const c of ring) for (const n of neighborsOf(MAP, c)) {
      const far = isFarRoad(c, n);
      if (far && step > 0) continue;
      if (!seen.has(n.id)) { seen.add(n.id); if (!far) next.push(n); }
    }
    ring = next;
  }
  seen.delete(fromId);
  return MAP.cities.filter(c => seen.has(c.id));
}
function joinFaction(g, fid, cityId) {
  if (g.faction) return '이미 세력에 소속되어 있어요.';
  const f = factionById(fid);
  if (!f || !playable().includes(f)) return '고를 수 없는 세력이에요.';
  const wait = rejoinLeft(g, f.id);
  if (wait) return g.leftFaction.all ? `하야한 지 얼마 안 돼서 ${wait}턴 뒤(${dateText(g.leftFaction.until)})부터 임관할 수 있어요.` : `${f.name} 세력은 떠난 지 얼마 안 돼서 ${wait}턴 뒤(${dateText(g.leftFaction.until)})부터 다시 들어갈 수 있어요.`;
  const cap = joinCapInfo(f.id); // 관리자도 똑같이 막힌다
  if (cap) return `${f.name} 세력은 장수가 많아서(${cap.n}/${cap.total}명, ${Math.round(cap.rate * 100)}% 이상) ${cap.until}는 임관할 수 없어요.`;
  const picked = cityById(cityId);
  const home = picked && picked.faction === f.id ? picked : startCity(f.id);
  g.faction = f.id; g.joinedAt = Date.now(); questClear(g); // 맡은 의뢰는 사라진다 (2026-12-17) // joinedAt: 이 세력에 들어온 시각 (직위 동점 순서, 2026-12-11)
  g.joins = (g.joins || 0) + 1; // 세력에 들어간 횟수 (개국공신은 한 번만 들어간 장수)
  if (g.joins === 1) g.firstJoin = Date.now(); // 첫 임관 시각: 명성 1위가 동점일 때 먼저 임관한 장수가 받는다 (2026-11-02)
  delete g.fallen; // 멸망 알림은 새 세력에 들어가면 끝
  delete g.food; // 재야 개인 군량은 임관하면 증발 (2026-11-24, 병력은 유지). 2026-11-25 기획자: 기록은 남기지 않는다
  g.city = home.id;
  capDefense(g);
  addLog(g, `${g.name}, ${f.name} 세력에 몸을 담다. ${home.name}에서 첫발을 내딛는다.`);
  return '';
}

// ===== 관리자 에디터 (2026-11-18 기획자) =====
// 테스트용: 관리자 자기 장수의 능력치·금·명성·병력·병종·특성·보물을 바로 바꾼다.
// 관리자 스스로의 오용도 막으려고, 세계에 장수가 그 관리자 한 명뿐일 때만 된다. 화면(game.js)과 서버가 같은 함수로 막는다
// 서버: action 'adminEdit' → 관리자인지 확인한 뒤 adminEdit(S.generals[내 id], payload)를 부르고, 돌려준 글이 있으면 error로
// +1턴 (2026-11-21 기획자): 실제 시즌 중(나 말고 다른 장수가 있으면)에는 못 쓴다. 🧪 테스트 장수는 세지 않는다
const skipBlocked = g => allGenerals().some(x => !x.test && x !== g);
function editorBlocked(g) {
  if (!g) return '장수가 없어요.';
  const all = allGenerals().filter(x => !x.test); // 🧪 테스트 장수는 세지 않는다 (2026-11-28 기획자)
  if (all.length !== 1 || all[0] !== g) return `세계에 내 장수 혼자일 때만 쓸 수 있어요 (테스트 장수 빼고 지금 장수 ${all.length}명).`;
  return '';
}
function adminEdit(g, p = {}) {
  const why = editorBlocked(g);
  if (why) return why;
  const num = (v, lo, hi) => { const n = Math.round(Number(v)); return v === '' || v == null || !Number.isFinite(n) ? null : Math.max(lo, Math.min(hi, n)); };
  for (const st of STATS) {
    const v = num(p[st.key], 1, RULES.statMax);
    if (v != null && v !== g.stats[st.key]) { g.stats[st.key] = v; (g.statExp = g.statExp || {})[st.key] = 0; } // 바꾼 능력치는 쌓인 경험치를 비운다
  }
  const gold = num(p.gold, 0, 1e8); if (gold != null) g.gold = gold;
  const merit = num(p.merit, 0, 1e7); if (merit != null) g.merit = merit;
  if (p.unitType !== undefined) { if (UNIT_TYPES[p.unitType]) g.unitType = p.unitType; else if (p.unitType === '') { g.unitType = null; g.troops = 0; } }
  const troops = num(p.troops, 0, troopsMax(g)); // 능력치를 먼저 바꾸니 새 통솔 기준 최대치
  if (troops != null) { g.troops = troops; if (troops > 0 && !g.unitType) g.unitType = '보병'; }
  if (p.trait !== undefined) { if (GENERAL_TRAITS[p.trait]) g.trait = p.trait; else if (p.trait === '') delete g.trait; }
  if (p.siege !== undefined) { if (SIEGE[p.siege]) { const same = g.siege && g.siege[p.siege]; g.siege = { [p.siege]: true }; if (!same) { g.siegeDur = siegeDurMax(g); delete g.siegeFix; siegeModeReset(g); } } else if (p.siege === '') { g.siege = {}; delete g.siegeDur; delete g.siegeFix; siegeModeReset(g); } } // 병기 (2026-11-29 기획자)
  const dur = num(p.siegeDur, 1, siegeDurMax(g)); if (dur != null && g.siege && Object.values(g.siege).some(Boolean)) g.siegeDur = dur; // 내구도
  if (p.treasure !== undefined) { if (TREASURES[p.treasure]) g.treasures = [p.treasure]; else if (p.treasure === '') g.treasures = []; delete g.treasureFound; } // 보물 (한 장수 1개 규칙대로 하나만. 혼자일 때라 주인 겹칠 일 없음)
  return ''; // 기록은 남기지 않는다 (2026-11-18 기획자)
}

// ===== 천하통일 (기획서 6장) =====
// 다른 세력이 모두 멸망하면 통일. 공백지는 따지지 않는다. 통일하면 시즌이 끝나 턴이 멈추고,
// 다음 시즌은 개발자가 직접 시작한다 (개발자 도구의 "새 시즌 시작")
function checkUnify(fid) {
  if (S.unified || !fid || fid === BANDIT.id) return;
  if (MAP.factions.some(f => f.id !== fid && f.id !== BANDIT.id && citiesOfFaction(f.id).length > 0)) return;
  if (emptyMode() && (!S.multiSeen || citiesOfFaction(fid).length < unifyNeed())) return; // 빈 땅 시작 (2026-12-15 기획자): 둘 이상이던 뒤 하나만 남고 + 성 절반(올림) 이상
  // 2026-11-22 기획자: 세력이 하나만 남으면 도적군 성은 그 세력이 저절로 흡수하고 통일 (예전엔 도적군 성도 다 되찾아야 했다)
  const bc = citiesOfFaction(BANDIT.id);
  for (const c of bc) {
    c.faction = fid; S.owners[c.id] = fid;
    (S.ownerLog = S.ownerLog || []).push([S.turn, c.id, fid]);
    if (S.cities[c.id]) clearBesiege(S.cities[c.id]);
  }
  if (bc.length) logAll(`${RULES.bandit.icon} 남은 도적군 성 ${josa(bc.map(c => c.name).join('·'), '이가')} ${factionById(fid).name} 세력에 흡수되었다.`);
  S.unified = { faction: fid, turn: S.turn }; // 기록은 그 턴의 전투 보고서 뒤에 남긴다 (advance)
  absorbFree(fid); // 천통 시점엔 모두가 그 세력원 (2026-11-18 기획자)
}

// 명성 순위: 모든 장수를 명성 순으로
// 가장 오래 몸담은 세력 (같으면 지금 세력). 명예의 전당과 통일 화면의 명성 순위에 쓴다
function homeFaction(g) {
  const turns = g.factionTurns || {};
  return Object.keys(turns).reduce((best, f) => (!best || turns[f] > turns[best] || (turns[f] === turns[best] && f === g.faction) ? f : best), null) || g.faction;
}
const meritRanking = () => allGenerals()
  .map(g => ({ id: g.id, name: g.name, faction: g.faction, merit: g.merit })).sort((a, b) => b.merit - a.merit);

// 기능 스위치가 꺼진 명령인지
const FEATURE_OF = { tech: 'tech', siege: 'siege', spy: 'spy', explore: 'explore', shop: 'shop', buy: 'shop' };
// 시즌 9부터 없어진 명령 (2026-11-23): 수련은 모두, 탐색은 재야만 남김. g가 없으면 일반 장수로 본다
const cmdGone = (cmd, g) => (cmd === 'chore' && seasonNow() < RULES.chore.from) || (cmd === 'raid' && (RULES.raid.off || seasonNow() < RULES.raid.fromSeason)) || (cmd === 'rise' && seasonNow() < RULES.rise.fromSeason) || (cmd === 'gift' && seasonNow() < RULES.gift.fromSeason) || (seasonNow() >= RULES.s9cmd.fromSeason && cmd === 'explore' && !isRonin(g)) /* 2026-12-10: 수련은 시즌 9에 다시 */; // 약탈·거병은 시즌 9부터 (2026-11-25)
const cmdOn = (cmd, g) => (!FEATURE_OF[cmd] || RULES.features[FEATURE_OF[cmd]]) && !cmdGone(cmd, g);
// 뽑을 수 있는 특성 (시즌마다 off로 빠지는 것 제외, 2026-11-23)
const traitIds = () => Object.keys(GENERAL_TRAITS).filter(k => !GENERAL_TRAITS[k].off);

// fid 세력 성 가운데, fromId에서 그 세력 땅만 밟고 maxSteps칸 안에 갈 수 있는 성들 (이동 목적지)
// (fromId가 아직 내 성이 아니어도 된다: 예약표에서 출진 뒤 그 성에 있을 거라고 짐작할 때)
// 먼 길(RULES.farRoads)은 한 번에 그 길 하나만: 첫 칸으로만 탈 수 있고, 건너간 성에서 더 가지 못한다 (2026-11-03)
// 2026-11-11: 지도 파일에 farRoads([성 id, 성 id] 쌍)가 있으면 그것을 쓴다 (지도 편집기에서 연결마다 켜고 끈다). 없으면 예전 지도처럼 RULES.farRoads(성 이름)
const isFarRoad = (a, b) => (typeof MAP !== 'undefined' && MAP && Array.isArray(MAP.farRoads)
  ? MAP.farRoads.some(([p, q]) => (p === a.id && q === b.id) || (p === b.id && q === a.id))
  : (RULES.farRoads || []).includes(a.name + '-' + b.name) || (RULES.farRoads || []).includes(b.name + '-' + a.name));
// 먼 길 원정 배율 (2026-11-14, 시즌 7부터): from → to가 먼 길이면 출진 금·군량 × RULES.farMarch.mult
const marchMult = (from, to) => (from && to && seasonNow() >= RULES.farMarch.from && isFarRoad(from, to) ? RULES.farMarch.mult : 1);
// 먼 길 2턴 출진 (2026-11-28 기획자, 시즌 9부터 RULES.farMarch.twoTurnFrom): 1턴에 출발(금·군량을 내고 다음 칸은 '행군' 칸으로 잠김), 2턴에 도착해 전투.
// 행군 중(g.march)에는 원래 성에 있지만 수비에 끼지 않는다. 출진 쿨타임은 전투한 턴부터 센다
const farTwoTurn = (from, to) => !!(from && to && seasonNow() >= (RULES.farMarch.twoTurnFrom || 99) && isFarRoad(from, to));
const onMarch = g => !!(g && g.march && g.march.turn >= S.turn - 1); // 출발한 턴 ~ 도착하는 턴까지 (도착하면 지운다. 끊긴 행군은 다음 턴에 저절로 끝)
// anyPath (2026-11-03 시즌 5, 뼈에게 닿기를): 남의 성·공백지를 지나도 된다. 도착하는 곳은 여전히 아군 성
function linkedOwnCities(fromId, fid, maxSteps = Infinity, anyPath = false) {
  const seen = new Set([fromId]), limited = maxSteps !== Infinity;
  let ring = [cityById(fromId)];
  for (let step = 0; step < maxSteps && ring.length; step++) { // 한 칸씩 넓혀 간다
    const next = [];
    for (const c of ring) {
      for (const n of neighborsOf(MAP, c)) {
        const far = limited && isFarRoad(c, n);
        if (far && step > 0) continue; // 다른 칸을 지나온 뒤에는 먼 길을 못 탄다
        if ((anyPath || n.faction === fid) && !seen.has(n.id)) { seen.add(n.id); if (!far) next.push(n); } // 먼 길로 건너간 성에서는 멈춘다
      }
    }
    ring = next;
  }
  seen.delete(fromId);
  return MAP.cities.filter(c => seen.has(c.id) && c.faction === fid);
}

// ===== 턴 =====
// 매 턴(게임 속 1달, 모든 장수가 같은 정각)마다: 예약 명령 실행 → 금 수입(1·4·7·10월) → 군량 수확(4·10월) → 병사가 군량을 먹음.
// 아무도 접속하지 않아도 지난 턴들을 차례로 처리한다. 처리한 턴 수를 돌려준다
function advance() {
  const t = now();
  let turns = 0;
  const starved = new Set();
  if (S.unified || S.paused) return 0; // 시즌이 끝났거나 관리자가 멈췄으면 턴이 흐르지 않는다
  while (nextTurn(S.incomeAt) <= t) {
    const mark = nextTurn(S.incomeAt);
    if (turns >= 24 * 30) { S.incomeAt = turnStart(t); break; } // 오래 비워 둬도 최대 720턴치만
    S.turn++; // 게임 속 한 달이 흐른다
    if (seasonNow() >= RULES.destroyMerit.heads.fromSeason) recordHeads(); // 멸망 보상용 장수 수 (명령 실행 전, 2026-11-19)
    if (emptyMode()) applyOfficeFx(); // 관직 효과 켜고 끄기 (명령 실행 전, 2026-12-16)
    runOrders(mark);
    if (emptyMode() && S.turn >= RULES.empty.freeTurns && !S.soloSwept) { // 자유 거병 기간이 끝나는 턴: 장수 1명뿐인 거병 세력은 흩어진다 (2026-12-18 기획자)
      S.soloSwept = true;
      const solos = (S.extraFactions || []).filter(x => soloRise(x.id)).map(x => x.id); // 정리할 세력을 먼저 정해 둔다 (하나를 흩는 사이 다른 세력에 장수가 들어가 1인이 아니게 되지 않도록)
      unifyHold = true;
      try { for (const fid of solos) soloDisband(fid, false); } finally { unifyHold = false; }
      if (solos.length) checkUnify(soleFaction()); // 다 흩은 뒤 한 번: 남은 세력이 하나고 성 unifyRate 이상이면 통일 (처리 순서와 상관없이)
    }
    questTick(); // 재야 의뢰 기한 (2026-12-17)
    if (!S.joinCapOff && joinCapTail(S.turn) && playable().length <= JOIN_CAP_TAIL.offAt) S.joinCapOff = true; // 시즌 11 임시 규칙 (2026-12-26 기획자)
    if (!S.joinCapOff && !emptyMode() && playable().length <= (RULES.joinCap.offAt || 2)) S.joinCapOff = true; // 임관 제한이 한번 꺼지면 이번 시즌엔 다시 안 켜진다 (2026-12-13 기획자, 거병으로 세력이 늘어도)
    trimDefense();
    // 개인 특성 기강 잡기 (2026-10-28): 기강 잡기 장수가 머무는 성은 매턴 치안 +2 (여럿이 있어도 성마다 한 번)
    const drilled = new Set();
    for (const g of allGenerals()) if (g.faction && g.city && gTrait(g).peaceTurn && !drilled.has(g.city)) {
      drilled.add(g.city);
      const cs = S.cities[g.city];
      cs.peace = Math.min(devMax(cityById(g.city).grade, 'peace'), cs.peace + gTrait(g).peaceTurn);
    }
    // 세력 특성 모든 성 치안 매턴 (2026-11-06, 지도 파일 특성 peaceTurn): 그 세력의 모든 성
    for (const c of MAP.cities) {
      const n = c.faction && traitOf(c.faction).peaceTurn;
      if (!n) continue;
      const cs = S.cities[c.id];
      cs.peace = Math.max(0, Math.min(devMax(c.grade, 'peace'), cs.peace + n));
    }
    // 수비대장(유저 없는 세력의 성)은 매달 병력을 조금씩 되찾는다 (2026-10-26). 한번 전멸(0)하면 다시 생기지 않는다 (2026-10-28)
    for (const c of MAP.cities) if (hasGuard(c) && S.cities[c.id].guard > 0) { const cs = S.cities[c.id]; cs.guard = Math.max(cs.guard, Math.min(RULES.guardTroops[c.grade], (cs.guard || 0) + RULES.guardRegen)); } // 징병으로 회복 상한보다 많으면 그대로
    // 수도 수비대 자동 회복 (2026-11-20 기획자, 시즌 8부터): 장수가 있는 세력의 수도도 매달 +300, 징병 최대치 12,000까지 (같은 날 10,000에서) (0이어도 회복, 징병으로 더 많으면 그대로)
    if (capitalOn()) for (const c of MAP.cities) if (c.grade >= 4 && c.faction && !hasGuard(c)) { const cs = S.cities[c.id]; cs.guard = Math.max(cs.guard || 0, Math.min(RULES.guardMax[4], (cs.guard || 0) + RULES.capital.guardRegen)); }
    // 세력마다 몸담은 턴 수 (명예의 전당 소속 = 가장 오래 있었던 세력)
    for (const g of allGenerals()) if (g.faction) { g.factionTurns = g.factionTurns || {}; g.factionTurns[g.faction] = (g.factionTurns[g.faction] || 0) + 1; }
    if (S.unified) { // 이번 턴에 통일했다
      logAll(`🏆 ${dateText(S.turn)}, ${factionById(S.unified.faction).name} 세력이 천하를 통일했다!`);
      S.incomeAt = mark; turns++; break;
    }
    const month = dateOf(S.turn).month;
    const foodRate = runRegionEvents(month); // 지역 이벤트 (2026-11-04): 금 수입·수확보다 먼저
    runBandits(); // 도적 (2026-11-18, 시즌 8부터)
    runBesiege(); // 포위 (2026-11-19, 시즌 8부터)
    // 금: 장수마다 자기가 있는 성의 상업에 따라 자기 금으로
    if (RULES.goldMonths.includes(month)) {
      const heads = {}; // 성 정원 (2026-11-12, 시즌 7부터): 성마다 그 세력 장수 수
      for (const g of allGenerals()) if (g.faction) heads[g.faction + '|' + g.city] = (heads[g.faction + '|' + g.city] || 0) + 1;
      const facOf = {}; // 세력마다 성 개수·평균 상업 (시즌 8부터 금 수입 저점, 2026-11-16)
      const facStat = fid => facOf[fid] || (facOf[fid] = (() => { const cs = citiesOfFaction(fid); return { n: cs.length, avg: cs.length ? Math.round(cs.reduce((s, c) => s + S.cities[c.id].comm, 0) / cs.length) : 0 }; })());
      const floorOn = seasonNow() >= RULES.goldFloor.fromSeason;
      for (const g of allGenerals()) {
        if (!g.faction) continue;
        if ((S.bans || {})[g.id] > Date.now()) { addLog(g, `💰 ${dateText(S.turn)} 금 수입 없음 (계정 정지 중)`); continue; } // 정지 중엔 금 수입 없음 (2026-11-22)
        const c = cityById(g.city), n = heads[g.faction + '|' + g.city], crowd = crowdRate(c.grade, n);
        const capG = capitalOf(g.faction) ? RULES.capital.gold : 0, cmdG = cmdPerk(g) ? RULES.commander.perkGold : 0, aid = aideOf(g), aideG = aid ? RULES.aide.gold : 0; // 보좌관 +5% (2026-12-18) // 대도독 금 수입 +5% (2026-11-23, 시즌 9부터) // 수도가 있는 세력 금 수입 +5% (2026-11-16, 시즌 8부터)
        const cs = S.cities[g.city], fac = floorOn ? facStat(g.faction) : null, got = earnGold(g, Math.floor(goldIncome(cs, g.merit, crowd, fac) * (1 + (traitOf(g.faction).gold || 0) + (gTrait(g).gold || 0) + capG + cmdG + aideG))); // 세력 특성, 개인 특성 부호
        const crowdPct = crowd < 1 ? Math.round((1 - goldIncome(cs, 0, crowd, fac) / goldIncome(cs, 0, 1, fac)) * 100) : 0; // 정원 초과로 줄어든 비율 (전체 금 수입 기준)
        const floorText = fac ? ` · 세력 평균 상업 ${fac.avg}${fac.n * RULES.goldFloor.perCity >= 0.005 ? ` · 성 ${fac.n}개 +${Math.round(Math.min(RULES.goldFloor.cityMax, fac.n * RULES.goldFloor.perCity) * 1000) / 10}%` : ''}` : '';
        addLog(g, `💰 ${dateText(S.turn)} 금 수입 +${fmt(got)} (${c.name} 상업 ${cs.comm}${floorText}${capG ? ` · 수도 +${Math.round(capG * 100)}%` : ''}${cmdG ? ` · 대도독 +${Math.round(cmdG * 100)}%` : ''}${aideG ? ` · ${AIDES[aid].name} +${Math.round(aideG * 100)}%` : ''}${crowdPct ? ` · 정원초과로 -${crowdPct}%` : ''}${meritBonus(g.merit) >= 0.01 ? ` · 명성 +${Math.floor(meritBonus(g.merit) * 100 + 1e-9)}%` : ''}${peaceIncome(cs.peace) < 1 ? ` · 낮은 치안으로 -${Math.round((1 - peaceIncome(cs.peace)) * 100)}%` : ''})`);
      }
    }
    for (const g of allGenerals()) if (g.treasureFound && g.treasureFound.until != null && S.turn >= g.treasureFound.until) chooseFoundTreasure(g, 'sell', true); // 또 찾은 보물: 기한(TREASURE_RULES.foundTurns) 지나면 새 보물 자동 판매 (2026-12-13 기획자, 다시 켬)
    if (month === 12) runSantaGifts(); // 개인 특성 안산타의 선물 (2026-12-05, 시즌 9부터)
    // 군량 시세: 매달 RULES.foodBuy.steps 확률로 -2~+2 (4~8, 2026-11-10)
    const steps = Object.entries(RULES.foodBuy.steps); let roll = Math.random() * steps.reduce((s, [, w]) => s + w, 0), step = 0;
    for (const [k, w] of steps) { if ((roll -= w) < 0) { step = +k; break; } }
    S.foodPrice = Math.min(RULES.foodBuy.max, Math.max(RULES.foodBuy.min, foodPrice() + step));
    // 군량: 세력이 있는 성마다 그 성의 농업에 따라 (공백지는 수입 없음)
    if (RULES.harvestMonths.includes(month)) {
      const gotFood = {}; // 이번 수확으로 늘어난 군량 (2026-11-22 기획자: 기록에 '군량 12,345 (+123)')
      for (const c of MAP.cities) if (c.faction) { const before = S.cities[c.id].food || 0; harvestFood(S.cities[c.id], c.grade, (foodRate[regionOf(c)] || 0) + (turnCityFood[c.id] || 0) + (capitalOn() && capitalOf(c.faction) ? RULES.capital.food : 0) + (traitOf(c.faction).harvest || 0)); gotFood[c.id] = (S.cities[c.id].food || 0) - before; } // 수도가 있는 세력 모든 성 수확 +5% (2026-11-20 기획자, 시즌 8부터)
      for (const g of allGenerals()) if (g.faction) addLog(g, `🌾 ${dateText(S.turn)} 수확: ${cityById(g.city).name} 군량 ${fmt(S.cities[g.city].food)} (+${fmt(gotFood[g.city] || 0)})`);
      if (roninArmyOn()) for (const g of allGenerals()) if (isRonin(g)) { // 재야 개인 군량 (2026-11-24): 300 + 통솔 × 5, 최대 5,000 (2026-12-19, 500·3,000에서)
        const R = RULES.roninArmy, before = g.food || 0; g.food = Math.min(R.foodMax, before + R.foodBase + effStats(g).lea * R.foodPerLea);
        addLog(g, `🌾 ${dateText(S.turn)} 개인 군량 ${fmt(g.food)}/${fmt(R.foodMax)} (+${fmt(g.food - before)})`);
      }
    }
    // 병사는 머무는 성의 군량을 먹는다
    for (const g of allGenerals()) if (g.faction && g.troops > 0 && feedTroops(g, S.cities[g.city])) starved.add(g);
    if (roninArmyOn()) for (const g of allGenerals()) if (isRonin(g) && g.troops > 0) { const st = { food: g.food || 0 }; if (feedTroops(g, st)) starved.add(g); g.food = st.food; } // 재야는 개인 군량을 먹는다
    S.incomeAt = mark;
    turns++;
  }
  for (const g of starved) addLog(g, `군량이 모자라 병사들이 흩어졌다! 병력 ${fmt(g.troops)}`);
  return turns;
}

// ===== 안산타의 선물 (2026-12-05 기획자, 개인 특성 santa, 시즌 9부터) =====
// 12월 턴마다 특성 가진 장수(재야 포함)가 하나를 받는다: 금 30 · 장비 25 · 병기 15(없을 때만) · 축복 15(모든 경험치 +100) · 보물 10(판매가 3,000 이하, 주인 없는 것) · 이벤트 보물 5.
// 줄 수 없으면 금. 보물이 이미 있으면 탐색처럼 바꾸기/팔기 (고르는 중이면 금). 보물을 바로 받으면 전체 알림
function runSantaGifts() {
  for (const g of allGenerals()) {
    const T = gTrait(g);
    if (!T.gift || T.off || !(g.faction || isRonin(g))) continue;
    if ((S.bans || {})[g.id] > Date.now()) continue; // 정지 중엔 없음 (금 수입과 같게)
    let r = Math.random() * Object.values(T.gift).reduce((a, b) => a + b, 0), kind = 'gold';
    for (const [k, w] of Object.entries(T.gift)) { r -= w; if (r < 0) { kind = k; break; } }
    const who = `${g.name}${g.faction ? `(${factionById(g.faction).name})` : ''}`;
    let text = '';
    if (kind === 'gear') {
      const open = Object.keys(SHOP).filter(n => gearStats(g)[SHOP[n].stat] < RULES.statMax);
      if (open.length) {
        const name = open[randInt(0, open.length - 1)], st = STATS.find(s => s.key === SHOP[name].stat);
        g.gear = g.gear || {}; g.gear[name] = gearCount(g, name) + 1;
        text = `「${name}」${josa(name, '을를').slice(-1)} 받았다! ${st.name} +${SHOP[name].bonus} (지금 ${effStats(g)[SHOP[name].stat]}, ${name} ${g.gear[name]}개)`;
      }
    } else if (kind === 'bless') { // 안산타의 축복: 최대가 아닌 능력치마다 경험치 +blessExp. 모두 최대면 금
      const open = STATS.filter(s => g.stats[s.key] < RULES.statMax);
      if (open.length) { const be = [].concat(T.blessExp), exp = be[randInt(0, be.length - 1)]; const ups = open.filter(s => addStatExp(g, s.key, exp)).map(s => `${s.name} ${g.stats[s.key]}`); text = `축복을 받았다! 모든 능력 경험치 +${exp}${ups.length ? ` · ★ ${ups.join(' · ')}` : ''}`; } // 문구 2026-12-05 기획자
    } else if (kind === 'siege') {
      const have = Object.keys(SIEGE).some(t => g.siege && g.siege[t]), types = siegeTypes();
      if (!have && RULES.features.siege && types.length) {
        const type = types[randInt(0, types.length - 1)];
        g.siege = { [type]: true }; g.siegeDur = siegeDurMax(g); delete g.siegeFix; siegeModeReset(g);
        text = `병기 ${josa(type, '을를')} 받아 부대에 갖췄다!`;
      } else if (have && siegeDurOn() && (g.siegeDur || 0) < siegeDurMax(g)) { // 이미 병기가 있으면 내구도를 최대치로 (2026-12-12 기획자). 내구도도 가득이면 금
        const type = Object.keys(g.siege).find(t => g.siege[t]); g.siegeDur = siegeDurMax(g);
        text = `병기 ${josa(type, '을를')} 손봐 주었다! 내구도 ${g.siegeDur}/${siegeDurMax(g)}`;
      }
    } else if ((kind === 'treasure' || kind === 'event') && !g.treasureFound) {
      const owned = n => allGenerals().some(x => treasuresOf(x).includes(n) || (x.treasureFound && x.treasureFound.name === n));
      const free = Object.keys(TREASURES).filter(n => trOpen(n) && !owned(n) && (kind === 'event' ? TREASURES[n].event : !TREASURES[n].event && trWeight(n) > 0 && trSell(n) <= T.treasureMaxSell));
      if (free.length) {
        const name = kind === 'event' ? free[randInt(0, free.length - 1)] : pickTreasure(free);
        if (treasuresOf(g).length) { // 탐색처럼: 바꿀지 팔지 고른다 (전체 알림은 바꿨을 때)
          g.treasureFound = { name, until: S.turn + TREASURE_RULES.foundTurns, santa: true }; // 바꾸면 이벤트 보물만 전체 알림
          text = `보물 「${name}」${josa(name, '을를').slice(-1)} 받았다! (${trLabel(name)})
지금 보물과 바꿀지, 상인에게 팔지 장수 창에서 고르세요.`;
        } else {
          g.treasures = [name];
          text = `보물 「${name}」${josa(name, '을를').slice(-1)} 받았다! ${trLabel(name)} (${trNow(g, name)})`;
          if (kind === 'event') logAll(`🎁 ${who}${josa(g.name, '이가').slice(-1)} 안산타로부터 「${name}」${josa(name, '을를').slice(-1)} 선물받았다! (${trLabel(name)})`); // 전체 알림은 이벤트 보물만 (2026-12-05 기획자)
        }
      }
    }
    if (!text) { // 금 (또는 줄 수 없는 보상 대신)
      const bands = T.goldBands; let rb = Math.random() * bands.reduce((a, b) => a + b.w, 0), band = bands[bands.length - 1]; for (const b of bands) { rb -= b.w; if (rb < 0) { band = b; break; } } // 금 구간 (2026-12-08)
      const n = randInt(band.min, band.max), got = earnGold(g, n);
      text = `금 +${fmt(got)} (${fmt(g.gold)})${got < n ? ` · 금 최대치 ${fmt(RULES.playerGoldMax)}라 ${fmt(n - got)}은 받지 못했다` : ''}`;
    }
    addLog(g, `🎁 ${dateText(S.turn)} 안산타의 선물! ${text}`);
  }
}

// ===== 지역 이벤트 (2026-11-04, rules.js regionEvents) =====
// 이벤트마다 따로 확률을 굴리고, 터지면 이번 턴에 아직 이벤트가 없고 쉬는 중이 아닌 구역 하나를 똑같은 확률로 뽑는다.
// 숨은 규칙: 이벤트가 터진 구역은 RULES.regionEventRest턴(반년) 동안 쉰다 (S.regionRest[구역] = 다시 걸릴 수 있는 턴).
// 돌려주는 값: 구역 → 이번 턴 수확량 변화 (풍작 +0.3, 가뭄 -0.3)
function runRegionEvents(month) {
  const foodRate = {};
  const regions = [...new Set(MAP.cities.map(regionOf).filter(Boolean))];
  if (!regions.length) return foodRate; // 주 묶음이 없는 지도(대한민국 등)에서는 이벤트가 없다
  S.regionRest = S.regionRest || {};
  const hit = new Set(), picks = [];
  // 관리자 예약 이벤트 (2026-11-15 기획자): S.eventPlan = [{ turn, key, region }]. 그 턴이 되면 확률·쉬는 턴과 상관없이 먼저 터진다
  for (const p of (S.eventPlan || []).filter(x => x.turn === S.turn)) {
    const e = RULES.regionEvents.find(x => x.key === p.key);
    if (e && regions.includes(p.region) && !hit.has(p.region)) { hit.add(p.region); picks.push([e, p.region]); }
  }
  if (S.eventPlan) { S.eventPlan = S.eventPlan.filter(x => x.turn > S.turn); if (!S.eventPlan.length) delete S.eventPlan; }
  for (const e of RULES.regionEvents) {
    if (e.months && !e.months.includes(month)) continue;
    if (Math.random() >= e.chance) continue;
    const free = regions.filter(r => !hit.has(r) && !((S.regionRest[r] || 0) > S.turn));
    if (!free.length) continue;
    const r = free[Math.floor(Math.random() * free.length)];
    hit.add(r); picks.push([e, r]);
  }
  for (const [e, r] of picks) {
    S.regionRest[r] = S.turn + RULES.regionEventRest + 1;
    applyRegionEvent(e, r, MAP.cities.filter(c => regionOf(c) === r), rate => { foodRate[r] = rate; });
  }
  return foodRate;
}
// 지역 이벤트 하나를 성들에 건다 (2026-12-07: 요술도 같은 걸 성 하나에 쓰려고 runRegionEvents에서 떼어 냄). r: 기록에 쓰는 이름 (구역 또는 성), setFood: 이번 수확 변화를 어디에 적을지
function applyRegionEvent(e, r, cities, setFood) {
  {
    const ids = new Set(cities.map(c => c.id));
    // 농업·상업이 [최소, 최대]면 지역 전체에 한 번만 굴려 모든 성에 똑같이 (2026-11-10, 그 전엔 성마다). 숫자면 비율(예전 방식)
    const roll = {};
    for (const k of ['agri', 'comm']) if (Array.isArray(e[k])) roll[k] = randInt(e[k][0], e[k][1]);
    const wallCut = e.wall && seasonNow() >= (e.wallFrom || 1) ? randInt(e.wall[0], e.wall[1]) : 0; // 방어 -n% (지진, 시즌 8부터, 2026-11-15)
    const fx = [], wallLost = []; // wallLost: 성마다 실제로 깎인 방어 (기록은 숫자로, 2026-11-15 기획자)
    if (e.food) { setFood(e.food); fx.push(`이번 수확 ${e.food > 0 ? '+' : ''}${Math.round(e.food * 100)}%`); }
    for (const c of cities) {
      const cs = S.cities[c.id];
      for (const k of ['agri', 'comm']) if (e[k]) cs[k] = Math.max(0, Math.min(devMax(c.grade, k), k in roll ? cs[k] + roll[k] : Math.round(cs[k] * (1 + e[k]))));
      if (e.peace) cs.peace = Math.max(0, Math.min(devMax(c.grade, 'peace'), cs.peace + e.peace));
      if (wallCut) { const w0 = cs.wall || 0; cs.wall = Math.max(0, Math.round(w0 * (1 - wallCut / 100))); wallLost.push([c.name, w0 - cs.wall]); }
      if (e.troops && cs.guard > 0) cs.guard = Math.max(0, cs.guard - Math.ceil(cs.guard * -e.troops));
    }
    const sign = v => (v > 0 ? '+' : '') + v;
    for (const k of ['agri', 'comm']) if (e[k]) fx.push(`${DOMESTIC[k].label} ${k in roll ? sign(roll[k]) : `${sign(Math.round(e[k] * 100))}%`}`);
    if (e.peace) fx.push(`치안 ${e.peace}`);
    if (wallCut) fx.push(wallLost.length === 1 ? `방어 -${fmt(wallLost[0][1])}` : `방어 ${wallLost.map(([n, v]) => `${n} -${fmt(v)}`).join('·')}`); // 계산은 비율, 기록은 성마다 숫자
    if (e.troops) fx.push(`병력 ${Math.round(e.troops * 100)}%`);
    if (e.gold) fx.push(`머무는 장수 금 +${fmt(e.gold)}`);
    const head = `${e.icon} ${dateText(S.turn)}, ${r}에 ${e.name}! (${cities.map(c => c.name).join('·')}: `;
    // 그 지역에 성이 있는 세력 장수에게만 숫자, 나머지(다른 세력·재야)는 무엇이 줄었는지/늘었는지만 (2026-11-10 굴린 값, 2026-11-15 기획자: 모든 이벤트로)
    const down = [], up = [], put = (label, v) => (v < 0 ? down : up).push(label);
    if (e.food) put('수확', e.food);
    for (const k of ['agri', 'comm']) if (e[k]) put(DOMESTIC[k].label, k in roll ? roll[k] : e[k]);
    if (e.peace) put('치안', e.peace);
    if (wallCut) put('방어', -1);
    if (e.troops) put('병력', e.troops);
    if (e.gold) put('머무는 장수 금', e.gold);
    const brief = [down.length ? `${down.join(',')} 감소` : '', up.length ? `${up.join(',')} 증가` : ''].filter(Boolean).join(', ');
    const owners = new Set(cities.map(c => c.faction).filter(Boolean)), sep = Object.keys(roll).length ? ', ' : ' · ';
    for (const g of allGenerals()) addLog(g, head + (g.faction && owners.has(g.faction) ? fx.join(sep) : brief) + ')', true);
    for (const g of allGenerals()) {
      if (!g.faction || !ids.has(g.city)) continue;
      if (e.troops && g.troops > 0) { const lost = Math.ceil(g.troops * -e.troops); g.troops -= lost; addLog(g, `${e.icon} ${e.name}으로 병력 -${fmt(lost)} (${fmt(g.troops)})`); }
      if (e.gold) { const got = earnGold(g, e.gold); addLog(g, `${e.icon} ${e.name}! 내 금 +${fmt(got)}`); }
    }
  }
}

// 모든 장수의 예약표 맨 앞 칸 명령을 예약한 순서대로 실행하고, 예약표를 한 칸씩 당긴다. 빈 칸이면 대기
// 이번 턴에 성마다 출진한 장수 id (runOrders가 턴마다 비운다)
let turnAttackers = {};
let turnCaptured = {}; // 이번 턴에 싸워서 함락한 성 → 함락한 세력 (승전 기록, 2026-10-28)
let turnTodo = [], turnIdx = 0; // 이번 턴 명령 목록과 지금 실행 중인 차례 (야전 상대 찾기, 2026-11-09)
let turnCityFood = {}; // 요술 가뭄처럼 성 하나에만 걸린 이번 턴 수확 변화 (2026-12-07)
let fieldDone = new Set(); // 야전에 휘말려 이번 턴 출진 명령이 이미 끝난 장수 id
function runOrders(mark) {
  turnAttackers = {};
  turnCityFood = {};
  turnCaptured = {};
  fieldDone = new Set();
  const todo = [], idle = [];
  for (const g of allGenerals()) {
    const order = g.queue.shift();
    g.queue.push(null);
    if (order && (g.faction || isRonin(g))) todo.push({ g, order }); // 재야도 재야 명령은 실행 (시즌 8부터)
    else if (!order && gTrait(g).idleExp) idle.push(g); // 개인 특성 장군뒹굴: 예약 칸이 빈 턴
    if (!order && g.faction) addRecord(g, 'idle'); // 대기한 턴 수 (2026-11-08, 시즌 기록용)
  }
  todo.sort((a, b) => (a.order.orderedAt || 0) - (b.order.orderedAt || 0));
  turnTodo = todo;
  for (turnIdx = 0; turnIdx < todo.length; turnIdx++) {
    const { g, order } = todo[turnIdx];
    if (S.unified || !(g.faction || isRonin(g))) continue; // 통일됐거나, 이번 턴에 앞서 세력을 잃었다 (재야는 재야 명령만, 아래)
    if (isRonin(g) && !RULES.ronin.cmds.includes(order.cmd)) { addLog(g, `[${fmtClock(mark)}] ${orderLabel(order, g)} 실패: 재야는 쓸 수 없는 명령 → 대기`); continue; }
    if (g.faction && ['quest', 'enlist', 'raid', 'rise'].includes(order.cmd)) { addLog(g, `[${fmtClock(mark)}] ${orderLabel(order, g)} 실패: 재야만 쓰는 명령 → 대기`); continue; }
    if (fieldDone.has(g.id)) continue; // 야전에서 이미 싸워 이번 턴 출진이 끝났다
    const fail = COMMANDS[order.cmd] && cmdOn(order.cmd, g) ? COMMANDS[order.cmd].run(g, order, mark) : '지금은 쓸 수 없는 명령';
    if (fail) addLog(g, `[${fmtClock(mark)}] ${orderLabel(order, g)} 실패: ${fail} → 대기`);
    else addRecord(g, 'n_' + order.cmd); // 명령별 성공 횟수 (2026-11-08, 시즌 기록용: n_explore · n_move · n_transport …)
  }
  // 장군뒹굴 (2026-10-31): 세력 소속이면 모든 능력치 경험치가 idleExp만큼 오른다. 다른 경험치 보너스는 붙지 않고, 능력치가 오를 때만 기록에 남긴다
  for (const g of idle) {
    if (S.unified || !g.faction) continue;
    for (const st of STATS) if (addStatExp(g, st.key, gTrait(g).idleExp)) addLog(g, `🛌 뒹굴뒹굴… ★ ${josa(st.name, '이가')} 올랐다! (${g.stats[st.key]})`);
  }
}

// ===== 예약표 =====
// i번 칸에 명령을 넣는다 (null이면 비운다). 같은 턴에 같은 성을 친 장수들은 예약한 순서(orderedAt)대로 싸운다
// 갈취(이게 일상이야)를 i번 칸에 넣을 수 없는 이유. 쿨타임 안에 들어가는 칸은 예약 때 막는다 (2026-10-28, 실패로 턴을 버리지 않게)
// i번 칸은 S.turn + 1 + i턴에 실행된다. 마지막 갈취 뒤 cooldown턴 안이거나, 다른 칸의 갈취와 cooldown칸 안이면 안 된다
function levyBlocked(g, i) {
  const L = gTrait(g).levy;
  if (!L) return '갈취는 "이게 일상이야" 특성이 있어야 해요.';
  if (g.levyTurn != null && g.levyTurn + L.cooldown > S.turn + 1 + i) return `갈취는 ${L.cooldown}턴에 한 번이라 이 칸에는 넣을 수 없어요. (${dateOf(g.levyTurn + L.cooldown).month}월 칸부터 가능)`;
  if (g.queue.some((o, j) => j !== i && o && o.cmd === 'levy' && Math.abs(i - j) < L.cooldown)) return `갈취는 ${L.cooldown}턴에 한 번이라, 앞뒤 ${L.cooldown - 1}칸 안에 갈취가 있으면 넣을 수 없어요.`;
  return '';
}
// 요술을 i번 칸에 넣을 수 없는 이유 (2026-12-07): 쿨타임 RULES.sorcery.cooldown턴. 증여와 같은 방식
function sorceryBlocked(g, i) {
  const cd = RULES.sorcery.cooldown;
  if (g.sorceryTurn && g.sorceryTurn + cd > S.turn + 1 + i) return `요술은 ${cd}턴에 한 번이라 이 칸에는 넣을 수 없어요. (${dateOf(g.sorceryTurn + cd).month}월 칸부터 가능)`;
  if (g.queue.some((o, j) => j !== i && o && o.cmd === 'sorcery' && Math.abs(i - j) < cd)) return `요술은 ${cd}턴에 한 번이라, 앞뒤 ${cd - 1}칸 안에 요술이 있으면 넣을 수 없어요.`;
  return '';
}
// 수련을 i번 칸에 넣을 수 없는 이유 (2026-12-10 기획자, 시즌 9): 쿨타임 RULES.trainCool턴. 요술과 같은 방식
function trainBlocked(g, i) {
  const cd = RULES.trainCool;
  if (!cd) return '';
  if (g.trainTurn && g.trainTurn + cd > S.turn + 1 + i) return `수련은 ${cd}턴에 한 번이라 이 칸에는 넣을 수 없어요. (${dateOf(g.trainTurn + cd).month}월 칸부터 가능)`;
  if (g.queue.some((o, j) => j !== i && o && o.cmd === 'train' && Math.abs(i - j) < cd)) return `수련은 ${cd}턴에 한 번이라, 앞뒤 ${cd - 1}칸 안에 수련이 있으면 넣을 수 없어요.`;
  return '';
}
// 증여를 i번 칸에 넣을 수 없는 이유 (2026-11-28): 주는 쪽 쿨타임 RULES.gift.cooldown턴. 갈취와 같은 방식
function giftBlocked(g, i) {
  const cd = RULES.gift.cooldown;
  if (g.giftTurn && g.giftTurn + cd > S.turn + 1 + i) return `증여는 ${cd}턴에 한 번이라 이 칸에는 넣을 수 없어요. (${dateOf(g.giftTurn + cd).month}월 칸부터 가능)`;
  if (g.queue.some((o, j) => j !== i && o && o.cmd === 'gift' && Math.abs(i - j) < cd)) return `증여는 ${cd}턴에 한 번이라, 앞뒤 ${cd - 1}칸 안에 증여가 있으면 넣을 수 없어요.`;
  return '';
}
// 출진을 i번 칸에 넣을 수 없는 이유. 출진은 attackCooldown턴에 한 번 (2026-10-31, 예약 때 막아서 실패로 턴을 버리지 않게)
// to를 주면 먼 길 2턴 출진(시즌 9)인지 보고, 전투하는 칸(다음 칸)을 기준으로 잰다 (2026-11-28 기획자: 1칸 먼 길 출발 · 2칸 전투면 다음 출진은 4칸부터)
function attackBlocked(g, i, to) {
  const cd = RULES.attackCooldown, tc = to && cityById(to);
  // 2026-11-28 기획자 최종: 1 먼 길 출진 · 2 먼 길 행군(전투) · 3 출진 불가 · 4 출진 가능 = 전투한 칸에서 cd칸 뒤부터 '출발'할 수 있다 (먼 길 출발도 같다)
  const bi = tc && farTwoTurn(cityAtSlot(g, i), tc) ? i + 1 : i; // 이 출진이 싸우는 칸
  if (g.attackTurn && g.attackTurn + cd > S.turn + 1 + i) return `출진은 ${cd}턴에 한 번이라 이 칸에는 넣을 수 없어요. (${dateOf(g.attackTurn + cd).month}월 칸부터 가능)`;
  // 예약된 출진들: [출발 칸, 전투 칸]. 지금 행군 중이면 맨 앞 행군 칸이 전투 칸
  const list = [];
  g.queue.forEach((o, j) => {
    if (!o || j === i) return;
    if (o.cmd === 'attack') list.push([j, o.far2 ? j + 1 : j]);
    else if (o.cmd === 'farArrive' && j === 0 && onMarch(g)) list.push([-1, 0]);
  });
  const hit = list.some(([s, f]) => (s < i ? i - f < cd : s - bi < cd)); // 앞 출진의 전투 → 이 출발, 이 전투 → 뒤 출진의 출발
  if (hit) return `출진은 ${cd}턴에 한 번이라 이 칸에는 넣을 수 없어요. (싸운 칸 다음 칸은 출진 불가${bi > i ? ' · 먼 길은 다음 칸에서 싸워요' : ''})`;
  return '';
}
// 앞 칸에 먼 길 출진이 없는 '행군' 칸은 지운다 (맨 앞 칸은 지금 행군 중이면 그대로)
function fixFarLocks(g) {
  g.queue.forEach((o, j) => {
    if (!o || o.cmd !== 'farArrive') return;
    const prev = j > 0 && g.queue[j - 1];
    if (j === 0 ? !onMarch(g) : !(prev && prev.cmd === 'attack' && prev.far2 && prev.to === o.to)) g.queue[j] = null;
  });
}
function setOrder(g, i, order) {
  if (!Number.isInteger(i) || i < 0 || i >= RULES.queueSize) return '없는 칸이에요.';
  if (g.queue[i] && g.queue[i].cmd === 'farArrive') return '먼 길 행군 칸이라 바꿀 수 없어요.'; // 2026-11-28: 앞 칸의 먼 길 출진을 바꾸거나 지우면 함께 사라진다
  if (order && order.cmd === 'farArrive') return '쓸 수 없는 명령이에요.'; // 행군 칸은 먼 길 출진이 스스로 만든다
  if (order && (!COMMANDS[order.cmd] || !cmdOn(order.cmd, g))) return '쓸 수 없는 명령이에요.'; // 2026-11-25: g를 넘겨야 재야 탐색(시즌 9)이 막히지 않는다
  if (order && order.cmd === 'chore' && !isRonin(g)) return '재야만 쓰는 명령이에요.'; // 소일 (2026-12-19)
  if (order && order.cmd === 'levy') return '갈취는 예약 없이 바로 쓰는 명령이에요.'; // 2026-12-16 기획자: 즉시 실행으로 바뀜
  if (order && order.cmd === 'gift') { const why = giftBlocked(g, i); if (why) return why; }
  if (order && order.cmd === 'relief' && (!reliefOn() || !aideCan(g, 'dom'))) return cmdWord('대도독·내정 보좌관만 쓰는 명령이에요.'); // 구휼 (2026-12-18)
  if (order && order.cmd === 'train') { const why = trainBlocked(g, i); if (why) return why; } // 수련 쿨타임 (2026-12-10)
  if (order && order.cmd === 'sorcery') { if (!hasSorcery(g)) return '태평요술서가 있어야 요술을 쓸 수 있어요.'; const why = sorceryBlocked(g, i); if (why) return why; } // 요술 (2026-12-07) // 증여 쿨타임 (2026-11-28)
  if (order && order.cmd === 'attack') { const why = attackBlocked(g, i, order.to); if (why) return why; }
  if (order && (order.cmd === 'destroy' || order.cmd === 'rumor' || order.cmd === 'sorcery')) { const nm = PLOT_NAME[order.cmd] || '요술', to = cityById(order.to), pt = to && riseProtected(to.faction), pm = to && riseBlocksAttack(g.faction, to) && riseProtected(g.faction); if (pm) return `우리 세력은 거병 보호 중이라 ${pm}턴 동안 ${nm}을 쓸 수 없어요.`.replace('파괴을', '파괴를'); if (pt) return `${factionById(to.faction).name} 세력은 거병 보호 중이라 ${pt}턴 동안 ${nm}을 쓸 수 없어요.`.replace('파괴을', '파괴를'); } // 거병 보호에 파괴·유언 (2026-12-18 기획자)·요술도 (같은 날)
  if (order && order.cmd === 'attack' && order.to === cityAtSlot(g, i).id) { if (!suppressOn()) return '쓸 수 없는 명령이에요.'; if (cityAtSlot(g, i).faction !== g.faction) return '우리 성에서만 토벌할 수 있어요.'; const tl = suppressTargets(order.to), tg = order.target ? tl.find(x => x.id === order.target) : null; if (!tl.length) return '이 성에는 토벌할 재야 부대가 없어요.'; if (order.target && !tg) return '그 재야 부대는 토벌할 수 없어요.'; order = { ...order, sup: true, ...(tg ? { tname: tg.name } : {}) }; }
  else if (order && order.cmd === 'attack') { if (order.sup) order = { ...order, sup: undefined }; const to = cityById(order.to), pt = to && riseProtected(to.faction), pm = riseBlocksAttack(g.faction, to) && riseProtected(g.faction); if (pm) return `우리 세력은 거병 보호 중이라 ${pm}턴 동안 출진할 수 없어요.`; if (pt) return `${factionById(to.faction).name} 세력은 거병 보호 중이라 ${pt}턴 동안 공격할 수 없어요.`; if (to && to.faction !== g.faction && openProtected(to.faction, S.turn + 1 + i)) return openProtectText(); } // 거병 보호 (2026-11-25) · 시즌 시작 보호 (2026-11-26, 이 칸이 실행되는 턴 기준)
  const far2 = !!(order && order.cmd === 'attack' && farTwoTurn(cityAtSlot(g, i), cityById(order.to))); // 먼 길 2턴 출진 (시즌 9, 2026-11-28)
  if (far2 && i + 1 >= RULES.queueSize) return '먼 길 출진은 2턴이 걸려서 마지막 칸에는 넣을 수 없어요.';
  g.queue[i] = order ? { ...order, orderedAt: now(), ...(far2 ? { far2: true } : {}) } : null;
  if (far2) g.queue[i + 1] = { cmd: 'farArrive', to: order.to, orderedAt: now() }; // 다음 칸은 행군 칸으로 잠근다 (그 칸에 있던 명령은 지워진다)
  fixFarLocks(g);
  return '';
}
// keepMarch: 지금 행군 중이면 맨 앞 행군 칸은 남긴다 (장수가 '모두 지우기'를 눌렀을 때. 세력이 바뀌거나 정지되면 다 지운다)
function clearOrders(g, keepMarch) {
  const keep = keepMarch && g.queue && g.queue[0] && g.queue[0].cmd === 'farArrive' && onMarch(g) ? g.queue[0] : null;
  g.queue = Array(RULES.queueSize).fill(null);
  if (keep) g.queue[0] = keep;
}
// 비어 있는 칸을 모두 같은 명령으로 채운다 (예: 12칸 모두 농업). 하야는 되풀이할 수 없다
function fillOrders(g, order) {
  if (!order || order.cmd === 'expand' || order.cmd === 'relief' || order.cmd === 'rise' || order.cmd === 'gift' || order.cmd === 'sorcery') return '채울 수 없는 명령이에요.'; // 요술도 (2026-12-07) // 증여도 (2026-11-28) // 증축은 한 번만 (2026-11-08) · 거병도 (2026-11-25)
  for (let i = 0; i < RULES.queueSize; i++) {
    if (g.queue[i]) continue;
    if (order.cmd === 'levy' && gTrait(g).levy && levyBlocked(g, i)) continue;
    if (order.cmd === 'train' && trainBlocked(g, i)) continue; // 수련도 쿨타임이 끝난 칸에만 (2026-12-10) // 갈취는 쿨타임이 끝난 칸에만 채운다
    if (order.cmd === 'attack' && attackBlocked(g, i, order.to)) continue; // 출진도 쿨타임이 끝난 칸에만 채운다
    const why = setOrder(g, i, order); // 2026-12-10: 주석 뒤에 붙어 실행이 안 되던 줄 (2026-11-28부터) 고침
    if (why) return why;
  }
  return '';
}

// i번 칸이 실행될 때 장수가 있을 성 (앞 칸의 이동·출진이 모두 성공한다고 보고 짐작)
function cityAtSlot(g, i) {
  let id = g.city;
  for (let k = 0; k < i; k++) {
    const o = g.queue[k];
    if (o && (o.cmd === 'move' || o.cmd === 'attack' || o.cmd === 'farArrive')) id = o.to;
  }
  return cityById(id);
}

// ===== 명령 =====
// 명령은 예약표에 넣어 두었다가 턴이 오면 실행된다. 실행할 때 조건이 안 맞으면 실패하고 그 턴은 대기.
// run(g, order, mark)는 성공하면 빈 문자열, 실패하면 이유를 돌려준다.
const VERB = { agri: '논밭을 일구었다', comm: '시장을 넓혔다', tech: '기술을 연구했다', wall: '성벽을 쌓았다', peace: '순찰을 돌아 민심을 다독였다' };

// 비용을 낼 수 있는지 보고, 낼 수 있으면 낸다. 못 내면 이유
function pay(g, kind, amount) {
  const mg = amount !== undefined ? amount : RULES.myGoldCost[kind] || 0;
  if (g.gold < mg) return `금 부족 (필요 ${mg}, 있음 ${fmt(g.gold)})`;
  g.gold -= mg; if (mg) addRecord(g, 'goldSpent', mg); // 쓴 금: 징병·출진·탐색·계략·수련 등 (2026-11-08, 도적에게 뺏긴 금은 빼고)
  return '';
}

// 장수 지갑에 금을 넣는다 (상한까지). 실제로 넣은 양을 돌려준다
function earnGold(g, n) {
  const got = Math.max(0, Math.min(n, RULES.playerGoldMax - g.gold));
  g.gold += got;
  return got;
}

// 명성: 수련을 뺀 명령마다 쌓이는 점수. 순위를 매기는 데 쓴다
// 한 턴에 얻는 명성은 장수마다 최대 RULES.meritTurnMax (2026-10-28: 이벤트가 겹쳐도 100까지). 실제로 더한 양을 돌려준다
function addMerit(g, n, roninOk = false) {
  if (isRonin(g) && !roninOk) return 0; // 재야는 명성을 얻지 않는다 (2026-11-16). 의뢰만 예외 (roninOk, 2026-11-25 시즌 9부터)
  if (g.meritTurn !== S.turn) { g.meritTurn = S.turn; g.meritThisTurn = 0; }
  const got = Math.max(0, Math.min(n, RULES.meritTurnMax - g.meritThisTurn));
  g.meritThisTurn += got;
  g.merit += got;
  return got;
}
// 장수 기록 (☰ 메뉴의 정보란, 2026-10-28): 내정 횟수·징병 인원·전투·승전·패전·계략 시도/성공을 센다
// 전투 기술 횟수 (2026-11-06, 분석용으로 저장만: 장수 기록 창에는 안 보인다. 시즌이 끝나면 season_archive에 남는다)
function addTechRecord(g, u) {
  for (const [k, v] of [['duelWins', u.duelWins], ['duelLosses', u.duelLosses], ['charges', u.charges], ['schemes', u.schemes]]) if (v) addRecord(g, k, v);
}
function addRecord(g, key, n = 1) {
  g.record = g.record || {};
  g.record[key] = (g.record[key] || 0) + n;
}

// 능력치 경험치를 쌓는다. 다 차서 능력치가 오르면 기록에 남긴다
function gainStatExp(g, key, amount) {
  const st = STATS.find(s => s.key === key);
  const up = addStatExp(g, key, traitExp(g, key, amount));
  if (up) addLog(g, `★ ${josa(st.name, '이가')} 올랐다! (${g.stats[key]})`);
}

// ----- 내정 -----
function runDomestic(g, key) {
  const city = cityById(g.city), c = S.cities[g.city], d = DOMESTIC[key];
  const max = devMax(city.grade, key);
  const F = RULES.fullDev, full = seasonNow() >= F.fromSeason && F.reward[key]; // 풀내정 (2026-11-18, 시즌 8부터): 최대치여도 보상
  const s9 = seasonNow() >= RULES.s9cmd.fromSeason, peaceEv = key === 'peace' && s9; // 시즌 9: 치안은 최대치여도 실패하지 않는다 (2026-11-23)
  if (c[key] >= max && !full && !peaceEv) return `${josa(d.label, '이가')} 이미 최대치`;
  const t = traitOf(g.faction), bonus = (key === 'comm' ? t.comm || 0 : 0) + ((gTrait(g).dev || {})[key] || 0) + treasuresOf(g).reduce((a, n) => a + ((TREASURES[n].dev || {})[key] || 0), 0); // 보물 안산타의 진압봉: 치안 +20% (2026-12-05) // 도겸: 상업 내정 +5%, 개인 특성 상재·둔전·장인·전문정치팀
  const R = RULES.recoverBuff, rec = seasonNow() >= R.fromSeason && R.keys.includes(key) && c[key] < newCityState(city.grade)[key] ? R.mult : 1; // 복구 버프 (시즌 8부터, 2026-11-16): 처음 값보다 낮으면 × 1.5
  const bes = c.besieged && besiegeOn() ? RULES.besiege.devMul : 1; // 포위된 성: 모든 내정 × 0.7 (2026-11-21 기획자, 그 전엔 치안만 × 0.6)
  const ed = RULES.edict.develop.keys.includes(key) && edictCity(city.faction, 'develop') === city.id ? RULES.edict.develop.mul : 0; // 개발 (2026-12-25): 특성·보물 보너스와 더한다
  const raw = Math.round(domesticGain(key, effStats(g)[d.stat]) * (1 + bonus + ed) * rec * bes);
  const gain = Math.max(0, Math.min(raw, max - c[key]));
  addRecord(g, 'domestic');
  c[key] += gain;
  // 넘친 몫 (풀내정): 원래 오를 양 중 넘친 비율만큼 보상
  let extra = '';
  if (full && raw > 0 && gain < raw) {
    const [kind, per] = full, share = (raw - gain) / raw, amt = Math.floor(effStats(g)[d.stat] * per * share);
    if (kind === 'gold') { const got = Math.max(0, Math.min(amt, RULES.playerGoldMax - g.gold)); g.gold += got; extra = ` · ${gain ? '넘친 몫으로 ' : ''}금 +${fmt(got)}`; }
    else if (kind === 'food') { const got = Math.max(0, Math.min(amt, foodMax(city.grade) - c.food)); c.food += got; extra = ` · ${gain ? '넘친 몫으로 ' : ''}군량 +${fmt(got)}`; }
    else if (kind === 'guard') { const got = city.faction === g.faction ? Math.max(0, Math.min(amt, RULES.guardMax[city.grade] - (c.guard || 0))) : 0; c.guard = (c.guard || 0) + got; extra = ` · ${gain ? '넘친 몫으로 ' : ''}수비대 +${fmt(got)}`; }
  }
  const fullTurn = (full || peaceEv) && gain === 0; // // 이미 최대치였던 턴: 명성·경험치 절반 (시즌 9부터는 보통과 같게, 2026-11-23)
  addLog(g, fullTurn ? `${city.name}: ${VERB[key]}. ${josa(d.label, '은는')} 이미 최대치 (${max})${extra}` : `${city.name}: ${VERB[key]}. ${d.label} +${gain}${rec > 1 ? ` (복구 ×${rec})` : ''}${bes < 1 ? ` (포위 ×${bes})` : ''}${ed ? ` (🏗 개발 +${Math.round(ed * 100)}%)` : ''} (${c[key]}/${max})${extra}`);
  addMerit(g, fullTurn ? F.merit : RULES.merit.domestic);
  gainStatExp(g, d.stat, (fullTurn ? F.exp : RULES.statExp.domestic) + (gTrait(g).domExp || 0)); // 전문정치팀 내정 경험치 +3 (2026-12-10, 시즌 9)
  if (peaceEv && raw > 0 && gain < raw) counterSpy(g, city, (raw - gain) / raw); // 최대치 치안: 첩자 색출
  if (s9 && Math.random() < RULES.s9cmd.domExplore + (gTrait(g).exploreUp || 0)) runExplore(g, d.name); // 모든 내정 15% 탐색 이벤트 (견문 exploreUp, 2026-11-28)
  return '';
}
// 첩자 색출 (2026-11-23 기획자, 시즌 9부터): 치안이 넘친 비율 × counterSpy 확률로, 이 성에 걸린 적 세력 첩보(S.intel)를 모두 끊는다. 첩보가 없으면 아무 일도 없다
function counterSpy(g, city, share) {
  if (city.faction !== g.faction) return;
  const spies = Object.keys(S.intel || {}).filter(fid => fid !== g.faction && (S.intel[fid][city.id] || 0) > S.turn);
  if (!spies.length || Math.random() >= RULES.s9cmd.counterSpy * share) return;
  for (const fid of spies) {
    delete S.intel[fid][city.id];
    membersOf(fid).forEach(m => addLog(m, `🕵 ${city.name}에 보낸 첩자가 붙잡혔다. 더는 그 성을 볼 수 없다.`)); // 2026-12-14 기획자: 세력 채팅 → 기록 창
  }
  const names = spies.map(fid => (factionById(fid) || { name: '?' }).name).join('·');
  const cm = RULES.s9cmd.counterSpyMerit || 0; if (cm) addMerit(g, cm); // 색출 성공 명성 (2026-11-24 기획자)
  addLog(g, `🛡 ${city.name}: 숨어든 첩자를 색출했다! ${names} 세력의 정보망을 끊었다.${cm ? ` · 명성 +${cm}` : ''}`);
  membersOf(g.faction).forEach(m => { if (m !== g) addLog(m, `🛡 ${g.name}${josa(g.name, '이가').slice(-1)} ${city.name}에 숨어든 ${names} 세력 첩자를 색출했다.`); }); // 2026-12-14 기획자: 세력 채팅 → 기록 창 (색출한 장수는 위 줄)
}

// ----- 징병 -----
// 징병 보너스 목록 [[이름, 비율]]: 세력 특성·기병·장수 특성·보물·수도. 서버 징병과 징병 창 예상치가 같이 쓴다 (2026-12-18 기획자: 예상 병력에 보너스 반영)
function draftBonuses(g, city, type, guard = false) {
  const t = traitOf(g.faction), list = [];
  if (!isRonin(g)) {
    if (t.draft) list.push(['세력 특성', t.draft]);
    if (!guard && type && unitFam(type) === '기병' && t.cavalryDraft) list.push(['세력 특성 (기병)', t.cavalryDraft]);
  }
  if (gTrait(g).draft) list.push([gTrait(g).name || '특성', gTrait(g).draft]);
  for (const n of treasuresOf(g)) if (TREASURES[n].draft) list.push([n, TREASURES[n].draft]);
  if (!isRonin(g) && capitalOn() && city && city.grade >= 4) list.push(['수도', RULES.capital.draft]);
  return list;
}
const draftMul = (g, city, type, guard) => 1 + draftBonuses(g, city, type, guard).reduce((a, x) => a + x[1], 0);
function runDraft(g, o) {
  const city = cityById(g.city), type = o.unit;
  if (o.who === 'guard' && isRonin(g)) return '재야는 수비대 징병을 할 수 없음';
  if (o.who === 'guard') return runGuardDraft(g); // 수비대는 병종 없음 (2026-11-14). 예전 예약(unit: 보병 등)도 그대로 된다
  if (!UNIT_TYPES[type] || !unitTypesNow().includes(type)) return '없는 병종';
  if (isRonin(g)) return runRoninDraft(g, type);
  if (o.upgrade) return runUpgrade(g, type);
  if (unitTier2(type) && city.grade < RULES.tier2.gradeMin) return `${type}은 대도시 이상 성에서만 모을 수 있음`; // 2티어 (2026-11-24)
  if (g.troops >= troopsMax(g) && g.unitType === type) return '병력이 이미 최대치';
  const peace = S.cities[g.city].peace, rate = peaceDraft(peace);
  if (!rate) return `${city.name}의 치안이 너무 낮음 (${peace}, ${RULES.peaceLow} 미만은 징병 불가)`;
  const why = pay(g, 'draft', unitTier2(type) ? RULES.tier2.gold : undefined); // 2티어 징병 금 500
  if (why) return why;
  // 다른 병종을 모으면 있던 병력은 모두 흩어지고 새 부대가 된다
  let note = '';
  if (g.troops > 0 && g.unitType !== type) { note = ` · 있던 ${g.unitType} ${fmt(g.troops)}명은 해산했다`; g.troops = 0; }
  const t = traitOf(g.faction);
  const raw = Math.floor(draftGain(effStats(g), g.merit) * rate * draftMul(g, city, type)); // 특성·보물·수도 보너스 (draftBonuses) // 수도에서 징병 +5% (2026-11-16, 시즌 8부터)
  const gain = Math.min(raw, troopsMax(g) - g.troops); // 원소·인망: 더 모인다, 고구려: 기병만
  g.unitType = type;
  g.troops += gain;
  // 넘친 병사는 그 성 수비대로 (2026-11-15 기획자, 시즌 8부터 RULES.draftOverflowFrom): 수비대 상한까지. 치안은 모인 전체 인원 기준
  const cs = S.cities[g.city], gmax = RULES.guardMax[city.grade];
  const toGuard = seasonNow() >= RULES.draftOverflowFrom && city.faction === g.faction ? Math.max(0, Math.min(raw - gain, gmax - (cs.guard || 0))) : 0;
  if (toGuard) cs.guard = (cs.guard || 0) + toGuard;
  addRecord(g, 'drafted', gain + toGuard);
  capDefense(g); // 병사가 처음 생겼는데 이 성 수비가 꽉 찼으면 방어 모드는 꺼진 채로
  const drop = Math.min(cs.peace, Math.round((gain + toGuard) / draftPeaceOf(S.season) * (1 + (t.draftPeace || 0)) * (1 - (gTrait(g).draftPeaceCut || 0)))); // 징병하면 민심이 흉흉해진다 (기강 잡기 −30%, 시즌 9)
  cs.peace -= drop;
  addLog(g, `${city.name}: ${type}을 모았다. 병력 +${fmt(gain)} (${fmt(g.troops)})${toGuard ? ` · 넘친 ${fmt(toGuard)}명은 수비대로 (${fmt(cs.guard)}/${fmt(gmax)})` : ''}${rate < 1 ? ` · 치안 ${peace}으로 덜 모임` : ''}${note} · 치안 -${drop} (${cs.peace})`);
  addMerit(g, RULES.merit.draft);
  gainStatExp(g, 'lea', RULES.statExp.draft);
  return '';
}

// 재야 모병 (2026-11-24 기획자, 시즌 9부터 RULES.roninArmy): 1티어만, 어느 성에서나, 징병의 75%, 성 치안을 깎지 않는다 (치안이 낮아도 된다). 금은 징병과 같다
function runRoninDraft(g, type) {
  const city = cityById(g.city), R = RULES.roninArmy;
  if (!roninArmyOn()) return '재야는 모병할 수 없음';
  { const ban = suppressBanLeft(g, null); if (ban) return `토벌당한 뒤라 ${ban}턴 동안 모병할 수 없음`; } // 2026-12-14 기획자: 모병은 모든 성에서 막힘
  if (unitTier2(type)) return '재야는 정예 병종을 모을 수 없음';
  if (g.troops >= troopsMax(g) && g.unitType === type) return '병력이 이미 최대치';
  const why = pay(g, 'draft');
  if (why) return why;
  let note = '';
  if (g.troops > 0 && g.unitType !== type) { note = ` · 있던 ${g.unitType} ${fmt(g.troops)}명은 해산했다`; g.troops = 0; }
  const gain = Math.min(Math.floor(draftGain(effStats(g), g.merit) * R.draftRate * draftMul(g, null, type)), troopsMax(g) - g.troops);
  g.unitType = type;
  g.troops += gain;
  addRecord(g, 'drafted', gain);
  addLog(g, `${city.name}: 의병을 모아 ${type}을 꾸렸다. 병력 +${fmt(gain)} (${fmt(g.troops)})${note}`);
  gainStatExp(g, 'lea', RULES.statExp.draft);
  return '';
}

// 승급 (2026-11-24 기획자, 시즌 9부터): 지금 병력을 같은 계통 2티어로 바꾼다 (보병 → 중보병). 대도시 이상 성, 1,000명당 금 250, 이탈 없음, 명성 5 · 그 병종 능력치 경험치 10
function runUpgrade(g, type) {
  const city = cityById(g.city), T = RULES.tier2;
  if (!unitTier2(type)) return '승급할 수 없는 병종';
  if (city.grade < T.gradeMin) return '승급은 대도시 이상 성에서만 할 수 있음';
  if (!(g.troops > 0)) return '승급할 병력이 없음';
  if (g.unitType === type) return `이미 ${type}`;
  if (UNIT_TYPES[type].base !== g.unitType) return `${g.unitType}은 ${type}으로 승급할 수 없음 (같은 계통만)`;
  const cost = upgradeCost(g.troops);
  const why = pay(g, 'upgrade', cost);
  if (why) return why;
  const from = g.unitType;
  g.unitType = type;
  addLog(g, `${city.name}: ⬆ ${from} ${fmt(g.troops)}명을 ${type}으로 승급했다 · 금 -${fmt(cost)}`);
  addMerit(g, T.upMerit);
  gainStatExp(g, UNIT_TYPES[type].stat, T.upExp);
  return '';
}

// 수비대 징병 (2026-11-04 시즌 5, 화면 이름은 '수비대 징병'. 부대 이름은 그대로 수비대장): 내 사병 대신 머무는 성의 수비대장 병력을 모은다. 양·금·치안·명성·경험치는 보통 징병과 같다.
// 최대치는 RULES.guardMax (성 규모별). 다른 병종을 모으면 있던 수비대 병력은 흩어진다. 0인 성에서도 다시 모을 수 있다
function runGuardDraft(g) {
  const city = cityById(g.city), cs = S.cities[g.city], max = RULES.guardMax[city.grade];
  if (city.faction !== g.faction) return '우리 세력 성이 아님';
  // 2026-11-11: 방어 모드 장수가 5명 꽉 차도 수비대 징병은 된다 (2026-11-04~11-10엔 막았다. 수비대장은 유저 5명 제한과 따로 늘 함께 싸우는데 충원만 막혀 버그처럼 보였다)
  if ((cs.guard || 0) >= max) return '수비대 병력이 이미 최대치';
  const peace = cs.peace, rate = peaceDraft(peace);
  if (!rate) return `${city.name}의 치안이 너무 낮음 (${peace}, ${RULES.peaceLow} 미만은 징병 불가)`;
  const why = pay(g, 'draft');
  if (why) return why;
  let note = '';
  delete cs.guardType; // 2026-11-14: 수비대는 병종 없음 (다른 병종이라 흩어지는 일도 없다)
  const t = traitOf(g.faction);
  const gain = Math.min(Math.floor(draftGain(effStats(g), g.merit) * rate * draftMul(g, city, null, true)), max - (cs.guard || 0)); // 수도에서 징병 +5% (2026-11-16)
  cs.guard = (cs.guard || 0) + gain;
  addRecord(g, 'drafted', gain);
  const drop = Math.min(cs.peace, Math.round(gain / draftPeaceOf(S.season) * (1 + (t.draftPeace || 0)) * (1 - (gTrait(g).draftPeaceCut || 0)))); // 기강 잡기 −30% (시즌 9)
  cs.peace -= drop;
  addLog(g, `${city.name}: 수비대를 모았다. 수비대 +${fmt(gain)} (${fmt(cs.guard)}/${fmt(max)})${rate < 1 ? ` · 치안 ${peace}으로 덜 모임` : ''}${note} · 치안 -${drop} (${cs.peace})`);
  addMerit(g, RULES.merit.draft);
  gainStatExp(g, 'lea', RULES.statExp.draft);
  return '';
}


// ----- 병기 사용 모드 (2026-11-29 기획자, 시즌 9부터, 예약 없이 바로) -----
// p.mode: 'on' 사용 · 'off' 미사용 · 'cond' 조건부 (p.min: 상대 병력, 충차는 성 방어)
function setSiegeMode(g, p = {}) {
  if (!siegeModeOn()) return '시즌 9부터 쓸 수 있어요.';
  const have = Object.keys(SIEGE).find(t => g.siege && g.siege[t]);
  if (!have) return '병기가 없어요.';
  const mode = String(p.mode || '');
  if (mode === 'on') { delete g.siegeMode; return ''; }
  if (mode === 'off') { g.siegeMode = 'off'; return ''; }
  if (mode !== 'cond') return '모드를 골라 주세요.';
  const n = Math.round(Number(p.min));
  if (!Number.isFinite(n) || n < 1) return have === '충차' ? '성 방어를 1 이상으로 적어 주세요.' : '상대 병력을 1 이상으로 적어 주세요.';
  g.siegeMode = 'cond'; g.siegeMin = Math.min(n, 1e6);
  return '';
}

// ----- 방어 모드 (예약 없이 바로) -----
// 켜 두면 머무는 성이 공격받을 때 요격에 나선다. 병력이 없으면 켤 수 없다
function toggleDefense(g) {
  if (g.troops <= 0) return '병력이 없으면 켤 수 없어요.';
  if (!g.defense && defendingIn(g.city, g.faction, g).length >= RULES.defenseMax) return `이 성은 수비가 꽉 찼어요 (한 성에 최대 ${RULES.defenseMax}명).`;
  g.defense = !g.defense; // 기록에는 남기지 않는다 (장수 창에 켜짐·꺼짐이 보인다)
  return '';
}

// ----- 수비 인원: 한 성에 방어 모드는 최대 5명 (2026-10-25) -----
// fid 세력 장수 가운데 cityId 성에서 방어 모드를 켜고 병사가 있는 장수 (except는 빼고 센다)
const defendingIn = (cityId, fid, except) =>
  allGenerals().filter(x => x !== except && x.city === cityId && x.faction === fid && x.defense && x.troops > 0 && !onMarch(x)); // 먼 길 행군 중이면 수비에 안 낀다 (2026-11-28)
// 새로 들어왔거나 병사가 처음 생긴 장수: 그 성 수비가 꽉 찼으면 방어 모드를 끈다
function capDefense(g) {
  if (g.faction && g.defense && g.troops > 0 && defendingIn(g.city, g.faction, g).length >= RULES.defenseMax) g.defense = false;
}
// 수비 장수가 전멸한 만큼, 그 성에서 방어를 끈 장수 가운데 병력이 많은 순으로 자동으로 켠다 (다음 공격부터 막는다)
function refillDefense(c, fallen) {
  for (let k = 0; k < fallen; k++) {
    if (defendingIn(c.id, c.faction).length >= RULES.defenseMax) return;
    const next = allGenerals().filter(x => x.city === c.id && x.faction === c.faction && !x.defense && x.troops > 0)
      .sort((a, b) => b.troops - a.troops)[0];
    if (!next) return;
    next.defense = true;
    addLog(next, `🛡 ${c.name}의 수비 장수가 쓰러져 방어 모드가 자동으로 켜졌다.`);
  }
}
// 한 성에 5명이 넘게 켜져 있으면 병력이 많은 5명만 남기고 끈다 (규칙을 바꾼 뒤 처음, 징병·탐색으로 병사가 생겼을 때 등)
function trimDefense() {
  const by = {};
  for (const g of allGenerals()) {
    if (g.faction && g.city && g.defense && g.troops > 0 && !onMarch(g)) (by[g.city] = by[g.city] || []).push(g);
  }
  for (const list of Object.values(by)) {
    if (list.length > RULES.defenseMax) list.sort((a, b) => b.troops - a.troops).slice(RULES.defenseMax).forEach(g => { g.defense = false; });
  }
}

// ----- 출진 -----
// 장수의 부대 (전투 계산용). ref는 전투가 끝난 뒤 병력을 되돌려 적을 장수
const unitOf = g => ({ name: g.name, faction: g.faction, trait: g.trait, troops: g.troops, stats: effStats(g), type: g.unitType, siege: g.siege || {}, player: true, ref: g });

// 성을 지키는 부대들. 병력이 많은 순서로 나서서 요격한다.
//   - 수비대장: 세력 성에 병력이 남아 있으면 (2026-10-28부터 유저가 들어온 세력에서도 남아서 지킨다. 회복은 유저 없는 세력만)
//   - 장수: 그 성에 머무는 같은 세력 장수 가운데 방어 모드를 켰고 병력이 있는 사람
function defendersOf(c) {
  const list = [];
  const cs = S.cities[c.id];
  if (c.faction && cs.guard > 0) {
    const st = RULES.guardStat;
    list.push({ name: '수비대장', troops: cs.guard, stats: { lea: st, war: st, int: st },
      type: null, guard: true, faction: c.faction }); // 2026-11-14: 수비대는 병종 없음 (상성 없음) // 병종은 수비대장 징병으로 바뀐다 (2026-11-04)
  }
  for (const g of allGenerals()) {
    if (g.city === c.id && g.faction === c.faction && g.defense && g.troops > 0 && !onMarch(g)) list.push(unitOf(g)); // 먼 길 행군 중인 장수는 빼고 (2026-11-28)
  }
  return list.sort((a, b) => b.troops - a.troops);
}
// fromId 성에서 fid 세력이 칠 수 있는 이웃 성
const attackTargetsFrom = (fromId, fid) => neighborsOf(MAP, cityById(fromId)).filter(c => c.faction !== fid);

// 점령한 성의 군량은 일부만 남고 나머지는 흩어진다. 남은 양이 RULES.captureFoodMin보다 적으면 그만큼으로 채운다 (2026-11-02). 보고서 한 줄을 돌려준다
function seize(cs) {
  const k = RULES.captureKeep, keep = k.min + Math.random() * (k.max - k.min); // 이번에 남는 비율
  cs.food = Math.max(Math.floor(cs.food * keep), RULES.captureFoodMin);
  return `성의 군량 ${fmt(cs.food)}${numJosa(cs.food)} 차지했다.`;
}

// 성이 떨어졌을 때, 그 성에 있던 옛 세력 장수들은 무작위 인접 아군 성으로 물러난다. 보고서 줄을 돌려준다
// 이웃에 우리 성이 없으면(고립) 포위를 뚫고 칸 수로 가장 가까운 우리 성으로 가되 병력을 RULES.isolatedLoss만큼 잃는다 (2026-10-26)
function nearestOwnCities(c, fid) {
  const seen = new Set([c.id]);
  let ring = [c];
  while (ring.length) {
    const next = [];
    for (const x of ring) for (const n of neighborsOf(MAP, x)) if (!seen.has(n.id)) { seen.add(n.id); next.push(n); }
    const found = next.filter(n => n.faction === fid);
    if (found.length) return found; // 같은 거리면 여러 곳 (그중 무작위)
    ring = next;
  }
  return [];
}
// 천통 직전 흡수 (2026-11-18 기획자): 성을 가진 세력이 하나만 남으면, 세력 없는 장수(방금 멸망한 세력 장수 · 재야 · 아직 임관 안 한 장수)는 모두 그 세력에 자동으로 들어간다.
// 천통 시점엔 모두가 그 세력원. 바로 같은 세력 채팅을 주고받을 수 있게. 도적군은 세력으로 치지 않는다. 멸망 명성 손실은 그대로 (훈장은 시즌 5부터 세력과 상관없는 명성 상위 5명이라 영향 없음)
function soleFaction() {
  const left = MAP.factions.filter(f => f.id !== BANDIT.id && citiesOfFaction(f.id).length > 0);
  return left.length === 1 ? left[0].id : null;
}
// g를 fid 세력에 넣는다. near: 가까운 성을 찾을 기준 성 (없으면 그 세력의 가장 큰 성). 채팅·기록은 남기지 않는다 (2026-11-18 기획자)
function absorbInto(g, fid, near) {
  const list = near ? (near.faction === fid ? [near] : nearestOwnCities(near, fid)) : [];
  const home = list.length ? list[randInt(0, list.length - 1)] : startCity(fid);
  g.faction = fid; g.joinedAt = Date.now(); questClear(g); // 맡은 의뢰는 사라진다 (2026-12-17)
  // 저절로 들어간 것은 세력 변경으로 치지 않는다 (2026-11-22 기획자): joins를 올리지 않는다 (천통·남은 세력 하나일 때 재야 흡수, 멸망 뒤 남은 세력으로)
  delete g.fallen;
  g.city = home.id;
  clearOrders(g); // 예전 세력·재야 때 넣은 예약은 지운다
  capDefense(g);
}
// 세력 없는 장수를 모두 fid 세력에 넣는다 (남은 세력이 하나가 됐을 때 · 통일했을 때)
function absorbFree(fid) {
  if (!fid) return;
  for (const g of allGenerals()) if (!g.faction) absorbInto(g, fid, g.city ? cityById(g.city) : null);
}

// byFid: 성을 빼앗은 세력 (세력이 멸망했을 때 알림에 쓴다)
// byGen: 성을 빼앗은 장수 (2026-11-09: 물러나거나 멸망하는 장수도 보물 실종·빼앗김 판정, 이긴 쪽 = byGen)
function retreatFrom(c, oldFaction, byFid, byGen) {
  const out = [];
  for (const g of allGenerals()) {
    if (g.city !== c.id || g.faction !== oldFaction) continue;
    if (seasonNow() >= SIEGE_EFFECT.retreatFrom) siegeLoseRoll(g, out); // 2026-11-23 기획자 (시즌 9부터): 방어를 끄고 퇴각·고립 퇴각·병력 0·멸망도 함락되면 병기 판정 (싸우다 전멸해 이미 굴린 장수는 한 번만)
    loseTreasures(g, byGen, true); // 병력이 없거나 방어를 꺼서 싸우지 않았어도 함락되면 판정 (싸우다 전멸한 수비 장수는 한 번만)
    const near = neighborsOf(MAP, c).filter(n => n.faction === oldFaction);
    const far = near.length ? [] : nearestOwnCities(c, oldFaction);
    const list = near.length ? near : far;
    const to = list.length ? list[randInt(0, list.length - 1)] : null;
    if (!to) { // 마지막 성까지 빼앗겼다: 세력 멸망. 다음 접속 때 화면이 멸망 알림을 띄운다 (2026-10-30, 세력에 다시 들어가면 지운다)
      const old = factionById(oldFaction), by = byFid && factionById(byFid);
      const meritLost = Math.ceil(g.merit * RULES.fallenMeritLoss); // 멸망 벌칙: 명성 손실 (2026-10-31)
      g.merit -= meritLost;
      const troopsLost = g.troops > 0 ? g.troops : 0; // 2026-11-19 기획자: 멸망해도 하야처럼 병사는 흩어진다 (방어를 끈 장수가 병력을 들고 재야가 되던 것 막음)
      if (troopsLost) addLog(g, `거느리던 ${g.unitType} ${fmt(troopsLost)}명은 해산했다.`);
      g.troops = 0; g.unitType = null;
      const heir = emptyMode() ? (S.unified ? S.unified.faction : null) : soleFaction(); // 빈 땅 시작: 통일 전엔 재야로
      if (heir) { absorbInto(g, heir, c); continue; } // 남은 세력이 하나뿐이면 재야 대신 그 세력으로 (2026-11-18 기획자)
      g.fallen = { faction: old ? old.name : '', city: c.name, by: by ? by.name : '', turn: S.turn, meritLost, troopsLost };
      g.faction = null; g.city = roninOn() ? c.id : null; if (roninOn()) clearOrders(g); // 시즌 8부터 재야로 그 성에 남는다 (2026-11-16)
      if (roninArmyOn() && g.city) g.food = Math.min(RULES.roninArmy.foodMax, RULES.roninArmy.startFood); // 멸망으로 재야가 돼도 기본 군량 500 (2026-11-25 기획자)
      continue;
    }
    g.city = to.id;
    if (!near.length && g.troops > 0) { // 고립된 성: 패잔병으로 빠져나간다
      const lost = Math.min(g.troops, Math.ceil(g.troops * RULES.isolatedLoss * Math.max(0, 1 + (traitOf(g.faction).retreatLoss || 0)))); // 세력 특성 (2026-11-06)
      g.troops -= lost;
      out.push(`${josa(g.name, '은는')} 포위를 뚫고 ${josa(to.name, '으로')} 물러났다. 병력 -${fmt(lost)} (${fmt(g.troops)})`);
    } else if ((!g.defense || onMarch(g)) && g.troops > 0) { // 먼 길 행군 중이던 장수도 방어 끈 장수처럼 (2026-11-28) // 방어를 끈 장수도 물러나며 병력을 조금 잃는다 (2026-11-03 시즌 5)
      const k = RULES.defenseOffLoss, lost = Math.min(g.troops, Math.ceil(g.troops * (k.min + Math.random() * (k.max - k.min)) * Math.max(0, 1 + (traitOf(g.faction).retreatLoss || 0)))); // 세력 특성 (2026-11-06)
      g.troops -= lost;
      out.push(`${josa(g.name, '은는')} ${josa(to.name, '으로')} 물러났다. 병력 -${fmt(lost)} (${fmt(g.troops)})`);
    } else out.push(`${josa(g.name, '은는')} ${josa(to.name, '으로')} 물러났다.`);
    capDefense(g);
  }
  return out;
}

// 시즌 도중 성 등급 바꾸기 (증축·수도 함락·천도): 세계 지도(S.map)에 처음 등급(grade0)을 남겨 둔다.
// '이전 시나리오 유지'로 다음 시즌이 S.map을 이어 쓸 때 그 등급으로 되돌린다 (2026-11-24: 시즌 9가 시즌 8 증축 등급을 물려받은 문제)
function setMapGrade(city, grade) {
  if (!S.map && typeof MAP_ORIG !== 'undefined') S.map = JSON.parse(JSON.stringify(MAP_ORIG));
  const mc = S.map && S.map.cities.find(x => x.id === city.id);
  if (mc) { if (mc.grade0 == null) mc.grade0 = mc.grade; mc.grade = grade; }
  city.grade = grade; S.mapAt = Date.now();
}

// 수도를 잃었다 (함락·도적): 대도시로 격하, 대도시 최대치를 넘는 값은 깎고, 잃은 세력의 남은 성 모두 치안 -lossPeace. 깎은 치안을 돌려준다
function capitalLost(to, oldFaction) {
  const cs = S.cities[to.id];
  setMapGrade(to, 3);
  for (const k of ['agri', 'comm', 'wall', 'peace']) cs[k] = Math.min(cs[k], devMax(3, k));
  cs.food = Math.min(cs.food, foodMax(3));
  const lp = RULES.capital.lossPeace;
  for (const oc of citiesOfFaction(oldFaction)) S.cities[oc.id].peace = Math.max(0, S.cities[oc.id].peace - lp);
  return lp;
}

// ===== 도적 (2026-11-18 기획자, 시즌 8부터, rules.js bandit) =====
// 세력 성마다 치안에 따라 확률로 도적이 나온다 (20 미만 3% · 50 미만 1.5% · 80 미만 0.5%). 나온 성은 3턴 동안 안 나온다.
// 치안 -5~10, 그 성의 우리 세력 장수 병력·수비대 -5~10%. 병사가 하나도 없으면 대신 방어 -50~100, 방어가 0이 되면 공백지가 된다
// 그렇게 성을 잃은 세력: 장수 모두 명성 -30 (대도독 -50), 장수들은 함락 때처럼 물러난다, 수도면 수도 함락 벌칙도
// ===== 포위 (2026-11-19 기획자, 시즌 8부터, rules.js besiege) =====
// cs.besHits: 출진으로 공격받은 턴 목록 (공성까지 간 출진만, 야전으로 끝난 출진·계략은 안 셈) · cs.besieged: { since, faction } · cs.besFree: 이 턴까지 다시 포위 안 됨
// 이름 주의: 병기(siege)와 헷갈리지 않게 besiege로 쓴다
const besiegeOn = () => seasonNow() >= RULES.besiege.fromSeason;
const hostileCity = (fid, c) => !!c.faction && c.faction !== fid && c.faction !== BANDIT.id && !allied(fid, c.faction);
function encircled(c) { const ns = neighborsOf(MAP, c); return ns.length > 0 && ns.every(n => hostileCity(c.faction, n)); }
const besHitMonths = cs => new Set((cs.besHits || []).filter(t => t > S.turn - RULES.besiege.window)).size;
const besLastHit = cs => (cs.besHits && cs.besHits.length ? Math.max(...cs.besHits) : -Infinity);
function besiegeHit(c) { // 공성에 들어갈 때 부른다
  if (!besiegeOn() || !c.faction || c.faction === BANDIT.id) return;
  const cs = S.cities[c.id], h = cs.besHits || (cs.besHits = []);
  if (!h.includes(S.turn)) h.push(S.turn);
}
function clearBesiege(cs) { delete cs.besieged; delete cs.besHits; delete cs.besFree; }
function runBesiege() {
  if (!besiegeOn()) return;
  const R = RULES.besiege;
  for (const c of MAP.cities) {
    const cs = S.cities[c.id];
    if (!c.faction || c.faction === BANDIT.id) { if (cs.besieged || cs.besHits || cs.besFree) clearBesiege(cs); continue; }
    if (cs.besHits) { cs.besHits = cs.besHits.filter(t => t > S.turn - R.window); if (!cs.besHits.length) delete cs.besHits; }
    if (cs.besFree != null && cs.besFree < S.turn) delete cs.besFree;
    if (cs.besieged) {
      if (cs.besieged.faction !== c.faction) { delete cs.besieged; continue; }
      if (!encircled(c) || S.turn - besLastHit(cs) >= R.quiet) { // 풀림
        delete cs.besieged; cs.besFree = S.turn + R.immune;
        logAll(`⛓ ${c.name}의 포위가 풀렸다.`);
        continue;
      }
    } else {
      if (cs.besFree != null && cs.besFree >= S.turn) continue; // 풀린 뒤 immune달
      if (!encircled(c) || besHitMonths(cs) < R.hits) continue;
      cs.besieged = { since: S.turn, faction: c.faction };
      logAll(`⛓ ${factionById(c.faction).name} 세력의 ${josa(c.name, '이가')} 포위되었다!`);
    }
    // 포위 효과: 매달 그 성의 모든 부대 병사 -3~5% (포위된 달부터). 2026-11-21 기획자: 지금 병력이 아니라 최대치 기준 (장수 최대 병력·수비대 최대치, 도적과 같게)
    const rate = () => R.troopLoss[0] + Math.random() * (R.troopLoss[1] - R.troopLoss[0]);
    for (const g of allGenerals()) {
      if (g.city !== c.id || g.faction !== c.faction || !(g.troops > 0)) continue;
      const lost = Math.min(g.troops, Math.max(1, Math.round(troopsMax(g) * rate())));
      g.troops -= lost;
      addLog(g, `⛓ ${c.name} 포위: 병사 ${fmt(lost)}명이 달아났다. (병력 ${fmt(g.troops)})`);
    }
    if (cs.guard > 0) cs.guard -= Math.min(cs.guard, Math.max(1, Math.round((RULES.guardMax[c.grade] || cs.guard) * rate())));
  }
}

function runBandits() {
  const B = RULES.bandit;
  if (seasonNow() < B.fromSeason) return;
  S.banditRest = S.banditRest || {};
  for (const c of MAP.cities) {
    const fid = c.faction, cs = S.cities[c.id];
    if (!fid || fid === BANDIT.id || !cs || (S.banditRest[c.id] || 0) > S.turn) continue;
    const step = B.chance.find(([below]) => cs.peace < below);
    if (!step || Math.random() >= step[1]) continue;
    S.banditRest[c.id] = S.turn + B.rest + 1;
    const fx = [];
    const dp = Math.min(cs.peace, randInt(B.peace[0], B.peace[1]));
    cs.peace -= dp; fx.push(`치안 -${dp}`);
    const here = allGenerals().filter(g => g.city === c.id && g.faction === fid);
    const total = (cs.guard || 0) + here.reduce((s, g) => s + (g.troops || 0), 0);
    let fell = false;
    if (total > 0) {
      const rate = randInt(B.troops[0], B.troops[1]) / 100;
      let lost = 0;
      // 2026-11-20 기획자: 지금 병력이 아니라 최대 병력의 5~10% (지금 병력 기준이면 영영 0이 되지 않아 도적군 점령까지 갈 수 없었다). 수비대는 그 성 수비대 최대치, 장수는 각자 최대 병력
      // 2026-12-05 기획자: 도적도 전투라 통솔 받는 피해 감소가 붙는다 (수비대는 수비대장 능력치)
      if (cs.guard > 0) { const l = Math.min(cs.guard, Math.ceil((RULES.guardMax[c.grade] || cs.guard) * rate * (1 - leaCut({ stats: { lea: RULES.guardStat } })))); cs.guard -= l; lost += l; }
      for (const g of here) if (g.troops > 0) { const l = Math.min(g.troops, Math.ceil(troopsMax(g) * rate * (1 - leaCut({ stats: effStats(g) })))); g.troops -= l; lost += l; addLog(g, `${B.icon} 도적과 싸우느라 병력 -${fmt(l)} (${fmt(g.troops)})`); }
      fx.push(`병력 -${fmt(lost)}명`); // 2026-11-21 기획자: (최대치의 n%) 괄호 뺌
    } else {
      const dw = Math.min(cs.wall || 0, randInt(B.wall[0], B.wall[1]));
      cs.wall = (cs.wall || 0) - dw; fx.push(`지킬 병사가 없어 방어 -${dw}`);
      fell = cs.wall <= 0;
    }
    const f = factionById(fid), head = `${B.icon} ${dateText(S.turn)}, ${c.name}에 도적이 나타났다!`;
    for (const g of allGenerals()) addLog(g, g.faction === fid ? `${head} (${fx.join(' · ')})` : head, true);
    if (!fell) continue;
    // 방어가 0: 도적군이 차지한다 (2026-11-18 기획자: 공백지 대신 NPC 도적군. 성 크기만큼 수비대가 들어앉고 수비대장처럼 매달 회복, 공격은 안 한다)
    const occ = B.occupy ? BANDIT.id : null, what = occ ? '도적군에게 점령되었다' : '도적에게 무너져 공백지가 되었다';
    const cmd = commanderOf(fid);
    for (const g of membersOf(fid)) {
      const m = Math.min(g.merit || 0, g === cmd ? B.meritCmd : B.merit);
      g.merit = (g.merit || 0) - m;
      addLog(g, `${B.icon} ${josa(c.name, '이가')} ${what}. 명성 -${m} (${fmt(g.merit)})`);
    }
    const wasCapital = c.grade >= 4;
    setOwner(c, occ);
    delete cs.guardType;
    if (wasCapital) { const lp = capitalLost(c, fid); for (const g of membersOf(fid)) addLog(g, `👑 우리 수도 ${josa(c.name, '이가')} 무너져 대도시로 격하되었다! 우리 모든 성 치안 -${lp}`); }
    if (occ) { // 약탈: 함락 때처럼 농업·상업·치안이 깎이고, 방어는 성 크기만큼 다시 세운다
      const rep = RULES.captureRepeatTurns, repeat = rep > 0 && cs.capturedTurn != null && S.turn - cs.capturedTurn <= rep;
      captureDamage(cs, c.grade, repeat);
      cs.capturedTurn = S.turn;
      cs.wall = RULES.captureWall[c.grade];
      cs.guard = RULES.guardTroops[c.grade];
    } else cs.guard = 0;
    siegeRolled = new Set();
    for (const line of retreatFrom(c, fid, null, null)) for (const g of membersOf(fid)) addLog(g, line);
    logAll(`${B.icon} ${f ? f.name + ' 세력의 ' : ''}${josa(c.name, '이가')} ${what}!${wasCapital ? ' (수도)' : ''}${occ ? ` 도적군 ${fmt(cs.guard)}명이 들어앉았다.` : ''}`);
  }
}

// 점령: 성 주인을 바꾸고, 군량 일부를 차지하고, 함락된 성의 수치가 깎인다. 방어는 성 크기만큼 다시 세운다.
// 공백지는 싸움 없이 들어가므로 농업·상업·치안·방어·군량이 모두 그대로다 (2026-10-25)
// 보고서 줄을 lines에 더한다 (공격 쪽만 보는 줄은 { a: 문구 }, runAttack의 reportFor)
function capture(g, to, oldFaction, lines) {
  const cs = S.cities[to.id];
  setOwner(to, g.faction);
  cs.guard = 0; // 수비대장은 물러난다
  delete cs.guardType; // 새 주인이 수비대장 징병하면 그 병종으로
  if (!oldFaction) { // 공백지: 군량도 모두 그대로 차지한다
    lines.push(`성의 군량 ${fmt(cs.food)}${numJosa(cs.food)} 차지했다.`);
    g.city = to.id;
    return;
  }
  if (to.grade >= 4) { // 수도 함락 (2026-11-16, 시즌 8부터): 대도시로 격하, 대도시 최대치를 넘는 값은 깎고, 잃은 세력 모든 성 치안 -lossPeace
    const lp = capitalLost(to, oldFaction);
    lines.push({ a: `👑 수도 ${josa(to.name, '을를')} 무너뜨렸다! 대도시로 격하되었다.`, d: `👑 우리 수도 ${josa(to.name, '이가')} 함락되어 대도시로 격하되었다! 우리 모든 성 치안 -${lp}` });
    logAll(`👑 ${factionById(oldFaction).name} 세력의 수도 ${josa(to.name, '이가')} ${factionById(g.faction).name} 세력에게 함락되었다!`);
  }
  lines.push({ a: seize(cs) });
  const rep = RULES.captureRepeatTurns, repeat = rep > 0 && cs.capturedTurn != null && S.turn - cs.capturedTurn <= rep; // 연속 함락 완화 (시즌 7부터): 농업·상업 절반만
  const was = { agri: cs.agri, comm: cs.comm };
  const cut = captureDamage(cs, to.grade, repeat);
  for (const k of ['agri', 'comm']) if (cs[k] < RULES.captureDevMin) { cs[k] = RULES.captureDevMin; cut[k] = was[k] - cs[k]; } // 최소 50 (2026-12-24, 시즌 11부터). 원래 더 낮았으면 음수 = 오른 양
  cs.capturedTurn = S.turn;
  cs.wall = RULES.captureWall[to.grade];
  lines.push({ a: `함락의 혼란으로 ${Object.keys(cut).map(k => `${DOMESTIC[k].label} ${cut[k] < 0 ? `+${-cut[k]}` : `-${cut[k]}`}`).join(' · ')}${repeat ? ' (얼마 전 함락돼 농업·상업은 덜 깎임)' : ''} · 무너진 성벽을 방어 ${cs.wall}까지 다시 세웠다` });
  lines.push(...retreatFrom(to, oldFaction, g.faction, g));
  g.city = to.id;
}

// 개인 특성 너 치료된 거야: 잃은 병력(lost)의 일부가 확률로 돌아온다 (최대 병력까지). 보고서 한 줄을 더한다
function healAfter(x, lost, lines) {
  const h = gTrait(x).heal;
  if (!h || lost <= 0 || !x.unitType || Math.random() >= h.chance) return;
  const back = Math.min(Math.floor(lost * h.rate), troopsMax(x) - x.troops);
  if (back <= 0) return;
  x.troops += back;
  lines.push(`🩹 ${x.name}: 너 치료된 거야! 다친 병사 ${fmt(back)}명이 돌아왔다. (병력 ${fmt(x.troops)})`);
}

// 보물 (2026-11-07): 전투에서 내 부대가 전멸하면 보물마다 2% 실종 · 3% 이긴 쪽 장수에게 넘어감 (수비대장뿐이거나 이긴 쪽이 이미 보물이 있으면 실종)
// 병기 잃음 판정 (부서질 확률 SIEGE_EFFECT.breakChance): 출진 한 번마다 장수당 한 번만 (전멸 + 함락 퇴각으로 두 번 굴리지 않게, 2026-11-23)
let siegeRolled = new Set();
function siegeLoseRoll(x, out) {
  if (siegeRolled.has(x)) return;
  siegeRolled.add(x);
  const t = x.siege && Object.keys(x.siege).find(k => x.siege[k]);
  if (t) siegeBreak(x, t, out);
}
let treasureRolled = new Set(); // 이번 출진에서 이미 보물 판정을 한 장수 (전멸 + 함락으로 두 번 굴리지 않게, runAttack마다 비운다)
// fell: 성이 함락돼 물러나거나 멸망한 경우 (싸우다 전멸한 게 아님, 2026-11-09) → 알림 문구만 다르다
function loseTreasures(loser, winner, fell = false) {
  if (treasureRolled.has(loser)) return;
  treasureRolled.add(loser);
  for (const n of treasuresOf(loser)) {
    const r = Math.random();
    if (r >= TREASURE_RULES.loseRate + TREASURE_RULES.takeRate) continue;
    loser.treasures = treasuresOf(loser).filter(x => x !== n);
    if (r < TREASURE_RULES.takeRate && winner && !treasuresOf(winner).length) { // 이긴 쪽에 보물이 없으면 바로 갖는다 (한 장수 1개까지). 있으면 시즌 7부터 아래에서 고르게, 그 전엔 사라진다
      winner.treasures = [...treasuresOf(winner), n];
      logAll(`💎 ${winner.name}${josa(winner.name, '이가').slice(-1)} ${fell ? '성을 함락하며' : '싸움 끝에'} ${loser.name}의 보물 「${n}」${josa(n, '을를').slice(-1)} 빼앗았다!`);
    } else if (r < TREASURE_RULES.takeRate && winner && seasonNow() >= 7 && !winner.treasureFound) { // 2026-11-14 기획자 (시즌 7): 이긴 쪽이 이미 보물이 있으면 탐색·함락처럼 바꿀지 팔지 고른다 (고르는 중이면 사라진다)
      winner.treasureFound = { name: n, until: S.turn + TREASURE_RULES.foundTurns };
      addLog(winner, `★★★ ${loser.name}의 보물 「${n}」${josa(n, '을를').slice(-1)} 빼앗았다! (${trLabel(n)})
지금 보물과 바꿀지, 상인에게 팔지 장수 창에서 고르세요.`);
      logAll(`💎 ${winner.name}${josa(winner.name, '이가').slice(-1)} ${fell ? '성을 함락하며' : '싸움 끝에'} ${loser.name}의 보물 「${n}」${josa(n, '을를').slice(-1)} 빼앗았다!`);
    } else logAll(`💎 ${fell ? `${loser.name}${josa(loser.name, '이가').slice(-1)} 성을 잃는 혼란 속에` : `${loser.name}의 부대가 무너지는 틈에`} 보물 「${n}」${josa(n, '이가').slice(-1)} 사라졌다… (다시 어딘가에서 나타날지도)`);
  }
}

// 턴이 오면 출진해서 바로 싸운다 (기획서 7장).
//  1. 공백지: 주인이 없어 그냥 들어간다 (금 없음)
//  2. 수비 부대가 있으면 최대 5합. 병력 많은 순서로 하나씩 상대하고, 합이 남으면 다음 부대와 이어서 싸운다
//  3. 수비 부대가 없거나 모두 쓰러뜨렸으면 같은 턴에 성벽 공격: 남은 병력의 3~4%만큼 방어를 깎고, 그 4배(siegeLoss)의 병력을 잃는다
//  4. 방어가 0이 되면 점령 (금 500). 방어가 남으면 돌아오고, 깎인 방어는 그대로 남는다
// 보고서는 공격한 장수와 그 성에 있던 장수들이 받고, 그 세력의 다른 장수들에게는 알림이 간다
function runAttack(g, o, mark) {
  const from = cityById(g.city), to = cityById(o.to);
  if (!to) return '없는 성';
  if (to.id === from.id) return runSuppress(g, from, mark, o.target); // 토벌 (2026-12-14): 우리 성을 고른 출진
  const cs = S.cities[to.id], home = S.cities[from.id];
  if (!neighborsOf(MAP, from).includes(to)) return `${josa(to.name, '은는')} ${from.name}의 이웃 성이 아님`;
  // 이미 우리 성이면 (같은 턴에 앞서 동료가 함락시킨 경우 등) 싸우지 않고 그 성으로 들어간다. 출진 군량도 들지 않는다 (2026-10-26)
  if (to.faction === g.faction) {
    g.city = to.id;
    capDefense(g);
    addLog(g, `${josa(to.name, '은는')} 이미 우리 성이라 싸우지 않고 그대로 들어갔다. (병력 ${fmt(g.troops)})`);
    if (turnCaptured[to.id] === g.faction) addRecord(g, 'wins'); // 같은 턴에 동료가 함락시킨 성: 함께 공격한 것으로 승전
    addMerit(g, RULES.merit.move);
    return '';
  }
  if (allied(g.faction, to.faction)) return `${factionById(to.faction).name} 세력과 동맹 중이라 출진하지 않음`;
  if (riseBlocksAttack(g.faction, to)) return `우리 세력은 거병 보호 중이라 출진할 수 없음`; // 거병 보호 (2026-11-25): 양쪽 다
  if (openProtected(to.faction)) return `시즌 시작 보호 기간이라 다른 세력 성은 공격할 수 없음`; // 2026-11-26 (RULES.openProtect)
  if (riseProtected(to.faction)) return `${factionById(to.faction).name} 세력은 거병 보호 중이라 공격할 수 없음`; // 동맹 (2026-11-13): 금·군량을 쓰기 전에 막는다
  if (g.troops <= 0) return '병력이 없음';
  const depart = !o.arrive && farTwoTurn(from, to); // 먼 길 2턴 출진의 출발 턴 (시즌 9, 2026-11-28): 비용만 내고 다음 턴에 싸운다
  const cdLeft = g.attackTurn ? g.attackTurn + RULES.attackCooldown - S.turn : 0; // 전투한 턴부터 cd턴 뒤에 출발할 수 있다 (먼 길 출발도, 2026-11-28 기획자)
  if (cdLeft > 0) return `출진한 뒤라 ${cdLeft}턴 뒤에 다시 출진할 수 있음`;
  if (!o.arrive) { // 먼 길 도착 턴에는 출발할 때 이미 냈다
    const mm = marchMult(from, to); // 먼 길 원정이면 × RULES.farMarch.mult (2026-11-14, 시즌 7)
    const food = marchFood(g.troops, g.faction, g) * mm;
    if (home.food < food) return `${from.name} 군량 부족 (필요 ${fmt(food)}, 있음 ${fmt(home.food)})`;
    const why = pay(g, 'attack', attackGoldOf(g.troops) * mm); // 출진 금은 병력에 비례 (2026-11-03 시즌 5, 그 전엔 50. 군량이 모자라 못 나가면 들지 않는다)
    if (why) return why;
    home.food -= food; // 출진 군량은 바로 쓰여 사라진다 (이기든 지든 돌아오지 않음)
  }
  if (depart) return farDepart(g, o, from, to, mark);
  g.attackTurn = S.turn; // 출진 쿨타임 (2026-10-31)
  (turnAttackers[to.id] = turnAttackers[to.id] || []).push(g.id); // 이번 턴에 이 성을 친 장수 (함락되면 함께 들어간다)
  const att = unitOf(g);
  siegeRolled = new Set();
  treasureRolled = new Set(); // 출진 한 번(야전 + 공성)마다 보물 판정은 장수당 한 번
  // 야전 (시즌 7부터): 상대 성에서 우리 성으로 출진할 장수가 이번 턴에 아직 남아 있으면 들판에서 먼저 맞붙는다
  if (to.faction && fieldOn() && !o.arrive) { // 먼 길 행군으로 도착한 부대는 야전 없이 바로 공성 (2026-11-28)
    const f = runField(g, att, from, to, mark);
    if (f) return f.cur ? siegeAttack(f.cur.g, f.cur.u, f.cur.from, f.cur.to, mark, f) : '';
  }
  return siegeAttack(g, att, from, to, mark, null);
}

// 먼 길 출발 (시즌 9, 2026-11-28 기획자): 금·군량은 냈다. 행군 상태로 두고 다음 칸(행군 칸)에서 도착해 싸운다. 상대 세력에는 진군 알림
function farDepart(g, o, from, to, mark) {
  g.march = { to: to.id, from: from.id, turn: S.turn };
  if (!(g.queue[0] && g.queue[0].cmd === 'farArrive' && g.queue[0].to === to.id)) g.queue[0] = { cmd: 'farArrive', to: to.id, orderedAt: o.orderedAt || now() }; // 예약 때 먼 길이 아니었던 출진도 도착 칸을 만든다
  addLog(g, `[${fmtClock(mark)}] 먼 길로 출진! ${g.unitType || ''} ${fmt(g.troops)}명이 ${josa(to.name, '으로')} 행군 중이다. 다음 턴에 도착해 싸운다.`);
  const f = to.faction && factionById(to.faction);
  if (f) for (const x of allGenerals()) if (x.faction === to.faction) addLog(x, `⚠ ${factionById(g.faction).name} 세력 ${g.name} 부대(${fmt(g.troops)}명)가 먼 길로 ${josa(to.name, '을를')} 향해 진군 중이다! 다음 턴에 도착한다.`);
  return '';
}
// 먼 길 도착 (행군 칸): 출발한 성에 그대로 있으면 지금 출진과 똑같이 싸운다 (비용은 출발 때 냈다). 못 싸우면 원래 성에 남는다
function runFarArrive(g, o, mark) {
  const m = g.march;
  delete g.march;
  if (!m || m.to !== o.to || m.turn !== S.turn - 1) return '행군 중이 아님';
  if (g.city !== m.from) return '출발한 성을 잃어 행군이 끊김';
  const fail = runAttack(g, { cmd: 'attack', to: o.to, arrive: true }, mark);
  return fail ? `${fail} (원래 성에 남음)` : '';
}

// ===== 야전 (맞출진, 2026-11-09 기획 · 시즌 7부터, 기획서 "야전 (맞출진)") =====
// 같은 턴에 A성 장수는 B성을, B성 장수는 A성을 칠 때 들판에서 먼저 1:1로 맞붙는다. 야전과 공성을 합쳐 출진 한 번에 5합.
const fieldOn = () => (S.season || 1) >= RULES.fieldFromSeason;
// x가 o(출진) 명령을 지금 실행할 수 있는지 (금·군량은 쓰지 않고 보기만 한다). 못 나가는 장수는 야전 상대가 아니다
function canMarch(x, o) {
  const from = x.city && cityById(x.city), to = cityById(o.to);
  if (!from || !to || !neighborsOf(MAP, from).includes(to) || to.faction === x.faction || allied(x.faction, to.faction) || riseBlocksAttack(x.faction, to) || riseProtected(to.faction) || openProtected(to.faction) || x.troops <= 0) return false; // 동맹 상대에게는 출진하지 않으니 야전도 없다
  if (x.attackTurn && x.attackTurn + RULES.attackCooldown - S.turn > 0) return false;
  const mm = marchMult(from, to);
  return S.cities[from.id].food >= marchFood(x.troops, x.faction, x) * mm && x.gold >= attackGoldOf(x.troops) * mm;
}
// cur 쪽(cur.from → cur.to로 가는 부대)과 마주칠 다음 상대: 이번 턴에 아직 실행 전인 출진 가운데 cur.to에서 cur.from으로 오는 적 장수, 예약 순서대로
function nextFieldFoe(cur, fought) {
  if (!cmdOn('attack')) return null;
  for (let i = turnIdx + 1; i < turnTodo.length; i++) {
    const { g: x, order: o } = turnTodo[i];
    if (!o || o.cmd !== 'attack' || o.to !== cur.from.id || x.city !== cur.to.id || !x.faction || x.faction === cur.g.faction) continue;
    if (farTwoTurn(cur.to, cur.from)) continue; // 먼 길 2턴 출진은 출발 턴이라 들판에서 만나지 않는다 (2026-11-28)
    if (fieldDone.has(x.id) || fought.has(x.id) || !canMarch(x, o)) continue;
    return x;
  }
  return null;
}
// 야전에 끌려 나온 장수도 출진한 것: 금·군량을 쓰고 출진 쿨타임이 돈다. 이번 턴 그 출진 명령은 여기서 끝난다
function joinField(x, to) {
  const home = S.cities[x.city], mm = marchMult(cityById(x.city), to); // 먼 길 원정 × RULES.farMarch.mult (2026-11-14)
  home.food -= marchFood(x.troops, x.faction, x) * mm;
  pay(x, 'attack', attackGoldOf(x.troops) * mm);
  x.attackTurn = S.turn;
  (turnAttackers[to.id] = turnAttackers[to.id] || []).push(x.id);
  fieldDone.add(x.id);
  addRecord(x, 'n_attack');
}
// 야전이 없으면 null. 있으면 { cur, lines }: cur는 야전을 모두 이기고 공성으로 가는 쪽 (없으면 null = 이번 출진은 야전으로 끝)
function runField(g, att, from, to, mark) {
  const fought = new Set([g.id]); // 한 장수는 한 턴에 야전에 한 번만
  let foe = nextFieldFoe({ g, from, to }, fought);
  if (!foe) return null;
  const side = (x, u, a, b) => ({ g: x, u, from: a, to: b, left: RULES.roundsMax, lost: 0, dealt: 0, beaten: 0, by: null });
  const sides = [];
  let cur = side(g, att, from, to);
  sides.push(cur);
  const lines = [`⚔ ${from.name}~${to.name} 사이 야전 (${fmtClock(mark)}): ${g.name}(${att.type} ${fmt(att.troops)}) 출진! 들판에서 ${factionById(foe.faction).name} 세력 ${foe.name} 부대와 맞닥뜨렸다!`];
  const notes = []; // [세력 id, 알림 문구, 출발한 성 id, 수치 줄]: 같은 세력 장수들에게
  const tag = u => `${u.name}(${u.type ? u.type + ' ' : ''}${fmt(u.troops)})`;
  const PER_SORTIE = ['dueled', 'schemed', 'charged']; // 출진 한 번(5합)에 한 번씩만 일어나는 것
  let n = 0;
  while (foe) {
    joinField(foe, cur.from);
    fought.add(foe.id);
    const st = side(foe, unitOf(foe), cur.to, cur.from);
    sides.push(st);
    n++;
    const a = cur.u, d = st.u;
    a.polAtk = policyFx(cur.g.faction, 'atk', cur.to.id); d.polAtk = policyFx(foe.faction, 'atk', cur.from.id); // 방침 🗡 (2026-11-27)
    const edge = matchupOf(a, d) > 1 ? ` · ${a.type}이 ${d.type}에 강하다!` : matchupOf(d, a) > 1 ? ` · ${d.type}이 ${a.type}에 강하다!` : '';
    lines.push(`▶ ${n}차 야전: ${tag(a)} 대 ${tag(d)}, 들판에서 맞붙었다 (성벽 없음)${edge}${polNote(a, 'polAtk')}${polNote(d, 'polAtk')}`);
    const before = PER_SORTIE.map(k => !!a[k]);
    const r = fightRounds(a, d, 0, Math.min(cur.left, st.left), true);
    PER_SORTIE.forEach((k, i) => { if (a[k] && !before[i]) d[k] = true; }); // 이 맞대결에서 일어났으면 상대 쪽 출진에서도 쓴 것
    lines.push(...r.lines);
    cur.left -= r.used; st.left -= r.used;
    cur.lost += r.atkLost; cur.dealt += r.defLost;
    st.lost += r.defLost; st.dealt += r.atkLost;
    const aDead = a.troops <= 0, dDead = d.troops <= 0;
    if (dDead) { lines.push(`${d.name} 부대 전멸!`); cur.beaten++; st.by = cur.g; }
    if (aDead) { lines.push(`${a.name} 부대 전멸!`); st.beaten++; cur.by = st.g; }
    lines.push(`남은 병력: ${a.name} ${fmt(Math.max(0, a.troops))}(-${fmt(r.atkLost)}) · ${d.name} ${fmt(Math.max(0, d.troops))}(-${fmt(r.defLost)})`); // (이번 맞대결에서 잃은 수) // 야전 맞대결이 끝날 때마다 양쪽 남은 병력 (2026-11-22 기획자)
    const res = (foeDead, meDead) => (meDead && !foeDead ? '패배' : foeDead && !meDead ? '승리' : '무승부');
    // 2026-11-22 기획자: 알림 둘째 줄 = 양쪽 장수(세력) 남은 병력(이번 맞대결에서 잃은 수)
    const sum = `${a.name}(${factionById(cur.g.faction).name}) 병력 ${fmt(Math.max(0, a.troops))}(-${fmt(r.atkLost)}) · ${d.name}(${factionById(st.g.faction).name}) 병력 ${fmt(Math.max(0, d.troops))}(-${fmt(r.defLost)})`;
    notes.push([cur.g.faction, `⚔ ${cur.g.name} 부대가 ${josa(cur.to.name, '으로')} 가던 길에 ${factionById(st.g.faction).name} 세력 ${st.g.name} 부대와 야전을 벌였다 → ${res(dDead, aDead)}`, cur.from.id, sum]);
    notes.push([st.g.faction, `⚔ ${st.g.name} 부대가 ${josa(st.to.name, '으로')} 가던 길에 ${factionById(cur.g.faction).name} 세력 ${cur.g.name} 부대와 야전을 벌였다 → ${res(aDead, dDead)}`, st.from.id, sum]);
    if (aDead && dDead) { lines.push('양쪽 부대가 모두 무너졌다.'); cur = null; break; }
    if (!aDead && !dDead) { lines.push(`${RULES.roundsMax}합 안에 승부가 나지 않아 양쪽 모두 자기 성으로 돌아갔다.`); cur = null; break; }
    if (aDead) cur = st; // 진 쪽 대신 이긴 상대가 이어서 싸운다
    lines.push(`${cur.g.name} 부대가 이겼다!`);
    foe = nextFieldFoe(cur, fought); // 이긴 쪽은 남은 합 안에서 아직 안 싸운 다음 상대와 (합이 0이어도 다음 상대가 있으면 무승부 없이 바로 공성으로 간다)
    if (foe && cur.left <= 0) foe = null;
  }
  // 2026-11-22 기획자: 야전에서 합을 다 썼으면 이겨도 공성 없이 돌아온다 (성에서는 싸우지 않으니 공방전 보고서도 없다)
  if (cur && cur.left <= 0) { lines.push(`야전에서 이겼지만 ${RULES.roundsMax}합을 모두 써서 ${josa(cur.from.name, '으로')} 돌아왔다.`); cur = null; }
  if (cur) lines.push(`야전에서 모두 이겼다. 남은 병력 ${fmt(cur.u.troops)}명으로 그대로 ${josa(cur.to.name, '으로')} 쳐들어간다!`);
  const text = lines.join('\n');
  for (const st of sides) if (st !== cur) endField(st, text);
  const inField = new Set(sides.map(st => st.g));
  for (const [fid, t, home, sum] of notes) for (const x of allGenerals()) if (x.faction === fid && !inField.has(x)) addLog(x, x.city === home ? t + '\n' + sum : t); // 수치 줄은 출발한 성에 있는 장수만 (2026-11-22 기획자)
  const rows = cur ? sides.filter(x => x.g.faction !== cur.g.faction).map(x => ({ name: x.g.name, ref: x.g, lost: x.lost })) : []; // 공방전 끝 줄에 넣을 야전 상대 (2026-11-22)
  return { cur, lines, rows };
}
// 야전에서 출진이 끝난 장수 (전멸·무승부): 병력을 되돌려 적고, 지금 전투 규칙대로 전적·병기·보물·치료·명성·경험치를 준다
function endField(st, text) {
  const x = st.g, u = st.u, out = [];
  x.troops = Math.max(0, u.troops);
  addRecord(x, 'battles');
  if (x.troops <= 0) {
    addRecord(x, 'losses');
    siegeLoseRoll(x, out); // 기술자 보수면 한 번 버팀 (2026-11-14)
    loseTreasures(x, st.by);
  }
  healAfter(x, st.lost, out);
  const ev = (u.duelWins || 0) * RULES.merit.duel + (u.schemes || 0) * RULES.merit.scheme + (u.charges || 0) * RULES.merit.charge;
  out.push(`${x.name} 명성 +${addMerit(x, RULES.merit.lose + Math.floor(st.dealt / RULES.meritPerKill) + ev)} · 남은 병력 ${fmt(x.troops)}`);
  const statKey = UNIT_TYPES[u.type] ? UNIT_TYPES[u.type].stat : 'lea';
  gainStatExp(x, statKey, RULES.statExp.battle);
  if (st.beaten) gainStatExp(x, statKey, RULES.statExp.win * st.beaten);
  if (u.duelWins) gainStatExp(x, 'war', RULES.duel.exp * u.duelWins);
  if (u.schemes) gainStatExp(x, 'int', RULES.scheme.statExp * u.schemes);
  if (u.charges) gainStatExp(x, 'war', RULES.charge.statExp * u.charges);
  addTechRecord(x, u);
  addLog(x, text + '\n' + out.join('\n'));
}

// 공성: 수비 부대와 싸우고 성벽을 친다. f는 앞서 치른 야전 (없으면 null): 남은 합·손실·보고서 줄을 이어받는다
function siegeAttack(g, att, from, to, mark, f) {
  const cs = S.cities[to.id];
  besiegeHit(to); // 포위 공격 횟수 (2026-11-19): 공성까지 온 출진만
  const oldFaction = to.faction, owner = factionById(oldFaction), myF = factionById(g.faction);
  // 보고서 한 줄: 문자열은 양쪽 다, { a, d }는 공격 쪽과 수비 쪽 문구가 다른 줄 (없는 쪽은 그 줄을 안 본다, 2026-10-31)
  const lines = [];
  const reportFor = side => lines.map(l => (typeof l === 'string' ? l : l[side])).filter(Boolean).join('\n');
  const statKey = UNIT_TYPES[g.unitType].stat; // 병종에 맞는 능력치 경험치

  // 1. 공백지
  if (!oldFaction) {
    lines.push(`⚔ ${to.name} (${fmtClock(mark)}): 주인 없는 땅이라 ${josa(to.name, '을를')} 손쉽게 차지했다.`);
    capture(g, to, oldFaction, lines);
    lines.push(`명성 +${RULES.merit.blank}`);
    addMerit(g, RULES.merit.blank);
    addLog(g, reportFor('a'));
    gainStatExp(g, statKey, RULES.statExp.battle);
    gainStatExp(g, 'lea', RULES.statExp.capture); // 성 점령은 통솔 경험치
    return '';
  }

  const defs = defendersOf(to);
  addRecord(g, 'battles'); // 주인 있는 성을 친 출진은 모두 전투 (공백지는 빼고)
  // 공격받은 성에 있던 옛 세력 장수들은 보고서를 받는다 (물러나기 전에 적어 둔다). 나머지 세력 장수들은 알림만
  const victims = allGenerals().filter(x => x.city === to.id && x.faction === oldFaction);
  const others = allGenerals().filter(x => x.faction === oldFaction && !victims.includes(x));

  // 2. 수비 부대와 싸움
  let left = f ? f.cur.left : RULES.roundsMax, atkLost = f ? f.cur.lost : 0, defLost = f ? f.cur.dealt : 0, pierced = 0;
  const dealtBy = new Map(), lostBy = new Map(), eventBy = new Map(), fought = [];
  const sideRows = f && f.rows ? f.rows.map(x => ({ ...x })) : []; // 끝 줄: 수비 측 장수마다 남은 병력(-잃은 수). 야전 상대부터 (2026-11-22 기획자)
  if (f) lines.push(...f.lines.map(a => ({ a }))); // 야전 보고서는 공격 쪽만 (수비 쪽 장수 중 야전에 나선 사람은 따로 받는다)
  // 시즌 7부터 (2026-11-10 유저 의견): 수비 쪽 보고서·알림에 공격이 출발한 성을 적고, 'OO 세력' 대신 'OO군'
  const s7 = seasonNow() >= 7;
  const t0 = att.troops + (f ? f.cur.lost : 0); // 첫 줄은 전투 전 병력 (야전을 치르고 왔으면 야전 전 병력, 2026-11-22 기획자: 손실·남은 병력과 맞게)
  lines.push({
    a: `⚔ ${to.name} 공방전 (${fmtClock(mark)}): ${g.name}(${att.type} ${fmt(t0)}) 출진! (${owner.name} 세력의 성)`,
    d: s7 ? `⚔ ${to.name} 공방전 (${fmtClock(mark)}): ${myF.name}군 ${g.name}(${att.type} ${fmt(t0)}) 부대가 ${from.name}에서 쳐들어왔다!`
      : `⚔ ${to.name} 공방전 (${fmtClock(mark)}): ${myF.name} 세력 ${g.name}(${att.type} ${fmt(t0)}) 부대가 쳐들어왔다!`,
  });
  att.polAtk = policyFx(g.faction, 'atk', to.id); // 방침 🗡 공격 목표 (2026-11-27)
  for (const d of defs) {
    if (left <= 0 || att.troops <= 0) break;
    d.polDef = policyFx(oldFaction, 'def', to.id); // 방침 🛡 방어할 성 (2026-11-27)
    const edge = matchupOf(att, d) > 1 ? ` · ${att.type}이 ${d.type}에 강하다!` : matchupOf(d, att) > 1 ? ` · ${d.type}이 ${att.type}에 강하다!` : '';
    lines.push(`▶ ${d.name}(${d.type ? d.type + ' ' : ''}${fmt(d.troops)})과 맞붙었다${edge}${polNote(att, 'polAtk')}${polNote(d, 'polDef')}`);
    const r = fightRounds(att, d, cs.wall, left, false, to.name);
    cs.wall -= r.pierced; // 개인 특성 관통맨: 합 중에 깎은 방어. 0이 돼도 수비 부대를 쓰러뜨려야 점령한다
    pierced += r.pierced;
    left -= r.used;
    atkLost += r.atkLost;
    if (d.ref) dealtBy.set(d.ref, (dealtBy.get(d.ref) || 0) + r.atkLost); // 수비 장수가 공격 쪽에 준 피해 (피해 명성)
    if (d.ref) lostBy.set(d.ref, (lostBy.get(d.ref) || 0) + r.defLost); // 수비 장수가 잃은 병력 (치료 특성)
    if (d.ref) eventBy.set(d.ref, (eventBy.get(d.ref) || 0) + (d.duelWins || 0) * RULES.merit.duel + (d.schemes || 0) * RULES.merit.scheme + (d.charges || 0) * RULES.merit.charge); // 단기접전 승리·책략·돌격 명성 (2026-10-28, 돌격 2026-11-03)
    defLost += r.defLost;
    sideRows.push({ name: d.name, ref: d.ref || null, unit: d, lost: r.defLost });
    lines.push(...r.lines);
    if (d.guard) cs.guard = d.troops;
    if (d.ref) { // 수비 장수의 병력을 되돌려 적는다
      d.ref.troops = d.troops;
      if (d.duelWins) gainStatExp(d.ref, 'war', RULES.duel.exp * d.duelWins);
      if (d.schemes) gainStatExp(d.ref, 'int', RULES.scheme.statExp * d.schemes); // 책략을 쓰면 지력 경험치
      if (d.charges) gainStatExp(d.ref, 'war', RULES.charge.statExp * d.charges); // 돌격을 쓰면 무력 경험치 (2026-11-03)
      addTechRecord(d.ref, d);
    }
    if (d.troops <= 0) lines.push(`${d.name} 부대 전멸!`);
    if (d.ref && (r.used || r.defLost)) { addRecord(d.ref, 'battles'); if (d.troops <= 0) addRecord(d.ref, 'losses'); } // 수비 장수도 전투·패전을 센다
    if (d.ref && (r.used || r.defLost)) fought.push(d); // 승전 경험치 (2026-11-08): 맞붙은 수비 장수
    if (att.persuaded) break; // 설득민수: 출진이 여기서 끝난다
  }
  g.troops = att.troops;
  const standing = defs.filter(x => x.troops > 0);

  // 3. 성벽 공격 → 4. 점령 또는 돌아옴
  let captured = false, wallDmg = 0;
  if (g.troops <= 0) {
    lines.push({ a: `${g.name}의 부대가 전멸했다… ${josa(from.name, '으로')} 홀로 돌아왔다.`, d: `${g.name}의 부대가 전멸해 물러갔다!` });
  } else if (att.persuaded) {
    lines.push({ a: `설득에 넘어가 싸움을 멈추고 ${josa(from.name, '으로')} 돌아왔다.`, d: '적이 설득에 넘어가 싸움을 멈추고 물러갔다.' });
  } else if (standing.length) {
    lines.push({ a: `${RULES.roundsMax}합이 끝났지만 승부가 나지 않아 ${josa(from.name, '으로')} 돌아왔다.`, d: `${RULES.roundsMax}합이 끝났지만 승부가 나지 않아 적이 물러갔다.` });
  } else {
    lines.push(defs.length
      ? { a: '수비 부대를 모두 물리치고 성벽으로 달려들었다!', d: '수비 부대가 모두 무너지고 적이 성벽으로 달려들었다!' }
      : { a: '막는 부대가 없어 곧장 성벽으로 달려들었다!', d: '막는 부대가 없어 적이 곧장 성벽으로 달려들었다!' });
    const sr = RULES.siegeRate, rate = sr.min + Math.random() * (sr.max - sr.min);
    const base = Math.max(1, Math.floor(g.troops * rate));
    const ram = !!(g.siege && g.siege.충차) && siegeUseOk(g, cs.wall); // 병기 사용 모드: 충차는 성 방어로 판정 (2026-11-29)
    const boost = 1 + (traitOf(g.faction).siege || 0) + (ram ? SIEGE_EFFECT.ramWall * siegeMul(g) : 0); // 엄백호·충차 (병기도 과학 ×1.4, 2026-11-19): 같은 손실로 더 깎는다
    const dmg = Math.min(cs.wall, Math.floor(base * boost));
    const loss = Math.min(g.troops, Math.round(Math.round(dmg / boost) * (RULES.siegeLoss + Math.random() * (RULES.siegeLossMax - RULES.siegeLoss)) * (1 - leaCut({ stats: effStats(g) })))); // 통솔 감소 (2026-12-05 기획자: 전투 피해 모두) // 성벽에서 쏟아지는 화살·돌: 깎은 방어의 siegeLoss(4)배만큼 잃는다. 병력은 정수로 맞춘다
    cs.wall -= dmg;
    wallDmg = dmg;
    g.troops -= loss;
    atkLost += loss;
    lines.push(`🏯 성벽 공격${ram ? ' (충차)' : ''}: 방어 -${fmt(dmg)} (남은 방어 ${fmt(cs.wall)}) · 병력 -${fmt(loss)}`);
    if (ram && dmg > 0) siegeWear(g, '충차', lines); // 내구도 -1 (시즌 9부터)
    if (cs.wall <= 0) {
      captured = true;
      lines.push({ a: `${g.name}의 승리! 성벽이 무너져 ${josa(to.name, '을를')} 점령했다. (${owner.name} 세력에게서 빼앗음)`, d: `성벽이 무너져 ${josa(to.name, '이가')} ${myF.name} 세력 ${g.name}에게 함락되었다!` });
      capture(g, to, oldFaction, lines);
    } else {
      lines.push({ a: `성벽을 다 무너뜨리지 못하고 ${josa(from.name, '으로')} 돌아왔다.`, d: '적이 성벽을 다 무너뜨리지 못하고 물러갔다.' });
    }
  }
  // 전투에서 전멸한 부대의 병기는 50% 확률로 부서진다 (공격한 장수와 수비 장수 모두)
  for (const x of [g, ...defs.filter(d => d.ref).map(d => d.ref)]) {
    if (x.troops <= 0) siegeLoseRoll(x, lines); // 기술자 보수면 한 번 버팀 (2026-11-14)
  }
  const topDealer = [...dealtBy].sort((x, y) => y[1] - x[1])[0];
  if (g.troops <= 0) loseTreasures(g, topDealer ? topDealer[0] : null);
  for (const d of defs) if (d.ref && d.troops <= 0) loseTreasures(d.ref, g);
  // 개인 특성 너 치료된 거야: 전투 뒤 확률로 잃은 병력의 일부가 돌아온다 (공격한 장수와 수비 장수 모두)
  if (captured) { addRecord(g, 'wins'); turnCaptured[to.id] = g.faction; } // 승전 = 이번 턴에 그 성을 차지 (함께 공격한 동료도, 아래)
  if (g.troops <= 0) addRecord(g, 'losses'); // 패전 = 내 부대 전멸 (치료로 돌아오기 전)
  if (!captured) for (const d of fought) if (d.troops > 0) addRecord(d.ref, 'defWins'); // 수비전 승리 (2026-12-15, 난공불락 타이틀): 맞붙고 살아남았고 성을 지켰다 (치료로 돌아오기 전)
  healAfter(g, atkLost, lines);
  for (const [x, lost] of lostBy) healAfter(x, lost, lines);
  lines.push([`공격 측(${g.name}) 병력 ${fmt(g.troops)}(-${fmt(atkLost)})`, ...sideRows.map(x => `수비 측(${x.name}) 병력 ${fmt(Math.max(0, x.ref ? x.ref.troops : x.unit.troops))}(-${fmt(x.lost)})`)].join(' · ')); // 2026-11-22 기획자: 끝 줄 = 양쪽 장수마다 남은 병력(잃은 수)
  // 명성: 함락 30 (2026-11-02 50에서) / 그 밖 10 + 피해 명성 (적 병력 300명당 1, 깎은 방어 30당 1). 수비 장수도 자기가 준 피해만큼 받는다 (2026-10-26)
  const hitMerit = Math.floor(defLost / RULES.meritPerKill), wallMerit = Math.floor((wallDmg + pierced) / RULES.meritPerWall);
  const base = captured ? RULES.merit.win : RULES.merit.lose;
  const eventMerit = (att.duelWins || 0) * RULES.merit.duel + (att.schemes || 0) * RULES.merit.scheme + (att.charges || 0) * RULES.merit.charge; // 단기접전 승리·책략·돌격 명성 (2026-10-28, 돌격 2026-11-03)
  const meritText = `명성 +${addMerit(g, base + hitMerit + wallMerit + eventMerit)}`; // 합계만 적는다 (한 턴 최대 100)
  if (captured) { const rc = recaptured(to, g.faction), got = earnGold(g, Math.floor(RULES.battleReward * (rc ? RULES.recaptureGold.rate : 1))); lines.push({ a: `${g.name} 보상: 금 +${got}${rc ? ' (주고받은 성이라 절반)' : ''} · ${meritText}` }); captureTreasure(g, to, lines); capturePouch(g, to, lines); } // 함락 보물 1% (2026-11-14, 시즌 7)
  else lines.push({ a: `${g.name} ${meritText}` });
  for (const [x, dealt] of dealtBy) {
    const m = Math.floor(dealt / RULES.meritPerKill) + (eventBy.get(x) || 0);
    const got = m > 0 ? addMerit(x, m) : 0;
    if (got > 0) lines.push(`${x.name} 명성 +${got}`);
  }
  addLog(g, reportFor('a'));
  const defText = reportFor('d');
  victims.forEach(v => addLog(v, defText));
  if (!captured) refillDefense(to, defs.filter(d => d.ref && d.troops <= 0).length); // 쓰러진 수비 장수 자리를 채운다
  const foe = s7 ? `${from.name}에서 온 ${myF.name}군 ${g.name}` : `${myF.name} 세력 ${g.name}`; // 시즌 7부터 출발한 성 (2026-11-10)
  others.forEach(x => addLog(x, captured
    ? `⚠ ${josa(to.name, '을를')} ${foe}에게 빼앗겼다!`
    : `⚠ ${josa(to.name, '이가')} ${foe}의 공격을 받았다. (남은 방어 ${fmt(cs.wall)})`));
  gainStatExp(g, statKey, RULES.statExp.battle);
  // 승전 경험치 (2026-11-08): 상대 장수마다 센다 (수비대장은 빼고). 공격 장수는 전멸시킨 수비 장수 1명당, 수비 장수는 살아남아 막아냈으면
  const beaten = fought.filter(d => d.troops <= 0).length + (f ? f.cur.beaten : 0); // 야전에서 쓰러뜨린 장수도 센다
  if (beaten) gainStatExp(g, statKey, RULES.statExp.win * beaten);
  for (const d of fought) if (d.troops > 0 && d.ref.troops > 0) gainStatExp(d.ref, UNIT_TYPES[d.type].stat, RULES.statExp.win);
  if (captured) gainStatExp(g, 'lea', RULES.statExp.capture); // 성 점령은 통솔 경험치
  // 함락했으면, 이번 턴에 이 성을 함께 공격했던 우리 세력 장수들도 모두 들어간다 (2026-10-26)
  if (captured) {
    for (const id of new Set(turnAttackers[to.id] || [])) { // 한 장수는 한 번만
      const x = S.generals[id];
      if (!x || x === g || x.faction !== g.faction) continue;
      gainStatExp(x, 'lea', RULES.statExp.capture); // 함락에 기여한 장수 모두 점령 경험치 (2026-10-27)
      addRecord(x, 'wins'); // 같은 턴에 함께 공격한 동료도 승전 (2026-10-28)
      if (x.city === to.id) continue;
      x.city = to.id;
      capDefense(x);
      addLog(x, `⚔ ${josa(to.name, '이가')} 함락됐다! 함께 공격한 부대로서 ${josa(to.name, '으로')} 들어갔다. (병력 ${fmt(x.troops)})`);
    }
  }
  if (att.duelWins) gainStatExp(g, 'war', RULES.duel.exp * att.duelWins); // 단기접전에서 이기면 무력 경험치
  if (att.schemes) gainStatExp(g, 'int', RULES.scheme.statExp * att.schemes); // 책략을 쓰면 지력 경험치
  if (att.charges) gainStatExp(g, 'war', RULES.charge.statExp * att.charges); // 돌격을 쓰면 무력 경험치 (2026-11-03)
  addTechRecord(g, att);
  return '';
}


// ----- 이동 -----
function runMove(g, o) {
  const from = cityById(g.city), to = cityById(o.to);
  if (!to) return '없는 성';
  if (to.id === from.id) return `이미 ${to.name}에 있음`;
  if (isRonin(g)) { // 재야 이동: 누구 땅이든 2칸 (2026-11-16)
    if (!roninReach(from.id, roninMoveOf(g)).includes(to)) return `${from.name}에서 ${to.name}까지 ${roninMoveOf(g)}칸이 넘음`;
    g.city = to.id;
    addLog(g, `${from.name}에서 ${josa(to.name, '으로')} 떠돌아 왔다.`);
    questArrive(g); // 의뢰 목적지에 도착하면 자동 성공 (2026-12-17)
    if (o.join) arriveEnlist(g, o, to); // 도착하면 임관 (2026-12-15 기획자)
    else if (o.rise) arriveRise(g, o, to); // 도착하면 거병 (2026-12-16 기획자, 자유 거병 기간만)
    return '';
  }
  if (to.faction !== g.faction) return `${josa(to.name, '은는')} 아군 성이 아님`;
  if (!moveReachOwn(g, from.id).includes(to)) return `${from.name}에서 ${to.name}까지 ${gTrait(g).freePath ? '' : '아군 땅으로 '}${moveRangeOf(g)}칸 안에 이어져 있지 않음`;
  g.city = to.id;
  capDefense(g);
  addLog(g, `${from.name}에서 ${josa(to.name, '으로')} 옮겨 갔다. (병력 ${fmt(g.troops)})`);
  addMerit(g, RULES.merit.move);
  return '';
}

// 주인 없는 보물 이름들 (고르는 중인 보물도 주인이 있는 셈)
const freeTreasureNames = () => Object.keys(TREASURES).filter(n => trOpen(n) && trWeight(n) > 0 && /* 이벤트 보물(무게 0)는 탐색·함락으로 안 나옴 */ !allGenerals().some(x => treasuresOf(x).includes(n) || (x.treasureFound && x.treasureFound.name === n)));
// 그중 하나를 고른다. 가점이 높을수록 드물다 (pickWeight)
function pickTreasure(free) {
  let r = Math.random() * free.reduce((a, n) => a + trWeight(n), 0), name = free[0];
  for (const n of free) { r -= trWeight(n); if (r < 0) { name = n; break; } }
  return name;
}
// 함락 보물 (2026-11-14, 시즌 7): 적 성을 함락한 장수가 captureRate(1%)로 그 성 보물고에서 주인 없는 보물을 찾는다.
// 탐색 보물과 같은 규칙: 보물이 없으면 바로 갖고 전체 알림, 이미 있으면 바꿀지 팔지 고른다, 고르는 중이거나 남은 보물이 없으면 아무 일 없음
// 함락 특성 주머니 (2026-12-10 기획자, 시즌 9부터 2%): 탐색 주머니와 같다. 아직 열지 않은 주머니가 있으면 나오지 않는다
function capturePouch(g, city, lines) {
  if (!RULES.capturePouch || g.traitFound || Math.random() >= RULES.capturePouch) return;
  g.traitFound = drawTraits(g.trait ? [g.trait] : [], null);
  g.traitFoundRerolls = TRAIT_REROLLS;
  lines.push({ a: `👝 ${city.name} 관아에서 비단 주머니를 찾았다! 특성 3장 중 하나로 바꿀 수 있다. (장수 창에서 열어 보세요)` });
}
function captureTreasure(g, city, lines) {
  if (!TREASURE_RULES.captureRate || Math.random() >= TREASURE_RULES.captureRate || g.treasureFound) return;
  const free = freeTreasureNames();
  if (!free.length) return;
  const name = pickTreasure(free);
  if (treasuresOf(g).length) {
    g.treasureFound = { name, until: S.turn + TREASURE_RULES.foundTurns };
    lines.push({ a: `★★★ ${city.name}의 보물고에서 전설의 보물 「${name}」${josa(name, '을를').slice(-1)} 발견했다! (${trLabel(name)})
지금 보물과 바꿀지, 상인에게 팔지 장수 창에서 고르세요.` });
    return;
  }
  g.treasures = [...treasuresOf(g), name];
  lines.push({ a: `★★★ ${city.name}의 보물고에서 전설의 보물 「${name}」${josa(name, '을를').slice(-1)} 손에 넣었다! ${trLabel(name)} (${trNow(g, name)})` });
  logAll(`💎 ${g.name}${g.faction ? `(${factionById(g.faction).name})` : ''}${josa(g.name, '이가').slice(-1)} ${josa(city.name, '을를')} 함락하고 보물고에서 전설의 보물 「${name}」${josa(name, '을를').slice(-1)} 손에 넣었다! (${trLabel(name)})`);
}

// ----- 탐색 -----
// viaPeace (2026-11-23, 시즌 9부터): 내정 중에 일어난 탐색 이벤트 (값 = 내정 이름, 기록 문구용). 금을 내지 않고, 명성은 치안 내정 몫만 받는다
function runExplore(g, viaPeace = false) {
  const city = cityById(g.city), cs = S.cities[g.city];
  const why = viaPeace ? '' : pay(g, 'explore');
  if (why) return why;
  if (!viaPeace && isRonin(g) && questSearch(g)) return ''; // 수색 의뢰 목표 성: 일반 탐색 대신 의뢰 성공 (2026-12-17)
  const searchHint = !viaPeace && isRonin(g) ? questSearchHint(g) : ''; // 없는 성에서 탐색: 단서 한 줄 (2026-12-18 기획자)
  const table = isRonin(g) ? RONIN_EXPLORE : EXPLORE; // 재야는 따로 (2026-11-19)
  let e = rollExplore(table);
  const freeTreasures = freeTreasureNames();
  // 보물 15개가 모두 주인이 있거나, 이미 보물이 있으면 장비 발견 (2026-11-07: 한 장수는 보물 1개까지). 시즌 7부터는 이미 있어도 바꿀지 팔지 고른다 (2026-11-10, 고르는 중이면 장비 발견)
  if (e.key === 'treasure' && (!freeTreasures.length || (treasuresOf(g).length && (seasonNow() < 7 || g.treasureFound)))) e = table.find(x => x.key === 'item');
  if (e.key === 'engineer' && !RULES.features.siege) e = EXPLORE.find(x => x.key === 'none'); // 병기 기능이 꺼져 있으면 허탕
  let text, warExp = 0;
  addRecord(g, 'ex_' + e.key); // 탐색 결과별 횟수 (2026-11-08, 시즌 기록용: ex_gold · ex_treasure · ex_bandit …)
  switch (e.key) {
    case 'gold': {
      const f = foundAmount(e);
      const n = Math.min(f.amount, RULES.playerGoldMax - g.gold);
      g.gold += n;
      text = n <= 0 ? '금을 찾았지만 더 지닐 수 없어 두고 왔다.'
        : f.jackpot ? `★ 대박! 옛 호족이 숨겨 둔 금궤를 찾았다! 금 +${fmt(n)}`
        : `근처 폐허에서 묻혀 있던 금을 찾았다! 금 +${fmt(n)}`;
      break;
    }
    case 'food': {
      const f = foundAmount(e);
      const n = Math.max(0, Math.min(f.amount, foodMax(city.grade) - cs.food));
      cs.food += n;
      text = n <= 0 ? '곡식을 찾았지만 창고가 가득 차 가져올 수 없었다.'
        : f.jackpot ? `★ 대박! 주인 잃은 거대한 곡창을 찾았다! 군량 +${fmt(n)}`
        : `버려진 곡식 창고에서 군량을 거두었다! 군량 +${fmt(n)}`;
      break;
    }
    case 'troops': {
      if (isRonin(g) && !roninArmyOn()) { text = '소문을 들은 의병들이 찾아왔지만, 재야라 거느릴 수 없어 돌려보냈다.'; break; } // 시즌 9 재야 모병이 있으면 받는다 (2026-11-27)
      const all = randInt(e.min, e.max), n = Math.max(0, Math.min(all, troopsMax(g) - g.troops));
      if (!g.unitType) g.unitType = '보병'; // 병사가 없던 장수에게 온 의병은 보병
      g.troops += n;
      // 내 병력이 상한이라 못 받은 의병은 그 성(우리 세력 성) 수비대로 (2026-11-13 기획자). 수비대 병종 그대로, 성 규모별 최대치까지
      const city = cityById(g.city), cs = S.cities[g.city];
      const toGuard = city && g.faction && city.faction === g.faction ? Math.max(0, Math.min(all - n, RULES.guardMax[city.grade] - (cs.guard || 0))) : 0;
      if (toGuard > 0) cs.guard = (cs.guard || 0) + toGuard;
      const guardNow = `(수비대 ${fmt(cs.guard || 0)}/${fmt(RULES.guardMax[city.grade])})`;
      text = !toGuard ? (n > 0 ? `소문을 들은 의병 ${fmt(n)}명이 찾아와 합류했다!` : '의병들이 찾아왔지만 더 거느릴 수 없어 돌려보냈다.')
        : n > 0 ? `소문을 들은 의병 ${fmt(n + toGuard)}명이 찾아왔다! ${fmt(n)}명은 부대에 합류하고, 남은 ${fmt(toGuard)}명은 ${city.name} 수비대에 배치했다. ${guardNow}`
        : `소문을 들은 의병 ${fmt(toGuard)}명이 찾아왔다! 부대가 가득 차 ${city.name} 수비대에 배치했다. ${guardNow}`;
      break;
    }
    case 'item': {
      // 장비 발견 (2026-10-31, 그 전엔 기본 능력치 +1): 상점 장비를 공짜로 얻는다. 이미 최고인 능력치의 장비는 빼고 고른다. 가진 수가 늘어 상점 값도 오른다
      const names = Object.keys(SHOP), open = names.filter(n => gearStats(g)[SHOP[n].stat] < RULES.statMax);
      if (!open.length) { text = '좋은 장비를 찾았지만, 이미 능력치가 모두 최고라 두고 왔다.'; break; }
      const name = open[randInt(0, open.length - 1)], st = STATS.find(s => s.key === SHOP[name].stat);
      g.gear = g.gear || {};
      g.gear[name] = gearCount(g, name) + 1;
      text = `★ 「${name}」${josa(name, '을를').slice(-1)} 손에 넣었다! ${st.name} +${SHOP[name].bonus} (지금 ${effStats(g)[SHOP[name].stat]}, ${name} ${g.gear[name]}개)`;
      break;
    }
    case 'sage': { // 재야: 현인의 가르침 (2026-11-19 기획자). 무작위 능력치(최대 아닌 것) 경험치 40~60, 수련 횟수에는 안 센다
      const open = STATS.filter(s => g.stats[s.key] < RULES.statMax);
      if (!open.length) { text = '현인을 만났지만, 이미 더 배울 것이 없었다.'; break; }
      const st = open[randInt(0, open.length - 1)], gain = traitExp(g, st.key, randInt(e.min, e.max));
      const up = addStatExp(g, st.key, gain);
      text = `현인을 만나 가르침을 받았다! ${st.name} 경험 +${gain}` + (up ? ` · ★ ${josa(st.name, '이가')} 올랐다! (${g.stats[st.key]})` : ` (${g.statExp[st.key]}/${expNeed(g.stats[st.key])})`);
      break;
    }
    case 'help': { // 재야: 주민 돕기 (2026-11-19 기획자). 명성 10~30, 재야가 명성을 얻는 유일한 길 (한 턴 명성 상한은 지킨다)
      if (g.meritTurn !== S.turn) { g.meritTurn = S.turn; g.meritThisTurn = 0; }
      const got = Math.max(0, Math.min(randInt(e.min, e.max), RULES.meritTurnMax - g.meritThisTurn));
      g.meritThisTurn += got; g.merit += got;
      text = got > 0 ? `주민을 만나 일을 도와주었다! 명성 +${got} (${fmt(g.merit)})` : '주민을 만나 일을 도와주었다.';
      break;
    }
    case 'feast': { // 마을 잔치 (2026-10-31): 그 성의 치안·농업·상업이 오른다 (최대치까지)
      const up = (k, n) => { const got = Math.max(0, Math.min(n, devMax(city.grade, k) - cs[k])); cs[k] += got; return got; };
      const p = up('peace', e.peace), a = up('agri', randInt(e.min, e.max)), c = up('comm', randInt(e.min, e.max));
      text = p + a + c > 0 ? `마을 잔치에 초대받아 함께 즐겼다! 치안 +${p} · 농업 +${a} · 상업 +${c}` : '마을 잔치에 초대받았지만, 이미 더없이 풍요로운 성이었다.';
      break;
    }
    case 'spy': { // 적 첩자 포획 (2026-11-07): 길을 따라 가장 가까운 적 성 중 하나의 정보가 우리 세력에 보인다
      const near = nearestEnemyCities(g.city, g.faction);
      if (!g.faction || !near.length) { text = '적의 밀서를 손에 넣었지만, 쓸 만한 내용이 없었다.'; break; }
      const c = near[randInt(0, near.length - 1)], ccs = S.cities[c.id], until = (spiedUntil(g.faction, c) || S.turn) + RULES.spyTurns; // 이미 보이는 성이면 남은 기간에 더한다 (2026-11-08: 2턴 남았으면 7턴)
      S.intel = S.intel || {};
      S.intel[g.faction] = S.intel[g.faction] || {};
      S.intel[g.faction][c.id] = Math.max(S.intel[g.faction][c.id] || 0, until);
      text = `★ 적의 밀서를 손에 넣었다! ${c.name}의 사정이 적혀 있었다. ${c.name}: 농업 ${ccs.agri} · 상업 ${ccs.comm} · 방어 ${ccs.wall} · 치안 ${ccs.peace} · 군량 ${fmt(ccs.food)}
(${dateText(until)} 전까지 우리 세력 모두 성 정보에서 볼 수 있다)`;
      break;
    }
    case 'treasure': { // 보물 발견 (2026-11-07): 주인 없는 보물 중 하나. 가점이 높을수록 드물다. 전체 알림
      const name = pickTreasure(freeTreasures);
      if (treasuresOf(g).length) { // 시즌 7 (2026-11-10): 이미 보물이 있다 → 바꿀지 팔지 고른다. 전체 알림은 바꿨을 때만
        g.treasureFound = { name, until: S.turn + TREASURE_RULES.foundTurns };
        text = `★★★ 또 다른 전설의 보물 「${name}」${josa(name, '을를').slice(-1)} 발견했다! (${trLabel(name)})
지금 보물과 바꿀지, 상인에게 팔지 장수 창에서 고르세요.`; // 자동 판매 없음 (2026-11-13 기획자: 고를 때까지 기다린다)
        break;
      }
      g.treasures = [...treasuresOf(g), name];
      text = `★★★ 전설의 보물 「${name}」${josa(name, '을를').slice(-1)} 손에 넣었다! ${trLabel(name)} (${trNow(g, name)})`;
      logAll(`💎 ${g.name}${g.faction ? `(${factionById(g.faction).name})` : ''}${josa(g.name, '이가').slice(-1)} 탐색 중에 전설의 보물 「${name}」${josa(name, '을를').slice(-1)} 손에 넣었다! (${trLabel(name)})`);
      break;
    }
    case 'master': { // 레어 (2026-10-27): 달인에게 가르침을 받아 무작위 능력치 +2 (이미 최고인 능력치는 빼고 고른다)
      const open = STATS.filter(s => g.stats[s.key] < RULES.statMax);
      if (!open.length) { text = '달인을 만났지만, 이미 더 배울 것이 없었다.'; break; }
      const st = open[randInt(0, open.length - 1)];
      const n = Math.min(e.gain, RULES.statMax - g.stats[st.key]);
      g.stats[st.key] += n;
      text = `★★ 달인을 만나 가르침을 얻었다! ${st.name} +${n} (${g.stats[st.key]})`;
      break;
    }
    case 'pouch': { // 특성 주머니 (2026-10-28, 2026-11-08부터 레어 아님). 지금 특성을 뺀 3장을 뽑아 두고, 장수가 하나로 바꾸거나 그대로 둔다 (다시 뽑기 없음)
      g.traitFound = drawTraits(g.trait ? [g.trait] : [], seasonNow() >= 7 ? null : ['SSR', 'SR', 'R']); // 시즌 7부터 첫 주머니는 보장 없음, R 이상이 없으면 다시 뽑기에서 보장 (2026-11-13). 그 전: R 이상 1장은 꼭
      g.traitFoundRerolls = TRAIT_REROLLS; // 다시 뽑기 1번 (2026-10-30)
      text = '길가에서 비단 주머니를 주웠다! 특성 3장 중 하나로 바꿀 수 있다. (장수 창에서 열어 보세요)';
      break;
    }
    case 'engineer': { // 기술자 (2026-11-14, 시즌 7): 병기가 있으면 보수 (부서질 때 1번 버팀, 겹치지 않음), 없으면 병기 하나를 받는다 (보수 없이)
      const have = Object.keys(SIEGE).find(t => g.siege && g.siege[t]);
      if (have && siegeDurOn()) { // 시즌 9부터 (2026-11-29 기획자): 강화 없앰, 내구도 2~5 회복만. 이미 가득이면 아무 일도 없음
        const M = siegeDurMax(g), before = siegeDur(g);
        if (before >= M) { text = `떠돌이 기술자를 만났지만, ${josa(have, '은는')} 멀쩡해서 손볼 곳이 없었다.`; break; }
        g.siegeDur = Math.min(M, before + randInt(SIEGE_EFFECT.durFix[0], SIEGE_EFFECT.durFix[1]));
        text = `★ 떠돌이 기술자가 ${josa(have, '을를')} 손봐 주었다! 내구도 ${before} → ${g.siegeDur} (최대 ${M})`;
        break;
      }
      if (have) {
        if (g.siegeFix) { text = `떠돌이 기술자를 만났지만, ${josa(have, '은는')} 이미 튼튼하게 강화되어 있었다.`; break; }
        g.siegeFix = true;
        text = `★ 떠돌이 기술자가 ${josa(have, '을를')} 강화해 주었다! 부대가 전멸해 병기가 부서질 때 한 번 버틴다.`;
        break;
      }
      let r = Math.random() * Object.values(e.give).reduce((a, b) => a + b, 0), type = Object.keys(e.give)[0];
      for (const [k, w] of Object.entries(e.give)) { r -= w; if (r < 0) { type = k; break; } }
      g.siege = { [type]: true };
      g.siegeDur = siegeDurMax(g);
      delete g.siegeFix;
      siegeModeReset(g); // 새 병기는 사용 모드 (2026-11-29)
      text = `★ 떠돌이 기술자에게서 ${josa(type, '을를')} 얻어 부대에 갖췄다!`;
      break;
    }
    case 'bandit': {
      if (g.troops > 0) {
        const n = Math.max(1, Math.floor(g.troops * (e.minRate + Math.random() * (e.maxRate - e.minRate)) * (1 - leaCut({ stats: effStats(g) })))); // 통솔 감소 (2026-12-05 기획자: 도적도 전투)
        g.troops -= n;
        text = `도적 떼와 마주쳐 싸우다 병사 ${fmt(n)}명을 잃었다.`;
        warExp = e.warExp || 0; // 2026-11-08: 병사로 싸웠으면 무력 경험치 (금을 빼앗긴 경우는 없음)
      } else {
        const n = Math.floor(g.gold * (e.goldMinRate + Math.random() * (e.goldMaxRate - e.goldMinRate))); // 가진 금의 15~20%
        g.gold -= n;
        text = n > 0 ? `도적에게 금을 빼앗겼다. 금 -${fmt(n)}` : '도적과 마주쳤지만 빼앗길 것도 없어 무사히 돌아왔다.';
      }
      break;
    }
    default:
      text = '주변을 살폈으나 별다른 일은 없었다.';
  }
  addLog(g, viaPeace ? `🎲 ${city.name}에서 ${viaPeace}에 힘쓰던 중: ${text}` : `${city.name} 탐색: ${text}${searchHint ? '\n' + searchHint : ''}`);
  if (warExp) gainStatExp(g, 'war', warExp); // 도적과 싸움 (2026-11-08)
  if (!viaPeace) addMerit(g, RULES.merit.explore); // 수련을 뺀 모든 명령에는 명성이 붙는다
  return '';
}

// ----- 첩보 (계략, 2026-10-26) -----
// 다른 세력 성의 농업·상업·방어·치안·군량은 보이지 않는다. 첩보에 성공하면 우리 세력 모두가 그 성의 수치를 RULES.spyTurns턴 동안 본다.
// 성공 확률 = 지력 ÷ 110 (최대 90%, RULES.spyDiv). 시즌 10부터 20% + 지력 ÷ 140. 금 50 (계략과 같은 myGoldCost.plot, 실패해도 든다)
// 길을 따라 가장 가까운 적 성들 (거리가 같으면 모두). 공백지는 적이 아니다 (2026-11-07 탐색 첩자)
function nearestEnemyCities(fromId, fid) {
  let ring = [cityById(fromId)];
  const seen = new Set([fromId]);
  while (ring.length) {
    const next = [];
    for (const x of ring) for (const n of neighborsOf(MAP, x)) if (!seen.has(n.id)) { seen.add(n.id); next.push(n); }
    const hit = next.filter(c => c.faction && c.faction !== fid);
    if (hit.length) return hit;
    ring = next;
  }
  return [];
}
const spyTargetsFrom = (fromId, fid) => neighborsOf(MAP, cityById(fromId)).filter(c => c.faction && c.faction !== fid); // 파괴·유언: 이웃 성만 (1칸)
// 첩보 범위 (2026-11-10 기획자): 시즌 7부터 길을 따라 2칸 안의 다른 세력 성 (거쳐 가는 성은 누구 것이든 상관없음). 그 전엔 이웃(1칸)
const spyRange = () => (seasonNow() >= 7 ? 2 : 1);
function spyRangeTargets(fromId, fid) {
  const seen = new Set([fromId]), out = [];
  let ring = [cityById(fromId)];
  for (let d = 0; d < spyRange(); d++) {
    const next = [];
    for (const x of ring) for (const n of neighborsOf(MAP, x)) if (!seen.has(n.id)) { seen.add(n.id); next.push(n); if (n.faction && n.faction !== fid) out.push(n); }
    ring = next;
  }
  return out;
}
const spySuccessRate = int => Math.min(RULES.spyMax, int / RULES.spyDiv + RULES.spyBase);
// fid 세력이 c 성을 몇 턴까지 볼 수 있는지 (못 보면 0)
const spiedUntil = (fid, c) => { const u = ((S.intel || {})[fid] || {})[c.id] || 0; return u > S.turn ? u : 0; };

function runSpy(g, o) {
  const c = cityById(o.to);
  if (!c) return '없는 성';
  if (!c.faction || c.faction === g.faction) return `${josa(c.name, '은는')} 이제 ${c.faction ? '아군 성' : '빈 땅'}`;
  if (!spyRangeTargets(g.city, g.faction).includes(c)) return `${josa(c.name, '은는')} ${spyRange() > 1 ? `${spyRange()}칸 안의 성이 아님` : '이웃 성이 아님'}`;
  const why = pay(g, 'plot'); // 계략은 금 50 (실패해도 든다)
  if (why) return why;
  addMerit(g, RULES.merit.plot);
  addRecord(g, 'plotTry');
  const capR = capitalOn() && c.grade >= 4 ? RULES.capital.plotResist : 0; // 수도는 계략 성공률 -10%p (2026-11-16, 시즌 8부터)
  if (Math.random() >= spySuccessRate(effStats(g).int) + (gTrait(g).plot || 0) - capR) { // 책사 +8%p
    addLog(g, `첩보 → ${c.name}: 실패… 첩자가 아무것도 알아내지 못했다.`);
    if (PLOT.failExp) gainStatExp(g, 'int', PLOT.failExp); // 실패해도 지력 경험치 (시즌 7부터)
    return '';
  }
  const cs = S.cities[c.id], until = S.turn + RULES.spyTurns;
  S.intel = S.intel || {};
  S.intel[g.faction] = S.intel[g.faction] || {};
  S.intel[g.faction][c.id] = Math.max(S.intel[g.faction][c.id] || 0, until);
  addRecord(g, 'plotOk');
  addMerit(g, RULES.merit.plotOk); // 첩보 성공 명성 +10 (시도 10과 합쳐 20, 2026-11-02 +20에서)
  addLog(g, `첩보 성공! ${c.name}: 농업 ${cs.agri} · 상업 ${cs.comm} · 방어 ${cs.wall} · 치안 ${cs.peace} · 군량 ${fmt(cs.food)}\n(${dateText(until)} 전까지 우리 세력 모두 성 정보에서 볼 수 있다)`);
  gainStatExp(g, 'int', PLOT.spyExp);
  return '';
}

// ----- 계략 (지력) -----
// 이웃한 다른 세력 성에 쓴다. 지력이 높을수록 잘 되고, 대성공이면 효과 2배. 성공하면 지력 경험치와 명성
const PLOT_NAME = { destroy: '파괴', rumor: '유언' };
// 계략 효과 배수: [최소, 최대] 사이 무작위 (2026-11-04 시즌 5, 유언은 치안·농업·상업을 따로 굴린다)
const plotRoll = ([lo, hi]) => lo + Math.random() * (hi - lo);
function runPlot(g, kind, o) {
  const c = cityById(o.to);
  if (!c) return '없는 성';
  const cs = S.cities[c.id], name = PLOT_NAME[kind];
  if (!c.faction || c.faction === g.faction) return `${josa(c.name, '은는')} 이제 ${c.faction ? '아군 성' : '빈 땅'}`;
  if (!neighborsOf(MAP, cityById(g.city)).includes(c)) return `${josa(c.name, '은는')} 이웃 성이 아님`;
  if (allied(g.faction, c.faction)) return `${factionById(c.faction).name} 세력과 동맹 중이라 ${PLOT_NAME[kind]}하지 않음`; // 동맹 중 파괴·유언 금지 (첩보는 된다, 2026-11-13)
  if (riseBlocksAttack(g.faction, c)) return `우리 세력은 거병 보호 중이라 ${name}할 수 없음`; // 거병 보호에 파괴·유언도 (2026-12-18 기획자, 첩보는 된다)
  if (riseProtected(c.faction)) return `${factionById(c.faction).name} 세력은 거병 보호 중이라 ${name}할 수 없음`;
  const why = pay(g, 'plot'); // 계략은 금 50 (실패해도 든다, 2026-10-26)
  if (why) return why;
  const int = effStats(g).int, r = rollPlot(int, (gTrait(g).plot || 0) - (capitalOn() && c.grade >= 4 ? RULES.capital.plotResist : 0)); // 책사 +8%p, 수도는 -10%p (2026-11-16, 시즌 8부터)
  addRecord(g, 'plotTry');
  if (r !== 'fail') addRecord(g, 'plotOk');
  addMerit(g, RULES.merit.plot); // 계략은 시도만 해도 명성 10, 성공하면 20 더 (2026-10-28)
  if (r === 'fail') {
    addLog(g, `${name} → ${c.name}: 실패… 들킬 뻔해 서둘러 물러났다.`);
    if (PLOT.failExp) gainStatExp(g, 'int', PLOT.failExp); // 실패해도 지력 경험치 (시즌 7부터)
    return '';
  }
  // 개인 특성 침착 (2026-10-28): 그 성에 침착 장수가 머물면 계략 피해가 줄어든다 (여럿이어도 한 번만)
  const calm = allGenerals().some(x => x.city === c.id && x.faction === c.faction && gTrait(x).calm && (!gTrait(x).calmNeedsDefense || x.defense)) ? 1 - GENERAL_TRAITS.calm.calm : 1; // 시즌 7부터 방어 모드를 켠 침착 장수만 (2026-11-10)
  // 계략 연속 감소 (시즌 8부터, 2026-11-16): 최근 3턴(RULES.plotRepeat.turns) 안에 같은 계략을 맞은 성이면 효과 절반 (유언·파괴 따로, 누가 썼든)
  const PR = RULES.plotRepeat, hitKey = kind + 'Turn', again = plotRepeatOn() && cs[hitKey] != null && S.turn - cs[hitKey] <= PR.turns;
  if (seasonNow() >= PR.fromSeason) cs[hitKey] = S.turn;
  const x = (r === 'crit' ? PLOT.critMul : 1) * calm * (again ? PR.rate : 1), head = r === 'crit' ? `★ ${name} 대성공!` : `${name} 성공!`;
  // 남은 수치는 적지 않는다 (다른 세력 성의 농업·상업·방어·치안은 비공개, 2026-10-26 방어도)
  const cut = (k, n) => { const v = Math.min(cs[k], Math.floor(n * x)); cs[k] -= v; return `${DOMESTIC[k].label} -${v}`; };
  const what = kind === 'destroy'
    ? [cut('wall', int * plotRoll(PLOT.destroy.wallPerInt) + PLOT.destroy.wallPlus)]
    : [cut('peace', int * plotRoll(PLOT.rumor.peacePerInt) + PLOT.rumor.peacePlus), cut('agri', int * plotRoll(PLOT.rumor.devPerInt) + PLOT.rumor.devPlus), cut('comm', int * plotRoll(PLOT.rumor.devPerInt) + PLOT.rumor.devPlus)];
  addLog(g, `${head} ${c.name}: ${kind === 'destroy' ? '성벽 곳곳을 무너뜨렸다' : '흉흉한 소문을 퍼뜨렸다'}. ${what.join(' · ')}${again ? ` (최근 ${josa(name, '으로')} 효과 ${Math.round(PR.rate * 100)}%)` : ''}`);
  // 당한 성에 머무는 그 세력 장수에게 알림 (누가 했는지는 숨긴다, 실패는 알리지 않는다, 2026-11-10). 시즌 7부터 (시즌 7 패치노트에 넣음)
  if ((S.season || 1) >= 7) {
    const crit = r === 'crit';
    const warn = kind === 'destroy'
      ? `⚠ 누군가 ${c.name}의 ${crit ? '성벽을 크게' : '성벽 곳곳을'} 무너뜨렸다! ${what.join(' · ')}`
      : `⚠ 누군가 ${c.name}에 ${crit ? '아주 ' : ''}흉흉한 소문을 퍼뜨렸다! ${what.join(' · ')}`;
    allGenerals().filter(x => x.city === c.id && x.faction === c.faction).forEach(x => addLog(x, warn));
  }
  addMerit(g, RULES.merit.plotOk); // 성공 명성 +10 (시도 10과 합쳐 20, 2026-11-02 +20에서)
  gainStatExp(g, 'int', r === 'crit' ? PLOT.critExp : PLOT.exp);
  return '';
}

// ----- 요술 (2026-12-07 기획자, 보물 태평요술서, RULES.sorcery) -----
// 이웃 적 성 하나에, 이번 달에 일어날 수 있는 해로운 지역 이벤트를 하나 골라 그 성에만 건다. 당한 쪽에는 지역 이벤트와 똑같이 보인다 (요술인지 모름)
const hasSorcery = g => treasuresOf(g).some(n => TREASURES[n].sorcery);
const sorceryRate = (g, c) => effStats(g).int / RULES.sorcery.div + (gTrait(g).plot || 0) - (capitalOn() && c && c.grade >= 4 ? RULES.capital.plotResist : 0); // 책사 +, 수도 -
const sorceryEvents = month => RULES.regionEvents.filter(e => (!e.months || e.months.includes(month)) && !e.gold && !(e.food > 0) && !(Array.isArray(e.agri) && e.agri[0] > 0)); // 해로운 것만: 풍작·교역 호황 빼고
function runSorcery(g, o) {
  if (!hasSorcery(g)) return '태평요술서가 없음';
  const c = cityById(o.to);
  if (!c) return '없는 성';
  if (!c.faction || c.faction === g.faction) return `${josa(c.name, '은는')} 이제 ${c.faction ? '아군 성' : '빈 땅'}`;
  if (!neighborsOf(MAP, cityById(g.city)).includes(c)) return `${josa(c.name, '은는')} 이웃 성이 아님`;
  if (allied(g.faction, c.faction)) return `${factionById(c.faction).name} 세력과 동맹 중이라 요술을 쓰지 않음`;
  if (riseBlocksAttack(g.faction, c)) return '우리 세력은 거병 보호 중이라 요술을 쓸 수 없음'; // 거병 보호에 요술도 (2026-12-18 기획자)
  if (riseProtected(c.faction)) return `${factionById(c.faction).name} 세력은 거병 보호 중이라 요술을 쓸 수 없음`;
  if (g.sorceryTurn && g.sorceryTurn + RULES.sorcery.cooldown > S.turn) return `요술은 ${g.sorceryTurn + RULES.sorcery.cooldown - S.turn}턴 뒤에 다시 쓸 수 있음`;
  const why = pay(g, 'plot', RULES.sorcery.gold); // 실패해도 든다
  if (why) return why;
  g.sorceryTurn = S.turn;
  addMerit(g, RULES.merit.plot);
  addRecord(g, 'plotTry');
  const list = sorceryEvents(dateOf(S.turn).month);
  if (!list.length || Math.random() >= sorceryRate(g, c)) {
    addLog(g, `🔮 요술 → ${c.name}: 실패… 주문이 하늘에 닿지 않았다.`);
    if (PLOT.failExp) gainStatExp(g, 'int', PLOT.failExp);
    return '';
  }
  const e = list[Math.floor(Math.random() * list.length)];
  addRecord(g, 'plotOk');
  addMerit(g, RULES.merit.plotOk);
  addLog(g, `🔮 요술 성공! ${c.name}에 ${e.icon} ${e.name}이 닥쳤다.`);
  applyRegionEvent(e, c.name, [c], rate => { turnCityFood[c.id] = rate; });
  gainStatExp(g, 'int', PLOT.exp);
  return '';
}

// ----- 수련 -----
// 고른 능력치의 경험치를 집중해서 쌓는다. 명성은 붙지 않는다
function runTrain(g, o) {
  const st = STATS.find(s => s.key === o.stat);
  if (!st) return '없는 능력치';
  if (g.stats[o.stat] >= RULES.statMax) return `${josa(st.name, '이가')} 이미 최대`;
  if (RULES.trainCool && g.trainTurn && g.trainTurn + RULES.trainCool > S.turn) return `수련은 ${g.trainTurn + RULES.trainCool - S.turn}턴 뒤에 다시 할 수 있음`; // 2026-12-10
  const free = traitOf(g.faction).freeTrain; // 왕랑: 수련에 금이 들지 않는다
  const why = free ? '' : pay(g, 'train');
  if (why) return why;
  const nth = ((g.record || {}).n_train || 0) + 1, eff = trainEff(nth); // 이번 시즌 몇 번째 수련인지 (성공 횟수는 명령이 끝난 뒤 센다) → 효율 (시즌 8부터, 2026-11-16)
  const TR = isRonin(g) ? RULES.ronin.train : RULES.statExp.train; // 재야는 50~70 (2026-11-16)
  const gain = traitExp(g, o.stat, Math.round(randInt(TR.min, TR.max) * (1 + (traitOf(g.faction).trainExp || 0) + (gTrait(g).trainExp || 0)) * eff)); // 왕랑: 수련 경험치 +20%, 학구열 +10%
  const up = addStatExp(g, o.stat, gain);
  if (RULES.trainCool) g.trainTurn = S.turn; // 쿨타임 (2026-12-10)
  addLog(g, `${st.name} 수련: 경험 +${gain}` + (seasonNow() >= RULES.trainDecay.fromSeason && seasonNow() <= RULES.trainDecay.until ? `(${nth}번째 · 효율 ${Math.round(eff * 100)}%)` : '') + (free ? '' : ` · 내 금 -${RULES.myGoldCost.train}`) +
    (up ? ` · ★ ${josa(st.name, '이가')} 올랐다! (${g.stats[o.stat]})` : ` (${g.statExp[o.stat]}/${expNeed(g.stats[o.stat])})`));
  return '';
}

// ----- 병기 생산 (내 금) -----
function runSiege(g, o) {
  const city = cityById(g.city), cs = S.cities[g.city], w = SIEGE[o.type];
  if (!w || !siegeTypes().includes(o.type)) return '없는 병기';
  g.siege = g.siege || {};
  const same = !!g.siege[o.type], before = siegeDur(g); // 같은 병기 다시 만들기 (2026-12-21 기획자): 내구도가 덜 찼으면 금을 내고 새로 만들어 내구도를 가득 채운다
  if (same && !(siegeDurOn() && before < siegeDurMax(g))) return `${josa(o.type, '은는')} 이미 가지고 있음` + (siegeDurOn() ? ' (내구도 가득)' : '');
  if (city.grade < siegeGradeMin(o.type)) return `${josa(o.type, '은는')} ${['', '소성', '중성', '대도시', '수도'][siegeGradeMin(o.type)]} 이상 성에서만 만들 수 있음`; // 2026-11-28 기획자
  const price = siegePrice(g, o.type);
  if (g.gold < price) return `내 금 부족 (필요 ${fmt(price)}, 있음 ${fmt(g.gold)})`;
  g.gold -= price; addRecord(g, 'goldSpent', price); // 쓴 금 (2026-11-08)
  // 부대마다 병기는 하나만. 다른 병기를 가지고 있었으면 버린다
  const old = same ? null : Object.keys(g.siege).find(t => g.siege[t]);
  g.siege = { [o.type]: true };
  g.siegeDur = siegeDurMax(g); // 새 병기는 내구도 가득 (시즌 9부터 쓰임)
  delete g.siegeFix; // 새 병기에는 기술자 보수가 없다 (2026-11-14)
  if (!same) siegeModeReset(g); // 새 병기는 사용 모드 (2026-11-29). 같은 병기를 다시 만들면 설정은 그대로
  addMerit(g, RULES.merit.siege);
  addLog(g, same ? `${city.name}: ${josa(o.type, '을를')} 새로 만들어 바꿨다! 내구도 ${before} → ${g.siegeDur} · 내 금 -${fmt(price)}`
    : `${city.name}: ${josa(o.type, '을를')} 만들어 부대에 갖췄다! 내 금 -${fmt(price)}` + (old ? ` · 가지고 있던 ${josa(old, '은는')} 버렸다` : ''));
  return '';
}

// ----- 상점 (내 금, 예약 없이 바로) -----
// 명마·명검·서적은 여러 번 살 수 있다. 살 때마다 그 물건 값이 오른다 (shopPrice).
// 명령이 아니라서 턴을 쓰지 않고 명성도 없다. 틀리면 이유를 돌려준다
// 보물 팔기 (2026-11-08): 마음에 안 드는 보물을 상인에게 판다. 가점 × sellPer 금. 보물은 세상으로 돌아가 다시 탐색에서 나온다 (다른 장수에게 주는 기능은 다중 계정 몰아주기 때문에 만들지 않음 → 2026-11-28 조건을 붙인 증여(runGift)로 시즌 9부터 생김)
// 통솔 보물을 팔아 병력 최대치가 줄어도 지금 병력은 그대로 둔다 (최대치를 넘는 동안은 징병만 막힘)
function sellTreasure(g, name) {
  if (!treasuresOf(g).includes(name)) return '가지고 있지 않은 보물이에요.';
  const gold = trSell(name);
  g.treasures = treasuresOf(g).filter(n => n !== name);
  const got = earnGold(g, gold); // 장수 금 최대치(playerGoldMax)를 넘는 만큼은 못 받는다 (확인 창에서 미리 알려 줌)
  addLog(g, `💎 보물 「${name}」${josa(name, '을를').slice(-1)} 상인에게 팔았다. 금 +${fmt(got)} (${fmt(g.gold)})${got < gold ? ` · 금 최대치 ${fmt(RULES.playerGoldMax)}라 ${fmt(gold - got)}은 받지 못했다` : ''}`);
  return '';
}
// 보물을 가진 채 또 찾은 보물 고르기 (2026-11-10, 시즌 7부터): pick 'swap' = 새 보물로 바꾸고 원래 보물은 세상으로 (금 없음, 전체 알림), 'sell' = 새 보물을 판다 (가점 × sellPer)
function chooseFoundTreasure(g, pick, auto = false) {
  const f = g.treasureFound;
  if (!f || !TREASURES[f.name]) { delete g.treasureFound; return '고를 보물이 없어요.'; }
  const name = f.name;
  if (pick === 'swap') {
    const old = treasuresOf(g);
    delete g.treasureFound;
    g.treasures = [name];
    // 2026-11-14 기획자: 원래 보물은 상인에게 판다 (그 전엔 금 없이 세상으로). 판 보물은 세상으로 돌아가 다시 나온다
    const gold = old.reduce((a, n) => a + trSell(n), 0), got = gold ? earnGold(g, gold) : 0;
    addLog(g, `💎 「${name}」${josa(name, '을를').slice(-1)} 손에 넣었다! ${trLabel(name)} (${trNow(g, name)})${old.length ? ` · 「${old.join('」「')}」${josa(old[old.length - 1], '은는').slice(-1)} 상인에게 팔았다. 금 +${fmt(got)} (${fmt(g.gold)})${got < gold ? ` · 금 최대치 ${fmt(RULES.playerGoldMax)}라 ${fmt(gold - got)}은 받지 못했다` : ''}` : ''}`);
    if (f.santa) { if (TREASURES[name].event) logAll(`🎁 ${g.name}${g.faction ? `(${factionById(g.faction).name})` : ''}${josa(g.name, '이가').slice(-1)} 안산타로부터 「${name}」${josa(name, '을를').slice(-1)} 선물받았다! (${trLabel(name)})`); } else logAll(`💎 ${g.name}${g.faction ? `(${factionById(g.faction).name})` : ''}${josa(g.name, '이가').slice(-1)} 전설의 보물 「${name}」${josa(name, '을를').slice(-1)} 손에 넣었다! (${trLabel(name)})`);
    return '';
  }
  if (pick !== 'sell') return '바꾸기나 팔기 중에서 골라 주세요.';
  delete g.treasureFound;
  const gold = trSell(name), got = earnGold(g, gold);
  addLog(g, `💎 ${auto ? `${TREASURE_RULES.foundTurns}턴 동안 고르지 않아 ` : ''}「${name}」${josa(name, '을를').slice(-1)} 상인에게 팔았다. 금 +${fmt(got)} (${fmt(g.gold)})${got < gold ? ` · 금 최대치 ${fmt(RULES.playerGoldMax)}라 ${fmt(gold - got)}은 받지 못했다` : ''}`);
  return '';
}
function buyItem(g, item) {
  const o = { item }, it = SHOP[o.item];
  if (!it) return '없는 물건';
  const st = STATS.find(s => s.key === it.stat);
  if (gearStats(g)[it.stat] >= RULES.statMax) return `${josa(st.name, '이가')} 이미 최고 (${RULES.statMax})`;
  const price = shopPrice(g, o.item);
  if (g.gold < price) return `내 금 부족 (필요 ${fmt(price)}, 있음 ${fmt(g.gold)})`;
  g.gold -= price; addRecord(g, 'goldSpent', price); // 쓴 금 (2026-11-08)
  g.gear = g.gear || {};
  g.gear[o.item] = gearCount(g, o.item) + 1;
  // 기록창에는 남기지 않는다: 상점 창 아래에 "○○을 구매했다!"만 보인다 (2026-11-05)
  return '';
}

// ----- 갈취 (개인 특성 이게 일상이야, 2026-10-28) -----
// 머무는 성에서 금을 거둔다: 금 = 무력 × warMin~warMax배 (시즌 9 3~5), 그 성 치안 -peace. 한 번 쓰면 cooldown턴 동안 못 쓴다. 명성 없음, 무력 경험치 +warExp (2026-11-26, 지금 20)
// 갈취로 받는 금의 범위: 무력 × warMin~warMax배 (시즌 9 3~5, 그 전 2~5). [최소, 최대]
const levyRange = g => { const L = gTrait(g).levy, w = effStats(g).war; return [w * L.warMin, w * L.warMax]; };
const levyLeft = g => { const L = gTrait(g).levy; return L && g.levyTurn != null ? Math.max(0, g.levyTurn + L.cooldown - S.turn) : 0; };
function runLevy(g) {
  const L = gTrait(g).levy;
  if (!L) return '갈취는 "이게 일상이야" 특성이 있어야 해요';
  if (levyLeft(g)) return `갈취는 ${levyLeft(g)}턴 뒤에 다시 쓸 수 있음`;
  const city = cityById(g.city), cs = S.cities[g.city];
  // 이스터에그 (2026-10-31): 대한민국 시나리오의 안산에서는 갈취해도 치안이 줄지 않는다
  const ansan = MAP.scenario === '대한민국' && city.name === '안산';
  const [lo, hi] = levyRange(g), got = earnGold(g, randInt(lo, hi)), drop = ansan || !g.faction ? 0 : Math.min(cs.peace, L.peace); // 2026-12-19 기획자: 재야는 치안을 깎지 않는다
  const cut = Math.min(g.merit || 0, L.merit || 0); // 2026-12-19 기획자: 명성 -5 (0 밑으로 안 감)
  g.merit = (g.merit || 0) - cut;
  cs.peace -= drop;
  g.levyTurn = S.turn;
  gainStatExp(g, 'war', L.warExp || 0); // 2026-11-26 기획자: 갈취하면 무력 경험치 +20 (설명에는 따로 쓰지 않는다)
  addLog(g, `${josa(city.name, '은는')} 이게 일상이야.. 백성에게서 금을 거두었다. 내 금 +${fmt(got)}${cut ? ` · 명성 -${cut} (${fmt(g.merit)})` : ''}${!g.faction ? '' : ansan ? ' · 왜인지 치안이 줄지 않았다!' : ` · 치안 -${drop} (${cs.peace})`}`);
  return '';
}

// ----- 증여 (2026-11-28 기획자, 시즌 9부터, RULES.gift) -----
// 같은 성·같은 세력 장수에게 금 또는 보물을 준다. 받는 쪽 동의는 없다. 조건은 실행할 때 다시 본다 (그 사이 이동·명성 변화)
// 금: 한 번에 goldMax까지, 받는 쪽은 수수료를 뺀 만큼 (받는 쪽 금 최대치를 넘으면 들어가는 만큼만 보내고 나머지는 내 금에 남는다)
// 보물: 받는 쪽에 보물(고르는 중인 보물 포함)이 없을 때만, 수수료 = 판매가 × fee를 주는 쪽 금에서
// 모든 증여는 gift_log 표에 남긴다 (다중 계정 감시, api.js recordGift → index.ts)
const giftLeft = g => (g.giftTurn ? Math.max(0, g.giftTurn + RULES.gift.cooldown - S.turn) : 0);
const giftTreasureFee = n => Math.round(trSell(n) * RULES.gift.fee);
// 증여로 받은 보물을 다시 줄 수 있게 되기까지 남은 턴 (turn: 실행될 턴, 2026-11-28 treasureRegift)
const giftRegiftLeft = (g, name, turn = S.turn) => (g.giftGot && g.giftGot.name === name ? Math.max(0, g.giftGot.turn + RULES.gift.treasureRegift - turn) : 0);
// t가 g에게서 받을 수 있는지 (명령 창 목록과 실행에 함께 쓴다). 안 되면 이유
function giftTargetWhy(g, t, cityId = g.city) {
  const R = RULES.gift;
  if (!t || t.id === g.id) return '받을 장수가 없음';
  if (!g.faction || t.faction !== g.faction) return `${josa(t.name, '은는')} 우리 세력 장수가 아님`;
  if (t.city !== cityId) return `${josa(t.name, '이가')} 같은 성에 없음`;
  if ((g.merit || 0) < R.minMerit) return `명성 ${R.minMerit} 이상이어야 줄 수 있음`;
  if ((t.merit || 0) < R.minMerit) return `받는 장수도 명성 ${R.minMerit} 이상이어야 함`;
  if ((t.merit || 0) >= (g.merit || 0)) return '받는 장수의 명성이 나보다 낮아야 함';
  return '';
}
function runGift(g, o) {
  const R = RULES.gift, t = S.generals[o.target];
  if (giftLeft(g)) return `증여는 ${giftLeft(g)}턴 뒤에 다시 할 수 있음`;
  const why = giftTargetWhy(g, t);
  if (why) return why;
  const city = cityById(g.city), base = { season: S.season || 1, turn: S.turn, from_uid: g.id, from_name: g.name, to_uid: t.id, to_name: t.name, faction: g.faction, city: city ? city.name : null, from_merit: g.merit || 0, to_merit: t.merit || 0 };
  if (o.type === 'treasure') {
    const name = o.item;
    const pendNew = !!(g.treasureFound && g.treasureFound.name === name); // 고르는 중인 새 보물도 줄 수 있다 (2026-12-13 기획자)
    if (!TREASURES[name] || !(treasuresOf(g).includes(name) || pendNew)) return '가지고 있지 않은 보물';
    if (giftRegiftLeft(g, name)) return `증여로 받은 보물은 ${RULES.gift.treasureRegift}턴 동안 다시 줄 수 없음 (${giftRegiftLeft(g, name)}턴 남음)`;
    if (treasuresOf(t).length || t.treasureFound) return `${josa(t.name, '은는')} 이미 보물이 있음`;
    const fee = giftTreasureFee(name);
    if (g.gold < fee) return `수수료 금 ${fmt(fee)}이 모자람`;
    g.gold -= fee;
    if (pendNew) delete g.treasureFound; else g.treasures = treasuresOf(g).filter(n => n !== name);
    t.treasures = [name];
    t.giftGot = { name, turn: S.turn }; // 다시 증여 제한 (treasureRegift)
    if (g.giftGot && g.giftGot.name === name) delete g.giftGot;
    addLog(g, `🎁 ${t.name}에게 보물 「${name}」${josa(name, '을를').slice(-1)} 주었다. 수수료 금 -${fmt(fee)} (${fmt(g.gold)})`);
    addLog(t, `🎁 ${g.name}에게서 보물 「${name}」${josa(name, '을를').slice(-1)} 받았다! ${trLabel(name)}`);
    if (typeof recordGift === 'function') recordGift({ ...base, kind: 'treasure', item: name, amount: trSell(name), received: 0, fee });
  } else {
    let amt = Math.floor(+o.amount);
    if (!(amt >= 1 && amt <= R.goldMax)) return `금은 1~${fmt(R.goldMax)} 사이여야 함`;
    if (g.gold < amt) return `금이 모자람 (가진 금 ${fmt(g.gold)})`;
    const room = RULES.playerGoldMax - t.gold;
    if (room <= 0) return `${t.name}의 금이 최대치(${fmt(RULES.playerGoldMax)})라 받을 수 없음`;
    let net = Math.round(amt * (1 - R.fee)); // 2026-12-08 기획자: 버림 → 반올림 (금 1을 보내도 1은 받게, 10 이하는 수수료 0)
    if (net > room) { net = room; amt = Math.min(amt, Math.ceil(room / (1 - R.fee))); } // 받는 쪽에 들어가는 만큼만 보낸다
    const fee = amt - net;
    g.gold -= amt;
    t.gold += net;
    addLog(g, `🎁 ${t.name}에게 금 ${fmt(amt)}을 주었다. 수수료 ${fmt(fee)} · ${t.name} +${fmt(net)} · 내 금 ${fmt(g.gold)}`);
    addLog(t, `🎁 ${g.name}에게서 금 +${fmt(net)}을 받았다 (${fmt(t.gold)})`);
    if (typeof recordGift === 'function') recordGift({ ...base, kind: 'gold', item: null, amount: amt, received: net, fee });
  }
  g.giftTurn = S.turn;
  if (RULES.gift.merit) addMerit(g, RULES.gift.merit); // 주는 장수만 명성 (2026-12-07 기획자)
  addRecord(t, 'giftIn');
  return '';
}

// ----- 군량 구매 (내 금) -----
// 금을 내고 지금 있는 성에 군량을 들인다. 예약할 때 얼마어치(금) 살지 고른다 (order.item = 금액).
// 창고(군량 최대치)에 다 안 들어가면 들어가는 만큼만 사고, 금도 그만큼만 낸다
function runBuyFood(g, o) {
  if (isRonin(g)) return runRoninBuyFood(g, o);
  const city = cityById(g.city), cs = S.cities[g.city], max = foodMax(city.grade);
  if (cs.food >= max) return `${city.name}의 군량 창고가 가득 참 (${fmt(max)})`;
  const perGold = foodPriceOf(g);
  const want = buyFoodGold(o);
  const got = Math.min(want * perGold, max - cs.food);
  const pay = Math.ceil(got / perGold);
  if (g.gold < pay) return `내 금 부족 (필요 ${fmt(pay)}, 있음 ${fmt(g.gold)})`;
  g.gold -= pay; addRecord(g, 'goldSpent', pay); // 쓴 금 (2026-11-08)
  cs.food += got;
  addLog(g, `${city.name}: 상인에게서 군량을 사들였다. 군량 +${fmt(got)} (${fmt(cs.food)}) · 내 금 -${fmt(pay)} · 시세 1:${perGold}`);
  addMerit(g, Math.max(1, Math.floor(pay / RULES.meritBuyGold))); // 낸 금에 비례 (2026-11-02, 그 전엔 얼마를 사든 10)
  return '';
}

// 재야 군량 구매 (2026-11-24, 시즌 9부터): 개인 군량으로 (최대 RULES.roninArmy.foodMax). 명성은 없음
function runRoninBuyFood(g, o) {
  if (!roninArmyOn()) return '재야는 군량을 살 수 없음';
  const max = RULES.roninArmy.foodMax, have = g.food || 0, city = cityById(g.city);
  if (have >= max) return `개인 군량이 가득 참 (${fmt(max)})`;
  const perGold = foodPriceOf(g), got = Math.min(buyFoodGold(o) * perGold, max - have), cost = Math.ceil(got / perGold);
  if (g.gold < cost) return `내 금 부족 (필요 ${fmt(cost)}, 있음 ${fmt(g.gold)})`;
  g.gold -= cost; addRecord(g, 'goldSpent', cost);
  g.food = have + got;
  addLog(g, `${city.name}: 상인에게서 군량을 샀다. 개인 군량 +${fmt(got)} (${fmt(g.food)}/${fmt(max)}) · 내 금 -${fmt(cost)} · 시세 1:${perGold}`);
  return '';
}

// ----- 군량 수송 (2026-10-25) -----
// 내가 있는 성과 우리 땅으로 2칸 안의 다른 우리 성 사이에서 군량을 옮긴다. dir: send(내 성 → 그 성) / fetch(그 성 → 내 성).
// 양은 1~5,000 중 플레이어가 정하고, 보내는 성에 있는 만큼만, 받는 성 최대치까지만 옮긴다. 가다가 줄지 않는다
const transportAmount = (o, g) => Math.max(1, Math.min(g ? transportMaxOf(g) : Infinity, Math.floor(+(o && o.amount)) || 1)); // g 없으면 (예약표 이름) 넣은 양 그대로
function runTransport(g, o) {
  const here = cityById(g.city), other = cityById(o.to);
  if (!other) return '없는 성';
  if (other.id === here.id) return '같은 성끼리는 옮길 수 없음';
  if (other.faction !== g.faction) return `${josa(other.name, '은는')} 아군 성이 아님`;
  if (!transportLinked(here, other, g.faction, g)) return `${here.name}에서 ${other.name}까지 아군 땅으로 ${transportRangeOf(here, other, g)}칸 안에 이어져 있지 않음`; // 수도가 끼면 3칸 (시즌 8부터)
  const pull = o.dir === 'fetch', from = pull ? other : here, to = pull ? here : other;
  const src = S.cities[from.id], dst = S.cities[to.id], room = foodMax(to.grade) - dst.food;
  if (src.food <= 0) return `${from.name}에 보낼 군량이 없음`;
  if (room <= 0) return `${to.name}의 군량 창고가 가득 참 (${fmt(foodMax(to.grade))})`;
  const want = transportAmount(o, g), n = Math.min(want, src.food, room);
  src.food -= n;
  dst.food += n;
  const short = n < want ? (src.food <= 0 ? ` (${from.name}에 있는 만큼만)` : ` (${to.name} 창고에 들어가는 만큼만)`) : '';
  addLog(g, `🚚 군량 수송: ${from.name} → ${to.name} ${fmt(n)}${short} · ${from.name} ${fmt(src.food)} · ${to.name} ${fmt(dst.food)}`);
  addMerit(g, RULES.merit.transport + (gTrait(g).transportMerit || 0)); // 보급관 +3
  return '';
}

// ----- 보급 (2026-11-16 기획자, 시즌 8부터): 대도독만. 지금 있는 성과 상관없이 우리 성 A에서 B로 군량을 옮긴다 (A·B는 우리 땅으로 moveRange칸 안). 양·명성은 수송과 같다
function runSupply(g, o) {
  if (seasonNow() < RULES.commander.supplyFromSeason) return '아직 쓸 수 없는 명령';
  if (commanderOf(g.faction) !== g && !gTrait(g).supplyCmd && aideOf(g) !== 'dom') return '대도독·내정 보좌관·보급관만 보급할 수 있음'; // 2026-12-13 기획자: 보급관 특성도 보급 (기타 → 추가 명령) · 2026-12-18 내정 보좌관도
  const from = cityById(o.from), to = cityById(o.to);
  if (!from || !to) return '없는 성';
  if (from.id === to.id) return '같은 성끼리는 옮길 수 없음';
  if (from.faction !== g.faction) return `${josa(from.name, '은는')} 아군 성이 아님`;
  if (to.faction !== g.faction) return `${josa(to.name, '은는')} 아군 성이 아님`;
  if (!transportLinked(from, to, g.faction, g)) return `${from.name}에서 ${to.name}까지 아군 땅으로 ${transportRangeOf(from, to, g)}칸 안에 이어져 있지 않음`; // 수도가 끼면 3칸 (시즌 8부터)
  const src = S.cities[from.id], dst = S.cities[to.id], room = foodMax(to.grade) - dst.food;
  if (src.food <= 0) return `${from.name}에 보낼 군량이 없음`;
  if (room <= 0) return `${to.name}의 군량 창고가 가득 참 (${fmt(foodMax(to.grade))})`;
  const want = transportAmount(o, g), n = Math.min(want, src.food, room);
  src.food -= n;
  dst.food += n;
  const short = n < want ? (src.food <= 0 ? ` (${from.name}에 있는 만큼만)` : ` (${to.name} 창고에 들어가는 만큼만)`) : '';
  addLog(g, `🚚 보급: ${from.name} → ${to.name} ${fmt(n)}${short} · ${from.name} ${fmt(src.food)} · ${to.name} ${fmt(dst.food)}`);
  addMerit(g, RULES.merit.transport + (gTrait(g).transportMerit || 0)); // 보급관 +3
  return '';
}

// ----- 구휼 (2026-12-18 기획자, 시즌 10부터, RULES.relief): 군주(대도독)만. 어디에 있든 우리 성 하나(치안 50 이하)의 그 성 군량을 풀어 치안을 올린다 -----
// 군량 80당 치안 +1 (2026-12-20, 50에서), 100까지 필요한 만큼만 쓴다. 명성 = 쓴 군량 1,000당 8, 경험치 없음. 세력별 쿨타임 (성공할 때만). 조건이 안 맞으면 실패 (군량·쿨타임 그대로)
const reliefLeft = fid => { const at = (S.reliefAt || {})[fid]; return at == null ? 0 : Math.max(0, at + RULES.relief.cooldown - S.turn); }; // 남은 쿨타임 턴
const reliefOn = () => seasonNow() >= RULES.relief.fromSeason && commanderOn();
function runRelief(g, o) {
  const R = RULES.relief;
  if (!reliefOn()) return '아직 쓸 수 없는 명령';
  if (!aideCan(g, 'dom')) return '대도독·내정 보좌관만 구휼할 수 있음'; // 2026-12-18 내정 보좌관도
  const c = cityById(o.to);
  if (!c) return '없는 성';
  if (c.faction !== g.faction) return `${josa(c.name, '은는')} 아군 성이 아님`;
  const left = reliefLeft(g.faction);
  if (left) return `구휼은 ${left}턴 뒤부터 할 수 있음`;
  const cs = S.cities[c.id], top = devMax(c.grade, 'peace');
  if (cs.peace > R.peaceMax) return `${c.name} 치안이 ${R.peaceMax} 이하일 때만 할 수 있음 (지금 ${cs.peace})`;
  const want = Math.floor(+o.amount);
  if (!(want >= R.foodMin && want <= R.foodMax)) return `군량은 ${fmt(R.foodMin)}~${fmt(R.foodMax)} 사이로`;
  const use = Math.min(want, (top - cs.peace) * R.foodPerPeace); // 100까지 필요한 만큼만
  if ((cs.food || 0) < use) return `${c.name} 군량 부족 (필요 ${fmt(use)}, 있음 ${fmt(cs.food || 0)})`;
  cs.food -= use;
  const p0 = cs.peace;
  cs.peace = Math.min(top, cs.peace + Math.floor(use / R.foodPerPeace));
  (S.reliefAt = S.reliefAt || {})[g.faction] = S.turn;
  const m = addMerit(g, Math.floor(use * R.meritPer1000 / 1000));
  addLog(g, `🍚 구휼: ${c.name} 군량 ${fmt(use)}${use < want ? ' (치안 100까지 필요한 만큼만)' : ''}을 풀어 치안 ${p0} → ${cs.peace} · 남은 군량 ${fmt(cs.food)} · 명성 +${m} · 다음 구휼은 ${R.cooldown}턴 뒤`);
  for (const x of membersOf(g.faction)) if (x !== g) addLog(x, `🍚 ${josa(g.name, '이가')} ${c.name}에 군량 ${fmt(use)}을 풀어 구휼했다. (치안 ${p0} → ${cs.peace})`); // 2026-12-20 기획자: 세력 채팅 → 기록 창
  return '';
}

// ----- 재야 전용 (2026-11-16, 시즌 8부터) -----
// 의뢰: 머무는 성에서 일을 맡아 금을 받는다. 시즌 8: 100~300 + 지닌 명성 × 0.05 (최대 +100), 명성 없음. 시즌 9부터 (2026-11-25 기획자): 100~200 + 명성 +5, 명성 보너스 없음
function runQuest(g) { // 2026-12-17부터 의뢰는 [의뢰] 창(의뢰판)에서 맡는다. 예약해 둔 옛 의뢰는 실행하지 않는다
  return '의뢰는 즉시 실행의 [의뢰] 창에서 맡아요';
}
// ----- 재야 의뢰판 (2026-12-17 기획자) -----
// 성마다 의뢰 3장. 저장하지 않고 (시즌 비밀 값 S.questSeed, 성, 3개월 묶음)으로 늘 같게 만든다. 비밀 값은 화면에 안 보내서 수색 목표 성을 미리 알 수 없다
// 달력 분기(1·4·7·10월)마다 바뀐다 (2026-12-18 기획자). 한 턴 = 한 달
const questMonthIdx = () => RULES.startMonth - 1 + S.turn;
const questPeriod = () => Math.floor(questMonthIdx() / RULES.quest.period);
// 2026-12-19 기획자 엑셀 2차 (마을 야경·군량 납품, 확률 w2): 시즌 10 다음 의뢰판(4월, period 9)부터. 다음 시즌부터는 처음부터
const questV2 = (period = questPeriod()) => (S.season || 1) > 10 || ((S.season || 1) === 10 && period >= 9);
const questW = (Q, period) => (questV2(period) && Q.w2) || Q.weight || 1;
// 의뢰 종류 값. gen = 일반 장수판 (2026-12-20): RULES.quest.gen.kinds에 있는 종류만, 적힌 칸을 재야 값 위에 덮어쓴다 (rate·army는 칸별로 합침)
function questKind(k, gen = false) {
  const Q = RULES.quest.kinds[k];
  if (!gen) return Q;
  const o = RULES.quest.gen.kinds[k];
  if (!Q || !o) return null;
  const { w, ...rest } = o;
  return { ...Q, ...rest, weight: w, w2: 0, v2: false, ...(o.rate ? { rate: { ...Q.rate, ...o.rate } } : {}), ...(o.army ? { army: { ...Q.army, ...o.army } } : {}) };
}
const questGenOn = (admin = false) => !!RULES.quest.gen.public || !!admin; // 일반 장수 의뢰 공개 전엔 관리자만 (2026-12-20)
const questLeft = () => RULES.quest.period - (questMonthIdx() % RULES.quest.period); // 의뢰판이 바뀔 때까지 남은 턴
const questFactions = () => playable().filter(f => !f.bandit && !(typeof BANDIT !== 'undefined' && f.id === BANDIT.id)); // 약탈 청부 대상이 될 수 있는 세력
// 성 cid에서 이웃을 따라 n번 안에 닿는 성들 (자기 성 빼고, 수색 숨은 성)
// 수색 카드에 보이는 지역 (2026-12-18 기획자): 성이 1개뿐인 지역은 이웃 지역과 묶어 'A 또는 B'로 (어느 쪽이 답이든 같은 글)
const searchRegionText = (r, Q) => { const m = (Q.merge || []).find(p => p.includes(r)); return m ? m.join(' 또는 ') : r; };
function questNear(cid, n) {
  const seen = new Set([cid]); let ring = [cityById(cid)];
  for (let k = 0; k < n && ring.length; k++) { const next = []; for (const c of ring) for (const o of neighborsOf(MAP, c)) if (!seen.has(o.id)) { seen.add(o.id); next.push(o); } ring = next; }
  seen.delete(cid);
  return MAP.cities.filter(c => seen.has(c.id));
}
function questRng(...parts) {
  let h = 2166136261;
  for (const ch of parts.join('|')) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return () => { h += 0x6D2B79F5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// 성 cid의 지금 의뢰판: [{ i, k, to?, foe?, foeName?, region?, hide? }]. hide(수색 목표 성)는 서버만 쓴다
function questBoard(cid, period = questPeriod(), gen = false) { // gen: 일반 장수판 (2026-12-20, 재야판과 따로 뽑음)
  if (!S.questSeed || !cityById(cid)) return [];
  const R = RULES.quest, rr = questRerollOf(cid), rnd = questRng(S.questSeed, S.season || 1, cid, period, ...(gen ? ['g'] : []), ...(rr ? [rr] : [])), pick = a => a[Math.floor(rnd() * a.length)];
  const facs = questFactions();
  const kinds = gen ? Object.keys(R.gen.kinds).filter(k => questKind(k, true)) : Object.keys(R.kinds).filter(k => (!R.kinds[k].minFactions || facs.length >= R.kinds[k].minFactions) && (!R.kinds[k].v2 || questV2(period)) && (!R.kinds[k].food || roninArmyOn())), list = []; // v2·군량 납품 (2026-12-19) // 약탈 청부: 세력 2개 이상일 때만
  while (list.length < ((gen && R.gen.cards) || R.cards) && kinds.length) {
    let w = rnd() * kinds.reduce((a, k) => a + questW(questKind(k, gen), period), 0), at = 0; // 종류마다 나올 확률 (weight, 2026-12-18 기획자)
    for (; at < kinds.length - 1; at++) { w -= questW(questKind(kinds[at], gen), period); if (w < 0) break; }
    const k = kinds.splice(at, 1)[0], Q = questKind(k, gen), card = { i: list.length, k };
    if (Q.dest) { const near = roninReach(cid, Q.dest); if (!near.length) continue; card.to = pick(near).id; }
    if (Q.foe) { card.foe = Q.foe[0] + Math.floor(rnd() * (Q.foe[1] - Q.foe[0] + 1)); card.foeName = pick(Q.foes); }
    if (k === 'search') { const near = (Q.near ? questNear(cid, Q.near) : MAP.cities.filter(c => c.id !== cid)).filter(c => regionOf(c)); if (!near.length) continue; const c = pick(near); card.hide = c.id; card.region = searchRegionText(regionOf(c), Q); if (Q.whats) card.what = pick(Q.whats); } // 찾는 것 (2026-12-18) // 2026-12-18: 4칸 안, 그 성은 빼고
    if (k === 'raid') card.fac = pick(facs).id;
    if (Q.kills) card.kills = Q.kills[0] + Math.floor(rnd() * (Q.kills[1] - Q.kills[0] + 1)); // 일당백 목표 (2026-12-23)
    if (Q.army) { const A = Q.army, ri = r => r[0] + Math.floor(rnd() * (r[1] - r[0] + 1)); card.army = { name: pick(A.names), unit: pick(A.units), troops: Math.round(ri(A.troops) / 100) * 100, lea: ri(A.lea), war: ri(A.war), int: ri(A.int) }; } // 잔당 토벌 (2026-12-19)
    card.gold = Math.round((Q.gold[0] + rnd() * (Q.gold[1] - Q.gold[0])) / 10) * 10;
    if (Q.food) { card.food = Math.round((Q.food[0] + rnd() * (Q.food[1] - Q.food[0])) / 50) * 50; card.gold = Math.floor(card.food / Q.foodPerGold); } // 군량 납품: 바칠 군량 (50 단위) → 금 // 의뢰판에 뜰 때 금을 하나로 정함, 일의 자리 반올림 (2026-12-18 기획자)
    list.push(card);
  }
  return list;
}
// 관리자 의뢰 새로고침 (2026-12-17 기획자, 시험용): 성마다 횟수를 더해 그 성 의뢰판만 바꾼다. 맡았던 기록도 새 판으로 따로
const questRerollOf = cid => (S.questReroll || {})[cid] || 0;
const questKey = (cid, i, period = questPeriod(), gen = false) => `${gen ? 'g:' : ''}${cid}:${period}:${questRerollOf(cid) ? questRerollOf(cid) + ':' : ''}${i}`;
// 상단 호위 성공률 (%)
const questRate = (g, Q) => Q.rate ? Math.max(Q.rate.min, Math.min(Q.rate.max, Math.round(effStats(g)[Q.stat] + Q.rate.plus + (Q.rate.perTroop ? (g.troops || 0) * Q.rate.perTroop : 0)))) : 100; // perTroop: 대상단 호위 병력 보너스
// 의뢰를 맡을 수 없는 이유 ('' = 됨)
function questBlocked(g, cid, i, admin = false, k = null, card = null) { // admin: 관리자는 한 턴에 여러 의뢰 (2026-12-17 기획자, 시험용)
  const gen = !isRonin(g); // 일반 장수판 (2026-12-20 기획자): 우리 세력 성에서만 (2026-12-24 기획자: 군주도 가능)
  if (gen) { if (!g.faction) return '맡을 수 없어요'; if (!questGenOn(admin)) return '아직 열리지 않았어요'; if (!cityById(cid) || cityById(cid).faction !== g.faction) return '우리 세력 성만'; }
  if (g.quest) return g.quest.key === questKey(cid, i, questPeriod(), gen) ? '맡는 중' : '이미 맡은 의뢰가 있어요';
  if (g.questDoneTurn === S.turn && !admin) return '이번 턴엔 이미 의뢰를 끝냈어요';
  if ((g.questTaken || []).includes(questKey(cid, i, questPeriod(), gen))) return '이미 맡았던 의뢰예요';
  const Q = k && questKind(k, gen);
  if (Q && Q.fame < 0 && (g.merit || 0) < -Q.fame) return `명성 ${-Q.fame} 미만`;
  if (Q && Q.food && card && (g.food || 0) < card.food) return `군량 ${fmt(card.food)} 필요`; // 군량 납품 (2026-12-19) // 호족 비호: 깎일 명성이 있어야 맡는다 (2026-12-19 기획자)
  return '';
}
function questAccept(g, i, admin = false, seen = null) { // key: 화면이 그린 의뢰판의 키. 창을 연 채 의뢰판이 바뀌면 같은 칸의 새 의뢰가 수락되던 문제 (2026-12-20 제보)
  const gen = !isRonin(g), cid = g.city, card = questBoard(cid, questPeriod(), gen).find(c => c.i === Number(i));
  if (!card) return '없는 의뢰예요.';
  if (seen !== questKey(cid, card.i, questPeriod(), gen)) return '의뢰판이 바뀌었어요. 다시 열어 주세요.';
  const why = questBlocked(g, cid, card.i, admin, card.k, card);
  if (why) return why + '.';
  const Q = questKind(card.k, gen), key = questKey(cid, card.i, questPeriod(), gen), per = `:${questPeriod()}:`;
  g.questTaken = [...(g.questTaken || []).filter(x => x.includes(per)), key]; // 지난 의뢰판 기록은 버린다
  g.quest = { k: card.k, key, from: cid, until: S.turn + Q.turns, ...(gen ? { gen: true } : {}) }; // gen: 일반 장수판 의뢰 (값은 questKind(k, true))
  if (card.to) g.quest.to = card.to;
  if (card.foe) { g.quest.foe = card.foe; g.quest.foeName = card.foeName; }
  if (card.region) { g.quest.region = card.region; (S.questSecret = S.questSecret || {})[g.id] = card.hide; }
  if (card.what) g.quest.what = card.what;
  if (card.gold) g.quest.gold = card.gold;
  if (card.fac) g.quest.fac = card.fac;
  if (card.army) g.quest.army = { ...card.army };
  if (card.kills) g.quest.kills = card.kills;
  if (Q.food) { g.food = (g.food || 0) - card.food; g.quest.food = card.food; questFinish(g, true, `군량 ${fmt(card.food)} 납품`, true); return ''; } // 군량 납품: 바로 성공 (즉시 의뢰라 이번 턴엔 새 의뢰 X)
  if (Q.reserve) { // 다음 턴 예약 칸에 '의뢰(이름)' (2026-12-18 기획자)
    const o = { cmd: 'questDo', type: card.k };
    g.queue[0] = o; // 첫 칸을 덮어씌운다 (2026-12-18 기획자: 밀지 않고 단순하게)
  }
  addLog(g, `📜 ${cityById(cid).name}에서 「${Q.name}」 의뢰를 맡았다. (${questGoalText(g.quest)} · ${Q.turns}개월 안)`);
  return '';
}
function questGoalText(q) {
  const Q = questKind(q.k, q.gen);
  if (q.to) return `${cityById(q.to).name}에 가기`;
  if (q.foe) return `${q.foeName}(${Q.stat === 'int' ? '지력' : '무력'} ${q.foe})과 ${Q.duel === 'debate' ? '설전' : '결투'}`;
  if (q.kills) return `일기당천에서 ${q.kills}명 처치`;
  if (q.region) return `${q.region} 어딘가의 성에서 탐색`;
  if (q.fac) return `${(factionById(q.fac) || {}).name || '?'} 세력의 성에서 약탈 성공`;
  if (q.army) return `${q.army.name}(${q.army.unit} ${fmt(q.army.troops)}) 토벌 — 의뢰 창에서 [의뢰 수행]`;
  if (Q.reserve) return '다음 턴 예약 명령으로 수행';
  return '';
}
function questClear(g) { if (!g) return; delete g.quest; if (g.queue) g.queue = g.queue.map(o => o && o.cmd === 'questDo' ? null : o); // 남은 의뢰 예약도 지운다 (2026-12-18 기획자: 포기하면 예약도)
  if (S.questSecret) delete S.questSecret[g.id]; }
// 소일 (2026-12-19 기획자): 항상 성공. 금·명성·통무지 중 무작위 하나 경험
function runChore(g) {
  if (!isRonin(g)) return '재야만 할 수 있음';
  const C = RULES.chore, st = STATS[Math.floor(Math.random() * STATS.length)];
  const gold = earnGold(g, randInt(C.gold[0], C.gold[1])), fame = addMerit(g, C.fame, true);
  const up = addStatExp(g, st.key, C.exp);
  addLog(g, `🧺 소일: 금 +${fmt(gold)} · 명성 +${fame} · ${st.name} 경험 +${C.exp}` + (up ? ` · ★ ${josa(st.name, '이가')} 올랐다! (${g.stats[st.key]})` : ''));
  return '';
}
// 의뢰 끝: ok면 보상. 돌려줌: 결과 글
function questFinish(g, ok, why = '', instant = false) {
  const q = g.quest, Q = questKind(q.k, q.gen);
  questClear(g);
  if (instant) g.questDoneTurn = S.turn; // 2026-12-19 기획자: '끝낸 턴엔 새 의뢰 X'는 즉시 대결 의뢰만. 예약 칸에서 끝난 의뢰는 그 턴에 바로 새 의뢰를 맡을 수 있다 (그 전엔 예약형이 2턴에 하나였음)
  if (!ok) { const t = `📜 「${Q.name}」 의뢰 실패${why ? ': ' + why : ''}`; addLog(g, t); addRecord(g, 'q_fail'); return t; }
  const gold = earnGold(g, Math.floor((q.gold || randInt(Q.gold[0], Q.gold[1])) * (isRonin(g) ? 1 + (gTrait(g).gold || 0) : 1))) /* 부호: 재야는 의뢰 금 +10% (2026-12-20 기획자, 누누아 제보) */ /* q.gold: 의뢰판에서 정한 금 (2026-12-18) */, fame = Q.fame < 0 ? -Math.min(g.merit || 0, -Q.fame) : addMerit(g, Q.fame, true); // 호족 비호: 명성이 깎인다 (0 밑으로 안 감, 2026-12-19)
  if (fame < 0) g.merit += fame;
  let exp = 0;
  const xs = Q.stat || Q.expStat; // expStat: 능력치 표시 없는 의뢰의 경험 능력치 (짐 나르기 무력, 2026-12-18)
  if (Q.exp && xs) { exp = Q.exp; addStatExp(g, xs, exp); }
  if (Q.expAll) for (const st of STATS) addStatExp(g, st.key, Q.expAll); // 수색: 통무지 모두 (2026-12-18)
  addRecord(g, 'q_ok');
  const t = `📜 「${Q.name}」 의뢰 성공! 금 +${fmt(gold)}${fame ? ` · 명성 ${fame > 0 ? '+' : ''}${fame}` : ''}${exp ? ` · ${statLabel(xs)} 경험 +${exp}` : ''}${Q.expAll ? ` · 통무지 경험 +${Q.expAll}` : ''}${why ? ` (${why})` : ''}`;
  addLog(g, t);
  return t;
}
const statLabel = k => (STATS.find(s => s.key === k) || {}).name || k;
// 이동해서 도착했을 때 (짐 나르기·상단 호위·문서 전달)
function questArrive(g) {
  const q = g.quest;
  if (!q || !q.to || q.to !== g.city) return;
  const Q = questKind(q.k, q.gen);
  if (Q.rate) { const r = questRate(g, Q); if (Math.random() * 100 >= r) { questFinish(g, false, `가는 길에 도적을 만나 짐을 잃었다 (성공률 ${r}%)`); return; } }
  questFinish(g, true);
}
// 예약 명령 '의뢰(이름)' (짐 나르기·상단 호위·글자 교육, 2026-12-18): 어느 성에서든. 성공률이 있으면 굴린다
function runQuestDo(g, o) {
  const q = g.quest, Q = q && questKind(q.k, q.gen);
  if (!Q || !(Q.reserve || Q.army) || (o && o.type && o.type !== q.k)) return '맡고 있는 의뢰가 아님';
  if (Q.army) return questFight(g, q, Q);
  if (Q.rate) { const r = questRate(g, Q); if (Math.random() * 100 >= r) { questFinish(g, false, `일을 그르쳤다 (성공률 ${r}%)`); return ''; } }
  questFinish(g, true);
  return '';
}
// 잔당 토벌 (2026-12-19 기획자): 재야 토벌과 같은 5합. 잔당 전멸 또는 5합 끝에 flee명 이하 → 성공. 출진 금·군량 없음. 병력 0이면 이번 턴은 넘김
function questFight(g, q, Q) {
  const A = q.army, F = Q.army;
  if (!A) return '잔당 정보가 없음';
  if (g.troops <= 0) { addLog(g, `🏴 병력이 없어 ${josa(A.name, '을를')} 치러 나서지 못했다. (병력을 모은 뒤 의뢰 창에서 다시 [의뢰 수행])`); return ''; }
  const cs = S.cities[g.city], att = unitOf(g), d = { name: A.name, troops: A.troops, stats: { lea: A.lea, war: A.war, int: A.int }, type: A.unit, faction: null };
  const a0 = g.troops, r0 = A.troops;
  const lines = [`🏴 잔당 토벌: ${g.name}(${g.unitType} ${fmt(g.troops)}) 부대가 ${A.name}(${A.unit} ${fmt(A.troops)})을 쳤다!`];
  siegeRolled = new Set(); treasureRolled = new Set();
  roninFight(g, att, d, cs, F.rounds, lines);
  const lost = a0 - g.troops, dealt = r0 - d.troops;
  healAfter(g, lost, lines);
  const win = d.troops <= 0 || (g.troops > 0 && d.troops <= F.flee), gs = UNIT_TYPES[g.unitType] ? UNIT_TYPES[g.unitType].stat : 'lea';
  gainStatExp(g, gs, RULES.statExp.battle);
  if (win) gainStatExp(g, gs, RULES.statExp.win);
  const ev = u => (u.duelWins || 0) * RULES.merit.duel + (u.schemes || 0) * RULES.merit.scheme + (u.charges || 0) * RULES.merit.charge;
  lines.push(`${g.name} 명성 +${addMerit(g, RULES.merit.lose + Math.floor(dealt / RULES.meritPerKill) + ev(att), true)}`); // 재야지만 이 전투 명성은 받음 (기획자 엑셀: 원래 룰대로)
  addLog(g, lines.join('\n'));
  questFinish(g, win, d.troops <= 0 ? `${josa(A.name, '을를')} 모두 쓰러뜨렸다` : win ? `남은 잔당 ${fmt(d.troops)}명이 달아났다` : `잔당 ${fmt(d.troops)}명이 버텨 냈다`);
  return '';
}
// 약탈에 성공했을 때 (약탈 청부): 그 성이 대상 세력이면 성공
function questRaid(g, c, ok = true) { // ok=false: 그 세력 성에서 약탈하다 물리쳐짐 → 의뢰 실패
  const q = g.quest;
  if (!q || q.k !== 'raid' || !c || c.faction !== q.fac) return;
  const fn = (factionById(q.fac) || {}).name;
  questFinish(g, ok, ok ? `${fn} 세력의 ${josa(c.name, '을를')} 털었다` : `${fn} 세력의 ${c.name} 약탈에 실패했다`);
}
// 탐색할 때 (수색): 목표 성이면 일반 탐색 대신 의뢰 성공. true = 처리함
function questSearch(g) {
  const q = g.quest;
  if (!q || q.k !== 'search' || !S.questSecret || S.questSecret[g.id] !== g.city) return false;
  questFinish(g, true, `${cityById(g.city).name}에서 ${q.what ? josa(q.what, '을를') : '찾던 물건을'} 찾았다`);
  return true;
}
// 수색 중 목표가 아닌 성에서 탐색했을 때 덧붙이는 한 줄 (2026-12-18 기획자): 목표 성이 바로 이웃이면 '근처에 있다는 소문', 아니면 단서 없음
function questSearchHint(g) {
  const q = g.quest, hide = S.questSecret && S.questSecret[g.id];
  if (!q || q.k !== 'search' || !hide || hide === g.city) return '';
  const what = q.what || '찾던 것', near = neighborsOf(MAP, cityById(g.city)).some(c => c.id === hide);
  return near ? `🔍 ${josa(what, '은는')} 없었지만, 근처에 있다는 소문을 들었다.` : `🔍 ${josa(what, '은는')} 없었다. 어떤 단서도 찾지 못했다…`;
}
// 미니게임 (설득·산적 제압): 경기를 만든다. 경기 줄은 index.ts가 S.questDuels를 보고 만든다
function questDuelStart(g) {
  const q = g.quest, Q = q && questKind(q.k, q.gen);
  if (!Q || !Q.duel) return '미니게임 의뢰를 맡고 있지 않아요.';
  if (q.duel && (S.questDuels || {})[q.duel]) return '';
  const id = 'q' + Date.now() + String(randInt(100, 999));
  q.duel = id;
  (S.questDuels = S.questDuels || {})[id] = { uid: g.id, names: [g.name, q.foeName], wars: [effStats(g)[Q.stat], q.foe], startAt: Date.now() + 4000, kind: Q.duel };
  return '';
}
// 끝난 경기 결과 (tick). results = [{ id, win }]: 자리 0(장수)이 이기면 성공
function questDuelApply(results) {
  for (const r of results || []) {
    const m = (S.questDuels || {})[r.id];
    if (!m) continue;
    delete S.questDuels[r.id];
    const g = S.generals[m.uid];
    if (!g || !g.quest || g.quest.duel !== r.id) continue;
    const Q = questKind(g.quest.k, g.quest.gen), ok = r.win === 0;
    const text = questFinish(g, ok, ok ? '' : `${g.quest.foeName}에게 ${Q.duel === 'debate' ? '말로 졌다' : '졌다'}`, true); // 2026-12-18 기획자: 다시 1회 도전 (지면 바로 실패)
    g.questPop = { id: r.id, ok, text };
  }
}
// 일당백 (2026-12-23 기획자): 미니게임 일기당천 1회 도전. g.quest.run = { id, at }가 있으면 도전 중
function questKillStart(g) {
  const q = g.quest, Q = q && questKind(q.k, q.gen);
  if (!Q || !Q.kills || !q.kills) return '일당백 의뢰를 맡고 있지 않아요.';
  if (q.run) return '이미 도전을 시작했어요. (1회 도전)';
  q.run = { id: 'k' + Date.now() + String(randInt(100, 999)), at: Date.now() };
  return '';
}
function questKillEnd(g, id, score) { // score: 벤 수 (창을 닫으면 그때까지 벤 수)
  const q = g.quest, Q = q && questKind(q.k, q.gen);
  if (!Q || !q.run || q.run.id !== id) return '이미 끝난 도전이에요.';
  const n = Math.max(0, Math.min(999, Math.floor(Number(score) || 0))), hit = n >= q.kills, fast = hit && Date.now() - q.run.at < q.kills * Q.minMs;
  const ok = hit && !fast, text = questFinish(g, ok, ok ? `${q.kills}명 처치` : fast ? '기록을 확인할 수 없다' : `${n}명 처치 (목표 ${q.kills}명)`, true);
  g.questPop = { id, ok, text };
  return '';
}
function questKillTimeout() { // 시작해 놓고 결과가 안 온 도전 (새로고침·창 닫힘): 실패 (tick)
  for (const g of allGenerals()) {
    const q = g.quest, r = q && q.run, Q = r && questKind(q.k, q.gen);
    if (!r || Date.now() - r.at < ((Q && Q.maxMs) || 3e5)) continue;
    if (!Q) { questClear(g); continue; }
    g.questPop = { id: r.id, ok: false, text: questFinish(g, false, '도전을 끝내지 못했다', true) };
  }
}
// 매 턴: 재야가 아니게 됐으면 의뢰를 지우고, 기한이 지났으면 사라진다 (벌칙 없음). 경기 중이면 기다린다
function questTick() {
  if (!S.questSeed) S.questSeed = randInt(1, 1e9);
  for (const g of allGenerals()) {
    if (!g.quest) continue;
    if (g.quest.gen ? isRonin(g) : !isRonin(g)) { questClear(g); continue; } // 재야 의뢰는 재야가 아니게 되면, 일반 장수 의뢰는 재야가 되면 사라진다 (2026-12-20 기획자, 2026-12-24부터 군주가 돼도 유지)
    if (S.turn < g.quest.until || g.quest.run || (g.quest.duel && (S.questDuels || {})[g.quest.duel])) continue;
    const Q = questKind(g.quest.k, g.quest.gen) || { name: '의뢰' }; // 없앤 종류(약탈 청부 등)도 기한이 지나면 정리
    questClear(g);
    addLog(g, `📜 「${Q.name}」 의뢰 기한이 지나 의뢰가 사라졌다.`);
  }
}
function questDrop(g) {
  if (!g.quest) return '맡은 의뢰가 없어요.';
  if (g.quest.run || (g.quest.duel && (S.questDuels || {})[g.quest.duel])) return '미니게임이 진행 중이에요.';
  const Q = questKind(g.quest.k, g.quest.gen) || { name: '의뢰' }, lost = Math.min(g.merit || 0, RULES.quest.dropFame);
  questClear(g);
  g.merit = (g.merit || 0) - lost;
  addLog(g, `📜 「${Q.name}」 의뢰를 포기했다.${lost ? ` 명성 -${lost}` : ''}`);
  return '';
}
// 재야 부대와 성을 지키는 한 부대의 싸움 (약탈·거병, 2026-11-25): 성벽 없이 rounds합. 지킨 쪽 병력·경험치·기록을 되돌려 적는다. 보고서 줄을 lines에
function roninFight(g, att, d, cs, rounds, lines) {
  const edge = matchupOf(att, d) > 1 ? ` · ${att.type}이 ${d.type}에 강하다!` : d.type && matchupOf(d, att) > 1 ? ` · ${d.type}이 ${att.type}에 강하다!` : '';
  lines.push(`▶ ${d.name}(${d.type ? d.type + ' ' : ''}${fmt(d.troops)})과 맞붙었다${edge}`);
  const r = fightRounds(att, d, 0, rounds);
  lines.push(...r.lines);
  g.troops = att.troops;
  if (att.duelWins) gainStatExp(g, 'war', RULES.duel.exp * att.duelWins);
  if (att.schemes) gainStatExp(g, 'int', RULES.scheme.statExp * att.schemes);
  if (att.charges) gainStatExp(g, 'war', RULES.charge.statExp * att.charges);
  addTechRecord(g, att);
  addRecord(g, 'battles');
  if (d.guard) cs.guard = d.troops;
  if (d.ref) {
    d.ref.troops = d.troops;
    if (d.duelWins) gainStatExp(d.ref, 'war', RULES.duel.exp * d.duelWins);
    if (d.schemes) gainStatExp(d.ref, 'int', RULES.scheme.statExp * d.schemes);
    if (d.charges) gainStatExp(d.ref, 'war', RULES.charge.statExp * d.charges);
    addTechRecord(d.ref, d);
    addRecord(d.ref, 'battles');
  }
  siegeRolled = new Set();
  if (d.troops <= 0) { lines.push(`${d.name} 부대 전멸!`); if (d.ref) { addRecord(d.ref, 'losses'); siegeLoseRoll(d.ref, lines); } }
  if (g.troops <= 0) { lines.push(`${g.name}의 부대가 전멸했다…`); addRecord(g, 'losses'); siegeLoseRoll(g, lines); }
  return r;
}
// 약탈 (2026-11-25 기획자, 시즌 9부터, RULES.raid): 재야가 머무는 성에서 금·군량을 빼앗는다. 성 주인은 그대로
function runRaid(g, o, mark) {
  const R = RULES.raid;
  if (!isRonin(g)) return '재야만 쓰는 명령';
  if (seasonNow() < R.fromSeason) return `약탈은 시즌 ${R.fromSeason}부터`;
  const c = cityById(g.city), cs = S.cities[c.id];
  if (g.troops < R.minTroops) return `병력이 ${fmt(R.minTroops)}명 이상이어야 함 (지금 ${fmt(g.troops)})`;
  { const ban = suppressBanLeft(g, null); if (ban) return `토벌당한 뒤라 ${ban}턴 동안 약탈할 수 없음`; } // 2026-12-14 기획자: 약탈도 모든 성에서 막힘
  S.raidAt = S.raidAt || {};
  const last = S.raidAt[c.id];
  if (last != null && S.turn - last < R.cityWait) return `${josa(c.name, '은는')} 얼마 전 약탈당해 ${R.cityWait - (S.turn - last)}턴 뒤에 다시 털 수 있음`;
  S.raidAt[c.id] = S.turn;
  raidRecord(g, c); // 누가 털었는지 (토벌 대상, 2026-12-14)
  const cut = Math.min(g.merit || 0, R.merit); // 시도할 때마다 명성 -15 (0 밑으로 안 감)
  g.merit = (g.merit || 0) - cut;
  const lines = [`🏴 ${c.name} 약탈 (${fmtClock(mark)}): ${g.name}(${g.unitType} ${fmt(g.troops)})의 무리가 ${josa(c.name, '을를')} 덮쳤다!${cut ? ` 명성 -${cut} (${fmt(g.merit)})` : ''}`];
  gainStatExp(g, UNIT_TYPES[g.unitType].stat, RULES.statExp.battle); // 출진처럼 병종 능력치 경험치
  // 지키는 쪽: 방어 모드 장수 중 병력이 가장 많은 장수 (2026-12-14 기획자: 도움말대로 되돌림. 2026-11-28엔 무작위였음), 없으면 수비대 (도적군 성은 도적군)
  let d = null;
  if (c.faction) { const defs = defendersOf(c), gens = defs.filter(x => x.ref); d = gens.length ? gens[0] : defs.find(x => x.guard) || null; } // defendersOf는 병력 많은 순
  const owner = c.faction && c.faction !== BANDIT.id ? factionById(c.faction) : null;
  let fought = false, wiped = false;
  if (d && Math.random() < R.fightChance) { // 지키는 부대가 있어도 fightChance 확률로만 싸운다. 못 싸우면 알림은 '미처 막지 못했다' (2026-12-14, 그 전엔 '막는 부대가 없었다'로 잘못 나옴)
    fought = true;
    if (d.guard && c.faction === BANDIT.id) d.name = '도적군';
    lines.push(`${josa(d.name, '이가')} 막아섰다!`);
    const a0 = g.troops, d0 = d.troops;
    roninFight(g, unitOf(g), d, cs, R.rounds, lines);
    wiped = g.troops <= 0; // 승패는 치료 전에 정한다 (출진과 같음)
    healAfter(g, a0 - g.troops, lines); // 개인 특성 너 치료된 거야 (2026-11-30 기획자: 약탈 교전에도)
    if (d.ref) healAfter(d.ref, d0 - d.troops, lines);
    if (d.ref) addLog(d.ref, lines.slice(1).join('\n') + (!wiped ? `\n${g.name}의 무리를 막지 못했다.` : `\n${g.name}의 무리를 물리쳤다!`));
  }
  if (wiped) {
    lines.push('약탈에 실패했다.');
    addLog(g, lines.join('\n'));
    questRaid(g, c, false); // 약탈 청부: 대상 세력 성에서 실패하면 의뢰도 실패 (2026-12-18 기획자)
    if (owner) for (const x of membersOf(owner.id)) if (!d || x !== d.ref) addLog(x, `🏴 재야 ${josa(g.name, '이가')} ${josa(c.name, '을를')} 약탈하려다 물리쳐졌다.`);
    return '';
  }
  const rnd = () => 1 + (Math.random() * 2 - 1) * R.spread, scale = R.fullTroops > 0 ? Math.min(1, g.troops / R.fullTroops) : 1; // 병력 보정 (2026-11-25 없앰: fullTroops 0)
  const gold = earnGold(g, Math.max(0, Math.round(cs.comm * R.gold * rnd() * scale)));
  const room = Math.max(0, RULES.roninArmy.foodMax - (g.food || 0));
  const food = Math.max(0, Math.min(cs.food || 0, room, Math.round(cs.agri * R.food * rnd() * scale)));
  cs.food -= food; g.food = (g.food || 0) + food;
  const hit = k => { const v = Math.round(cs[k] * (R.dmg[0] + Math.random() * (R.dmg[1] - R.dmg[0]))); cs[k] -= v; return v; };
  const da = hit('agri'), dc = hit('comm'), dp = Math.min(cs.peace, randInt(R.peace[0], R.peace[1]));
  cs.peace -= dp;
  addRecord(g, 'raids');
  lines.push(`금 +${fmt(gold)} · 개인 군량 +${fmt(food)} (${fmt(g.food)}/${fmt(RULES.roninArmy.foodMax)})${scale < 1 ? ` · 병력이 ${fmt(R.fullTroops)}명보다 적어 ${Math.round(scale * 100)}%만` : ''}`);
  lines.push(`${c.name} 농업 -${da} · 상업 -${dc} · 치안 -${dp}`);
  addLog(g, lines.join('\n'));
  questRaid(g, c); // 약탈 청부 의뢰 (2026-12-18)
  if (owner) for (const x of membersOf(owner.id)) addLog(x, `🏴 재야 ${josa(g.name, '이가')} 우리 ${josa(c.name, '을를')} 약탈했다!${fought ? '' : d ? ' (지키는 부대가 미처 막지 못했다)' : ' (막는 부대가 없었다)'} 군량 -${fmt(food)} · 농업 -${da} · 상업 -${dc} · 치안 -${dp}`);
  return '';
}
// ===== 토벌 (2026-12-14 기획자, RULES.raid.suppress) =====
// S.raidBy[성 id][재야 장수 id] = 약탈한 턴. 토벌 대상 = 그 성에 머무는, window턴 안에 그 성을 턴, 병력 있는 재야
const suppressOn = () => !RULES.raid.off && seasonNow() >= RULES.raid.fromSeason; // 2026-12-18 기획자: 토벌 삭제
function raidRecord(g, c) {
  const W = RULES.raid.suppress.window, by = (S.raidBy = S.raidBy || {});
  for (const cid of Object.keys(by)) { for (const [id, t] of Object.entries(by[cid])) if (S.turn - t > W) delete by[cid][id]; if (!Object.keys(by[cid]).length) delete by[cid]; } // 지난 기록은 지운다
  (by[c.id] = by[c.id] || {})[g.id] = S.turn;
}
const suppressTargets = cityId => { const by = (S.raidBy || {})[cityId] || {}, W = RULES.raid.suppress.window; return allGenerals().filter(x => isRonin(x) && x.city === cityId && x.troops > 0 && by[x.id] != null && S.turn - by[x.id] <= W); };
// 토벌당한 재야: ban.until까지 모병·약탈 모두 모든 성에서 불가 (2026-12-14 기획자). cityId가 null이면 성과 상관없이 남은 턴 (아니면 0)
function suppressBanLeft(g, cityId) {
  const b = g.suppressBan;
  if (!b || b.until <= S.turn) return 0;
  const c = cityById(b.city);
  return cityId == null ? b.until - S.turn : c && (cityId === c.id || neighborsOf(MAP, c).some(n => n.id === cityId)) ? b.until - S.turn : 0;
}
function runSuppress(g, c, mark, tid) { // tid: 고른 재야 (2026-12-14 기획자: 무작위 → 고르기). 없으면 무작위 (예전 예약)
  const R = RULES.raid.suppress, cs = S.cities[c.id];
  if (!suppressOn()) return '토벌은 쓸 수 없음';
  if (c.faction !== g.faction) return '우리 성에서만 토벌할 수 있음';
  if (g.troops <= 0) return '병력이 없음';
  const cdLeft = g.attackTurn ? g.attackTurn + RULES.attackCooldown - S.turn : 0;
  if (cdLeft > 0) return `출진한 뒤라 ${cdLeft}턴 뒤에 다시 출진할 수 있음`;
  const list = suppressTargets(c.id).filter(x => !tid || x.id === tid);
  if (!list.length) return '토벌할 재야 부대가 없음 (떠났거나 이미 토벌됨)'; // 비용을 내기 전: 출진 취소
  const food = Math.round(marchFood(g.troops, g.faction, g) * R.cost);
  if (cs.food < food) return `${c.name} 군량 부족 (필요 ${fmt(food)}, 있음 ${fmt(cs.food)})`;
  const why = pay(g, 'attack', Math.round(attackGoldOf(g.troops) * R.cost));
  if (why) return why;
  cs.food -= food;
  g.attackTurn = S.turn;
  const r = list[Math.floor(Math.random() * list.length)];
  const lines = [`⚔ ${c.name} 토벌 (${fmtClock(mark)}): ${g.name}(${g.unitType} ${fmt(g.troops)}) 부대가 약탈한 재야 ${r.name}(${r.unitType} ${fmt(r.troops)})의 무리를 쳤다!`];
  const a0 = g.troops, r0 = r.troops, att = unitOf(g), d = unitOf(r);
  siegeRolled = new Set(); treasureRolled = new Set();
  roninFight(g, att, d, cs, R.rounds, lines);
  const gone = r.troops <= 0, lost = a0 - g.troops, dealt = r0 - r.troops;
  if (gone) loseTreasures(r, g); else if (g.troops <= 0) loseTreasures(g, r);
  healAfter(g, lost, lines); healAfter(r, dealt, lines);
  const gs = UNIT_TYPES[g.unitType] ? UNIT_TYPES[g.unitType].stat : 'lea', rs = UNIT_TYPES[r.unitType] ? UNIT_TYPES[r.unitType].stat : 'lea';
  gainStatExp(g, gs, RULES.statExp.battle); gainStatExp(r, rs, RULES.statExp.battle);
  if (gone) gainStatExp(g, gs, RULES.statExp.win); else if (r.troops > 0 && g.troops <= 0) gainStatExp(r, rs, RULES.statExp.win);
  const ev = u => (u.duelWins || 0) * RULES.merit.duel + (u.schemes || 0) * RULES.merit.scheme + (u.charges || 0) * RULES.merit.charge;
  lines.push(`${g.name} 명성 +${addMerit(g, RULES.merit.lose + Math.floor(dealt / RULES.meritPerKill) + ev(att))}`);
  const rm = Math.floor(lost / RULES.meritPerKill) + ev(d), rGot = rm > 0 ? addMerit(r, rm) : 0; if (rGot > 0) lines.push(`${r.name} 명성 +${rGot}`);
  if (gone) { const ml = Math.min(r.merit || 0, R.meritLoss || 0); r.merit = (r.merit || 0) - ml; if (ml) lines.push(`${r.name} 명성 -${ml} (토벌당함)`); r.suppressBan = { city: c.id, until: S.turn + R.ban }; if (S.raidBy && S.raidBy[c.id]) delete S.raidBy[c.id][r.id]; lines.push(`🏳 ${r.name}의 무리가 토벌되었다! ${R.ban}턴 동안 모병·약탈을 할 수 없다.`); }
  else lines.push(`${r.name}의 무리는 살아남았다. (병력 ${fmt(r.troops)})`);
  addLog(g, lines.join('\n'));
  addLog(r, lines.join('\n'));
  for (const x of membersOf(g.faction)) if (x !== g) addLog(x, gone ? `⚔ ${josa(g.name, '이가')} ${josa(c.name, '을를')} 약탈한 재야 ${r.name}의 무리를 토벌했다!` : `⚔ ${josa(g.name, '이가')} ${josa(c.name, '을를')} 약탈한 재야 ${r.name}의 무리를 쳤지만 토벌하지 못했다. (재야 병력 ${fmt(r.troops)})`);
  return '';
}
// 거병 (2026-11-25 기획자, 시즌 9부터, RULES.rise): 재야가 머무는 공백지·도적군 성에서 새 세력을 세우고 대도독이 된다
// free: 빈 땅 시작 시즌의 자유 거병 (2026-12-15 기획자): 명성·병력·군량 조건 없이 공백지에서 금 RULES.empty.freeGold, 턴을 쓰지 않고 바로 (api.js riseNow)
function runRise(g, o, mark, free = false) {
  const R = RULES.rise, E = RULES.empty;
  if (!isRonin(g)) return '재야만 쓰는 명령';
  if (seasonNow() < R.fromSeason) return `거병은 시즌 ${R.fromSeason}부터`;
  if ((S.riseCount || 0) >= R.max) return `이번 시즌 거병이 모두 끝남 (${R.max}/${R.max})`;
  if (emptyMode() && g.rose) return '거병은 장수마다 한 번만 할 수 있음'; // 2026-12-17 기획자 (빈 땅 시작 시즌)
  const c = cityById(g.city), cs = S.cities[c.id];
  if (c.faction && c.faction !== BANDIT.id) return `${c.name}${josa(c.name, '은는').slice(-1)} 이미 ${factionById(c.faction).name} 세력의 성이라 거병할 수 없음`; // 2026-12-18 기획자: 이유가 보이게 (먼저 거병한 사람이 차지한 경우 등)
  if (free && c.faction) return '자유 거병은 공백지에서만 할 수 있음';
  if (!free && (g.merit || 0) < R.minMerit) return `명성이 ${fmt(R.minMerit)} 이상이어야 함 (지금 ${fmt(g.merit || 0)})`;
  if (!free && g.troops < R.minTroops) return `병력이 ${fmt(R.minTroops)}명 이상이어야 함 (지금 ${fmt(g.troops)})`;
  if (g.leftFaction && g.leftFaction.until > S.turn) return `세력을 떠난 지 얼마 안 돼서 ${g.leftFaction.until - S.turn}턴 뒤부터 거병할 수 있음`;
  const name = String(o.name || '').trim(), bad = riseNameWhy(name);
  if (bad) return bad;
  const color0 = String(o.color || '').toLowerCase(), badColor = riseColorWhy(color0); // 빈 땅 시작 시즌: 색을 직접 고른다. 예약 거병은 실행 턴에 겹치면 실패 (2026-12-15)
  if (badColor) return badColor;
  const food = free ? 0 : riseFoodOf(g.troops); // 군량: 병력 × foodRate, 재야 개인 군량에서 (2026-11-27 기획자)
  if ((g.food || 0) < food) return `군량 부족 (필요 ${fmt(food)}, 있음 ${fmt(g.food || 0)})`;
  const cost = free ? E.freeGold : R.gold;
  const why = pay(g, 'rise', cost); // 시도할 때 낸다 (지면 잃는다)
  if (why) return why;
  g.food = (g.food || 0) - food; // 이기든 지든 사라진다
  const lines = [`🚩 ${c.name} 거병 (${fmtClock(mark)}): ${josa(g.name, '이가')} 「${name}」의 깃발을 올렸다!`];
  let fought = false;
  if (c.faction === BANDIT.id) { // 도적군과 성벽 없이 싸운다. 다 쓰러뜨려야 성을 얻는다
    fought = true;
    const att = unitOf(g), a0 = g.troops;
    for (const d of defendersOf(c)) {
      if (g.troops <= 0) break;
      if (d.guard) d.name = '도적군';
      roninFight(g, att, d, cs, R.rounds, lines); // 2026-11-30: 한쪽이 전멸할 때까지
      if (d.troops > 0) break;
    }
    const wiped = g.troops <= 0; // 승패는 치료 전에 정한다
    healAfter(g, a0 - g.troops, lines); // 개인 특성 너 치료된 거야 (2026-11-30 기획자: 거병 교전에도)
    if (wiped || cs.guard > 0) {
      lines.push(!wiped ? `${R.rounds}합 안에 도적군을 다 쓰러뜨리지 못해 물러났다. 거병 실패… (금 ${fmt(cost)} · 군량 ${fmt(food)}은 잃었다)` : `거병 실패… (금 ${fmt(cost)} · 군량 ${fmt(food)}은 잃었다)`);
      gainStatExp(g, UNIT_TYPES[g.unitType] ? UNIT_TYPES[g.unitType].stat : 'lea', RULES.statExp.battle);
      addLog(g, lines.join('\n'));
      return '';
    }
    lines.push('도적군을 몰아냈다!');
  }
  // 새 세력
  const used = new Set(MAP.factions.map(f => f.color));
  const color = emptyMode() ? color0 : R.colors.find(x => !used.has(x)) || R.colors[(S.riseCount || 0) % R.colors.length];
  const protect = free ? E.freeProtect : R.protect;
  const fid = 'r' + Date.now().toString(36) + Math.floor(Math.random() * 1000);
  (S.extraFactions = S.extraFactions || []).push({ id: fid, name, color, by: g.id, at: S.turn, protectUntil: S.turn + protect + 1, lockUntil: emptyMode() ? S.turn : S.turn + R.lockTurns + 1 }); // 빈 땅 시작: 잠금 없음 (군주는 늘 하야 불가, 양도는 된다)
  S.riseCount = (S.riseCount || 0) + 1;
  applyExtraFactions();
  // 장수부터 새 세력에 넣고 (setOwner의 통일 판정 등이 장수를 보므로) 성을 차지한다
  g.faction = fid; g.joinedAt = Date.now(); questClear(g); // 맡은 의뢰는 사라진다 (2026-12-17)
  g.joins = (g.joins || 0) + 1;
  if (g.joins === 1) g.firstJoin = Date.now();
  delete g.fallen; delete g.food; delete g.leftFaction;
  clearOrders(g); // 남은 재야 예약은 지운다 (임관과 같게, 2026-11-27 기획자)
  g.city = c.id;
  cs.guard = 0; delete cs.guardType;
  setOwner(c, fid);
  { const st = newCityState(c.grade); for (const k of ['agri', 'comm', 'wall', 'peace']) cs[k] = Math.max(cs[k] || 0, st[k]); } // 2026-12-14 기획자: 거병한 성 농업·상업·방어·치안을 시즌 시작 값까지 올림 (더 높으면 그대로). 군량은 그대로
  (S.commanders = S.commanders || {})[fid] = g.id;
  (S.cmdEver = S.cmdEver || {})[fid] = true;
  if (emptyMode()) g.rose = true; // 장수마다 거병 1회 (2026-12-17 기획자)
  g.seenAt = now();
  const m = addMerit(g, fought ? R.merit : R.meritEmpty); // 2026-11-26: 도적군을 이기고 50 · 공백지 20
  riseRec(fid).merit = m; // 스스로 해체하면 돌려놓는다 (soloDisband)
  if (fought && UNIT_TYPES[g.unitType]) gainStatExp(g, UNIT_TYPES[g.unitType].stat, RULES.statExp.battle); // 전투 경험치는 싸웠을 때만 (2026-11-26, 그 전엔 공백지도 통솔 +20)
  gainStatExp(g, 'lea', RULES.statExp.capture);
  addRecord(g, 'rises');
  lines.push(`${josa(c.name, '을를')} 근거지로 「${name}」 세력을 세우고 ${cmdTitle()}${josa(cmdTitle(), '이가').slice(-1)} 되었다! 명성 +${m}`);
  lines.push(emptyMode() ? `${protect}턴 동안은 공격받지도, 다른 세력을 공격하지도 못한다 (계략 포함)` : `${R.protect}턴 동안은 공격받지도, 공격하지도 못한다 · ${R.lockTurns}턴 동안은 하야·대도독 반납·위임을 할 수 없다`);
  addLog(g, lines.join('\n'));
  logAll(`🚩 ${josa(g.name, '이가')} ${c.name}에서 거병했다! 새 세력 「${name}」${josa(name, '이가').slice(-1)} 일어났다. (이번 시즌 거병 ${S.riseCount}/${R.max})`);
  return '';
}
// 도착하면 임관 (2026-12-15 기획자): 재야 이동 예약에 붙여 두면, 도착한 그 턴에 턴을 더 쓰지 않고 임관한다.
// 예약할 때의 세력(o.join)이 그대로 그 성 주인일 때만. 주인이 바뀌었거나 하야 대기·임관 상한에 걸리면 이동만 하고 재야로 남는다
function arriveEnlist(g, o, to) {
  const f = factionById(o.join);
  if (to.faction !== o.join) { addLog(g, `${to.name}의 주인이 바뀌어 ${f ? f.name + ' 세력에 ' : ''}임관하지 않았다.`); return; }
  const why = joinFaction(g, o.join, to.id);
  if (why) { addLog(g, `도착 후 임관 실패: ${why}`); return; }
  clearOrders(g); // 세력 명령으로 새로 예약하게 (즉시 임관과 같게)
  addRecord(g, 'n_enlist');
  if (typeof factionNotice === 'function') factionNotice(g.faction, `${josa(g.name, '이가')} ${factionById(g.faction).name} 세력에 임관했다.`);
}
// 도착하면 거병 (2026-12-16 기획자): 재야 이동 예약에 세력 이름(o.rise)·색(o.color)을 붙여 두면, 도착한 그 턴에 턴을 더 쓰지 않고 자유 거병.
// 자유 거병 기간(빈 땅 시작 시즌 처음 RULES.empty.freeTurns턴)에만. 도착했을 때 기간이 끝났거나, 빈 땅이 아니거나, 이름·색이 겹치거나 금이 모자라면 이동만 한다 (금도 안 낸다)
function arriveRise(g, o, to) {
  if (!freeRise()) { addLog(g, `자유 거병 기간이 끝나 ${to.name}에서 거병하지 않았다.`); return; }
  if (to.faction) { addLog(g, `${to.name}이(가) 빈 땅이 아니게 되어 거병하지 않았다.`); return; }
  const why = runRise(g, { name: o.rise, color: o.color }, now(), true);
  if (why) addLog(g, `도착 후 거병 실패: ${why}`);
}
// 임관: 지금 머무는 성의 세력에 들어간다 (하야 대기·임관 상한은 그대로)
function runEnlist(g) {
  if (!isRonin(g)) return '재야만 쓰는 명령';
  const c = cityById(g.city);
  if (!c.faction) return `${josa(c.name, '은는')} 주인 없는 땅이라 임관할 세력이 없음`;
  const why = joinFaction(g, c.faction, c.id);
  if (why) return why;
  clearOrders(g); // 세력 명령으로 새로 예약하게
  return '';
}

// ----- 하야 (예약 없이 바로) -----
// 세력을 떠나 재야가 된다. 병사는 세력의 것이라 흩어지고, 명성·금·능력치는 그대로 (멸망했을 때와 같다).
// 남은 예약은 모두 지워지고, 다음에 들어오면 세력 선택부터 다시 한다. 떠난 세력에는 RULES.rejoinWait턴 동안 못 들어간다
function runResign(g, kicked = false) { // kicked: 관리자 추방 (명성은 깎지 않는다)
  if (!g.faction) return '세력에 소속되어 있지 않아요.';
  const f = factionById(g.faction), city = cityById(g.city);
  const left = g.troops > 0 ? ` 거느리던 ${g.unitType} ${fmt(g.troops)}명은 해산했다.` : '';
  const cut = kicked ? 0 : Math.floor((g.merit || 0) * RULES.resignMeritCut); // 시즌 7부터 하야 명성 -15% (멸망으로 재야가 될 때는 이 함수를 거치지 않는다)
  if (cut > 0) g.merit -= cut;
  Object.assign(g, { faction: null, city: roninOn() ? g.city : null, troops: 0, unitType: null }); // 시즌 8부터 재야로 그 성에 남는다 (2026-11-16)
  g.leftFaction = { id: f.id, until: S.turn + RULES.rejoinWait, ...(!kicked && seasonNow() >= RULES.rejoinAllFrom ? { all: true } : {}) }; // 떠난 세력에는 한동안 다시 못 들어간다. 시즌 8부터 스스로 하야하면 모든 세력에 (해고·추방은 떠난 세력만)
  clearOrders(g);
  const food0 = roninArmyOn() && g.city ? RULES.roninArmy.startFood : 0; // 재야 기본 군량 (2026-11-25 기획자)
  if (food0) g.food = Math.min(RULES.roninArmy.foodMax, food0);
  riseVacate(f.id); // 거병한 세력이 비면 흩어진다 (2026-11-25)
  addLog(g, `${g.name}, ${city.name}에서 ${f.name} 세력을 떠나 재야로 돌아갔다.${left}${cut > 0 ? ` 명성 -${fmt(cut)} (${fmt(g.merit)})` : ''}`); // 개인 군량은 기록에 안 씀 (2026-11-25 기획자)
  return '';
}

// ----- 증축 (2026-11-08) -----
// 내정(기술 빼고 켜진 것: 농업·상업·방어·치안)이 모두 최대치의 RULES.expand.ready(90%) 이상인 우리 세력 소성·중성을 한 단계 올린다.
// 금은 명령한 장수 혼자 전액. 명성은 한 턴 최대(meritTurnMax)를 넘어도 그대로 더한다. 성을 빼앗겨도 등급은 그대로 (시즌이 끝나면 지도와 함께 사라짐)
// 등급은 지도에 있으므로 세계의 지도(S.map)를 고치고 S.mapAt을 바꿔 화면이 새 지도를 받아 가게 한다
const expandKeys = () => Object.keys(DOMESTIC).filter(cmdOn);
const expandShort = (c, cs) => expandKeys().filter(k => cs[k] < Math.ceil(devMax(c.grade, k) * RULES.expand.ready)); // 아직 90%가 안 된 내정
// 수도 (2026-11-16 기획자, 시즌 8부터): 세력당 하나. 대도시를 증축해서 세우고, 함락되면 대도시로 격하
const capitalOn = () => seasonNow() >= RULES.capital.fromSeason;
const capitalOf = fid => (fid && capitalOn() ? MAP.cities.find(c => c.faction === fid && c.grade >= 4) : null) || null;
const expandTop = c => (capitalOn() && c && c.grade === 3 ? 4 : 3); // 이 성이 오를 수 있는 가장 높은 크기. 2026-11-17: 수도가 있어도 대도시 → 수도 가능 (천도)
const expandReady = c => !!c && c.grade < expandTop(c) && !expandShort(c, S.cities[c.id]).length;
// 수도가 출발이나 도착인 수송·보급은 RULES.capital.transportRange칸 (2026-11-16, 시즌 8부터)
const transportRangeOf = (a, b, g) => Math.max(capitalOn() && (a.grade >= 4 || b.grade >= 4) ? RULES.capital.transportRange : RULES.moveRange, gTrait(g).transportRange || 0); // 보급관 4칸 (2026-11-19)
const transportLinked = (a, b, fid, g) => linkedOwnCities(a.id, fid, transportRangeOf(a, b, g)).includes(b);
const transportReachOf = g => Math.max(capitalOn() ? RULES.capital.transportRange : RULES.moveRange, gTrait(g).transportRange || 0); // 화면: 후보 성을 찾는 가장 먼 칸 수
function runExpand(g) {
  const c = cityById(g.city), cs = S.cities[g.city];
  if (!g.faction || c.faction !== g.faction) return `${josa(c.name, '은는')} 우리 세력 성이 아님`;
  if (c.grade >= 4) return `${josa(c.name, '은는')} 이미 수도`;
  if (c.grade >= 3 && !capitalOn()) return `${josa(c.name, '은는')} 이미 대도시`;
  const short = expandShort(c, cs);
  if (short.length) return `${c.name}의 ${josa(short.map(k => DOMESTIC[k].label).join('·'), '이가')} 아직 최대치의 ${Math.round(RULES.expand.ready * 100)}%가 안 됨`;
  const from = c.grade, cost = RULES.expand.cost[from], merit = RULES.expand.merit[from];
  if (g.gold < cost) return `내 금 부족 (필요 ${fmt(cost)}, 있음 ${fmt(g.gold)})`;
  const oldCap = from === 3 ? capitalOf(g.faction) : null; // 천도: 지금 수도 (돈을 확인한 뒤에 정한다)
  g.gold -= cost; addRecord(g, 'goldSpent', cost); // 쓴 금 (2026-11-08)
  setMapGrade(c, from + 1); // 예전 시즌처럼 세계에 지도가 없으면 지금 지도를 넣어 둔다
  // 수도 보상 (2026-11-17 기획자): 세력마다 처음 세우는 수도만 명성·경험치를 다 주고, 그 뒤(천도·함락 뒤 다시 세우기)는 절반. S.capitalBuilt[세력]에 기억
  const rw = from === 3 && (S.capitalBuilt || {})[g.faction] ? RULES.capital.moveReward : 1;
  if (from === 3) (S.capitalBuilt = S.capitalBuilt || {})[g.faction] = true;
  const gotMerit = Math.round(merit * rw);
  g.merit += gotMerit; // 한 턴 최대 명성(100)의 예외
  const exp = Math.round(RULES.expand.exp[from] * rw);
  for (const st of STATS) gainStatExp(g, st.key, exp); // 통솔·무력·지력 경험치 각각 (세력·개인 경험치 보너스가 붙는다)
  addRecord(g, 'expand');
  const name = ['', '소성', '중성', '대도시', '수도'];
  if (oldCap && oldCap.id !== c.id) { // 천도 (2026-11-17 기획자): 옛 수도는 대도시로. 대도시 최대치를 넘는 값은 수도 함락 때처럼 깎는다 (치안 벌칙은 없음)
    const os = S.cities[oldCap.id];
    setMapGrade(oldCap, 3);
    for (const k of ['agri', 'comm', 'wall', 'peace']) os[k] = Math.min(os[k], devMax(3, k));
    os.food = Math.min(os.food, foodMax(3));
    if (os.guard) os.guard = Math.min(os.guard, RULES.guardMax[3]);
    addLog(g, `👑 천도! 수도를 ${oldCap.name}에서 ${josa(c.name, '으로')} 옮겼다. ${josa(oldCap.name, '은는')} 대도시가 되었다`);
    logAll(`👑 ${factionById(g.faction).name} 세력이 수도를 ${oldCap.name}에서 ${josa(c.name, '으로')} 옮겼다! (천도)`);
  }
  addLog(g, `🏗 ${c.name} 증축! ${name[from]} → ${name[from + 1]} · 내 금 -${fmt(cost)} · 명성 +${fmt(gotMerit)} · 모든 능력 경험치 +${exp}`);
  logAll(`🏗 ${g.name}${josa(g.name, '이가').slice(-1)} ${josa(c.name, '을를')} ${josa(name[from + 1], '으로')} 증축했다!`);
  return '';
}

// 명령 목록: 이름(label)과 실행(run)
const cityName = id => (cityById(id) || { name: '?' }).name;
const COMMANDS = {
  agri: { label: () => '농업', run: g => runDomestic(g, 'agri') },
  comm: { label: () => '상업', run: g => runDomestic(g, 'comm') },
  tech: { label: () => '기술', run: g => runDomestic(g, 'tech') },
  wall: { label: () => '축성', run: g => runDomestic(g, 'wall') },
  peace: { label: () => '치안', run: g => runDomestic(g, 'peace') },
  draft: { label: (o, g) => (o.who === 'guard' ? '징병 (수비)' : o.upgrade ? `승급 (${o.unit})` : `${g && isRonin(g) ? '모병' : '징병'} (${o.unit})`), run: runDraft }, // 재야는 모병 (2026-12-14)
  attack: { label: o => o.sup ? `토벌 → ${cityName(o.to)}${o.tname ? ` (${o.tname})` : ''}` : `출진 → ${cityName(o.to)}${o.far2 ? ' (먼 길 출발)' : ''}`, run: (g, o, mark) => { const r = runAttack(g, o, mark); if (!onMarch(g) && g.queue[0] && g.queue[0].cmd === 'farArrive') g.queue[0] = null; return r; } }, // 먼 길 출발을 못 했으면 행군 칸을 비운다 (2026-11-28)
  farArrive: { label: o => `먼 길 행군 → ${cityName(o.to)} 도착`, run: runFarArrive }, // 먼 길 2턴 출진의 둘째 칸 (시즌 9, 2026-11-28). 장수가 직접 넣거나 바꿀 수 없다
  move: { label: o => `이동 → ${cityName(o.to)}${o.join ? ' (도착 후 임관)' : o.rise ? ' (도착 후 거병)' : ''}`, run: runMove },
  destroy: { label: o => `파괴 → ${cityName(o.to)}`, run: (g, o) => runPlot(g, 'destroy', o) },
  rumor: { label: o => `유언 → ${cityName(o.to)}`, run: (g, o) => runPlot(g, 'rumor', o) },
  sorcery: { label: o => `요술 → ${cityName(o.to)}`, run: runSorcery }, // 보물 태평요술서 (2026-12-07)
  explore: { label: () => '탐색', run: g => runExplore(g) }, // 2026-12-14: 명령 정보(order)가 viaPeace 자리에 들어가 "[object Object]에 힘쓰던 중"으로 나오고 금·명성이 빠지던 버그
  spy: { label: o => `첩보 → ${cityName(o.to)}`, run: runSpy },
  train: { label: o => `수련 (${(STATS.find(s => s.key === o.stat) || { name: '?' }).name})`, run: runTrain },
  siege: { label: o => `병기 제작 (${o.type})`, run: runSiege },
  buyFood: { label: o => `군량 구매 (금 ${fmt(buyFoodGold(o))})`, run: runBuyFood },
  levy: { label: () => '갈취', run: runLevy },
  gift: { label: o => `증여 → ${(S.generals[o.target] || { name: '?' }).name} (${o.type === 'treasure' ? o.item : `금 ${fmt(Math.floor(+o.amount) || 0)}`})`, run: runGift }, // 2026-11-28, 시즌 9부터
  transport: { label: o => `수송 ${o.dir === 'fetch' ? '←' : '→'} ${cityName(o.to)} (${fmt(transportAmount(o))})`, run: runTransport },
  quest: { label: () => '의뢰', run: runQuest }, // 재야 (2026-11-16)
  chore: { label: () => '소일', run: runChore }, // 재야 (2026-12-19, 시즌 10부터)
  questDo: { label: o => `의뢰(${(RULES.quest.kinds[o && o.type] || {}).name || '?'})`, run: runQuestDo }, // 의뢰판 예약 수행 (2026-12-18)
  enlist: { label: () => '임관', run: runEnlist }, // 재야: 머무는 성의 세력에 (2026-11-16)
  raid: { label: () => '약탈', run: runRaid }, // 재야 (2026-11-25, 시즌 9부터)
  rise: { label: o => `거병 (${o.name || '?'})`, run: runRise }, // 재야 (2026-11-25, 시즌 9부터)
  supply: { label: o => `보급 ${cityName(o.from)} → ${cityName(o.to)} (${fmt(transportAmount(o))})`, run: runSupply }, // 대도독 (2026-11-16, 시즌 8부터)
  expand: { label: () => '증축', run: runExpand }, // 2026-11-08
  relief: { label: o => `구휼 → ${cityName(o.to)} (군량 ${fmt(Math.floor(+o.amount) || 0)})`, run: runRelief }, // 군주 (2026-12-18, 시즌 10부터)
};
const orderLabel = (o, g) => (COMMANDS[o.cmd] ? COMMANDS[o.cmd].label(o, g) : '없어진 명령'); // g: 장수 (있으면 재야 모병처럼 이름이 바뀐다)
// 같은 세력 장수 정보 창의 짧은 예약 (2026-11-10 유저 의견, 시즌 7부터): 앞 5칸을 '치안, 징병(기병), 출진→영안, 대기' 처럼
const ALLY_QUEUE_SHOW = 5;
const shortOrder = o => (o ? orderLabel(o).replace(' (', '(').replace(' → ', '→').replace(' ← ', '←') : '대기');
