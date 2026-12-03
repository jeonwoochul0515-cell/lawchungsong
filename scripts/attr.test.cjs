// 유입경로 한 줄(summarizeAttr) 값 시험 — 구글 광고 클릭을 구글 자연 검색과 따로 적는지, 네이버 광고·다인 챗봇 모양은 그대로인지 지킨다.
// 실행: node --test scripts/attr.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { summarizeAttr } = require('../api/_attr.js');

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
const nLast = { n_media: '27758', n_query: '검색어', n_keyword: '키워드', ref: N }
const lastCases = [
  ['(a) 처음 자연 검색, 이번 방문 비어 있음, 마지막 방문에 gclid → 구글 광고·재방문', { first: organicFirst, current: {}, last: gLast }, A1],
  ['(a) 광고로 들어와 사이트 안 다른 쪽에서 접수 → 구글 광고·재방문', { first: organicFirst, current: inside, last: gLast }, A2],
  ['(b) 처음 자연 검색, 마지막 방문 네이버 광고 → 네이버 광고·재방문', { first: organicFirst, current: inside, last: nLast }, B],
  ['(c) 처음이 광고면 마지막 방문이 다른 광고여도 처음 그대로', { first: { n_media: '27758', n_query: '검색어', n_keyword: '키워드' }, current: {}, last: gLast }, C],
]

for (const [label, attr, want] of lastCases) {
  test(label, () => {
    assert.equal(summarizeAttr(attr), want)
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
