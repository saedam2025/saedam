/* 방과후 플랫폼 체험 — e리플렛 자료와 쪽 그리기.
 * 가상의 '새담초등학교' 방과후학교가 낸 안내문·특강 안내·신규 부서 소개·수강신청 가이드 등을 실제 리플렛처럼 보여 준다.
 * 모든 학교·교사·금액·전화는 가상이다. 사진은 아이들 일러스트와 수업 소품으로 꾸민 그림이다.
 * 사용: platform_demo.js 가 window.DM_LEAFLETS.list / cover(l) / page(l, p) 를 쓴다. (강사 얼굴 그림은 window.DM_AVATAR)
 */
(function () {
  'use strict';

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function av(look) { return window.DM_AVATAR ? window.DM_AVATAR(look) : ''; }
  function won(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '원'; }
  var DN = { 1: '월', 2: '화', 3: '수', 4: '목', 5: '금' };
  function dayText(days) { return days.map(function (d) { return DN[d]; }).join('·'); }

  /* ------------------------------------------------------------------ 색 */
  var THEMES = {
    sun: { bg: 'linear-gradient(160deg,#fde68a,#fbbf24)', fg: '#3b2a05', dot: '#f59e0b', accent: '#d97706', soft: '#fff6dd' },
    sky: { bg: 'linear-gradient(160deg,#5b86ee,#2f4fd0)', fg: '#ffffff', dot: '#93c5fd', accent: '#2f4fd0', soft: '#e9f0ff' },
    mint: { bg: 'linear-gradient(160deg,#c9f7dc,#6ee7b7)', fg: '#064e3b', dot: '#34d399', accent: '#059669', soft: '#e3f8ee' },
    coral: { bg: 'linear-gradient(160deg,#fecdd3,#fb7185)', fg: '#4c0519', dot: '#fda4af', accent: '#e11d48', soft: '#ffe9ec' },
    violet: { bg: 'linear-gradient(160deg,#cdbffd,#8b5cf6)', fg: '#ffffff', dot: '#ddd6fe', accent: '#7c3aed', soft: '#f0eaff' },
    navy: { bg: 'linear-gradient(160deg,#3a52a8,#14204f)', fg: '#ffffff', dot: '#60a5fa', accent: '#1d4ed8', soft: '#e7ebf7' }
  };

  /* ------------------------------------------------------------------ 아이들 · 사진 장면 */
  var KIDS = [
    { skin: '#f6d5c1', hair: '#2d2118', style: 'short', shirt: '#f59e0b', bg: ['#fff4d6', '#ffe8a3'] },
    { skin: '#f8dcc9', hair: '#4a3328', style: 'bob', shirt: '#ec4899', bg: ['#ffe4f1', '#ffd0e6'] },
    { skin: '#f3cdb6', hair: '#1f1a17', style: 'short', shirt: '#3a78d6', bg: ['#dfe9ff', '#c3d6ff'] },
    { skin: '#f6d5c1', hair: '#5a3b2a', style: 'long', shirt: '#16a34a', bg: ['#dcf7e4', '#bdecc9'] },
    { skin: '#f0c7ad', hair: '#2a1d16', style: 'bob', shirt: '#7c3aed', bg: ['#eae1ff', '#d4c6ff'] },
    { skin: '#f8dcc9', hair: '#3a2a20', style: 'short', shirt: '#0d9488', bg: ['#d5f5f1', '#b3ebe4'] }
  ];
  // 장면 이름 → 소품 아이콘, 배경색 두 가지, 등장하는 아이들(KIDS 번호)
  var SCENES = {
    group: { icon: 'fa-star', c: ['#dbe7ff', '#a9c3f7'], kids: [2, 1, 0] },
    violin: { icon: 'fa-music', c: ['#dbe7ff', '#9db9f2'], kids: [3, 0] },
    abacus: { icon: 'fa-calculator', c: ['#ffe9c7', '#f7c46b'], kids: [1, 4] },
    cook: { icon: 'fa-utensils', c: ['#ffe0e6', '#f59ab0'], kids: [2, 5] },
    essay: { icon: 'fa-book-open', c: ['#d7f3ee', '#86d6c9'], kids: [4, 0] },
    robot: { icon: 'fa-robot', c: ['#e5dcff', '#b39cf5'], kids: [5, 1] },
    dance: { icon: 'fa-headphones', c: ['#ffd9ef', '#f59ad0'], kids: [1, 3, 2] },
    coding: { icon: 'fa-laptop-code', c: ['#d6e8ff', '#86b4f0'], kids: [0, 4] },
    art: { icon: 'fa-palette', c: ['#fff0c9', '#f6c85f'], kids: [3, 2] },
    chess: { icon: 'fa-chess-knight', c: ['#e4e8ef', '#aab4c5'], kids: [5, 0] },
    science: { icon: 'fa-flask', c: ['#d9f5e3', '#7fd6a3'], kids: [0, 3] },
    sports: { icon: 'fa-futbol', c: ['#dcf7d6', '#8fd67d'], kids: [2, 5, 4] },
    drama: { icon: 'fa-masks-theater', c: ['#ffe3d6', '#f5a77f'], kids: [4, 1] },
    snow: { icon: 'fa-snowflake', c: ['#e3f1ff', '#9fcdf5'], kids: [1, 2, 3] },
    class: { icon: 'fa-chalkboard', c: ['#e8eefc', '#b4c6ef'], kids: [0, 1, 2] },
    safe: { icon: 'fa-shield-heart', c: ['#e1ecff', '#94b4f0'], kids: [3, 5] },
    care: { icon: 'fa-mug-hot', c: ['#fff0dc', '#f2c690'], kids: [4, 2] },
    open: { icon: 'fa-people-roof', c: ['#fff1cf', '#f4cf6e'], kids: [5, 3, 0] }
  };
  // 실사 사진: static/demo/photos/<장면>.jpg 파일을 넣고 아래 목록에 장면 이름을 적으면 일러스트 위에 사진이 덮인다.
  // 목록에 없는 장면은 지금처럼 일러스트로 나온다(파일이 없어서 생기는 404를 막으려고 목록으로 관리).
  // 사진은 AI로 만든 가상 장면이어야 한다(실제 아이 얼굴 사진 금지). 장면 이름: SCENES 의 키와 같다.
  var PHOTOS = [];
  var PHOTO_BASE = '/static/demo/photos/';
  function photo(kind, cap, tall) {
    var s = SCENES[kind] || SCENES.group;
    var real = PHOTOS.indexOf(kind) >= 0 ? '<img class="real" src="' + PHOTO_BASE + kind + '.jpg" alt="" loading="lazy" onerror="this.remove()">' : '';
    return '<figure class="ph' + (tall ? ' tall' : '') + (real ? ' has-real' : '') + '" style="--p1:' + s.c[0] + ';--p2:' + s.c[1] + '">' + real + '<span class="fl"></span><span class="wd"></span>' +
      '<span class="pr"><i class="fa-solid ' + s.icon + '"></i></span>' +
      s.kids.map(function (i, k) { return '<span class="k k' + k + '">' + av(KIDS[i]) + '</span>'; }).join('') +
      (cap ? '<figcaption>' + esc(cap) + '</figcaption>' : '') + '</figure>';
  }

  /* ------------------------------------------------------------------ 강사 얼굴(이름으로 정해 늘 같은 모습) */
  function teacherLook(name) {
    var h = 0, i;
    for (i = 0; i < name.length; i++) { h = (h * 31 + name.charCodeAt(i)) % 9973; }
    var skins = ['#f6d5c1', '#f8dcc9', '#f3cdb6', '#f0c7ad'], hairs = ['#2d2118', '#3a2a20', '#4a3328', '#241a15'],
      shirts = ['#33518f', '#26324f', '#b8456b', '#2f6f5e', '#7a4fb3', '#b3641f'], bgs = [['#dfe9ff', '#f4f7ff'], ['#ffe4ec', '#fff6f8'], ['#e3f8ee', '#f4fcf8'], ['#fff3d6', '#fffaf0']];
    return { skin: skins[h % 4], hair: hairs[(h >> 2) % 4], style: ['long', 'bob', 'short'][h % 3], shirt: shirts[h % 6], bg: bgs[(h >> 1) % 4] };
  }

  /* ------------------------------------------------------------------ 가상 프로그램 (강좌 체험 화면과 같은 자료) */
  var PROGRAMS = {
    violin: { name: '바이올린 초급 A', short: '바이올린', icon: 'fa-music', color: '#3a78d6', grade: '1~3학년', days: [1, 3, 4], time: '14:45~15:45', cap: 12, fee: 40000, mat: '악기 대여 월 8,000원', teacher: '정하은', bio: '음악교육과 졸업 · 경력 6년', room: '후관 2층 음악실' },
    abacus: { name: '주산암산 A', short: '주산암산', icon: 'fa-calculator', color: '#d97706', grade: '1~4학년', days: [1, 3], time: '15:00~16:00', cap: 15, fee: 32000, mat: '교재비 학기 12,000원', teacher: '강수연', bio: '수학과 졸업 · 경력 11년', room: '후관 1층 방과후교실1' },
    cook: { name: '쿠킹클래스 A', short: '쿠킹', icon: 'fa-utensils', color: '#e11d48', grade: '2~6학년', days: [2, 5], time: '15:00~16:30', cap: 12, fee: 48000, mat: '재료비 월 20,000원', teacher: '한유진', bio: '식품영양학 전공 · 경력 7년', room: '후관 1층 방과후교실2' },
    essay: { name: '독서논술 A', short: '독서논술', icon: 'fa-book-open', color: '#0d9488', grade: '2~5학년', days: [3], time: '14:30~15:30', cap: 14, fee: 30000, mat: '교재비 학기 15,000원', teacher: '최은서', bio: '국어교육과 졸업 · 경력 9년', room: '후관 1층 방과후교실3' },
    robot: { name: '로봇과학 A', short: '로봇과학', icon: 'fa-robot', color: '#7c3aed', grade: '3~6학년', days: [2, 4], time: '15:00~16:00', cap: 12, fee: 45000, mat: '로봇 키트 학기 35,000원', teacher: '이도윤', bio: '전자공학 전공 · 경력 5년', room: '후관 2층 과학실' },
    dance: { name: '방송댄스', short: '방송댄스', icon: 'fa-headphones', color: '#ec4899', grade: '3~6학년', days: [3], time: '15:00~16:00', cap: 16, fee: 34000, mat: '준비물 없음', teacher: '오지후', bio: '실용무용 전공 · 경력 8년', room: '후관 2층 다목적실' },
    coding: { name: '코딩 입문', short: '코딩', icon: 'fa-laptop-code', color: '#2563eb', grade: '3~6학년', days: [4], time: '15:00~16:00', cap: 14, fee: 35000, mat: '교재비 학기 10,000원', teacher: '윤서진', bio: '컴퓨터공학 전공 · 경력 4년', room: '후관 2층 방과후교실4' },
    art: { name: '창의미술 B', short: '창의미술', icon: 'fa-palette', color: '#f59e0b', grade: '1~6학년', days: [5], time: '14:30~16:00', cap: 16, fee: 36000, mat: '재료비 월 15,000원', teacher: '박서연', bio: '시각디자인 전공 · 경력 10년', room: '후관 2층 미술실' },
    chess: { name: '보드게임·체스', short: '체스', icon: 'fa-chess-knight', color: '#475569', grade: '1~6학년', days: [5], time: '15:00~16:00', cap: 16, fee: 28000, mat: '준비물 없음', teacher: '임도현', bio: '체스 지도사 · 경력 6년', room: '후관 2층 방과후교실5' }
  };
  var ALL = ['violin', 'abacus', 'cook', 'essay', 'robot', 'dance', 'coding', 'art', 'chess'];

  /* ------------------------------------------------------------------ 겨울방학 특강 */
  var SPECIALS = [
    { name: '코딩 캠프', icon: 'fa-laptop-code', color: '#2563eb', grade: '3~6학년', when: '1/4(월)~1/8(금)', time: '10:00~12:00', cap: 16, fee: 50000, teacher: '윤서진', desc: '블록 코딩으로 나만의 게임을 만들어요.' },
    { name: '영어 연극 캠프', icon: 'fa-masks-theater', color: '#ea580c', grade: '3~6학년', when: '1/4(월)~1/8(금)', time: '13:00~15:00', cap: 14, fee: 48000, teacher: '서지원', desc: '짧은 영어 연극을 함께 만들어 무대에 올려요.' },
    { name: '과학 실험 탐험대', icon: 'fa-flask', color: '#16a34a', grade: '2~4학년', when: '1/11(월)~1/15(금)', time: '10:00~12:00', cap: 16, fee: 45000, teacher: '이도윤', desc: '화산·슬라임·전기 회로 실험을 직접 해 봐요.' },
    { name: '미니 쉐프 쿠킹데이', icon: 'fa-utensils', color: '#e11d48', grade: '2~6학년', when: '1/11(월)~1/15(금)', time: '13:00~15:00', cap: 14, fee: 55000, teacher: '한유진', desc: '재료비 포함. 매일 새로운 요리를 만들어요.' },
    { name: '창의 메이커 미술', icon: 'fa-palette', color: '#d97706', grade: '1~6학년', when: '1/18(월)~1/22(금)', time: '10:00~12:00', cap: 16, fee: 40000, teacher: '박서연', desc: '버려지는 재료로 근사한 작품을 만들어요.' },
    { name: '신나는 체육놀이', icon: 'fa-futbol', color: '#0d9488', grade: '1~3학년', when: '1/18(월)~1/22(금)', time: '10:00~11:30', cap: 20, fee: 35000, teacher: '문태호', desc: '운동장에서 몸을 쓰며 친구와 함께 뛰어놀아요.' }
  ];

  /* ------------------------------------------------------------------ 쪽 만들기 도우미 */
  function contact(rows) { return { t: 'contact', h: '문의처', rows: rows }; }
  var CONTACT_ROWS = [['fa-user', '담당', '방과후부 선생님'], ['fa-phone', '전화', '교무실 내선 120'], ['fa-clock', '운영', '평일 09:00 ~ 17:00'], ['fa-location-dot', '위치', '후관 2층 방과후 사무실']];

  /* ------------------------------------------------------------------ 리플렛 자료 */
  var LEAFLETS = [
    /* ---- 4분기 ---- */
    { id: 'l41', q: 4, month: '12월', issue: '2026. 12. 14.', title: '2027학년도 1학기 방과후학교 안내문', short: '1학기\n안내문', theme: 'sun', icon: 'fa-school', isNew: true, pages: [
      { t: 'cover', kicker: '2027학년도 1학기', title: '방과후학교\n수강 안내문', sub: '배움이 즐거운 오후, 새담초등학교가 함께해요', photo: 'group' },
      { t: 'letter', h: '학부모님께 드리는 안내', to: '학부모님께', paras: [
        '학부모님 안녕하십니까? 학교 교육활동에 보내 주시는 따뜻한 관심과 협조에 감사드립니다.',
        '2027학년도 1학기 방과후학교 프로그램을 아래와 같이 안내드리오니, 자녀의 흥미와 적성에 맞는 과목을 신청해 주시기 바랍니다.',
        '이번 학기에는 로봇과학·방송댄스·코딩 입문 등 새 부서가 열리고, 수업 출석은 교실 QR로 확인해 학부모님께 바로 알려 드립니다.'],
        callout: ['신청 기간', '2027년 2월 15일(월) ~ 2월 26일(금) · 신청서는 담임 선생님께 제출'], date: '2026년 12월 14일', by: '새담초등학교장' },
      { t: 'programs', h: '운영 프로그램 (9개 부서)', lead: '학년과 요일·시간을 확인해 주세요.', keys: ALL },
      { t: 'timetable', h: '요일별 시간표', lead: '요일마다 수업 시작 시각이에요.', keys: ALL },
      { t: 'gallery', h: '이렇게 수업해요', lead: '지난 학기 수업 모습을 담았어요.', items: [{ k: 'violin', c: '바이올린' }, { k: 'cook', c: '쿠킹클래스' }, { k: 'robot', c: '로봇과학' }, { k: 'dance', c: '방송댄스' }] },
      { t: 'teachers', h: '강사진 소개', lead: '검증된 전문 강사님이 수업해요.', keys: ALL },
      { t: 'fees', h: '수강료 안내', keys: ALL, notes: ['수강료는 매월 말일에 자동이체로 납부해요. 교재·재료비는 첫 달에 함께 납부해요.', '차상위·기초수급 가정은 수강료 지원 대상이에요. 담당 선생님께 문의해 주세요.', '중도 취소는 매월 25일까지 신청하면 다음 달부터 적용돼요.'] },
      { t: 'steps', h: '신청 방법', steps: [
        { icon: 'fa-book-open', t: '안내문 확인', d: '과목·요일·시간·수강료를 살펴봐요.' },
        { icon: 'fa-pen', t: '신청서 작성', d: '자녀 이름과 희망 과목을 적어요.' },
        { icon: 'fa-paper-plane', t: '신청서 제출', d: '기간 안에 담임 선생님께 제출해요.' },
        { icon: 'fa-bell', t: '배정 결과 확인', d: '결과와 첫 수업 안내가 알림으로 와요.' }],
        dates: [['신청 기간', '2/15(월)~2/26(금)'], ['배정 안내', '3/3(수)'], ['개강', '3/8(월)']] },
      { t: 'contact', h: '문의처', rows: CONTACT_ROWS, note: '※ 이 안내문은 체험용 가상 자료예요.' }] },

    { id: 'l42', q: 4, month: '12월', issue: '2026. 12. 10.', title: '2027 겨울방학 특강 안내', short: '겨울방학\n특강', theme: 'sky', icon: 'fa-snowflake', isNew: true, pages: [
      { t: 'cover', kicker: '2027 겨울방학', title: '신나는\n겨울방학 특강', sub: '방학 3주, 하루 2시간 집중 수업이에요', photo: 'snow' },
      { t: 'letter', h: '겨울방학 특강을 열어요', to: '학부모님께', paras: [
        '길고 알찬 겨울방학을 보낼 수 있도록 방학 중 특강반을 운영합니다.',
        '코딩·영어 연극·과학·쿠킹·미술·체육 등 6개 특강을 마련했어요. 급식은 제공되지 않으며, 점심은 가정에서 먹고 오는 오전·오후 수업으로 짰습니다.',
        '특강 출석도 교실 QR로 확인하고, 결석이나 지각이 있으면 바로 알려 드립니다.'],
        callout: ['신청 기간', '12월 14일(월) ~ 12월 23일(수) · 특강 기간 1월 4일 ~ 1월 22일'], date: '2026년 12월 10일', by: '새담초등학교장' },
      { t: 'specials', h: '특강 6종', lead: '기간별로 한 가지씩 고를 수 있어요.', items: SPECIALS },
      { t: 'gallery', h: '지난 방학 특강 모습', items: [{ k: 'coding', c: '코딩 캠프' }, { k: 'science', c: '과학 실험' }, { k: 'cook', c: '쿠킹데이' }, { k: 'drama', c: '영어 연극' }] },
      { t: 'steps', h: '신청과 일정', steps: [
        { icon: 'fa-hand-pointer', t: '특강 고르기', d: '같은 주에는 오전·오후 한 개씩 신청할 수 있어요.' },
        { icon: 'fa-pen', t: '신청서 제출', d: '담임 선생님께 신청서를 내 주세요.' },
        { icon: 'fa-won-sign', t: '수강료 납부', d: '배정 안내 후 3일 안에 납부해요.' }],
        dates: [['신청 기간', '12/14(월)~12/23(수)'], ['배정 안내', '12/28(월)'], ['특강 기간', '1/4(월)~1/22(금)']] },
      { t: 'check', h: '참여 전 확인해 주세요', lead: '안전하고 즐거운 특강을 위해 부탁드려요.', items: [
        ['fa-shoe-prints', '실내화와 물병을 챙겨 주세요.'],
        ['fa-utensils', '급식이 없어요. 오후 수업은 점심을 먹고 와요.'],
        ['fa-qrcode', '교실 앞 QR을 찍어 출석해요.'],
        ['fa-triangle-exclamation', '결석·지각은 담당 선생님께 미리 알려 주세요.'],
        ['fa-temperature-low', '체온 조절이 쉬운 겹옷을 입혀 주세요.']] },
      { t: 'contact', h: '문의처', rows: CONTACT_ROWS, note: '※ 이 안내문은 체험용 가상 자료예요.' }] },

    { id: 'l43', q: 4, month: '12월', issue: '2026. 12. 08.', title: '신규 개설 부서 소개', short: '신규 개설\n부서 소개', theme: 'mint', icon: 'fa-seedling', isNew: true, pages: [
      { t: 'cover', kicker: '2027학년도 1학기', title: '새로 문을 여는\n방과후 부서', sub: '로봇과학 · 방송댄스 · 코딩 입문', photo: 'robot' },
      { t: 'letter', h: '새 부서를 소개해요', to: '학부모님께', paras: [
        '학생 수요조사 결과를 바탕으로 3개 부서를 새로 개설합니다.',
        '신규 부서는 체험 수업 후 수강을 결정할 수 있도록 했어요. 아이가 직접 해 보고 고를 수 있습니다.'],
        callout: ['체험 수업', '2월 8일(월) ~ 2월 11일(목) · 후관 · 준비물 없음'], date: '2026년 12월 8일', by: '방과후학교 운영위원회' },
      { t: 'dept', key: 'robot', tagline: '블록으로 조립하고, 코딩으로 움직이는 나만의 로봇', learn: ['센서와 모터의 원리 이해하기', '조립 로봇 직접 만들기', '미션 코스 주행 대회 참가'] },
      { t: 'dept', key: 'dance', tagline: '음악에 맞춰 몸으로 표현하는 즐거운 시간', learn: ['인기 곡 안무 배우기', '리듬과 박자 익히기', '학예회 무대 발표'] },
      { t: 'dept', key: 'coding', tagline: '게임을 만들며 배우는 논리적 사고', learn: ['블록 코딩으로 게임 만들기', '순서·반복·조건 이해하기', '나만의 작품 발표'] },
      { t: 'steps', h: '체험 수업에 오세요', steps: [
        { icon: 'fa-calendar-check', t: '체험 일정 확인', d: '부서별 체험 수업 날짜를 살펴봐요.' },
        { icon: 'fa-face-smile', t: '직접 체험하기', d: '30분 동안 수업을 맛보고 가요.' },
        { icon: 'fa-pen', t: '마음에 들면 신청', d: '신청 기간 안에 신청서를 내요.' }],
        dates: [['로봇과학 체험', '2/8(월)'], ['방송댄스 체험', '2/10(수)'], ['코딩 체험', '2/11(목)']] },
      { t: 'contact', h: '문의처', rows: CONTACT_ROWS, note: '※ 이 안내문은 체험용 가상 자료예요.' }] },

    /* ---- 3분기 ---- */
    { id: 'l31', q: 3, month: '8월', issue: '2026. 08. 10.', title: '2학기 방과후 프로그램 안내', short: '2학기\n방과후', theme: 'coral', icon: 'fa-sun', pages: [
      { t: 'cover', kicker: '2026학년도 2학기', title: '방과후학교\n프로그램 안내', sub: '새 학기, 새로운 배움을 만나요', photo: 'class' },
      { t: 'letter', h: '2학기 운영 안내', to: '학부모님께', paras: [
        '즐거운 여름방학 보내셨는지요? 2학기 방과후학교 프로그램을 안내드립니다.',
        '1학기 만족도 조사 결과를 반영해 시간표를 조정하고, 인기가 많았던 부서의 정원을 늘렸습니다.'],
        callout: ['신청 기간', '8월 17일(월) ~ 8월 28일(금)'], date: '2026년 8월 10일', by: '새담초등학교장' },
      { t: 'programs', h: '2학기 운영 프로그램', keys: ['violin', 'abacus', 'cook', 'essay', 'art', 'chess'] },
      { t: 'contact', h: '문의처', rows: CONTACT_ROWS, note: '※ 이 안내문은 체험용 가상 자료예요.' }] },

    { id: 'l32', q: 3, month: '8월', issue: '2026. 08. 12.', title: '수강신청 가이드', short: '수강신청\n가이드', theme: 'violet', icon: 'fa-pen-to-square', pages: [
      { t: 'cover', kicker: '2026학년도 2학기', title: '수강신청\n이렇게 하세요', sub: '처음이어도 어렵지 않아요. 4단계로 끝나요', photo: 'open' },
      { t: 'steps', h: '신청은 4단계예요', steps: [
        { icon: 'fa-book-open', t: '프로그램 살펴보기', d: '안내문에서 학년·요일·시간·수강료를 확인해요.' },
        { icon: 'fa-pen', t: '신청서 쓰기', d: '자녀 이름, 학년·반, 희망 과목을 적어요. (최대 2과목)' },
        { icon: 'fa-paper-plane', t: '기간 안에 내기', d: '담임 선생님께 신청서를 제출해요.' },
        { icon: 'fa-bell', t: '결과 확인', d: '배정 결과와 첫 수업 안내가 알림으로 와요.' }],
        dates: [['신청 기간', '8/17(월)~8/28(금)'], ['배정·추첨', '8/31(월)'], ['개강', '9/7(월)']] },
      { t: 'check', h: '신청 전에 확인하세요', lead: '이것만 챙기면 실수 없이 신청할 수 있어요.', items: [
        ['fa-clock', '요일·시간이 겹치지 않는지 확인해요.'],
        ['fa-children', '희망 학년이 맞는지 확인해요.'],
        ['fa-wallet', '교재·재료비가 따로 드는 과목이 있어요.'],
        ['fa-users', '정원을 넘으면 추첨으로 배정해요.'],
        ['fa-phone', '연락 가능한 보호자 번호를 정확히 적어요.']] },
      { t: 'faq', h: '자주 묻는 질문', items: [
        ['두 과목을 들을 수 있나요?', '네, 요일·시간이 겹치지 않으면 최대 2과목까지 가능해요.'],
        ['추첨에서 떨어지면요?', '대기 순번을 알려 드리고, 빈자리가 나면 순서대로 연락드려요.'],
        ['중간에 그만둘 수 있나요?', '매월 25일까지 알려 주시면 다음 달부터 적용돼요.'],
        ['결석하면 수강료는요?', '보강이 가능한 경우 보강 수업으로 대체해요. 담당 강사님께 문의해 주세요.'],
        ['준비물은 어디서 확인하나요?', '수업 전 알림으로 안내하고, 강사 소개 화면에서도 볼 수 있어요.']] },
      { t: 'contact', h: '도움이 필요하면', rows: CONTACT_ROWS, note: '※ 이 안내문은 체험용 가상 자료예요.' }] },

    { id: 'l33', q: 3, month: '9월', issue: '2026. 09. 01.', title: '안전·이용 안내', short: '안전·이용\n안내', theme: 'navy', icon: 'fa-shield-heart', pages: [
      { t: 'cover', kicker: '방과후학교 이용 수칙', title: '안전하고\n즐거운 방과후', sub: '아이들을 위한 우리의 약속이에요', photo: 'safe' },
      { t: 'check', h: '우리의 안전 약속', lead: '학생과 학부모님 모두 함께 지켜 주세요.', items: [
        ['fa-qrcode', '교실 앞 QR로 출석해요. 출석은 학부모님께 바로 알려 드려요.'],
        ['fa-person-walking', '복도에서는 걸어 다니고, 뛰지 않아요.'],
        ['fa-door-open', '수업이 끝나면 교실 앞에서 보호자를 기다려요.'],
        ['fa-hand-holding-heart', '친구와 선생님께 예의 바르게 말해요.'],
        ['fa-bell', '결석·지각은 담당 선생님께 미리 알려 주세요.']] },
      { t: 'steps', h: '하원은 이렇게 해요', steps: [
        { icon: 'fa-flag-checkered', t: '수업 종료', d: '강사님과 함께 교실을 정리해요.' },
        { icon: 'fa-chair', t: '교실 앞 대기', d: '정해진 자리에서 보호자를 기다려요.' },
        { icon: 'fa-id-card', t: '보호자 확인', d: '등록된 보호자·지정 인원만 인계해요.' },
        { icon: 'fa-house', t: '안전하게 귀가', d: '하교 후에는 바로 집으로 가요.' }] },
      { t: 'faq', h: '자주 묻는 질문', items: [
        ['아이가 아플 때는요?', '보건실로 안내하고 바로 보호자께 연락드려요.'],
        ['다른 사람이 데리러 가도 되나요?', '미리 담당 선생님께 알려 주신 경우에만 가능해요.'],
        ['비가 오는 날 수업은?', '실내 수업은 그대로 진행하고, 체육 활동은 운동장 또는 다목적실에서 해요.']] },
      { t: 'contact', h: '문의처', rows: CONTACT_ROWS, note: '※ 이 안내문은 체험용 가상 자료예요.' }] },

    /* ---- 2분기 ---- */
    { id: 'l21', q: 2, month: '5월', issue: '2026. 05. 06.', title: '공개수업 안내', short: '공개수업\n안내', theme: 'sun', icon: 'fa-people-roof', pages: [
      { t: 'cover', kicker: '2026학년도 1학기', title: '방과후학교\n공개수업', sub: '우리 아이의 수업을 직접 보세요', photo: 'open' },
      { t: 'letter', h: '공개수업에 초대합니다', to: '학부모님께', paras: [
        '방과후학교 수업 모습을 직접 보실 수 있도록 공개수업을 엽니다.',
        '부서별로 15분 동안 진행하며, 사진과 영상은 수업 후 알림으로 안내드립니다. 편한 복장으로 오세요.'],
        date: '2026년 5월 6일', by: '방과후학교 운영위원회' },
      { t: 'info', h: '일정과 장소', rows: [['일시', '5/22(금) 14:45 ~ 16:00'], ['장소', '각 수업 교실'], ['대상', '방과후 수강 학생 학부모'], ['신청', '필요 없음 (자유 참관)'], ['주차', '학교 주차장 이용 가능']] },
      { t: 'check', h: '참관할 때 부탁드려요', items: [
        ['fa-volume-xmark', '수업 중에는 조용히 참관해 주세요.'],
        ['fa-camera', '다른 학생 촬영은 삼가 주세요.'],
        ['fa-shoe-prints', '실내화를 신고 입장해 주세요.']] },
      { t: 'contact', h: '문의처', rows: CONTACT_ROWS, note: '※ 이 안내문은 체험용 가상 자료예요.' }] },

    { id: 'l22', q: 2, month: '6월', issue: '2026. 06. 09.', title: '1학기 만족도 조사', short: '만족도\n조사', theme: 'mint', icon: 'fa-comment-dots', pages: [
      { t: 'cover', kicker: '2026학년도 1학기', title: '여러분의 의견이\n수업을 바꿔요', sub: '3분이면 끝나는 만족도 조사', photo: 'class' },
      { t: 'letter', h: '만족도 조사에 참여해 주세요', to: '학부모님께', paras: [
        '더 나은 방과후학교를 위해 1학기 운영 만족도를 조사합니다.',
        '응답 결과는 2학기 과목 구성과 강사 선정에 반영하며, 개인 응답은 공개되지 않습니다.'],
        date: '2026년 6월 9일', by: '방과후학교 운영위원회' },
      { t: 'steps', h: '참여 방법', steps: [
        { icon: 'fa-bell', t: '알림 받기', d: '조사 링크가 알림으로 와요.' },
        { icon: 'fa-list-check', t: '문항 답하기', d: '수업·강사·시설 만족도를 골라요. (약 3분)' },
        { icon: 'fa-circle-check', t: '제출하기', d: '마지막에 [제출]을 누르면 끝이에요.' }],
        dates: [['조사 기간', '6/9(화)~6/20(토)'], ['대상', '수강 학생 학부모'], ['소요', '약 3분']] },
      { t: 'contact', h: '문의처', rows: CONTACT_ROWS, note: '※ 이 안내문은 체험용 가상 자료예요.' }] },

    /* ---- 1분기 ---- */
    { id: 'l11', q: 1, month: '2월', issue: '2026. 02. 16.', title: '1학기 방과후 프로그램', short: '1학기\n방과후', theme: 'sky', icon: 'fa-graduation-cap', pages: [
      { t: 'cover', kicker: '2026학년도 1학기', title: '방과후학교\n프로그램 안내', sub: '새 학기를 즐겁게 시작해요', photo: 'group' },
      { t: 'letter', h: '새 학기 인사', to: '학부모님께', paras: [
        '새 학기를 맞아 방과후학교 프로그램을 안내드립니다.',
        '아이들이 학교에서 안전하게 배우고 놀 수 있도록 정성껏 운영하겠습니다.'],
        date: '2026년 2월 16일', by: '새담초등학교장' },
      { t: 'programs', h: '운영 프로그램', keys: ['violin', 'abacus', 'cook', 'essay', 'art', 'chess'] },
      { t: 'timetable', h: '요일별 시간표', keys: ['violin', 'abacus', 'cook', 'essay', 'art', 'chess'] },
      { t: 'contact', h: '문의처', rows: CONTACT_ROWS, note: '※ 이 안내문은 체험용 가상 자료예요.' }] },

    { id: 'l12', q: 1, month: '3월', issue: '2026. 03. 04.', title: '돌봄·늘봄 이용 안내', short: '돌봄·늘봄\n이용 안내', theme: 'violet', icon: 'fa-mug-hot', pages: [
      { t: 'cover', kicker: '2026학년도', title: '돌봄·늘봄\n이용 안내', sub: '학교가 아이를 따뜻하게 돌봐요', photo: 'care' },
      { t: 'letter', h: '이용 안내', to: '학부모님께', paras: [
        '맞벌이 가정 등 돌봄이 필요한 학생을 위해 돌봄교실을 운영합니다.',
        '방과후 프로그램과 연계해 하루를 알차게 보낼 수 있도록 도와드려요.'],
        date: '2026년 3월 4일', by: '새담초등학교장' },
      { t: 'info', h: '이용 정보', rows: [['이용 시간', '수업 종료 후 ~ 18:00'], ['장소', '후관 1층 돌봄교실'], ['대상', '1~3학년 우선, 정원 내 4~6학년'], ['간식', '오후 간식 제공'], ['신청', '학기 초 신청서 제출']] },
      { t: 'faq', h: '자주 묻는 질문', items: [
        ['방과후 수업과 같이 쓸 수 있나요?', '네, 방과후 수업이 끝난 뒤 돌봄교실로 이동해요.'],
        ['하원은 어떻게 하나요?', '등록된 보호자가 교실에서 인계받고, 출입은 QR로 확인해요.'],
        ['비용은 얼마인가요?', '학교 안내에 따르며 간식비는 별도예요.']] },
      { t: 'contact', h: '문의처', rows: CONTACT_ROWS, note: '※ 이 안내문은 체험용 가상 자료예요.' }] }
  ];

  /* ------------------------------------------------------------------ 쪽 그리기 */
  var R = {};
  R.letter = function (l, p) {
    return '<div class="pg-letter"><b class="to">' + esc(p.to) + '</b>' + p.paras.map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('') +
      (p.callout ? '<div class="pg-callout"><b>' + esc(p.callout[0]) + '</b> ' + esc(p.callout[1]) + '</div>' : '') + '<div class="sign"><span>' + esc(p.date) + '</span><b>' + esc(p.by) + '</b><i class="seal">직인</i></div></div>';
  };
  R.programs = function (l, p) {
    return '<ul class="pg-rows">' + p.keys.map(function (k) {
      var g = PROGRAMS[k];
      return '<li style="--c:' + g.color + '"><span class="ic"><i class="fa-solid ' + g.icon + '"></i></span><span class="tx"><b>' + esc(g.name) + '</b><em>' + g.grade + ' · 정원 ' + g.cap + '명</em></span><span class="wh"><b>' + dayText(g.days) + '</b><em>' + g.time.split('~')[0] + '</em></span></li>';
    }).join('') + '</ul>';
  };
  R.timetable = function (l, p) {
    var cols = [1, 2, 3, 4, 5].map(function (d) {
      var items = p.keys.map(function (k) { return PROGRAMS[k]; }).filter(function (g) { return g.days.indexOf(d) >= 0; })
        .sort(function (a, b) { return a.time < b.time ? -1 : 1; });
      return '<div class="col"><div class="hd">' + DN[d] + '</div>' + items.map(function (g) {
        return '<div class="ch" style="--c:' + g.color + '"><i class="fa-solid ' + g.icon + '"></i><b>' + esc(g.short) + '</b><em>' + g.time.split('~')[0] + '</em></div>';
      }).join('') + '</div>';
    }).join('');
    return '<div class="pg-tt">' + cols + '</div><p class="pg-foot">수업 시간은 과목마다 달라요. 아래 시각은 시작 시각이에요.</p>';
  };
  R.fees = function (l, p) {
    return '<table class="pg-fee"><thead><tr><th>과목</th><th>월 수강료</th><th>교재·재료비</th></tr></thead><tbody>' + p.keys.map(function (k) {
      var g = PROGRAMS[k];
      return '<tr><td><b>' + esc(g.short) + '</b><em>정원 ' + g.cap + '명</em></td><td>' + won(g.fee) + '</td><td>' + esc(g.mat.replace(/^(교재비|재료비|로봇 키트|악기 대여) ?/, '$1 ')) + '</td></tr>';
    }).join('') + '</tbody></table><ul class="pg-notes">' + (p.notes || []).map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul>';
  };
  R.steps = function (l, p) {
    var html = '<ol class="pg-steps">' + p.steps.map(function (s, i) {
      return '<li><span class="n">' + (i + 1) + '</span><span class="ic"><i class="fa-solid ' + s.icon + '"></i></span><span class="tx"><b>' + esc(s.t) + '</b><em>' + esc(s.d) + '</em></span></li>';
    }).join('') + '</ol>';
    if (p.dates) {
      html += '<div class="pg-dates">' + p.dates.map(function (d) { return '<div><em>' + esc(d[0]) + '</em><b>' + esc(d[1]) + '</b></div>'; }).join('') + '</div>';
    }
    return html;
  };
  R.faq = function (l, p) {
    return '<div class="pg-faq">' + p.items.map(function (it) {
      return '<div><b><i>Q</i>' + esc(it[0]) + '</b><p><i>A</i>' + esc(it[1]) + '</p></div>';
    }).join('') + '</div>';
  };
  R.check = function (l, p) {
    return '<ul class="pg-check">' + p.items.map(function (it) {
      return '<li><span class="ic"><i class="fa-solid ' + it[0] + '"></i></span><span>' + esc(it[1]) + '</span></li>';
    }).join('') + '</ul>';
  };
  R.specials = function (l, p) {
    return '<div class="pg-sp">' + p.items.map(function (s) {
      return '<div style="--c:' + s.color + '"><span class="ic"><i class="fa-solid ' + s.icon + '"></i></span><span class="tx"><b>' + esc(s.name) + '</b><em>' + s.grade + ' · 정원 ' + s.cap + '명 · ' + esc(s.teacher) + ' 강사</em>' +
        '<small>' + esc(s.desc) + '</small><span class="m"><span class="chip">' + s.when + '</span><span>' + s.time + '</span><b>' + won(s.fee) + '</b></span></span></div>';
    }).join('') + '</div>';
  };
  R.gallery = function (l, p) {
    return '<div class="pg-gal">' + p.items.map(function (it) { return photo(it.k, it.c); }).join('') + '</div>';
  };
  R.teachers = function (l, p) {
    return '<ul class="pg-teach">' + p.keys.map(function (k) {
      var g = PROGRAMS[k];
      return '<li><span class="face">' + av(teacherLook(g.teacher)) + '</span><b>' + esc(g.teacher) + ' 강사</b><em>' + esc(g.short) + '</em><small>' + esc(g.bio) + '</small></li>';
    }).join('') + '</ul>';
  };
  R.dept = function (l, p) {
    var g = PROGRAMS[p.key], scene = p.key;
    return '<div class="pg-dept" style="--c:' + g.color + '">' + photo(scene, '', true) +
      '<div class="tag"><i class="fa-solid ' + g.icon + '"></i> NEW 부서</div><h5>' + esc(g.name) + '</h5><p class="tg">' + esc(p.tagline) + '</p>' +
      '<b class="sub">이런 걸 배워요</b><ul>' + p.learn.map(function (t) { return '<li><i class="fa-solid fa-check"></i>' + esc(t) + '</li>'; }).join('') + '</ul>' +
      '<div class="inf"><div><em>대상</em><b>' + g.grade + '</b></div><div><em>요일</em><b>' + dayText(g.days) + '</b></div><div><em>시간</em><b>' + g.time.split('~')[0] + '~</b></div><div><em>정원</em><b>' + g.cap + '명</b></div></div>' +
      '<div class="by"><span class="face">' + av(teacherLook(g.teacher)) + '</span><span><b>' + esc(g.teacher) + ' 강사님</b><em>' + esc(g.bio) + '</em></span><span class="fee">' + won(g.fee) + '<small>월</small></span></div></div>';
  };
  R.info = function (l, p) {
    return '<table class="pg-info">' + p.rows.map(function (r) { return '<tr><th>' + esc(r[0]) + '</th><td>' + esc(r[1]) + '</td></tr>'; }).join('') + '</table>';
  };
  R.contact = function (l, p) {
    return '<ul class="pg-contact">' + p.rows.map(function (r) {
      return '<li><span class="ic"><i class="fa-solid ' + r[0] + '"></i></span><em>' + esc(r[1]) + '</em><b>' + esc(r[2]) + '</b></li>';
    }).join('') + '</ul>' + (p.note ? '<p class="pg-foot">' + esc(p.note) + '</p>' : '') +
      '<div class="pg-end"><i class="fa-solid fa-heart"></i><b>함께 해요!</b><span>궁금한 점은 방과후 담당 선생님께 편하게 물어보세요.</span></div>';
  };

  function vars(l) {
    var th = THEMES[l.theme];
    return '--accent:' + th.accent + ';--bg:' + th.bg + ';--fg:' + th.fg + ';--dot:' + th.dot + ';--soft:' + th.soft;
  }
  function page(l, p) {
    if (p.t === 'cover') {
      return '<div class="dm-pg cover" style="' + vars(l) + '"><span class="circ"></span><span class="circ2"></span>' +
        '<div class="kick">' + esc(p.kicker) + '</div><div><div class="big">' + esc(p.title) + '</div><div class="small">' + esc(p.sub) + '</div></div>' + photo(p.photo, '', true) +
        '<div class="foot"><b>새담초등학교</b> 방과후학교 · ' + esc(l.issue) + '</div></div>';
    }
    var body = (R[p.t] || R.letter)(l, p);
    return '<div class="dm-pg rich" style="' + vars(l) + '"><div class="pg-top"><span><i class="fa-solid fa-graduation-cap"></i> 새담초등학교 방과후학교</span><span>' + esc(l.issue) + '</span></div>' +
      (p.h ? '<h4>' + esc(p.h) + '</h4>' : '') + (p.lead ? '<p class="lead">' + esc(p.lead) + '</p>' : '') + body + '</div>';
  }
  // 목록에 보이는 작은 표지
  function cover(l) {
    var th = THEMES[l.theme];
    return '<div class="dm-cover" style="--bg:' + th.bg + ';--fg:' + th.fg + ';--dot:' + th.dot + '"><span class="dot"></span>' + (l.isNew ? '<span class="new">NEW</span>' : '') +
      '<div class="ct">' + esc(l.short) + '</div><i class="fa-solid ' + (l.icon || 'fa-book') + ' cic"></i><div class="bars"><i></i><i></i><i></i></div></div>';
  }

  window.DM_LEAFLETS = { list: LEAFLETS, cover: cover, page: page, programs: PROGRAMS, specials: SPECIALS };
})();
