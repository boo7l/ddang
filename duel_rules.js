'use strict';
// 무술대회 카드 대결 규칙 (2026-11-14). 연습 화면(lab/martial.html), 연습 서버(lab/duel_server.js), 실제 서버(supabase/build.sh가 duel.js로 묶음)가 같이 쓴다.
// 숫자를 바꾸면 둘 다 바뀐다. 기획 내용은 martial.html 맨 위 설명 참고
const T = { atk: { name: '속공', ic: '⚡' }, tec: { name: '강타', ic: '💪' }, def: { name: '견제', ic: '🗡' }, kill: { name: '필살', ic: '💥' }, dodge: { name: '회피', ic: '💨' }, counter: { name: '역공', ic: '🔄' }, guard: { name: '방어', ic: '🛡' } }; // guard: 카드가 아닌 단추 (2026-12-17) // 2026-12-17 기획자: 역습 → 견제, 특수 카드 역공 추가 // 2026-11-14 기획자: 공격·기술·방어 → 속공·강타·역습. 필살·회피는 흰 특수 카드
const TYPES = ['atk', 'tec', 'def'];
const SPECIAL = ['kill', 'dodge', 'counter'];
const isSp = c => SPECIAL.includes(c.t);
const BEATS = { atk: 'tec', tec: 'def', def: 'atk' }; // 속공 > 강타 > 견제 > 속공
const SIZE_NAME = ['소', '중', '대'], DMG = [10, 15, 20]; // 2026-11-14 기획자 시험: 10·15·20 · 필살 25 (그 전 10·16·22 · 필살 30)
// 카드 한 장 뽑을 때 확률 (%) (2026-11-14 기획자): 유형마다 소 12 · 중 9 · 대 7 (유형 합 28 × 3 = 84) + 필살 6 · 회피 10 (특수 16). 손에 쥐는 장수 제한 없음
const SIZE_P = [12, 10, 7], KILL_P = 5, DODGE_P = 4, COUNTER_P = 4; // 2026-12-17 기획자: 필살 5 · 회피 4 · 역공 4
const COUNTER_RATE = 0.5;
// 방어 (2026-12-17 기획자): 손패와 상관없이 카드 대신 내는 단추. 일반 카드·필살 피해 50%만 받음, 회피·역공·방어엔 아무 일 없음. 쓴 다음 합은 못 씀 (1합에 쓰면 3합부터 다시)
const GUARD_RATE = 0.5;
const GUARD_ON = true; // 2026-12-18 기획자: 다시 켬 (경기마다 GUARD_N번). 2026-12-17: 일단 껐었다 (true로 바꾸면 단추·규칙 설명·컴퓨터 사용이 다시 켜짐)
const GUARD_N = 3; // 방어 횟수: 경기마다 3번 (재정비처럼, 쿨타임은 그대로) (2026-12-18 기획자)
const guardLeftOf = f => f.guardLeft ?? GUARD_N; // 예전 경기(값 없음)는 가득으로
const canGuard = f => GUARD_ON && !(f.guardCd > 0) && guardLeftOf(f) > 0; // 역공: 일반 카드에 내가 받을 피해의 50%를 상대에게 (나는 피해 없음) // 2026-11-14 기획자: 12·10·7 / 필살 6 · 회피 7 (그 전 12·9·7 / 6·10)
const KILL_DMG = 25, HP = 100, MAX_ROUND = 15, TIME = 10;
const SHUFFLE_N = 2; // 재정비: 경기마다 2번, 같은 합에 두 번은 안 됨 (2026-11-14 기획자)
const handMax = w => w < 80 ? 4 : w < 95 ? 5 : w < 110 ? 6 : 7; // 2026-11-15 기획자: ~79 4 · 80~94 5 · 95~109 6 · 110~ 7 (그 전 같은 날 85·100 기준, 그 전 90 미만 4). 2026-11-14 기획자: 최소 4장 (그 전엔 80 미만 3장). 특수 카드도 이 칸을 차지한다
// 피해 배율 (2026-11-14 기획자): 무력 '차이' 기준. 1점당 0.8%씩 높은 쪽은 오르고 낮은 쪽은 내린다 (10점 차이 = +8% · -8%).
// 같은 무력끼리는 몇이든 1배라 경기 길이가 고르다. 그 전: 무력 100 기준 1점당 1.5% (120끼리는 빨리, 80끼리는 오래 끝났음)
const MULT_PER = 0.01; // 2026-11-14 기획자: 0.8% → 1% (10점 차이 = 1.10배 · 0.90배)
const mult = (w, ow) => Math.max(0.3, 1 + (w - ow) * MULT_PER);
const rnd = n => Math.floor(Math.random() * n);
// 카드 한 장 뽑기. block: 지금 손에 더 쥘 수 없는 특수 카드 종류 (그 종류는 뽑기 후보에서 아예 빠진다, 2026-11-14)
function drawCard(block = []) {
  const pool = [];
  for (const t of TYPES) SIZE_P.forEach((p, s) => pool.push([{ t, s }, p]));
  if (!block.includes('kill')) pool.push([{ t: 'kill' }, KILL_P]);
  if (!block.includes('dodge')) pool.push([{ t: 'dodge' }, DODGE_P]);
  if (!block.includes('counter')) pool.push([{ t: 'counter' }, COUNTER_P]);
  let r = Math.random() * pool.reduce((a, x) => a + x[1], 0);
  for (const [c, p] of pool) { r -= p; if (r < 0) return { ...c }; }
  return { ...pool[0][0] };
}
function newFighter(war) { const f = { war, hp: HP, hand: [], used: {}, shuffleLeft: SHUFFLE_N, shuffledRound: 0, guardCd: 0, guardLeft: GUARD_N }; refill(f); return f; }
// 손패 정렬: 속공 소·중·대 → 강타 소·중·대 → 견제 소·중·대 → 필살 → 회피 → 역공 (2026-11-14 기획자)
const ORDER = [...TYPES, ...SPECIAL];
const sortHand = f => f.hand.sort((x, y) => ORDER.indexOf(x.t) - ORDER.indexOf(y.t) || (x.s || 0) - (y.s || 0));
// 손에 쥘 수 있는 특수 카드 (2026-11-14 기획자): 모두 합쳐 최대 3장, 같은 종류는 최대 2장 (필회회 OK, 회회회·필필필 안 됨).
// 막힌 종류는 뽑기 후보에서 빼고 뽑는다 (다시 뽑지 않음)
const SP_MAX = 3, SP_SAME_MAX = 1; // 2026-12-17 기획자: 특수 카드는 종류마다 1장까지 (그 전 2장)
function blocked(f) {
  const sp = f.hand.filter(isSp);
  if (sp.length >= SP_MAX) return [...SPECIAL];
  return SPECIAL.filter(t => sp.filter(x => x.t === t).length >= SP_SAME_MAX);
}
function refill(f) { while (f.hand.length < handMax(f.war)) f.hand.push(drawCard(blocked(f))); sortHand(f); }
// 재정비: 손패를 모두 새로 받는다 (특수 카드도 같은 확률로). 경기마다 SHUFFLE_N번, 같은 합에 한 번만
const canShuffle = (f, round) => f.shuffleLeft > 0 && f.shuffledRound !== round;
function doShuffle(f, round) { f.shuffleLeft--; f.shuffledRound = round; f.used.shuffle = f.shuffleLeft <= 0; f.hand = []; refill(f); }
const cardText = c => isSp(c) ? `${T[c.t].ic}${T[c.t].name}` : `${T[c.t].ic}${T[c.t].name}(${SIZE_NAME[c.s]})`;
const actText = a => SPECIAL.includes(a.k) || a.k === 'guard' ? `${T[a.k].ic}${T[a.k].name}` : `${T[a.c.t].ic}${T[a.c.t].name}(${SIZE_NAME[a.c.s]})`; // 기록창용: 💪강타(대) (2026-11-14 기획자 형식)
// 손패 i번째 카드를 내는 수: 일반 카드 { k: 'card', i, c } · 필살 { k: 'kill', i } · 회피 { k: 'dodge', i }
const actOf = (f, i) => { const c = f.hand[i]; return isSp(c) ? { k: c.t, i } : { k: 'card', i, c }; };

