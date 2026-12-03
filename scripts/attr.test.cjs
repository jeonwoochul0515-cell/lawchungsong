// 유입경로 한 줄(summarizeAttr) 값 시험 — 구글 광고 클릭을 구글 자연 검색과 따로 적는지, 네이버 광고·다인 챗봇 모양은 그대로인지 지킨다.
// 실행: node --test scripts/attr.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { summarizeAttr, attrQuery } = require('../api/_attr.js');

const G = 'https://www.google.com/';
const cases = [
  ['gclid가 있으면 구글 광고', { first: { gclid: 'Cj0KCQ', ref: G, landing: '/?gclid=Cj0KCQ' } }, '구글 광고 · 처음 본 페이지 /?gclid=Cj0KCQ'],
  ['아이폰 gbraid만 있어도 구글 광고', { first: { gbraid: '0AAAAA', ref: G } }, '구글 광고'],
  ['gad_source만 있어도 구글 광고', { first: { gad_source: '1', ref: G } }, '구글 광고'],
  ['utm google·cpc도 구글 광고', { first: { utm_source: 'google', utm_medium: 'cpc', utm_campaign: 'divorce' } }, '구글 광고 · 캠페인 divorce'],
  ['클릭 표시 없이 google.com에서 오면 구글 검색', { first: { ref: G } }, '구글 검색'],
  ['다인 챗봇(평평한 기록)의 구글 광고', { gbraid: '0AAAAA', ref: G, at: '2026-12-03 10:00', landing: '/' }, '구글 광고 · 처음 본 페이지 / · 최초 방문 2026-12-03 10:00'],
  ['다인 챗봇(평평한 기록)의 네이버 광고는 종전 그대로', { n_query: '이혼 상담', ref: 'https://search.naver.com/' }, '검색어 "이혼 상담"'],
  [
    '예전에 자연 검색으로 왔다가 이번에 구글 광고로 오면 광고 쪽을 읽는다',
    { first: { ref: 'https://search.naver.com/', at: '2026-11-01 10:00' }, current: { gclid: 'Cj0', ref: G, at: '2026-12-03 10:00' } },
    '구글 광고 · 재방문(처음엔 광고 아님) · 최초 방문 2026-11-01 10:00 · ※ 다른 날 다시 방문해 신청',
  ],
  [
    '첫 방문이 네이버 광고면 이번에 구글 광고로 와도 종전처럼 첫 방문을 읽는다',
    { first: { n_media: '27758', n_query: '이혼', n_keyword: '이혼' }, current: { gclid: 'Cj0', ref: G } },
    '27758 광고 · 검색어 "이혼" · 광고키워드 "이혼"',
  ],
  ['네이버 광고는 종전 모양 그대로', { first: { n_media: '27758', n_query: '이혼 상담', n_keyword: '이혼' } }, '27758 광고 · 검색어 "이혼 상담" · 광고키워드 "이혼"'],
  ['네이버 자연 검색은 종전 그대로', { first: { ref: 'https://search.naver.com/search.naver' } }, '네이버 (검색·블로그 등)'],
  ['리퍼러도 광고 표시도 없으면 직접 방문', { first: {} }, '직접 방문 또는 즐겨찾기'],
];

for (const [label, attr, want] of cases) {
  test(label, () => assert.equal(summarizeAttr(attr), want));
}

test('기록이 깨졌거나 없으면 기록 없음', () => {
  assert.equal(summarizeAttr('{bad'), '기록 없음');
  assert.equal(summarizeAttr(null), '기록 없음');
  assert.equal(summarizeAttr(undefined), '기록 없음');
  assert.equal(summarizeAttr([1, 2]), '기록 없음');
});

test('방문 시각(at)이 숫자여도 예외 없이 요약한다', () => {
  const out = summarizeAttr({ first: { ref: G, at: 202611011000 }, current: { at: 202612031000 } });
  assert.equal(out, '구글 검색 · 최초 방문 202611011000 · ※ 다른 날 다시 방문해 신청');
});

test('기록 칸이 객체가 아니어도(배열·숫자) 예외 없이 요약한다', () => {
  assert.equal(summarizeAttr({ first: [1, 2], current: 5 }), '직접 방문 또는 즐겨찾기');
});

