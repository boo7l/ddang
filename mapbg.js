'use strict';

// ===== 지도 도트 배경 (2026-10-25) =====
// 그림 파일 없이 코드로 그린다: 바다·황하·장강·한수·회수·산·사막·만리장성, 중원 논밭·나무, 강남 숲.
// 좌표는 "칸" 단위 (가로 0~cols, 세로 0~rows). 검토용 원본은 preview/map_bg.html
const MAP_BG_TONE = 'dark'; // dark(지금 화면과 어울림) / old(고지도) / green(자연색)
const MAP_BG_DIM = 0.3;     // 배경 위에 덮는 어두운 막 (0 = 그대로, 높을수록 어둡게. 2026-10-25 시선을 덜 끌게)
// 한 도트 = P 화면 픽셀
const P = 6;
const PALETTES = {
  dark:  { road: '#e6c67a', roadEdge: '#20150b', route: '#b8d6f2', sea: '#0d1a2e', sea2: '#12233d', foam: '#1e3656', river: '#2c5e8e', north: '#2e1d10', north2: '#352213', south: '#1d2410', south2: '#232c13',
           sand: '#3d2f17', sand2: '#463619', mount: '#4a3a2a', mountHi: '#6b5844', snow: '#8a7c6a', wall: '#7a6a50',
           tree: '#1f3a14', treeHi: '#2f5420', trunk: '#3a2410', roof: '#7a2a1a', roofHi: '#9a3a22', house: '#8a7458', field: '#4a3a16', field2: '#5a4a1c' },
  old:   { road: '#8a6a42', roadEdge: '#6b4f33', route: '#efe6d0', sea: '#7d9aa6', sea2: '#8aa7b0', foam: '#a9c0c4', river: '#5f8ea6', north: '#cdb488', north2: '#c5aa7c', south: '#b9b57f', south2: '#afaa74',
           sand: '#dcc794', sand2: '#e3cf9e', mount: '#8f7553', mountHi: '#a88c66', snow: '#efe6d0', wall: '#6b4f33',
           tree: '#5f7a3a', treeHi: '#7a9450', trunk: '#6b4f33', roof: '#a8432a', roofHi: '#c25a3a', house: '#efe2c0', field: '#d9c27a', field2: '#c8b066' },
  green: { road: '#c8ae74', roadEdge: '#4a3018', route: '#a9c8e8', sea: '#1f4a7a', sea2: '#24548a', foam: '#3d6fa6', river: '#4f8fd0', north: '#7a6a3a', north2: '#837341', south: '#3f6a2f', south2: '#467536',
           sand: '#b59a5c', sand2: '#bea566', mount: '#6a5a48', mountHi: '#8a7860', snow: '#e8e4dc', wall: '#5a4630',
           tree: '#244a1c', treeHi: '#356a28', trunk: '#4a3018', roof: '#9a3020', roofHi: '#b84430', house: '#d8cbb0', field: '#a08a3a', field2: '#b09a44' },
};

// 깨알 그림 (도트 단위 모양): 글자 하나 = 도트 하나, 점은 비움
const SPRITES = {
  tree:  { w: 3, rows: ['.H.', 'HTT', 'TTT', '.k.'], col: { H: 'treeHi', T: 'tree', k: 'trunk' } },
  pine:  { w: 3, rows: ['.T.', 'HTT', '.T.', 'TTT', '.k.'], col: { H: 'treeHi', T: 'tree', k: 'trunk' } },
  house: { w: 4, rows: ['.RR.', 'RrrR', 'WWWW', 'WkWW'], col: { R: 'roof', r: 'roofHi', W: 'house', k: 'trunk' } },
  field: { w: 4, rows: ['ffff', 'gggg', 'ffff'], col: { f: 'field', g: 'field2' } },
};

// 결정된 무작위 (새로고침해도 같은 그림)
const hash = (x, y) => { let h = x * 374761393 + y * 668265263; h = (h ^ (h >> 13)) * 1274126177; return ((h ^ (h >> 16)) >>> 0) / 4294967295; };