// 한 합 판정. a, b = { k: 'card', c } | { k: 'kill' } | { k: 'dodge' }
// 돌려줌: { win: 0 | 1 | null, dmg, how } (how: card, kill, dodged, tie, idle)
function judge(a, b, fa, fb) {
  const isAtk = x => x.k === 'kill' || x.k === 'card'; // 회피는 모든 카드와 필살을 피한다 (2026-11-14 기획자). 둘 다 회피면 헛수
  if (a.k === 'dodge' || b.k === 'dodge') {
    const other = a.k === 'dodge' ? b : a;
    return { win: null, dmg: 0, how: isAtk(other) && !(a.k === 'dodge' && b.k === 'dodge') ? 'dodged' : 'idle', dodger: a.k === 'dodge' ? (b.k === 'dodge' ? null : 0) : 1 };
  }
  if (a.k === 'kill' && b.k === 'kill') return { win: null, dmg: 0, how: 'tie' };
  // 역공 (2026-12-17 기획자): 필살에는 진다(아래 필살 줄), 회피에는 아무 일 없음(위 회피 줄), 역공끼리는 헛수
  // 방어: 일반 카드·필살 피해 50%, 역공·방어와는 헛수 (회피와는 위 회피 줄에서 헛수)
  if (a.k === 'guard' || b.k === 'guard') {
    const g = a.k === 'guard' ? 0 : 1, x = g === 0 ? b : a, fx = g === 0 ? fb : fa, fg = g === 0 ? fa : fb;
    if (x.k !== 'card' && x.k !== 'kill') return { win: null, dmg: 0, how: 'idle', dodger: null, guard: g };
    const base = x.k === 'kill' ? KILL_DMG : DMG[x.c.s];
    return { win: 1 - g, dmg: Math.round(base * mult(fx.war, fg.war) * GUARD_RATE), how: 'guarded', kill: x.k === 'kill', guard: g };
  }
  if (a.k === 'counter' && b.k === 'counter') return { win: null, dmg: 0, how: 'idle', dodger: null };
  if (a.k === 'kill') return { win: 0, dmg: Math.round(KILL_DMG * mult(fa.war, fb.war)), how: 'kill' };
  if (b.k === 'kill') return { win: 1, dmg: Math.round(KILL_DMG * mult(fb.war, fa.war)), how: 'kill' };
  // 역공 vs 일반 카드: 역공한 쪽은 피해 없음, 상대가 내게 줄 피해의 50%를 돌려준다
  if (a.k === 'counter' || b.k === 'counter') {
    const w = a.k === 'counter' ? 0 : 1, c = (w === 0 ? b : a).c, o = w === 0 ? fb : fa, me = w === 0 ? fa : fb;
    return { win: w, dmg: Math.round(DMG[c.s] * mult(o.war, me.war) * COUNTER_RATE), how: 'counter' };
  }
  const ca = a.c, cb = b.c;
  let win = null;
  if (ca.t === cb.t) win = ca.s > cb.s ? 0 : cb.s > ca.s ? 1 : null;
  else win = BEATS[ca.t] === cb.t ? 0 : 1;
  if (win === null) return { win: null, dmg: 0, how: 'tie' };
  const c = win === 0 ? ca : cb, f = win === 0 ? fa : fb, o = win === 0 ? fb : fa;
  return { win, dmg: Math.round(DMG[c.s] * mult(f.war, o.war)), how: 'card' };
}

