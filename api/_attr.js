// 접수 유입경로 한 줄 요약 — 예약폼(attribution.js)·다인 챗봇(dain-chat.js)이 보낸 방문 기록을 접수함 「유입」 칸과 사무실 문자용으로 만든다

const clip = (s, n) => String(s == null ? '' : s).trim().slice(0, n);
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

// 구글 광고 클릭 표시 — 자동 태그(gclid), 아이폰 앱·웹(gbraid·wbraid), 구글이 붙이는 광고 출처(gad_source·gad_campaignid),
// 또는 손으로 단 utm(google + cpc). 하나라도 있으면 구글 광고로 센다(2026-12-03).
function isGoogleAd(a) {
  if (a.gclid || a.gbraid || a.wbraid || a.gad_source || a.gad_campaignid) return true;
  return /google/i.test(String(a.utm_source || '')) && /^(cpc|ppc|paid)/i.test(String(a.utm_medium || ''));
}

// 광고를 눌러 들어온 방문인가 — 네이버 광고(검색어·키워드), 캠페인 표시, 구글 광고 클릭 표시
function hasAd(x) {
  return Boolean(x.n_query || x.n_keyword || x.utm_campaign || isGoogleAd(x));
}

// 마지막 방문 광고는 접수 시점 기준 이 날수 안의 기록만 믿는다 — 몇 달 전 광고 기록이 오늘 자연 검색으로 온
// 손님을 광고 손님으로 적지 않게 한다(2026-12-03 대표 결정).
const LAST_AD_MAX_DAYS = 30;

// attribution.js의 at(UTC "YYYY-MM-DD HH:MM" 또는 ISO)과 접수 시각(UTC "YYYY-MM-DD HH:MM:SS")을 밀리초로 바꾼다. 모양이 다르면 NaN.
function utcMs(v) {
  const m = typeof v === 'string' ? /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})(:\d{2}(?:\.\d{1,3})?)?Z?$/.exec(v.trim()) : null;
  return m ? Date.parse(`${m[1]}T${m[2]}${m[3] || ':00'}Z`) : NaN;
}

// 마지막 방문 기록이 접수 시점(receivedAt — 밀리초나 UTC 시각 문자열, 없으면 지금) 앞뒤 30일 안인가.
// at이 없거나 깨졌으면 아니다.
function lastFresh(last, receivedAt) {
  const t = utcMs(last.at);
  const r = typeof receivedAt === 'number' ? receivedAt : utcMs(receivedAt);
  const base = Number.isFinite(r) ? r : Date.now();
  return Number.isFinite(t) && Math.abs(base - t) <= LAST_AD_MAX_DAYS * 86400000;
}