test('2000자가 넘는 긴 기록도 구글 광고로 읽는다', () => {
  const long = 'x'.repeat(100);
  const visit = { gclid: long, gad_source: '1', gad_campaignid: '123', utm_term: long, utm_content: long, ref: G + long, landing: '/?gclid=' + long + '&q=' + long };
  const attr = { first: visit, last: visit, current: visit, visitNo: 3 };
  assert.ok(JSON.stringify(attr).length > 2000);
  assert.ok(summarizeAttr(attr).startsWith('구글 광고 · 처음 본 페이지 /?gclid='));
});

const A1 = '구글 광고 · 재방문(처음엔 광고 아님) · 처음 본 페이지 /?gclid=Cj0 · 최초 방문 2026-11-01 10:00'
const A2 = '구글 광고 · 재방문(처음엔 광고 아님) · 처음 본 페이지 /?gclid=Cj0 · 최초 방문 2026-11-01 10:00 · ※ 다른 날 다시 방문해 신청'
const B = '27758 광고 · 재방문(처음엔 광고 아님) · 검색어 "검색어" · 광고키워드 "키워드" · 최초 방문 2026-11-01 10:00 · ※ 다른 날 다시 방문해 신청'
const C = '27758 광고 · 검색어 "검색어" · 광고키워드 "키워드"'
const D = '네이버 (검색·블로그 등) · 최초 방문 2026-11-01 10:00 · ※ 다른 날 다시 방문해 신청'

// 판정 2026-12-03 — 광고로 들어온 뒤 사이트 안에서 다른 쪽으로 옮겨 접수하면 이번 방문(current)엔 광고 표시가 없고
// 마지막 방문(last = cs_attr_last)에만 남는다. 처음·이번이 광고가 아니면 마지막 방문도 본다.
const N = 'https://search.naver.com/'
const organicFirst = { ref: N, at: '2026-11-01 10:00' }
const inside = { ref: 'https://site.example/fee', landing: '/consult', at: '2026-12-03 10:05' }
const gLast = { gclid: 'Cj0', ref: G, landing: '/?gclid=Cj0', at: '2026-12-03 10:00' }
const nLast = { n_media: '27758', n_query: '검색어', n_keyword: '키워드', ref: N, at: '2026-12-03 09:50' }
const NOW = Date.parse('2026-12-03T10:10:00Z') // 접수 시각(고정) — 마지막 방문은 접수 30일 안의 것만 쓴다
const lastCases = [
  ['(a) 처음 자연 검색, 이번 방문 비어 있음, 마지막 방문에 gclid → 구글 광고·재방문', { first: organicFirst, current: {}, last: gLast }, A1],
  ['(a) 광고로 들어와 사이트 안 다른 쪽에서 접수 → 구글 광고·재방문', { first: organicFirst, current: inside, last: gLast }, A2],
  ['(b) 처음 자연 검색, 마지막 방문 네이버 광고 → 네이버 광고·재방문', { first: organicFirst, current: inside, last: nLast }, B],
  ['(c) 처음이 광고면 마지막 방문이 다른 광고여도 처음 그대로', { first: { n_media: '27758', n_query: '검색어', n_keyword: '키워드' }, current: {}, last: gLast }, C],
]

for (const [label, attr, want] of lastCases) {
  test(label, () => {
    assert.equal(summarizeAttr(attr, NOW), want)
  })
}

test('(d) 처음·이번·마지막 모두 광고가 아니면 마지막 방문이 없을 때와 같은 문자열', () => {
  const base = { first: organicFirst, current: inside }
  assert.equal(summarizeAttr(base), D)
  assert.equal(summarizeAttr({ ...base, last: { ref: G, landing: '/fee', at: '2026-12-03 10:00' } }), D)
})

test('(e) 마지막 방문 칸이 없거나 깨져도 예외 없이 종전 결과', () => {
  const base = { first: organicFirst, current: inside }
  for (const bad of [undefined, null, 'garbage', 5, [1, 2], {}]) {
    assert.equal(summarizeAttr({ ...base, last: bad }), D)
  }
})

// 판정 2026-12-03 보완 — 마지막 방문 광고는 접수 시점 기준 30일 안일 때만 쓴다. at이 없거나 깨졌거나 30일을 넘으면 종전 결과.
const DAY = 86_400_000
const atOf = (ms) => new Date(ms).toISOString().slice(0, 16).replace('T', ' ')

test('(f) 마지막 방문 광고가 접수 29일 전이면 쓰고, 31일 전이면 쓰지 않는다', () => {
  const at29 = { ...gLast, at: atOf(NOW - 29 * DAY) }
  const at31 = { ...gLast, at: atOf(NOW - 31 * DAY) }
  assert.equal(summarizeAttr({ first: organicFirst, current: inside, last: at29 }, NOW), A2)
  assert.equal(summarizeAttr({ first: organicFirst, current: inside, last: at31 }, NOW), D)
})