// 컴퓨터: 단순한 수 (손에 필살·회피가 있으면 가끔 쓰고, 아니면 큰 카드를 조금 더 냄)
function aiShuffle(f, round) {
  if (!canShuffle(f, round)) return false;
  const n = f.hand.filter(c => !isSp(c)); if (!n.length) return false;
  const avg = n.reduce((a, c) => a + c.s, 0) / n.length; return avg < 0.6 && Math.random() < 0.5;
}
function aiAct(me, op) {
  const ik = me.hand.findIndex(c => c.t === 'kill'), id = me.hand.findIndex(c => c.t === 'dodge'), ic = me.hand.findIndex(c => c.t === 'counter');
  if (ik >= 0 && (Math.random() < 0.35 || op.hp <= KILL_DMG * mult(me.war, op.war))) return { k: 'kill', i: ik };
  if (id >= 0 && (Math.random() < 0.25 || me.hp <= 30)) return { k: 'dodge', i: id };
  if (ic >= 0 && Math.random() < 0.3) return { k: 'counter', i: ic };
  if (canGuard(me) && Math.random() < (me.hp > op.hp + 25 ? 0.25 : 0.08)) return { k: 'guard' }; // 방어: 가끔, 체력에서 앞서면 더 자주
  const n = me.hand.map((c, i) => [c, i]).filter(([c]) => !isSp(c));
  if (!n.length) return actOf(me, ik >= 0 ? ik : id >= 0 ? id : ic); // 특수 카드만 남았으면 그걸 낸다
  let tot = n.reduce((a, [c]) => a + 1 + c.s, 0), r = Math.random() * tot;
  for (const [c, i] of n) { r -= 1 + c.s; if (r < 0) return { k: 'card', i, c }; }
  return { k: 'card', i: n[0][1], c: n[0][0] };
}
// 시간이 다 됐을 때: 일반 카드 중 무작위 (없으면 아무 카드)
function randomAct(f) { const n = f.hand.map((c, i) => i).filter(i => !isSp(f.hand[i])); const i = n.length ? n[rnd(n.length)] : rnd(f.hand.length); return actOf(f, i); }
function useAct(f, a) { // 낸 카드는 손에서 빼고 다시 받는다 (특수 카드도 같음)
  if (a.k === 'guard') { f.guardCd = 1; f.guardLeft = guardLeftOf(f) - 1; } else if (f.guardCd > 0) f.guardCd--; // 방어 쿨타임: 쓴 다음 합만 못 씀 · 남은 횟수 -1 (2026-12-18)
  if (a.i != null && f.hand[a.i]) { f.hand.splice(a.i, 1); refill(f); }
}
// 컴퓨터끼리 한 경기: 0 / 1 / null(무승부)
function simMatch(w0, w1) {
  const f = [newFighter(w0), newFighter(w1)];
  for (let r = 1; r <= MAX_ROUND; r++) {
    f.forEach(x => { if (aiShuffle(x, r)) doShuffle(x, r); });
    const a = aiAct(f[0], f[1]), b = aiAct(f[1], f[0]);
    const j = judge(a, b, f[0], f[1]);
    useAct(f[0], a); useAct(f[1], b);
    if (j.win !== null) { f[1 - j.win].hp -= j.dmg; if (f[1 - j.win].hp <= 0) return j.win; }
  }
  return f[0].hp > f[1].hp ? 0 : f[1].hp > f[0].hp ? 1 : null;
}