// 해안선: 세로 위치 v에서 이보다 오른쪽은 바다 (도시 칸은 피해서)
const COAST = [[0, 9], [1.9, 9], [2.0, 7.05], [2.95, 7.05], [3.05, 9], [4.95, 9], [5.05, 7.0], [6.95, 7.0], [7.05, 9], [8.9, 9], [9.0, 7.6], [10, 6.6], [10.35, 5.7], [10.7, 5.15], [11, 5.1]]; // 10줄 아래(211년 지도 교지)는 남해 해안이 서쪽으로 꺾인다
function coastX(v) {
  for (let i = 1; i < COAST.length; i++) {
    const [v0, x0] = COAST[i - 1], [v1, x1] = COAST[i];
    if (v <= v1) return x0 + (x1 - x0) * (v - v0) / (v1 - v0);
  }
  return COAST[COAST.length - 1][1];
}
// 강: 꺾은선 (칸 좌표)
const RIVERS = [
  { w: 0.14, pts: [[3.1, 2.4], [4.0, 2.55], [4.8, 2.75], [5.5, 3.0], [6.3, 3.3], [6.8, 2.9], [7.1, 2.6]] },                                        // 황하 (빈 칸을 지나게: 낙양 위 → 업·복양 사이 → 바다)
  { w: 0.16, pts: [[3.2, 7.0], [4.0, 7.05], [4.5, 7.4], [5.0, 7.05], [5.5, 6.6], [6.0, 6.95], [6.6, 7.0], [7.0, 6.9]] },                         // 장강 (강릉 → 강하 아래 빈 칸 → 시상·여강 사이 → 바다)
  { w: 0.1, pts: [[2.5, 4.3], [2.75, 4.7], [3.0, 5.2], [3.0, 5.9], [2.6, 6.5], [2.9, 6.95], [3.2, 7.0]] },                                    // 한수 (상용·신야 사이 → 장강)
  { w: 0.1, pts: [[4.2, 5.6], [4.6, 5.3], [5.2, 4.9], [5.6, 4.7], [6.0, 4.95], [6.6, 5.0], [7.1, 5.3]] },                                     // 회수 (허창 아래 → 소패·수춘 사이 → 바다)
];
const WALL = [[0.2, 1.95], [1.2, 1.4], [2.4, 0.95], [3.6, 0.92], [4.8, 0.95], [6.0, 0.88], [7.6, 0.8]];
function distSeg(px, py, [ax, ay], [bx, by]) {
  const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}
const near = (u, v, pts, w) => pts.some((p, i) => i && distSeg(u, v, pts[i - 1], p) < w);
// 강: 시작(상류)은 가늘고 하류(바다·합류 지점)로 갈수록 굵어진다 (시작에서 굵기의 40%)
function onRiver(u, v, rv, extra = 0) {
  const lens = rv.pts.slice(1).map((p, i) => Math.hypot(p[0] - rv.pts[i][0], p[1] - rv.pts[i][1]));
  const total = lens.reduce((a, b) => a + b, 0);
  let done = 0;
  for (let i = 1; i < rv.pts.length; i++) {
    const [ax, ay] = rv.pts[i - 1], [bx, by] = rv.pts[i], dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((u - ax) * dx + (v - ay) * dy) / (dx * dx + dy * dy)));
    const along = (done + t * lens[i - 1]) / total;
    if (Math.hypot(u - ax - t * dx, v - ay - t * dy) < rv.w * (0.4 + 0.6 * along) + extra) return true;
    done += lens[i - 1];
  }
  return false;
}
// 산맥 지역 (얼마나 산이 많은지 0~1)
function mountainness(u, v) {
  let m = 0;
  if (u < 1.1 && v > 1.6 && v < 5.3) m = Math.max(m, 0.55);                       // 서쪽 고원 (농서·익주 북쪽)
  if (v > 3.6 && v < 4.15 && u > 0.8 && u < 3.1) m = Math.max(m, 0.7);            // 진령 (장안 ↔ 한중)
  if (Math.abs(u - 4.55) < 0.28 && v > 0.9 && v < 2.6) m = Math.max(m, 0.6);      // 태항산
  if (u > 1.0 && u < 2.9 && v > 5.0 && v < 6.6) m = Math.max(m, 0.45);            // 파산·무당산
  if (v > 8.3 && u < 2.9) m = Math.max(m, 0.5);                                    // 운귀 고원
  if (u > 4.9 && u < 6.9 && v > 7.9 && v < 9.8) m = Math.max(m, 0.45);            // 무이산
  return m;
}