test('(g) 마지막 방문 광고의 at이 없거나 깨졌으면 쓰지 않는다', () => {
  for (const at of [undefined, null, '', 'garbage', '2026-13-45 99:99', 202612031000, ['2026-12-03 10:00']]) {
    const attr = { first: organicFirst, current: inside, last: { ...gLast, at } }
    assert.equal(summarizeAttr(attr, NOW), D)
  }
})

test('(h) 접수 시각을 DB 모양(UTC "YYYY-MM-DD HH:MM:SS")으로 넘겨도 같은 기준 — 나중에 다시 요약해도 접수 때와 같다', () => {
  const attr = { first: organicFirst, current: inside, last: gLast }
  assert.equal(summarizeAttr(attr, '2026-12-03 10:10:00'), A2)
  assert.equal(summarizeAttr(attr, '2027-01-03 10:00:01'), D) // 마지막 방문 31일 뒤 접수였다면
})

test('(i) ISO 모양 at(…T…Z)도 같은 기준으로 읽는다', () => {
  const attr = { first: organicFirst, current: inside, last: { ...gLast, at: '2026-12-03T10:00:00.000Z' } }
  assert.equal(summarizeAttr(attr, NOW), A2)
  assert.equal(summarizeAttr(attr, NOW + 31 * DAY), D)
})

// 화면 스크립트(js/attribution.js) 가짜 브라우저 시험 — 광고로 들어온 뒤 새로고침해도 마지막 방문(cs_attr_last)의 광고 기록이 남는가(2026-12-03).
// 다인 챗봇(js/dain-chat.js)이 광고 표시를 주소창에서 지우므로, 새로고침 때는 주소에 광고 표시가 없고 리퍼러만 그대로다.
const CLIENT = require('node:fs').readFileSync(require('node:path').join(__dirname, '../js/attribution.js'), 'utf8');
const vm = require('node:vm');
const SITE = 'https://site.example';
const memStore = (m) => ({
  getItem: (k) => (k in m ? m[k] : null),
  setItem: (k, v) => { m[k] = String(v); },
  removeItem: (k) => { delete m[k]; },
});
// 한 번 들어온 것을 흉내 낸다 — localStorage(ls)는 방문 사이에 이어지고, 탭 저장소는 방문마다 새로 연다
function visit(ls, path, referrer, nav) {
  const u = new URL(path, SITE);
  const win = {
    localStorage: memStore(ls),
    sessionStorage: memStore({}),
    location: { href: u.href, search: u.search, pathname: u.pathname, hostname: u.hostname, hash: u.hash },
    document: { referrer, addEventListener() {} },
    history: { replaceState() {} },
    navigator: {},
    crypto: globalThis.crypto,
    URL,
    URLSearchParams,
  };
  win.window = win;
  // 탐색 종류 흉내 — 주지 않으면 performance가 없는 옛 브라우저, 'throw'면 조회 중 오류
  if (nav !== undefined) win.performance = { getEntriesByType: () => { if (nav === 'throw') throw new Error('없음'); return [{ type: nav }]; } };
  vm.runInNewContext(CLIENT, win);
  return win;
}
const lastOf = (ls) => JSON.parse(ls.cs_attr_last);

test('(화면) 광고로 들어와 새로고침해도(주소의 광고 표시 없음·같은 리퍼러) 마지막 방문 광고 기록이 남는다', () => {
  const ls = {};
  const NREF = 'https://m.search.naver.com/search.naver?query=x';
  visit(ls, '/?n_media=27758&n_query=q&n_keyword=k', NREF);
  assert.equal(lastOf(ls).n_keyword, 'k');
  visit(ls, '/', NREF); // 새로고침
  assert.equal(lastOf(ls).n_keyword, 'k');
  const g = {};
  visit(g, '/?gclid=Cj0', 'https://www.google.com/');
  visit(g, '/', 'https://www.google.com/');
  assert.equal(lastOf(g).gclid, 'Cj0');
  // 사이트 안에서 쪽을 옮긴 뒤 접수해도 광고 기록이 그대로 간다
  assert.equal(visit(ls, '/practice/divorce', SITE + '/').getAttribution().last.n_keyword, 'k');
});