// 접수함·사무실 문자 「검색어」 칸 — 이번 방문 → 마지막 방문 → 첫 방문 순으로 처음 나오는 실제 검색어(n_query·utm_term).
// 마지막 방문은 요약과 같은 기준(접수 시점 30일 안)일 때만 본다 — 석 달 전 광고 검색어가 문자에 찍히지 않게(2026-12-03).
function attrQuery(raw, receivedAt) {
  try {
    const attr = obj(typeof raw === 'string' ? JSON.parse(raw) : raw);
    const last = obj(attr.last);
    const one = (r) => String(r.n_query || r.utm_term || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    return one(obj(attr.current)) || (lastFresh(last, receivedAt) ? one(last) : '') || one(obj(attr.first));
  } catch {
    return '';
  }
}

// receivedAt은 접수 시각 — 저장된 접수를 나중에 다시 요약할 때 넘긴다. 없으면 지금을 접수 시각으로 본다.
// 어떤 값이 와도 예외를 내지 않는다 — 요약이 깨져도 접수 자체는 막지 않는다.
function summarizeAttr(attr, receivedAt) {
  try {
    return summarize(attr, receivedAt);
  } catch (e) {
    return '기록 없음';
  }
}

function summarize(attr, receivedAt) {
  if (!attr || typeof attr !== 'object' || Array.isArray(attr)) return '기록 없음';
  // 보내는 쪽이 두 가지다.
  //  - 예약폼(attribution.js): {first, last, current} 중첩
  //  - 다인 챗봇(dain-chat.js): {n_query, ref, at} 평평한 객체
  // 평평한 것을 중첩으로만 읽으면 전부 "직접 방문"으로 찍힌다(2026-09-15 실제로 그랬다).
  const flat = !attr.first && !attr.current && !attr.last;
  const first = flat ? attr : obj(attr.first);
  const current = flat ? {} : obj(attr.current);
  const last = flat ? {} : obj(attr.last);
  // 예전에는 첫 방문만 읽었다. 손님이 예전에 한 번이라도 들어온 적 있으면 첫 방문이 그때 것으로 굳어 있어
  // (attribution.js가 첫 방문을 덮어쓰지 않는다), 이번에 돈 낸 광고 클릭이 자연 검색으로 기록됐다.
  // 첫 방문이 광고가 아니고 이번 방문이 광고면 이번 방문을 읽는다(2026-12-03). 첫 방문이 광고면 종전처럼 첫 방문.
  const firstSeen = Object.keys(first).length > 0;
  const adNow = !hasAd(first) && hasAd(current);
  // 광고로 들어온 뒤 사이트 안에서 다른 쪽으로 옮겨 접수하면 이번 방문(current)엔 광고 표시가 없고
  // 마지막 방문 기록(cs_attr_last)에만 남는다. 그때는 마지막 방문을 읽는다(2026-12-03).
  // 단 그 기록이 접수 시점 30일 안일 때만 — at이 없거나 깨졌거나 더 오래됐으면 종전처럼 읽지 않는다.
  const adLast = !hasAd(first) && !adNow && hasAd(last) && lastFresh(last, receivedAt);
  const a = adNow ? current : adLast ? last : !firstSeen ? current : first;
  const parts = [];
  if ((adNow || adLast) && firstSeen) parts.push('재방문(처음엔 광고 아님)');

  if (a.n_query) parts.push(`검색어 "${clip(a.n_query, 40)}"`);
  if (a.n_keyword) parts.push(`광고키워드 "${clip(a.n_keyword, 40)}"`);
  if (a.utm_campaign) parts.push(`캠페인 ${clip(a.utm_campaign, 30)}`);

  // 구글 광고 클릭은 리퍼러가 자연 검색과 똑같이 google.com이라, 클릭 표시로 먼저 가른다(2026-12-03).
  if (isGoogleAd(a)) {
    parts.unshift('구글 광고');
  } else if (!parts.length) {
    const ref = clip(a.ref, 120);
    if (!ref) parts.push('직접 방문 또는 즐겨찾기');
    else if (/naver/i.test(ref)) parts.push('네이버 (검색·블로그 등)');
    else if (/google/i.test(ref)) parts.push('구글 검색');
    else if (/daum|kakao/i.test(ref)) parts.push('다음·카카오');
    else if (/chatgpt|perplexity|claude|gemini|copilot/i.test(ref)) parts.push('AI 검색');
    else parts.push(ref);
  } else if (a.utm_source || a.n_media) {
    parts.unshift(clip(a.utm_source || a.n_media, 20) + ' 광고');
  }

  // 최초 방문 시각은 광고 방문을 골랐어도 첫 방문 기록에서 읽는다
  // 첫 방문 기록이 없으면 「최초 방문」 줄을 뺀다 — 마지막 광고 시각이 최초 방문처럼 찍히지 않게(2026-12-03)
  const firstAt = firstSeen ? first.at || a.at : undefined;
  if (a.landing) parts.push(`처음 본 페이지 ${clip(a.landing, 60)}`);
  if (firstAt) parts.push(`최초 방문 ${clip(firstAt, 20)}`);

  // 첫 방문과 신청 시점이 다르면 재방문 후 신청한 것 — 검토 기간이 있었다는 뜻
  // (평평한 구조에는 비교할 두 시점이 없으므로 건너뛴다)
  if (firstAt && current.at && String(firstAt).slice(0, 10) !== String(current.at).slice(0, 10)) {
    parts.push('※ 다른 날 다시 방문해 신청');
  }
  return parts.join(' · ');
}

module.exports = { summarizeAttr, isGoogleAd, attrQuery };