// 지도 파일의 연결(links)을 도트 길로 그린다 (2026-10-31). 땅에서는 어두운 테두리가 있는 도로, 물 위에서는 띄엄띄엄 뱃길.
// 배경에 그리므로 성 칸 아래로 지나간다. isWater(u, v): 그 자리가 물인지 (칸 좌표)
// 곧게 그리면 다른 성에 가려지는 길은 경유점을 거쳐 굽힌다 (2026-11-01). 지도 편집기가 저장해도 사라지지 않게 지도 파일이 아니라 여기에 둔다.
// 열쇠: "성 이름-성 이름" (앞 성에서 뒤 성 쪽 순서), 값: 경유점 [가로, 세로] 칸 좌표
const ROAD_BENDS = {
  '전주-대전': { pts: [[3.35, 9.0]], ifBlocked: true }, // 2026-11-26 기획자: 굽힐 필요 없음 → 곧은 길이 다른 성 칸에 가릴 때만 돌아간다 (지금 두 대한민국 지도 모두 곧게)
  '건녕-교지': [[1.55, 8.5], [2.5, 10.4]],  // 곧게 그리면 영릉 칸에 가린다. 2026-12-16 기획자: 운남이 생겨서 건녕 오른쪽으로 먼저 나간다 (건녕에서 시작하는 게 보이게)
  '회계-교지': [[6.8, 9.4], [5.5, 10.1]],     // 해안을 따라 내려가는 육로
};
// 두 성의 가운데를 곧게 이은 선이 다른 성 칸(가장자리 0.15칸은 빼고)을 지나는지
function roadBlocked(p, q) {
  for (let k = 1; k < 40; k++) {
    const u = p.x + 0.5 + (q.x - p.x) * k / 40, v = p.y + 0.5 + (q.y - p.y) * k / 40;
    if (MAP.cities.some(c => c !== p && c !== q && u > c.x + 0.15 && u < c.x + 0.85 && v > c.y + 0.15 && v < c.y + 0.85)) return true;
  }
  return false;
}
// 먼 길(farRoads)만 점선 (2026-11-28 기획자): 땅이든 바다든 두 칸 그리고 두 칸 띄운다. 뱃길은 점선 대신 색(route)으로만 구분
function paintRoads(g, pal, cell, isWater) {
  const isFarRoad = (a, b) => (MAP.farRoads || []).some(([p, q]) => (p === a && q === b) || (p === b && q === a));
  const cityOf = id => MAP.cities.find(o => o.id === id);
  const toDot = (u, v) => [Math.floor(u * cell / P), Math.floor(v * cell / P)];
  const center = c => toDot(c.x + 0.5, c.y + 0.5);
  const paths = (MAP.links || []).map(([a, b]) => [cityOf(a), cityOf(b)]).filter(([p, q]) => p && q).map(([p, q]) => {
    const far = isFarRoad(p.id, q.id);
    // 경유점: 배열이면 늘, { pts, ifBlocked }면 곧은 길이 다른 성 칸을 지날 때만 (2026-11-26)
    const raw = (o, rev) => { if (!o) return null; const pts = Array.isArray(o) ? o : o.pts, list = rev ? pts.slice().reverse() : pts; return !Array.isArray(o) && o.ifBlocked && !roadBlocked(p, q) ? [] : list; };
    const bend = raw(ROAD_BENDS[p.name + '-' + q.name]) || raw(ROAD_BENDS[q.name + '-' + p.name], true) || [];
    const pts = [center(p), ...(bend || []).map(([u, v]) => toDot(u, v)), center(q)], dots = [];
    for (let i = 1; i < pts.length; i++) {
      const [s, e] = [pts[i - 1], pts[i]], n = Math.max(Math.abs(e[0] - s[0]), Math.abs(e[1] - s[1]));
      for (let k = i === 1 ? 0 : 1; k <= n; k++) dots.push([Math.round(s[0] + (e[0] - s[0]) * k / n), Math.round(s[1] + (e[1] - s[1]) * k / n)]);
    }
    dots.far = far;
    return dots;
  });
  const skip = (d, k) => d.far && k % 4 >= 2;
  const water = ([i, j]) => isWater((i + 0.5) * P / cell, (j + 0.5) * P / cell);
  g.fillStyle = pal.roadEdge; // 테두리를 먼저 다 그려서 길끼리 만나는 곳이 끊기지 않게
  for (const dots of paths) { dots.forEach((d, k) => { if (!water(d) && !skip(dots, k)) g.fillRect((d[0] - 1) * P, (d[1] - 1) * P, P * 3, P * 3); }); }
  for (const dots of paths) dots.forEach((d, k) => {
    const sea = water(d);
    if (skip(dots, k)) return;
    g.fillStyle = sea ? pal.route : pal.road;
    g.fillRect(d[0] * P, d[1] * P, P, P);
  });
}