test('(화면) 다른 리퍼러로 바깥에서 다시 오면 마지막 방문을 갈아쓴다', () => {
  const ls = {};
  visit(ls, '/?gclid=Cj0', 'https://www.google.com/');
  assert.equal(lastOf(ls).gclid, 'Cj0');
  visit(ls, '/', 'https://search.daum.net/');
  assert.equal(lastOf(ls).gclid, undefined);
  assert.equal(lastOf(ls).ref, 'https://search.daum.net/');
});

test('(화면) 같은 리퍼러라도 새 광고 표시가 있으면 갈아쓰고, 마지막 방문이 광고가 아니면 종전처럼 갈아쓴다', () => {
  const ls = {};
  visit(ls, '/?n_keyword=k1', 'https://search.naver.com/');
  visit(ls, '/?n_keyword=k2', 'https://search.naver.com/');
  assert.equal(lastOf(ls).n_keyword, 'k2');
  const plain = {};
  visit(plain, '/', 'https://search.naver.com/');
  visit(plain, '/about', 'https://search.naver.com/');
  assert.equal(lastOf(plain).landing, '/about');
  assert.equal(JSON.parse(plain.cs_attr).landing, '/'); // 처음 방문 기록은 덮지 않는다
});

// 탐색 종류 보완(2026-12-03) — 리퍼러가 같아도 새로고침·뒤로/앞으로일 때만 광고 기록(cs_attr_last)을 지키고,
// 새로 들어온 탐색(navigate)이면 새 방문으로 기록한다. 탐색 종류를 알 수 없으면 종전처럼 리퍼러만으로 판단한다.
test('(화면) 탐색 종류 — reload·back_forward는 유지, navigate는 새 기록, API 없음·오류는 리퍼러만으로', () => {
  const REF = 'https://search.naver.com/'
  const ad = '/?n_media=27758&n_query=q&n_keyword=k'
  const lastAd = (ls) => JSON.parse(ls.cs_attr_last)
  const cases = [['reload', true], ['back_forward', true], ['navigate', false], [undefined, true], ['throw', true], ['', true]]
  for (const [nav, keep] of cases) {
    const ls = {}
    visit(ls, ad, REF, nav)
    visit(ls, '/', REF, nav) // 같은 리퍼러, 주소의 광고 표시 없음
    assert.equal(lastAd(ls).n_keyword, keep ? 'k' : undefined, String(nav))
    if (!keep) assert.equal(lastAd(ls).landing, '/')
  }
  const other = {}
  visit(other, ad, REF, 'reload')
  visit(other, '/', 'https://search.daum.net/', 'reload') // 리퍼러가 다르면 탐색 종류와 상관없이 갈아쓴다
  assert.equal(lastAd(other).n_keyword, undefined)
})

// 재판정 2026-12-04 — 접수함·사무실 문자 「검색어」 칸도 요약과 같게 마지막 방문은 접수 30일 안일 때만 본다
test('(k) 검색어 칸 — 31일 전 마지막 방문 광고 검색어는 안 찍히고, 29일 전은 찍힌다', () => {
  const QUERY = attrQuery
  const q = (lastAt) => QUERY({ first: organicFirst, current: inside, last: { ...nLast, at: lastAt } }, NOW);
  assert.equal(q(atOf(NOW - 29 * DAY)), '검색어');
  assert.equal(q(atOf(NOW - 31 * DAY)), '');
  assert.equal(q(undefined), '');
  assert.equal(q('garbage'), '');
  // 이번 방문·첫 방문 검색어는 종전처럼 기간과 상관없이 쓴다
  assert.equal(QUERY({ first: { n_query: '처음' }, current: {}, last: { ...nLast, at: atOf(NOW - 31 * DAY) } }, NOW), '처음');
  assert.equal(QUERY({ first: { n_query: '처음' }, current: { utm_term: '이번' }, last: nLast }, NOW), '이번');
  assert.equal(QUERY(JSON.stringify({ first: organicFirst, current: inside, last: { ...nLast, at: atOf(NOW - 31 * DAY) } }), NOW), '');
});

test('(l) 첫 방문 기록이 없으면 「최초 방문」 줄을 빼고 마지막 광고 시각을 찍지 않는다', () => {
  for (const first of [undefined, {}]) {
    assert.equal(summarizeAttr({ first, current: inside, last: gLast }, NOW), '구글 광고 · 처음 본 페이지 /?gclid=Cj0');
  }
  assert.ok(summarizeAttr({ first: organicFirst, current: inside, last: gLast }, NOW).includes('최초 방문 2026-11-01 10:00'));
});
