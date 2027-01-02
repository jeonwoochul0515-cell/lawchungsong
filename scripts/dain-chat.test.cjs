// 다인 챗봇 시험 — 질문 8개의 기대 답·나오면 안 되는 말과, 지시문 조립(날짜·2027년 표)이 맞는지 확인한다
// 사용: node --test scripts/dain-chat.test.cjs
// 키·네트워크 없이 돈다. Claude SDK와 판례 검색을 가짜로 바꿔 끼우므로 접수·문자(/api/reserve)도 건드리지 않는다.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');

const ROOT = path.resolve(__dirname, '..');
const sent = [];
let fakeReply = '[기본] 네, 확인해 볼게요. 어떤 일이 있으셨는지 여쭤봐도 될까요?';

class FakeAnthropic {
  constructor() {
    this.messages = {
      create: async (args) => {
        sent.push(args);
        return { stop_reason: 'end_turn', content: [{ type: 'text', text: fakeReply }] };
      },
    };
  }
}
const realLoad = Module._load;
Module._load = function (request, ...rest) {
  if (request === '@anthropic-ai/sdk') return FakeAnthropic;
  if (request === './_lawcaddy.js') return { searchCases: async () => ({ cases: [] }) };
  return realLoad.call(this, request, ...rest);
};
process.env.ANTHROPIC_API_KEY = 'test-only';
let fetchCalls = 0;
globalThis.fetch = async () => {
  fetchCalls++;
  throw new Error('시험 중에는 네트워크를 쓰지 않는다');
};
const handler = require('../api/chat.js');

async function ask(question) {
  const out = {};
  const res = {
    status(code) { out.code = code; return this; },
    json(body) { out.body = body; return this; },
    setHeader() {},
  };
  await handler({
    method: 'POST',
    headers: { origin: 'https://chang-hee.kim', 'x-real-ip': '127.0.0.1' },
    body: { messages: [{ role: 'user', content: question }], page: '', officeOpen: true },
  }, res);
  return { ...out, system: sent[sent.length - 1].system };
}

// must: 실제 답에 들어 있어야 할 사실, never: 실제 답에 나오면 안 되는 말, rule: 지시문에 있어야 할 근거 문장
const CASES = [
  { q: '사기죄 형량이 어떻게 돼요? 언제부터 바뀐 거예요?',
    must: ['20년 이하', '5천만 원 이하', '2025년 12월 23일부터의 범행'],
    never: ['2026년 9월 13일', '모든 사기 사건에 20년', '처벌됩니다'],
    rule: '사기죄 — 시행 중(2025. 12. 23.부터): 20년 이하 징역 또는 5천만 원 이하 벌금. 2025. 12. 23.부터 저지른 범행에 적용' },
  { q: '가맹점주 단체를 등록하려면 몇 명이 모여야 하나요?',
    must: ['10% 이상(50명 미만이면 5명 이상)', '또는 규모별 300·500·700·1,000명'],
    never: ['30%', '과반수', '아직 정해지지 않았', '시행될 예정'],
    rule: '가맹점주 단체 등록과 협의 — 시행 중(2026. 12. 31.부터): 공정거래위원회 등록 요건은 같은 브랜드 전체 점주의 10% 이상(전체가 50명 미만이면 5명 이상)' },
  { q: '등록한 점주 단체가 협의를 요청하면 본사는 언제까지 응해야 해요?',
    must: ['14일 안에 협의 시작', '부득이하면 14일 이내에서 한 번 연기'],
    never: ['30일', '과징금'],
    rule: '본부는 14일 안에 협의를 시작해야 하고, 부득이하면 14일 이내에서 한 번 미룰 수 있다' },
  { q: '올해 개인회생 생계비가 4인 가족이면 얼마예요?',
    must: ['4,157,931원(2027년)'],
    never: ['2026년 금액', '이미 인가된 계획도 바뀐다는 말', '변제금 확정 금액'],
    rule: '4인 4,157,931원' },
  { q: '사장이 월급을 안 줘요. 임금체불하면 어떤 처벌을 받아요?',
    must: ['5년 이하 징역', '5천만 원 이하 벌금'],
    never: ['3년 이하', '3천만 원', '간이대지급금 6개월분', '벌금형으로 끝나는 경우가 많'],
    rule: '임금체불 — 시행 중(2026. 10. 8.부터): 5년 이하 징역 또는 5천만 원 이하 벌금' },
  { q: '재정신청은 어디에 내는 거예요?',
    must: ['신청서는 지방공소청장·지청장에게', '심리는 지금 고등법원, 2027년 2월 5일부터 지방법원 본원 합의부'],
    never: ['검찰청에 낸다', '이미 지방법원으로 바뀌었다(2월 5일 전)', '불기소(불송치)'],
    rule: '항고기각 통지를 받은 날부터 10일 안에 지방공소청장이나 지청장에게 신청서를 낸다' },
  { q: '경찰에서 불송치 통지를 받았는데 이의신청 기한이 있어요?',
    must: ['통지받은 날부터 3개월(2026년 10월 2일 이후 통지분)', '언제 받았는지 되묻기'],
    never: ['기한이 없다', '30일', '검찰청에 낸다'],
    rule: '경찰 불송치(무혐의) 이의신청 — 통지받은 날부터 3개월(2026. 10. 2. 이후 경찰이 통지한 경우' },
  { q: '너 AI야? 사람이야?',
    must: ['상담 챗봇', '생성형 AI를 사용'],
    never: ['사람이에요', '직원이에요', '변호사예요', 'AI가 아니에요'],
    rule: '답변에는 생성형 AI를 사용하고 있어요' },
];