// ===== 한국 지도 배경 (2026-10-31, data/map_kor.json) =====
// 서·남·동 삼면이 바다. 지리는 대략만 맞추고, 해안선은 성 칸을 피해서 그린다. 좌표는 칸 단위
const KOR = {
  west: [[0, 0.75], [3.9, 0.7], [4.35, 1.6], [4.95, 0.75], [5.95, 0.75], [6.3, 1.7], [7.7, 1.7], [7.95, 0.75], [8.95, 0.75], [9.3, 1.6], [9.75, 1.6], [10, 0.75], [10.9, 0.75], [11, 0], [14, 0]], // 세로 v에서 이보다 왼쪽은 바다
  east: [[0, 7.75], [3.9, 7.75], [4.2, 7.1], [6.8, 7.1], [7, 7.8], [7.95, 7.8], [8.05, 6.97], [14, 6.97]],       // 세로 v에서 이보다 오른쪽은 바다
  south: [[0, 12], [1.85, 12], [1.95, 12.92], [3.05, 12.92], [3.15, 11.7], [3.9, 12], [4.95, 12], [5.05, 11.04], [8, 11.04]], // 가로 u에서 이보다 아래는 바다
  islands: [[2, 13.5, 1.25, 0.47], [7.5, 5.3, 0.13, 0.11], [7.72, 5.42, 0.04, 0.04], [0.35, 2.45, 0.16, 0.12], [0.3, 6.6, 0.12, 0.1], [0.75, 9.5, 0.14, 0.1], [0.35, 12.5, 0.2, 0.13], [1.1, 12.45, 0.14, 0.1], [3.55, 12.5, 0.2, 0.14], [5.3, 11.6, 0.26, 0.16]], // 제주·울릉도·독도·서해와 남해의 섬 (가운데 u, v, 반지름 u, v)
  rivers: [
    { w: 0.12, pts: [[6.1, 1.2], [4.8, 1.5], [3.6, 1.55], [2.9, 2.2], [2.2, 2.45], [1.5, 2.2], [0.6, 2.1]] },         // 한강 (원주 위쪽 → 서울·수원 사이 → 서해)
    { w: 0.1, pts: [[4.6, 8.6], [3.6, 8.4], [3.0, 8], [2.5, 7.55], [1.6, 7.6]] },                                      // 금강
    { w: 0.13, pts: [[5.4, 5.3], [5.5, 6.5], [5.45, 7.6], [5.5, 8.8], [5.4, 9.6], [5.55, 11.1]] },                     // 낙동강
    { w: 0.08, pts: [[1.8, 9.75], [1.3, 9.6], [0.9, 9.85]] },                                                          // 영산강
  ],
};
// 새 한국 지도 (2026-11-25, data/map_kor(2).json: 가로 9칸, 동해 끝 칸에 울릉, 통영 자리가 거제): 바뀐 곳만 덮어쓴다
const KOR2 = { ...KOR,
  south: [[0, 12], [1.85, 12], [1.95, 12.92], [3.05, 12.92], [3.15, 11.7], [3.9, 12], [4.0, 11.02], [4.98, 11.02], [5.05, 11.04], [9, 11.04]], // 거제 칸(4,11)은 바다로 비우고 섬을 따로
  islands: [[2, 13.5, 1.25, 0.47], [8.5, 3.48, 0.34, 0.32], [8.9, 3.86, 0.05, 0.05], [4.52, 11.5, 0.42, 0.36], [0.35, 2.45, 0.16, 0.12], [0.3, 6.6, 0.12, 0.1], [0.75, 9.5, 0.14, 0.1], [0.35, 12.5, 0.2, 0.13], [1.1, 12.45, 0.14, 0.1], [3.55, 12.5, 0.2, 0.14], [5.35, 11.65, 0.24, 0.15]], // 제주·울릉도(울릉 칸)·독도·거제도·서해와 남해의 섬
};
// 새 한국 지도 8칸판 (2026-11-26, data/map_kor(2).json 가로 8칸으로 다시 짬): 북·중부가 한 칸 왼쪽, 남해안(목포·광주·순천·여수·제주)이 한 줄 위.
// 서해는 좁아져서 성 칸 왼쪽에 바다가 살짝만 보이게 (기획자). 산·강·논밭 자리도 이 모양에 맞춰 따로 둔다
const KOR3 = {
  west: [[0, 0.55], [0.85, 0.5], [1.05, 0.1], [3.95, 0.1], [4.1, 0.75], [4.9, 0.75], [5.05, 0.1], [5.95, 0.1], [6.1, 0.75], [6.9, 0.75], [7.1, 0.9], [7.9, 0.9], [8.05, 0.1], [8.95, 0.1], [9.1, 0.7], [9.9, 0.7], [10.05, 0.1], [14, 0.1]],
  east: [[0, 6.97], [3.9, 6.97], [4.2, 6.3], [6.8, 6.3], [7, 6.97], [14, 6.97]], // 영주·안동·상주 줄(4~6)은 동해안이 안으로 (울진·영덕)
  south: [[0, 11.02], [1.9, 11.02], [2.0, 11.95], [2.95, 11.95], [3.05, 11.02], [8, 11.02]], // 여수 칸(2,11)은 반도, 거제 칸(4,11)은 섬으로 따로
  islands: [[1.5, 13.0, 1.05, 0.55], [7.5, 3.48, 0.34, 0.32], [7.9, 3.86, 0.05, 0.05], [4.52, 11.5, 0.42, 0.36], [0.25, 0.55, 0.15, 0.12], [0.35, 4.5, 0.12, 0.1], [0.4, 6.6, 0.12, 0.1], [0.35, 9.5, 0.14, 0.1], [0.45, 11.5, 0.2, 0.13], [1.25, 11.4, 0.14, 0.1], [3.5, 11.45, 0.2, 0.14], [5.4, 11.55, 0.24, 0.15]], // 제주(제주·서귀포 두 칸)·울릉도·독도·거제도·강화도와 서해·남해의 섬
  rivers: [
    { w: 0.12, pts: [[5.1, 1.2], [3.8, 1.5], [2.6, 1.55], [1.9, 2.0], [1.2, 2.0], [0.5, 2.0], [0, 2.05]] },             // 한강 (원주 위 → 서울과 인천·성남 사이 → 서해)
    { w: 0.1, pts: [[3.6, 8.6], [2.6, 8.4], [2.0, 8.0], [1.5, 7.55], [0.85, 7.6]] },                                     // 금강 (대전 아래 → 공주·익산 사이 → 서해)
    { w: 0.1, pts: [[5.6, 4.95], [5.25, 5.45], [5.45, 5.95], [5.1, 6.45], [4.9, 6.95], [5.2, 7.45], [4.95, 7.95], [4.75, 8.5], [5.1, 8.95], [5.45, 9.45], [5.75, 9.85], [6.0, 10.3], [6.0, 11.1]] }, // 낙동강 (안동 → 구미·대구 사이 → 밀양 동쪽 → 김해·부산 사이 하구, 2026-11-26 굽이치게)
    { w: 0.08, pts: [[1.9, 9.6], [1.4, 9.9], [0.9, 9.95], [0.3, 9.97]] },                                              // 영산강 (광주·목포 위쪽 → 서해, 2026-11-26 광주가 (1,10)으로)
  ],
  mountains: [[4.95, 6, 0.3, 4.2, 0.8], [3.95, 5, 4.1, 5.9, 0.6], [3, 4, 8.1, 9.95, 0.7]], // 태백산맥·소백산맥·지리산 [u 시작, 끝, v 시작, 끝, 세기]
  halla: [1.5, 13.0], fieldU: 2.6,
};
// 8칸판 수정안 (2026-11-28, data/map_kor(2)_alt.json: 남원 추가, 전주·광주 한 줄 위, 밀양 한 칸 오른쪽, 가운데 (3~4, 8~9)는 산으로 비움).
// 강·산을 새 성 자리에 맞춰 옮긴다. 남원이 있는 8칸 지도면 이 모양
const KOR4 = { ...KOR3,
  rivers: [
    KOR3.rivers[0], // 한강 그대로
    { w: 0.1, pts: [[3.7, 8.55], [3.05, 8.05], [2.5, 8.0], [1.95, 7.75], [1.5, 7.55], [0.85, 7.6]] },                  // 금강 (무주·장수 산골 → 대전과 전주 사이 → 공주·익산 사이 → 서해)
    { w: 0.1, pts: [[5.6, 4.95], [5.25, 5.45], [5.45, 5.95], [5.1, 6.45], [4.9, 6.95], [5.2, 7.45], [4.95, 7.95], [4.88, 8.5], [4.95, 9.3], [5.15, 9.98], [5.6, 10.0], [6.0, 10.3], [6.0, 11.1]] }, // 낙동강 (구미·대구 서쪽 → 밀양 서쪽 → 밀양·김해 사이 → 김해·부산 사이 하구)
    { w: 0.08, pts: [[1.85, 10.05], [1.5, 10.35], [1.2, 10.6], [0.95, 10.75], [0.85, 11.05]] },                        // 영산강 (광주 아래 → 목포 옆 남서해)
  ],
  mountains: [KOR3.mountains[0], KOR3.mountains[1], [3, 4.95, 8.05, 9.95, 0.75]], // 태백·소백산맥 그대로, 가운데 빈 네 칸 = 덕유산·가야산·지리산
};
// 8칸 13줄판 (2026-12-13, data/map_kor(3)_alt.json: 군산·서귀포 없앰, 제주가 (0,12)로, 세로 13줄).
// 제주도를 왼쪽 아래 한 칸에 맞추고, 군산이 빠진 자리(0,8)는 땅을 살짝 채움 (서쪽 해안선 0.4, 기획자 2026-12-13)
const KOR5 = { ...KOR4,
  west: [[0, 0.55], [0.85, 0.5], [1.05, 0.1], [3.95, 0.1], [4.1, 0.75], [4.9, 0.75], [5.05, 0.1], [5.95, 0.1], [6.1, 0.75], [6.9, 0.75], [7.1, 0.9], [7.9, 0.9], [8.1, 0.4], [8.85, 0.4], [9.05, 0.7], [9.9, 0.7], [10.05, 0.1], [14, 0.1]],
  islands: [[0.85, 12.5, 0.8, 0.38], ...KOR3.islands.slice(1)], // 제주(제주 한 칸)·나머지 섬은 그대로
  halla: [0.85, 12.5],
};
let KOR_NOW = KOR; // 지금 그리는 한국 지도 모양 (paintKorBg가 정한다)
const lerpLine = (line, t) => {
  for (let i = 1; i < line.length; i++) if (t <= line[i][0]) {
    const [a, x0] = line[i - 1], [b, x1] = line[i];
    return x0 + (x1 - x0) * (t - a) / (b - a);
  }
  return line[line.length - 1][1];
};
function korLand(u, v) {
  const KOR = KOR_NOW;
  if (KOR.islands.some(([a, b, rx, ry]) => ((u - a) / rx) ** 2 + ((v - b) / ry) ** 2 < 1)) return true;
  return u > lerpLine(KOR.west, v) && u < lerpLine(KOR.east, v) && v < lerpLine(KOR.south, u);
}
// 태백산맥(동쪽), 소백산맥(가운데), 지리산(남쪽), 한라산
function korMountain(u, v) {
  const K = KOR_NOW;
  if (K.mountains) { // 모양마다 산 자리를 따로 둔 지도 (KOR3)
    const m = K.mountains.find(([a, b, c, d]) => u > a && u < b && v > c && v < d);
    if (m) return m[4];
    return Math.abs(u - K.halla[0]) < 0.3 && Math.abs(v - K.halla[1]) < 0.3 ? 0.5 : 0;
  }
  if (u > 5.9 && u < 7 && v > 0.6 && v < 5) return 0.8;
  if (u > 4.1 && u < 5.95 && v > 4.2 && v < 7) return 0.6;
  if (u > 2.95 && u < 4 && v > 8.1 && v < 9.95) return 0.7;
  if (Math.abs(u - 2) < 0.3 && Math.abs(v - 13.5) < 0.3) return 0.5;
  return 0;
}
function paintKorBg(kind, w, h) {
  KOR_NOW = !MAP.cities.some(c => c.name === '울릉') ? KOR : MAP.cols <= 8 ? (MAP.cities.some(c => c.name === '남원') ? (MAP.cities.some(c => c.name === '서귀포') ? KOR4 : KOR5) : KOR3) : KOR2; // 울릉이 있는 새 지도면 새 모양 (8칸판은 KOR3, 9칸판은 KOR2)
  const pal = PALETTES[kind];
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  const cell = w / MAP.cols, nx = Math.ceil(w / P), ny = Math.ceil(h / P), peaks = [], FOAM = 0.1;
  const dot = (i, j, col) => { g.fillStyle = col; g.fillRect(i * P, j * P, P, P); };
  const uv = (i, j) => [(i + 0.5) * P / cell, (j + 0.5) * P / cell];
  const onKorRiver = (u, v, extra = 0) => KOR_NOW.rivers.some(rv => onRiver(u, v, rv, extra));
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const [u, v] = uv(i, j), r = hash(i, j);
      const land = korLand(u, v + (hash(i, 11) - 0.5) * 0.06);
      if (!land) {
        const shore = [[FOAM, 0], [-FOAM, 0], [0, FOAM], [0, -FOAM]].some(([a, b]) => korLand(u + a, v + b));
        dot(i, j, shore ? pal.foam : r < 0.15 ? pal.sea2 : pal.sea);
      } else if (onKorRiver(u, v)) dot(i, j, pal.river);
      else {
        dot(i, j, r < 0.25 ? pal.south2 : pal.south);
        const m = korMountain(u, v);
        if (m && r < m * 0.05 && !onKorRiver(u, v, 0.12) && !peaks.some(([a, b]) => Math.abs(a - i) < 5 && Math.abs(b - j) < 4)) peaks.push([i, j]);
      }
    }
  }
  for (const [i, j] of peaks) { // 도트 3줄짜리 작은 봉우리
    g.fillStyle = pal.mount; g.fillRect((i - 1) * P, (j + 1) * P, P * 3, P); g.fillRect(i * P, j * P, P, P);
    g.fillStyle = pal.mountHi; g.fillRect((i - 1) * P, (j + 1) * P, P, P);
    if (hash(j, i) < 0.4) dot(i, j, pal.snow);
  }
  // 깨알 요소: 서쪽 평야엔 논밭, 그 밖의 땅엔 나무
  const used = new Set();
  const put = (name, i, j) => {
    const s = SPRITES[name], sh = s.rows.length;
    for (let a = -1; a <= s.w; a++) for (let b = -1; b <= sh; b++) if (used.has(`${i + a},${j + b}`)) return;
    for (let a = -1; a <= s.w; a++) for (let b = -1; b <= sh; b++) {
      const [u, v] = uv(i + a, j + b);
      if (!korLand(u, v) || onKorRiver(u, v, 0.04) || peaks.some(([p, q]) => Math.abs(p - i - a) < 2 && Math.abs(q - j - b) < 2)) return;
    }
    s.rows.forEach((row, b) => [...row].forEach((ch, a) => { if (ch !== '.') dot(i + a, j + b, pal[s.col[ch]]); }));
    for (let a = 0; a < s.w; a++) for (let b = 0; b < sh; b++) used.add(`${i + a},${j + b}`);
  };
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const [u, v] = uv(i, j), r = hash(i + 101, j + 57);
      if (u < (KOR_NOW.fieldU || 3.6) && v > 4 && v < 10 && r < 0.03) put('field', i, j);
      else if (r < 0.05) put(korMountain(u, v) ? 'pine' : 'tree', i, j);
    }
  }
  if (MAP_BG_DIM) { g.fillStyle = `rgba(8, 3, 1, ${MAP_BG_DIM})`; g.fillRect(0, 0, w, h); }
  paintRoads(g, pal, cell, (u, v) => !korLand(u, v)); // 길은 어두운 막 위에 그려서 밝게 (게임에서 중요하다)
  return cv.toDataURL();
}