// 규칙 설명 글 (2026-11-15 기획자: 웹에서도 읽을 수 있게). 경기장 [📖 규칙] · 무술대회 창 [📖 규칙] · 연구 화면 규칙 탭이 같이 쓴다.
// tour: 대회 규칙 (rules.js RULES.tourney). 없으면 카드 대결 규칙만
// 설전대회 (2026-11-15): tour.kind === 'debate'면 무력 → 지력, 체력 → 기세. 카드 이름은 화면이 T를 바꿔 둔다
// kind: 보고 있는 화면 종류 ('debate'면 설전). 안 주면 tour.kind (2026-11-15: 설전 화면인데 열린 대회가 무술대회면 무력으로 나오던 문제)
function rulesHtml(tour, kind) {
  const DB = (kind || (tour && tour.kind)) === 'debate';
  const ST = DB ? '지력' : '무력', HPN = DB ? '기세' : '체력';
  const won = n => Number(n).toLocaleString('ko-KR');
  // 2026-11-15 기획자: 섹션마다 노란 상자(.rsec), 제목 경기 → 규칙 · 손패 → 카드
  let h = `<section class="rsec"><h3>${DB ? '💬' : '⚔'} 규칙</h3><ul>
    <li>두 장수가 <b>동시에</b> 카드를 한 장씩 내요. 제한 시간 ${TIME}초, 넘기면 손패에서 무작위 한 장.</li>
    <li>상성: ${T.atk.ic}${T.atk.name} &gt; ${T.tec.ic}${T.tec.name} &gt; ${T.def.ic}${T.def.name} &gt; ${T.atk.ic}${T.atk.name}. 같은 종류면 큰 카드(대 &gt; 중 &gt; 소)가 이기고, 크기까지 같으면 비겨요.</li>
    <li>${DB ? '이긴 쪽이 상대 기세를 깎아요' : '이긴 쪽이 피해를 줘요'}: 소 ${DMG[0]} · 중 ${DMG[1]} · 대 ${DMG[2]} · ${T.kill.name} ${KILL_DMG}. ${ST} 차이 1점마다 ${Math.round(MULT_PER * 100)}%씩 높은 쪽은 세지고 낮은 쪽은 약해져요 (10점 차이면 ${(1 + MULT_PER * 10).toFixed(1)}배 · ${(1 - MULT_PER * 10).toFixed(1)}배).</li>
    <li>${HPN} ${HP}. ${MAX_ROUND}합이 지나면 ${HPN}${HPN === '기세' ? '가' : '이'} 많은 쪽이 이기고, 같으면 ${ST}이 낮은 쪽이 이겨요.</li>
  </ul></section><section class="rsec"><h3>🃏 카드</h3><ul>
    <li>낸 카드만큼 무작위로 다시 받아요. 최대 손패: ${ST} 80 미만 ${handMax(79)}장 · 80~94 ${handMax(90)}장 · 95~109 ${handMax(100)}장 · 110 이상 ${handMax(115)}장.</li>
    <li>${T.kill.ic} <b>${T.kill.name}</b> (흰 카드): 모든 카드를 이기고 ${DB ? `기세를 ${KILL_DMG} 깎아요` : `피해 ${KILL_DMG}`}. ${T.dodge.name}에만 막혀요.</li>
    <li>${T.counter.ic} <b>${T.counter.name}</b> (흰 카드): 상대의 일반 카드를 받아쳐서, 내가 받을 ${DB ? '기세 피해' : '피해'}의 ${Math.round(COUNTER_RATE * 100)}%를 상대에게 돌려주고 나는 피해를 입지 않아요. ${T.kill.name}에는 지고, ${T.dodge.name}에는 아무 일도 없어요.</li>
    <li>${T.dodge.ic} <b>${T.dodge.name}</b> (흰 카드): 상대의 모든 카드와 ${T.kill.name}을 피해요.</li>
    <li>특수 카드(흰 카드)는 종류마다 ${SP_SAME_MAX}장까지 손에 들 수 있어요.</li>
    ${GUARD_ON ? `<li>${T.guard.ic} <b>${T.guard.name}</b> (단추): 손패와 상관없이 카드 대신 내요. 상대의 일반 카드와 ${T.kill.name} 피해를 ${Math.round(GUARD_RATE * 100)}%만 받아요. ${T.dodge.name}·${T.counter.name}에는 아무 일도 없어요. 경기마다 ${GUARD_N}번, 쓴 다음 합에는 쓸 수 없어요 (1합에 쓰면 3합부터).</li>` : ''}
    <li>🔀 <b>재정비</b>: 손패를 모두 새로 받아요. 경기마다 ${SHUFFLE_N}번, 같은 합에는 한 번만. 재정비한 합에도 카드를 낼 수 있어요.</li>
    <li>상대 손패는 종류(색)만 보이고 크기는 안 보여요. 흰 카드는 ${T.kill.name}·${T.dodge.name}·${T.counter.name} 중 무엇인지 몰라요. 재정비는 상대도 알아요.</li>
  </ul></section>`;
  if (tour) {
    h += `<section class="rsec"><h3>${DB ? '🗣' : '🏟'} 대회</h3><ul>
    <li>${ST} ${tour.minWar} 이상 (장비·보물 포함)${tour.factionMax ? ` · 한 세력 ${tour.factionMax}명까지` : ''}${tour.majority ? ' · 신청할 때 이미 신청한 사람 중 우리 세력이 과반이면 신청할 수 없어요 (재야는 각자)' : ''}. 신청 마감 전에는 취소하고 참가비를 돌려받을 수 있어요.</li>
    <li>${tour.max}명이 차면 바로 마감해요. 신청이 끝났을 때 5~7명이면 부전승을 넣은 8강, 4명이면 4강, 3명이면 부전승을 넣은 4강, 2명이면 바로 결승, ${tour.minN - 1}명 이하면 취소하고 참가비를 돌려줘요.</li>
    <li>대진은 무작위이고, 같은 세력은 웬만하면 첫 경기에서 만나지 않아요. 경기는 한 번에 하나씩 ${tour.slotMin}분마다 열려요.</li>
    <li>경기가 시작될 때 경기장에 없으면 컴퓨터가 대신 참가하고 그 경기 ${ST} -15. 도중에 들어오면 다음 합부터 직접 참가해요.</li>
    <li>다른 사람의 경기도 대진표에서 눌러 관전할 수 있어요.</li>
    </ul></section>`;
  }
  return h;
}

if (typeof module !== 'undefined') module.exports = { T, TYPES, SPECIAL, isSp, BEATS, SIZE_NAME, SIZE_P, KILL_P, DODGE_P, COUNTER_P, COUNTER_RATE, GUARD_RATE, GUARD_ON, GUARD_N, guardLeftOf, canGuard, DMG, KILL_DMG, HP, MAX_ROUND, TIME, SHUFFLE_N, handMax, SP_MAX, SP_SAME_MAX, blocked, MULT_PER, mult, rnd, drawCard, newFighter, sortHand, refill, canShuffle, doShuffle, cardText, actText, actOf, judge, aiShuffle, aiAct, randomAct, useAct, simMatch };