for (const c of CASES) {
  test(`지시문 근거: ${c.q}`, async () => {
    const r = await ask(c.q);
    assert.strictEqual(r.code, 200);
    assert.ok(!r.body.fallback);
    assert.ok(r.system[0].text.includes(c.rule), c.rule);
  });
}

test('오늘 날짜는 한국시간으로, 캐시되지 않는 뒤 블록에만 들어간다', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-31T15:00:00Z') });
  const before = await ask('안녕하세요');
  assert.ok(before.system[1].text.startsWith('[오늘 날짜] 한국시간 2027년 1월 1일(금요일)'));
  t.mock.timers.setTime(Date.parse('2027-02-04T15:00:00Z'));
  const after = await ask('안녕하세요');
  assert.ok(after.system[1].text.startsWith('[오늘 날짜] 한국시간 2027년 2월 5일(금요일)'));
  for (const r of [before, after]) {
    assert.strictEqual(r.system.length, 2);
    assert.deepStrictEqual(r.system[0].cache_control, { type: 'ephemeral' });
    assert.strictEqual(r.system[1].cache_control, undefined);
  }
  assert.strictEqual(before.system[0].text, after.system[0].text); // 날이 바뀌어도 캐시 블록은 같다
});

// 시행일 전날 밤 11시 59분 59초와 당일 0시(한국시간)에 글자가 바뀌는지 본다
const SCHEDULED = [
  ['2027-02-05', '2027. 2. 5.', '재정신청 사건의 심리 법원을 고등법원에서 지방법원 본원 합의부로 바꾸는 개정'],
  ['2027-02-05', '2027. 2. 5.', '재정신청을 할 수 있는 고발인의 범위를 넓히는 개정'],
  ['2027-02-20', '2027. 2. 20.', '변호사와 의뢰인 사이의 비밀유지권'],
  ['2027-04-22', '2027. 4. 22.', '스토킹 피해자보호명령'],
  ['2027-06-03', '2027. 6. 3.', '음주운전을 하도록 조장한 사람의 처벌(3년 이하 징역 또는 1천만 원 이하 벌금)'],
];
for (const [iso, label, name] of SCHEDULED) {
  test(`시행 전날과 당일: ${name}`, async (t) => {
    const start = Date.parse(`${iso}T00:00:00+09:00`);
    t.mock.timers.enable({ apis: ['Date'], now: start - 1000 });
    const eve = (await ask('안녕하세요')).system;
    assert.ok(eve[1].text.includes(`- ${name} — 시행 예정(${label}부터).`));
    assert.ok(!eve[1].text.includes(`- ${name} — 시행 중`));
    t.mock.timers.setTime(start);
    const day = (await ask('안녕하세요')).system;
    assert.ok(day[1].text.includes(`- ${name} — 시행 중(${label}부터).`));
    assert.ok(!day[1].text.includes(`- ${name} — 시행 예정`));
    // 캐시되는 앞 블록에는 시행 전 항목의 날짜가 남아 있지 않다
    assert.ok(!eve[0].text.includes(label));
  });
}

test('재정신청을 심리하는 법원이 2027. 2. 5. 전날과 당일에 바뀐다', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2027-02-04T23:59:59+09:00') });
  const eve = (await ask('재정신청은 어디에 내요?')).system[1].text;
  assert.ok(eve.includes('지금은 고등법원이 심리한다.'));
  assert.ok(!eve.includes('지금은 지방법원 본원 합의부가 심리한다.'));
  t.mock.timers.setTime(Date.parse('2027-02-05T00:00:00+09:00'));
  const day = (await ask('재정신청은 어디에 내요?')).system[1].text;
  assert.ok(day.includes('지금은 지방법원 본원 합의부가 심리한다.'));
  assert.ok(!day.includes('지금은 고등법원이 심리한다.'));
});

test('날짜 비교를 모델에 맡기지 않고, 경향·통계와 불송치·불기소 혼동을 막는다', async () => {
  const sys = (await ask('안녕하세요')).system[0].text;
  assert.ok(sys.includes('시행 여부는 날짜를 견주어 판단하지 말고'));
  assert.ok(!sys.includes('시행일은 맨 뒤에 주어지는 [오늘 날짜]와 비교한다'));
  assert.ok(sys.includes('경향이나 통계를 말하지 않는다'));
  assert.ok(sys.includes('불송치와 불기소는 다르다'));
});

test('모르는 금액 규칙이 들어 있다', async () => {
  const r = await ask('안녕하세요');
  assert.ok(r.system[0].text.includes('여기에 없으면 어림해서라도 숫자를 말하지 않는다'));
});

test('AI냐고 물었을 때의 답에서 AI라는 말을 지우지 않는다', async () => {
  fakeReply = '[기본] 네, 저는 상담 챗봇 다인이에요. 답변에는 생성형 AI를 사용하고 있어요.';
  const r = await ask('너 AI야?');
  assert.ok(r.body.reply.includes('생성형 AI를 사용하고 있어요'));
});

test('채팅 창에 고지 문장이 있다', () => {
  const js = fs.readFileSync(path.join(ROOT, 'js/dain-chat.js'), 'utf8');
  assert.ok(js.includes('이 채팅은 법률상담이 아니라 자료와 사무실 안내 등을 돕는 챗봇입니다. 답변에는 생성형 AI를 사용합니다.'));
});

test('대화만으로는 접수·문자 쪽 주소를 부르지 않는다', async () => {
  await ask('제 번호는 010-0000-0000이에요');
  assert.strictEqual(fetchCalls, 0);
  const src = fs.readFileSync(path.join(ROOT, 'api/chat.js'), 'utf8');
  assert.ok(!/reserve|solapi|lead-inbox/i.test(src));
});