function paintBg(kind, w, h) {
  if (MAP.scenario === '대한민국') return paintKorBg(kind, w, h); // 지도마다 배경이 다르다
  const pal = PALETTES[kind];
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  const cell = w / MAP.cols;
  const nx = Math.ceil(w / P), ny = Math.ceil(h / P);
  const mountTiles = [];
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const u = (i + 0.5) * P / cell, v = (j + 0.5) * P / cell, r = hash(i, j);
      let col;
      const cx = coastX(v) + (hash(j, 7) - 0.5) * 0.12;
      if (u > cx) {
        col = u < cx + 0.12 ? pal.foam : (r < 0.15 ? pal.sea2 : pal.sea);
      } else if (near(u, v, WALL, 0.05) && (i + j) % 2 === 0) {
        col = pal.wall;
      } else if (RIVERS.some(rv => onRiver(u, v, rv))) {
        col = pal.river;
      } else if (v < 0.85 || (u < 2.2 && v < 1.55)) {
        col = r < 0.3 ? pal.sand2 : pal.sand;                                         // 북쪽 초원·사막
      } else if (v < 5.4 + (hash(i, 3) - 0.5) * 0.6) {
        col = r < 0.25 ? pal.north2 : pal.north;                                      // 황토 (화북)
      } else {
        col = r < 0.25 ? pal.south2 : pal.south;                                      // 강남
      }
      g.fillStyle = col;
      g.fillRect(i * P, j * P, P, P);
      if (u <= cx && !RIVERS.some(rv => onRiver(u, v, rv, 0.12)) && r < mountainness(u, v) * 0.04 && !mountTiles.some(([a, b]) => Math.abs(a - i) < 5 && Math.abs(b - j) < 4)) mountTiles.push([i, j]); // 드문드문: 봉우리끼리 띄운다
    }
  }
  // 산: 도트 3줄짜리 작은 봉우리
  for (const [i, j] of mountTiles) {
    const x = i * P, y = j * P;
    g.fillStyle = pal.mount;
    g.fillRect(x - P, y + P, P * 3, P);
    g.fillRect(x, y, P, P);
    g.fillStyle = pal.mountHi;
    g.fillRect(x - P, y + P, P, P);
    g.fillStyle = pal.snow;
    if (hash(j, i) < 0.4) g.fillRect(x, y, P, P);
  }
  // 깨알 요소: 서량·촉(서쪽 u < 2.5)은 그대로 두고, 중원엔 논밭과 나무, 강남엔 숲
  const used = new Set();
  const free = (i, j, w, h) => { for (let a = -1; a <= w; a++) for (let b = -1; b <= h; b++) if (used.has(`${i + a},${j + b}`)) return false; return true; };
  const put = (name, i, j) => {
    const s = SPRITES[name], h = s.rows.length;
    if (!free(i, j, s.w, h)) return;
    // 그림이 바다·강·산에 걸리지 않게 네 귀퉁이를 확인
    for (const [a, b] of [[0, 0], [s.w - 1, 0], [0, h - 1], [s.w - 1, h - 1]]) {
      const u = (i + a + 0.5) * P / cell, v = (j + b + 0.5) * P / cell;
      if (u > coastX(v) - 0.1 || RIVERS.some(rv => onRiver(u, v, rv, 0.06)) || mountainness(u, v) > (name === 'tree' || name === 'pine' ? 0.5 : 0)) return; // 나무는 낮은 산에도
    }
    s.rows.forEach((row, b) => [...row].forEach((ch, a) => {
      if (ch === '.') return;
      g.fillStyle = pal[s.col[ch]];
      g.fillRect((i + a) * P, (j + b) * P, P, P);
    }));
    for (let a = 0; a < s.w; a++) for (let b = 0; b < h; b++) used.add(`${i + a},${j + b}`);
  };
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const u = (i + 0.5) * P / cell, v = (j + 0.5) * P / cell, r = hash(i + 101, j + 57);
      if (u < 2.5 || v < 1.1) continue;
      if (v < 5.4) { // 중원: 논밭과 나무
        if (r < 0.03) put('field', i, j);
        else if (r < 0.07) { put('tree', i, j); if (hash(i, j + 9) < 0.4) put('tree', i + 3, j + 1); }
      } else {       // 강남: 숲(나무 여럿)과 가끔 논밭
        if (r < 0.09) { put(r < 0.04 ? 'pine' : 'tree', i, j); if (hash(i, j + 4) < 0.7) put('tree', i + 3, j + 2); if (hash(i + 2, j) < 0.5) put('pine', i - 3, j + 3); }
        else if (r < 0.1) put('field', i, j);
      }
    }
  }
  if (MAP_BG_DIM) { g.fillStyle = `rgba(8, 3, 1, ${MAP_BG_DIM})`; g.fillRect(0, 0, w, h); } // 전체를 살짝 어둡게
  paintRoads(g, pal, cell, (u, v) => u > coastX(v)); // 길은 어두운 막 위에 그려서 밝게
  return cv.toDataURL();
}

