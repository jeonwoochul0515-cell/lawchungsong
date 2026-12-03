// 방문자가 처음 사이트에 들어온 경로(광고 키워드·검색어·유입처)를 저장해 상담 신청 시 함께 보내는 스크립트
(function () {
    'use strict';

    var KEY = 'cs_attr';           // 첫 방문 정보 (한 번 저장하면 덮어쓰지 않음)
    var LAST_KEY = 'cs_attr_last'; // 마지막 방문 정보 (재방문 경로 파악용)
    var VID_KEY = 'cs_vid';        // 방문자 식별자 — 행동 기록(visits)과 접수(leads)를 이어준다

    // 방문자 식별자. 개인을 특정하지 않는 무작위 값이고, 같은 브라우저의 방문을 묶어
    // "이 검색어로 온 사람이 어디까지 읽고 접수를 했는가"를 세는 데만 쓴다.
    function visitorId() {
        try {
            var v = localStorage.getItem(VID_KEY);
            if (v) return v;
            var a = new Uint8Array(12);
            (window.crypto || window.msCrypto).getRandomValues(a);
            v = Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
            localStorage.setItem(VID_KEY, v);
            return v;
        } catch (e) { return ''; }
    }

    // 네이버 검색광고 자동추적 파라미터 + 일반 UTM + 구글/메타 클릭 ID
    var TRACK_PARAMS = [
        'n_query',        // 실제 검색한 말 — 가장 중요
        'n_keyword',      // 입찰한 키워드
        'n_keyword_id',
        'n_ad_group',
        'n_campaign_type',
        'n_media',
        'n_rank',
        'n_ad',
        'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content',
        'gclid', 'fbclid',
        // 구글 광고 클릭 표시 — 아이폰 앱·웹(gbraid·wbraid)과 구글이 붙이는 광고 출처(gad_source·gad_campaignid).
        // gclid만 받으면 이 값만 달고 온 구글 광고 클릭이 구글 자연 검색으로 섞인다(2026-12-03).
        'gbraid', 'wbraid', 'gad_source', 'gad_campaignid'
    ];

    function collect() {
        var params = new URLSearchParams(location.search);
        var data = {};
        for (var i = 0; i < TRACK_PARAMS.length; i++) {
            var v = params.get(TRACK_PARAMS[i]);
            if (v) data[TRACK_PARAMS[i]] = String(v).slice(0, 100);
        }
        data.ref = (document.referrer || '').slice(0, 200);
        data.landing = (location.pathname + location.search).slice(0, 200);
        data.at = new Date().toISOString().slice(0, 16).replace('T', ' ');
        return data;
    }

    // 광고 표시(네이버 광고 검색어·키워드, 캠페인, 구글 광고 클릭 표시)가 있는 기록인가 — 서버 요약(_attr)의 광고 판정과 같은 기준
    function isAd(x) {
        if (!x || typeof x !== 'object') return false;
        if (x.n_query || x.n_keyword || x.utm_campaign || x.gclid || x.gbraid || x.wbraid || x.gad_source || x.gad_campaignid) return true;
        return /google/i.test(x.utm_source || '') && /^(cpc|ppc|paid)/i.test(x.utm_medium || '');
    }

    // 이번 화면이 같은 방문의 새로고침·뒤로/앞으로로 열렸는가 — 브라우저 탐색 종류로 가린다.
    // 검색엔진 리퍼러는 보통 앞부분(https://search.naver.com/)만 남아, 며칠 뒤 자연 검색으로 다시 온 방문도 리퍼러가 같다.
    // 탐색 종류를 알 수 없는 옛 브라우저는 종전처럼 리퍼러만으로 판단한다(2026-12-03).
    function sameVisitNav() {
        try {
            var e = performance.getEntriesByType('navigation')[0];
            if (!e || !e.type) return true;
            return e.type === 'reload' || e.type === 'back_forward';
        } catch (err) { return true; }
    }

    function save() {
        var now;
        try {
            now = collect();
            // 광고 파라미터도 없고 외부 유입도 아니면(직접 방문·내부 이동) 기록할 가치가 없다
            var hasSignal = Object.keys(now).some(function (k) {
                return k !== 'ref' && k !== 'landing' && k !== 'at';
            });
            var external = now.ref && now.ref.indexOf(location.hostname) === -1;
            if (!hasSignal && !external && localStorage.getItem(KEY)) return;

            // 광고로 들어온 뒤 새로고침하면 주소의 광고 표시는 없는데 리퍼러는 그대로라, 같은 방문이 광고 아닌 기록으로 덮였다.
            // 저장된 마지막 방문이 광고이고 이번 기록엔 광고 표시가 없으며 리퍼러가 같고, 새로고침·뒤로/앞으로로 연 화면이면
            // 같은 방문으로 보고 그대로 둔다(2026-12-03). 새로 들어온 탐색(navigate)이면 리퍼러가 같아도 새 방문으로 기록한다.
            var prev = null;
            try { prev = JSON.parse(localStorage.getItem(LAST_KEY) || 'null'); } catch (e) { prev = null; }
            var sameAdVisit = prev && isAd(prev) && !isAd(now) && prev.ref === now.ref && sameVisitNav();
            if (!sameAdVisit) localStorage.setItem(LAST_KEY, JSON.stringify(now));
            if (!localStorage.getItem(KEY)) localStorage.setItem(KEY, JSON.stringify(now));
        } catch (e) {
            // 시크릿 모드 등 저장소 차단 시 조용히 포기 — 상담 신청 자체는 막지 않는다
        }
    }

    // 이 브라우저의 몇 번째 방문인가 — 브라우저 세션(탭 묶음)마다 한 번만 1씩 올린다
    var VISIT_KEY = 'cs_visit_no';
    var VISIT_FLAG = 'cs_visit_counted';
    function countVisit() {
        try {
            var n = parseInt(localStorage.getItem(VISIT_KEY) || '0', 10) || 0;
            if (!sessionStorage.getItem(VISIT_FLAG)) {
                n += 1;
                localStorage.setItem(VISIT_KEY, String(n));
                sessionStorage.setItem(VISIT_FLAG, '1');
            }
        } catch (e) { /* 저장소 차단 시 방문 수는 비워 둔다 */ }
    }

    // 상담 폼에서 호출해 서버로 보낼 유입 정보를 얻는다
    window.getAttribution = function () {
        var out = {};
        try {
            var visitNo = parseInt(localStorage.getItem(VISIT_KEY) || '0', 10);
            if (visitNo > 0) out.visitNo = visitNo;
            var first = localStorage.getItem(KEY);
            var last = localStorage.getItem(LAST_KEY);
            if (first) out.first = JSON.parse(first);
            if (last) out.last = JSON.parse(last);
            out.current = collect();
            out.vid = visitorId();
        } catch (e) { /* 저장소 접근 불가 시 빈 값 */ }
        return out;
    };
    window.getVisitorId = visitorId;

    save();
    countVisit();
})();