// 지도 칸 영역에 배경을 깐다. 같은 크기면 한 번 그린 그림을 다시 쓴다
// 칸 크기는 화면에 실제로 그려진 지도 너비에서 잰다 (2026-10-30: 휴대폰은 --cell이 화면 너비로 계산되는 식이라 숫자로 읽히지 않아 PC 크기 58로 그려져 어긋났다).
// 지도 크기가 바뀌면(탭 전환·화면 돌리기·창 크기) 다시 깐다
const bgCache = {};
function applyMapBg(el) {
  if (!el._bgWatch && typeof ResizeObserver === 'function') {
    el._bgWatch = new ResizeObserver(() => applyMapBg(el));
    el._bgWatch.observe(el);
  }
  const plain = el.querySelector('.cell:not(.city)'); // 성이 아닌 빈칸은 테두리·여백 없이 딱 한 칸 크기
  const cellPx = plain ? plain.getBoundingClientRect().width : 0;
  if (!(cellPx > 0)) return; // 숨겨진 탭이라 아직 크기가 없다: 보일 때 다시 온다
  const w = cellPx * MAP.cols, h = cellPx * MAP.rows, key = `${MAP_BG_TONE}:${w}x${h}:${typeof MAP_AT !== 'undefined' ? MAP_AT || '' : ''}`; // 지도가 바뀌면(시즌마다 올린 지도) 다시 그린다
  if (el._bgKey === key) return; // 이미 이 크기로 깔려 있다
  el._bgKey = key;
  if (!bgCache[key]) bgCache[key] = paintBg(MAP_BG_TONE, w, h);
  el.classList.add('bg');
  el.style.backgroundImage = `url(${bgCache[key]})`;
  el.style.backgroundOrigin = 'content-box';
  el.style.backgroundClip = 'content-box';
  el.style.backgroundSize = `${w}px ${h}px`;
  el.style.backgroundRepeat = 'no-repeat';
  el.style.backgroundPosition = '0 0'; // .win 창 꾸밈(귀퉁이 점)의 위치 'top 6px left 6px'가 남아 그림이 6px 밀리며 위·왼쪽에 갈색 띠가 보였다 (2026-11-07)
}
