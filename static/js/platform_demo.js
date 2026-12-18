/* 방과후 플랫폼 체험(제안설명회용) — 휴대폰 앱 화면을 그리는 스크립트.
 * 서버·DB·외부 발송이 전혀 없다. 학교·학생·강사는 모두 가상이고, 체험 중 바뀐 상태는 이 브라우저(localStorage)에만 남는다.
 * 한 상태(state)로 출석 · 학부모 화면 · 알림이 이어진다: 학생이 QR을 찍으면 → 출석 기록 → 학부모 화면 숫자 변화 → 알림 도착.
 */
(function () {
  'use strict';

  var BOOT = window.DM_BOOT || { tab: 'home', tabs: ['home'] };
  var KEY = 'saedam_demo_v1';
  var ME = '김하늘';

  /* ------------------------------------------------------------------ 작은 도우미 */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function hm(d) { d = d || new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function md(d) { return (d.getMonth() + 1) + '/' + d.getDate(); }
  function sameDay(a, b) { return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); }
  function pathOf(tab) { return tab === 'home' ? '/demo/' : '/demo/' + tab; }

  /* ------------------------------------------------------------------ 가상 자료 */
  var CLS = { name: '바이올린 초급 A', dept: '바이올린', days: '월·수·목', time: '14:45~15:45', room: '음악실 201', roomId: 'r_music', teacher: '정하은' };

  var ROSTER = [
    { n: ME, c: '#3a78d6' }, { n: '박서준', c: '#16a34a' }, { n: '이지안', c: '#d97706' }, { n: '최민우', c: '#7c3aed' },
    { n: '오서윤', c: '#e11d48' }, { n: '정유나', c: '#0d9488' }, { n: '한도윤', c: '#2563eb' }, { n: '강민재', c: '#9a3412' }
  ];
  var ROSTER_SEED = { '박서준': '14:41', '이지안': '14:43', '최민우': '14:44', '오서윤': '14:40' };

  var SAEROM = [
    { name: '주산암산 A', when: '월·수 15:00~16:00', total: 10, present: 10, streak: 10 },
    { name: '쿠킹클래스 A', when: '화·금 15:00~16:30', total: 8, present: 7, streak: 3 }
  ];

  var TEACHERS = [
    { kid: '김하늘', grade: '2학년', cls: '바이올린 초급 A', dept: '바이올린', name: '정하은', roomId: 'r_music', where: '후관 2층 음악실',
      bullets: ['방과후 강의경력 6년차', '음악교육과 졸업', '바이올린 지도자 자격증', '학생음악경연대회 지도상'],
      look: { skin: '#f6d5c1', hair: '#3a2a20', style: 'long', shirt: '#33518f', bg: ['#dfe9ff', '#f4f7ff'] } },
    { kid: '김새롬', grade: '4학년', cls: '주산암산 A', dept: '주산암산', name: '강수연', roomId: 'r_abacus', where: '후관 1층 방과후교실1',
      bullets: ['방과후 강의경력 11년차', '수학과 졸업', '주산암산지도사 자격증', '우수강사인증 5회 수상'],
      look: { skin: '#f8dcc9', hair: '#241a15', style: 'bob', shirt: '#26324f', bg: ['#e6f0ff', '#f6f9ff'] } },
    { kid: '김새롬', grade: '4학년', cls: '쿠킹클래스 A', dept: '쿠킹클래스', name: '한유진', roomId: 'r_cook', where: '후관 1층 방과후교실2',
      bullets: ['방과후 강의경력 7년차', '식품영양학과 졸업', '조리기능사 자격'],
      look: { skin: '#f3cdb6', hair: '#4a3328', style: 'long', shirt: '#b8456b', bg: ['#ffe4ec', '#fff6f8'] } }
  ];

  var GUIDE_CHIPS = [
    { id: 'r_music', t: '김하늘 · 바이올린 초급 A', s: '후관 2층 음악실 201' },
    { id: 'r_abacus', t: '김새롬 · 주산암산 A', s: '후관 1층 방과후교실1' },
    { id: 'r_cook', t: '김새롬 · 쿠킹클래스 A', s: '후관 1층 방과후교실2' }
  ];

  /* e리플렛 자료·그리기는 platform_demo_leaflets.js (window.DM_LEAFLETS) */
  var LEAFLETS = window.DM_LEAFLETS.list;
  window.DM_AVATAR = avatar;                 // 리플렛 쪽의 강사 얼굴 그림도 같은 그림을 쓴다 (함수 선언이라 아래에 있어도 된다)

  /* ------------------------------------------------------------------ 상태 */
  var ui = { justChecked: false, guideBuilt: false, guideTo: '', cur: BOOT.tab };
  var state;

  function seedAlerts() {
    var now = Date.now(), H = 3600 * 1000;
    return [
      { id: 'a0', type: 'notice', title: '체험을 시작해요', body: '[출석] 탭에서 학생 화면의 [QR 스캔하기]를 누르면, 이 알림함으로 출석 알림이 바로 도착해요.', ts: now - 60 * 1000, read: false, go: 'attendance' },
      { id: 'a1', type: 'lesson', title: '새 e리플렛이 올라왔어요', body: '「2027 겨울방학 특강 안내」가 등록됐어요. 눌러서 확인해 보세요.', ts: now - 3 * H, read: false, go: 'leaflet' },
      { id: 'a2', type: 'notice', title: '2학기 방과후 수강신청 안내', body: '수강신청은 이번 주 금요일까지예요. e리플렛의 수강신청 가이드를 확인해 주세요.', ts: now - 27 * H, read: true, go: 'leaflet' },
      { id: 'a3', type: 'lesson', title: '바이올린 초급 A 준비물 안내', body: '다음 수업에는 활과 송진을 꼭 챙겨 주세요.', ts: now - 51 * H, read: true },
      { id: 'a4', type: 'attend', title: '출석 알림', body: ME + ' 학생이 14:44에 ' + CLS.name + ' 수업에 출석했어요.', ts: now - 75 * H, read: true }
    ];
  }
  function fresh() {
    var today = {};
    Object.keys(ROSTER_SEED).forEach(function (n) { today[n] = { st: '출석', at: ROSTER_SEED[n] }; });
    return { v: 1, today: today, alerts: seedAlerts(), done: {}, role: 'student', kid: ME, seq: 10 };
  }
  function load() {
    try { var s = JSON.parse(localStorage.getItem(KEY)); if (s && s.v === 1 && s.today && s.alerts) return s; } catch (e) { /* 새로 시작 */ }
    return fresh();
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* 저장 못 해도 체험은 계속 */ } }

  /* 지난 수업 11회(월·수·목 기준, 오래된 순). 5번째 전 수업은 결석. */
  var PAST = (function () {
    var out = [], d = new Date(); d.setHours(12, 0, 0, 0);
    while (out.length < 11) { d.setDate(d.getDate() - 1); var w = d.getDay(); if (w === 1 || w === 3 || w === 4) out.push(new Date(d)); }
    out.reverse();
    return out.map(function (dt, i) {
      var absent = i === 6;
      return { date: dt, st: absent ? '결석' : '출석', arrive: absent ? '' : '14:' + pad(40 + (i * 7) % 6), leave: absent ? '' : '15:' + pad(48 + (i * 5) % 5), note: absent ? '결석 문자 안내 완료' : '' };
    });
  })();

  function mine() { return state.today[ME]; }
  function sessions() {
    var list = PAST.slice(), t = mine();
    if (t && t.st !== '대기') list.push({ date: new Date(), st: t.st, arrive: t.st === '출석' ? t.at : '', leave: t.out || '', note: t.st === '결석' ? '결석 문자 안내 완료' : '', today: true });
    return list;
  }
  function stats() {
    var l = sessions(), present = 0, i;
    l.forEach(function (s) { if (s.st === '출석') present++; });
    var streak = 0;
    for (i = l.length - 1; i >= 0 && l[i].st === '출석'; i--) streak++;
    return { total: l.length, present: present, rate: Math.round(present * 100 / l.length), streak: streak };
  }

  /* ------------------------------------------------------------------ 알림 */
  function unread() { return state.alerts.filter(function (a) { return !a.read; }).length; }
  function updateBadge() {
    var b = $('#dmNavBadge'), n = unread();
    if (!b) return;
    b.hidden = !n; b.textContent = n > 9 ? '9+' : n;
  }
  function timeLabel(ts) {
    var d = new Date(ts), now = new Date(), y = new Date(); y.setDate(y.getDate() - 1);
    if (sameDay(d, now)) return hm(d);
    if (sameDay(d, y)) return '어제';
    return md(d);
  }
  var swReg = null;
  function notifState() { return 'Notification' in window ? Notification.permission : 'unsupported'; }
  function registerSW() {
    if (swReg) return Promise.resolve(swReg);
    if (!('serviceWorker' in navigator)) return Promise.reject(new Error('no-sw'));
    return navigator.serviceWorker.register('/demo/sw.js', { scope: '/demo/' }).then(function () { return navigator.serviceWorker.ready; }).then(function (r) { swReg = r; return r; });
  }
  function systemNotify(title, body) {
    if (notifState() !== 'granted') return;
    registerSW().then(function (r) { return r.showNotification(title, { body: body, tag: 'saedam-demo', icon: '/static/favicon.ico', data: { url: '/demo/alerts' } }); }).catch(function () { /* 알림창을 못 띄워도 앱 안 배너는 보인다 */ });
  }
  function banner(title, body, plain) {
    var box = $('#dmToasts'), el = document.createElement('div');
    el.className = 'dm-toast' + (plain ? ' plain' : '');
    el.innerHTML = plain ? esc(title) : '<div class="ic">S</div><div><small>새담 방과후학교 · 지금</small><b>' + esc(title) + '</b><span class="b">' + esc(body) + '</span></div>';
    box.appendChild(el);
    var close = function () { el.classList.add('out'); setTimeout(function () { el.remove(); }, 320); };
    el.addEventListener('click', function () { close(); if (!plain) go('alerts'); });
    setTimeout(close, plain ? 2200 : 4800);
  }
  function addAlert(a) {
    state.seq += 1;
    state.alerts.unshift({ id: 'a' + state.seq, type: a.type, title: a.title, body: a.body, ts: Date.now(), read: false });
    save(); updateBadge();
    banner(a.title, a.body);
    systemNotify(a.title, a.body);
  }

  /* ------------------------------------------------------------------ 출석 처리 */
  function setStatus(name, st, via) {
    var prev = state.today[name], at = hm();
    if (st === '대기') { delete state.today[name]; }
    else { state.today[name] = via ? { st: st, at: at, via: via } : { st: st, at: at }; }
    if (name === ME && (!prev || prev.st !== st)) {
      if (st === '출석') {
        state.done.checkin = 1;
        addAlert({ type: 'attend', title: '출석 알림', body: ME + ' 학생이 ' + at + '에 ' + CLS.name + ' 수업에 출석했어요.' });
      } else if (st === '결석') {
        addAlert({ type: 'absent', title: '결석 안내', body: ME + ' 학생이 오늘 ' + CLS.name + ' 수업에 결석으로 기록됐어요. 사유가 있다면 담당 강사에게 알려 주세요.' });
      }
    }
    save();
  }
  function checkIn(via) {
    var t = mine();
    if (t && t.st === '출석') { banner('이미 출석했어요 ✓', '', true); return; }
    ui.justChecked = true;
    setStatus(ME, '출석', via);
    renderCurrent();
  }
  // 출석번호 = 학생을 등록한 명단 순서대로 자동으로 붙는 순번(1번부터)
  function noOf(name) { for (var i = 0; i < ROSTER.length; i++) { if (ROSTER[i].n === name) return i + 1; } return 0; }

  /* ------------------------------------------------------------------ 강사 사진(가상 그림) */
  function avatar(l) {
    var id = 'av' + Math.random().toString(36).slice(2, 7), hair = l.hair, back = '', bangs;
    if (l.style === 'long') back = '<path d="M27 64C23 30 40 14 60 14s37 16 33 50c0 15-4 29-11 36H38c-7-7-11-21-11-36z" fill="' + hair + '"/>';
    if (l.style === 'bob') back = '<path d="M29 60C27 30 42 16 60 16s33 14 31 44c0 12-3 19-8 22H37c-5-3-8-10-8-22z" fill="' + hair + '"/>';
    bangs = '<path d="M35 54C36 34 48 27 61 27c14 0 23 10 24 27-8-9-22-13-34-11-6 2-12 6-16 11z" fill="' + hair + '"/>';
    return '<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="강사 사진(가상 그림)">' +
      '<defs><linearGradient id="g' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + l.bg[0] + '"/><stop offset="1" stop-color="' + l.bg[1] + '"/></linearGradient><clipPath id="c' + id + '"><circle cx="60" cy="60" r="60"/></clipPath></defs>' +
      '<g clip-path="url(#c' + id + ')"><rect width="120" height="120" fill="url(#g' + id + ')"/>' + back +
      '<path d="M10 124C12 96 34 87 60 87s48 9 50 37z" fill="' + l.shirt + '"/><path d="M47 87l13 19 13-19z" fill="#fff"/>' +
      '<rect x="52" y="76" width="16" height="16" rx="6" fill="' + l.skin + '"/>' +
      '<ellipse cx="60" cy="56" rx="24" ry="27" fill="' + l.skin + '"/>' + bangs +
      '<circle cx="50" cy="59" r="2.4" fill="#2b2b2b"/><circle cx="70" cy="59" r="2.4" fill="#2b2b2b"/>' +
      '<circle cx="44" cy="67" r="4.5" fill="#f9a8b4" opacity=".35"/><circle cx="76" cy="67" r="4.5" fill="#f9a8b4" opacity=".35"/>' +
      '<path d="M52 69q8 7 16 0" stroke="#b4564b" stroke-width="2.4" fill="none" stroke-linecap="round"/></g></svg>';
  }

  /* ------------------------------------------------------------------ 그리기: 홈 */
  var STEPS = [
    { k: 'checkin', t: '교실 QR 찍고 출석하기', d: '학생 휴대폰 화면', tab: 'attendance', role: 'student' },
    { k: 'number', t: '휴대폰 없이 출석번호로 출석', d: '내 번호를 눌러 출석', tab: 'attendance', role: 'student' },
    { k: 'end', t: '강사가 수업 종료 → 전원 하교', d: '강사 화면', tab: 'attendance', role: 'teacher' },
    { k: 'parent', t: '학부모 화면에서 출석 확인', d: '출석률 · 하교 · 월별 기록', tab: 'attendance', role: 'parent' },
    { k: 'alert', t: '도착한 출석 알림 열어 보기', d: '학부모 휴대폰으로 오는 알림', tab: 'alerts' },
    { k: 'teachers', t: '담당 강사님 소개 보기', d: '사진 · 약력 · 전화연결', tab: 'instructors' },
    { k: 'leaflet', t: 'e리플렛 펼쳐 보기', d: '분기별 안내 자료', tab: 'leaflet' },
    { k: 'guide', t: '3D로 교실 찾아가기', d: '정문에서 교실까지 길안내', tab: 'guide' }
  ];
  var TILES = [
    { tab: 'attendance', c: '#16a34a', i: 'fa-clipboard-check', t: '출석', d: 'QR·출석번호로 출석하고 학부모에게 바로 알려요' },
    { tab: 'instructors', c: '#2563eb', i: 'fa-chalkboard-user', t: '강사', d: '강사님 사진·소개·전화연결' },
    { tab: 'leaflet', c: '#d97706', i: 'fa-book-open-reader', t: 'e리플렛', d: '분기별 안내 자료를 넘겨 봐요' },
    { tab: 'guide', c: '#0d9488', i: 'fa-map-location-dot', t: '교실안내', d: '3D 안내도로 길찾기' },
    { tab: 'alerts', c: '#e11d48', i: 'fa-bell', t: '알림', d: '공지·출석 알림을 바로 받아요' }
  ];

  function renderHome() {
    var done = STEPS.filter(function (s) { return state.done[s.k]; }).length, t = mine();
    var chip = t && t.st === '출석' ? '<span class="dm-chip g"><i class="fa-solid fa-check"></i> ' + t.at + ' 출석</span>' : t && t.st === '결석' ? '<span class="dm-chip r">결석</span>' : '<span class="dm-chip a">출석 전</span>';
    return '<div class="dm-hero"><h1>방과후 플랫폼<br>직접 체험해 보세요</h1><p>교실 QR을 찍으면 학부모에게 알림이 가는 과정까지 한 번에 눌러 볼 수 있어요.</p></div>' +
      '<div class="dm-card"><div class="dm-today"><div class="ico"><i class="fa-solid fa-music"></i></div><div style="flex:1;min-width:0"><b>오늘의 수업 · ' + esc(CLS.name) + '</b><span class="t">' + CLS.time + ' · ' + CLS.room + ' · ' + CLS.teacher + ' 강사님</span></div>' + chip + '</div></div>' +
      '<div class="dm-card"><h2>체험 순서</h2><p class="sub">차례대로 눌러 보세요. 끝낸 단계는 초록색으로 바뀌어요. (' + done + '/' + STEPS.length + ')</p>' +
      '<div class="dm-meter"><span style="width:' + Math.round(done * 100 / STEPS.length) + '%"></span></div><ul class="dm-steps">' +
      STEPS.map(function (s, i) {
        var on = state.done[s.k];
        return '<li><button class="dm-step ' + (on ? 'done' : '') + '" data-act="step" data-i="' + i + '"><span class="n">' + (on ? '<i class="fa-solid fa-check"></i>' : i + 1) + '</span><span class="l"><b>' + s.t + '</b><em>' + s.d + '</em></span><i class="fa-solid fa-chevron-right go"></i></button></li>';
      }).join('') + '</ul></div>' +
      '<div class="dm-tiles">' + TILES.map(function (x) {
        return '<a class="dm-tile" href="' + pathOf(x.tab) + '" data-go="' + x.tab + '" style="--c:' + x.c + '"><i class="fa-solid ' + x.i + '"></i><b>' + x.t + '</b><span>' + x.d + '</span></a>';
      }).join('') + '</div>' +
      '<p class="dm-fine">체험용 가상 학교입니다. 학교·학생·강사 이름은 모두 가상이고 개인정보는 없어요.<br>체험 기록은 이 휴대폰(브라우저)에만 저장돼요.<br><button type="button" data-act="reset"><i class="fa-solid fa-rotate-left"></i> 체험 처음부터 다시</button></p>';
  }

  /* ------------------------------------------------------------------ 그리기: 출석 */
  function stampBoard() {
    var l = sessions(), t = mine(), pending = !(t && t.st !== '대기'), s = stats(), M = window.DM_STAMPS;
    var from = Math.max(0, l.length - (pending ? 11 : 12)), html = '';
    l.slice(from).forEach(function (x, k) {
      var idx = from + k, isNew = ui.justChecked && x.today && x.st === '출석', absent = x.st === '결석';
      html += '<div class="dm-st' + (absent ? ' x' : '') + (isNew ? ' new' : '') + '" style="--r:' + ((idx % 3) - 1) * 7 + 'deg" title="' + md(x.date) + '">' + M.stamp(idx, absent) + '<em>' + (absent ? '결석' : md(x.date)) + '</em></div>';
    });
    if (pending) html += '<div class="dm-st wait"><span class="hole"><i class="fa-solid fa-hand-pointer"></i></span><em>오늘</em></div>';
    return '<div class="dm-card"><h2>나의 출석 도장</h2><p class="sub">출석하면 귀여운 도장이 하나씩 찍혀요.</p><div class="dm-stamps">' + html + '</div><div class="dm-stamp-foot">누적 ' + s.total + '회 중 ' + s.present + '회 · 출석률 <b>' + s.rate + '%</b></div></div>';
  }

  /* 휴대폰을 안 가져온 학생이 자기 출석번호를 눌러 출석하는 번호판 (학생 화면 · 강사 화면 공통) */
  function numberPad(collapsible) {
    var tiles = ROSTER.map(function (r, i) {
      var x = state.today[r.n], on = x && x.st === '출석';
      return '<button type="button" class="np-n' + (on ? ' on' : '') + '" data-act="numpick" data-n="' + esc(r.n) + '" aria-label="' + (i + 1) + '번 ' + esc(r.n) + (on ? ' 출석함' : '') + '">' +
        '<b>' + (i + 1) + '</b><span>' + esc(r.n) + '</span><em>' + (on ? '<i class="fa-solid fa-check"></i> ' + x.at : '출석 전') + '</em></button>';
    }).join('');
    var head = '<span class="ic"><i class="fa-solid fa-hand-pointer"></i></span><span class="tx"><b>휴대폰이 없다면 출석번호로 출석해요</b>' +
      '<small>내 번호를 누르면 돼요. 출석번호는 학생을 등록한 순서대로 자동으로 붙어요.</small></span>';
    var grid = '<div class="np-grid">' + tiles + '</div><p class="np-foot">번호를 누르면 이름을 한 번 더 확인해요. 출석하면 학부모님께 알림이 가요.</p>';
    if (collapsible) {
      return '<details class="dm-card dm-numpad"' + ((mine() && mine().st === '출석') ? '' : ' open') + '><summary class="np-head">' + head + '<i class="fa-solid fa-chevron-down cv"></i></summary>' + grid + '</details>';
    }
    return '<div class="dm-card dm-numpad"><div class="np-head">' + head + '</div>' + grid + '</div>';
  }

  /* 출석 완료 표시: 물결 + 별 모양 배지 + 그려지는 체크 + 색종이 */
  function okBadge(pop) {
    var scallop = '', i, a, conf = '';
    for (i = 0; i < 14; i++) { a = i * Math.PI * 2 / 14; scallop += '<circle cx="' + (70 + 50 * Math.cos(a)).toFixed(1) + '" cy="' + (70 + 50 * Math.sin(a)).toFixed(1) + '" r="13" fill="url(#okg)"/>'; }
    var cols = ['#ffb703', '#ff6b8b', '#8b7cf6', '#33b5e5', '#ff8a3d', '#2fc08a'];
    for (i = 0; i < 12; i++) {
      a = i * Math.PI * 2 / 12 + .2;
      conf += '<i class="cf c' + (i % 3) + '" style="--x:' + (Math.cos(a) * (66 + (i % 2) * 14)).toFixed(0) + 'px;--y:' + (Math.sin(a) * (66 + (i % 2) * 14)).toFixed(0) + 'px;--c:' + cols[i % cols.length] + ';--d:' + (i % 4) * .05 + 's"></i>';
    }
    return '<div class="okb' + (pop ? ' pop' : '') + '"><span class="rp"></span><span class="rp r2"></span>' + conf +
      '<svg viewBox="0 0 140 140" width="132" height="132" aria-hidden="true"><defs><linearGradient id="okg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7be3a4"/><stop offset="1" stop-color="#1fae68"/></linearGradient></defs>' +
      '<g class="bd">' + scallop + '<circle cx="70" cy="70" r="52" fill="url(#okg)"/><circle cx="70" cy="70" r="42" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="2.4" stroke-dasharray="3 6" stroke-linecap="round"/>' +
      '<ellipse cx="50" cy="40" rx="16" ry="7" fill="#fff" opacity=".28" transform="rotate(-35 50 40)"/>' +
      '<path class="ck" d="M44 72l18 18 34-38" fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/></g></svg></div>';
  }

  function studentView() {
    var t = mine(), s = stats(), html;
    if (t && t.st === '출석') {
      var viaNum = t.via === 'num';
      html = '<div class="dm-hero ok"><h1>출석 완료!<br>오늘도 멋져요</h1><p>' + t.at + ' · ' + esc(CLS.name) + '</p></div>' +
        '<div class="dm-card dm-check ' + (ui.justChecked ? 'pop' : '') + '">' + okBadge(ui.justChecked) +
        '<b>' + (viaNum ? noOf(ME) + '번 출석번호로 출석이 기록됐어요' : 'QR 출석이 기록됐어요') + '</b><span class="t">' + (viaNum ? '휴대폰이 없어도 번호 하나로 출석 완료!' : '호명 없이 바로 수업을 시작해요') + '</span>' +
        '<span class="dm-chip g stamp-chip"><i class="fa-solid fa-stamp"></i> ' + t.at + ' · ' + esc(CLS.name) + '</span></div>' +
        '<div class="dm-card dm-praise"><span class="pr-ico"><i class="fa-solid fa-thumbs-up"></i></span><div><span class="tag">칭찬 메시지</span><p>' +
        (s.streak >= 3 ? '연속 ' + s.streak + '회 출석!<br>꾸준한 출석 최고예요 👍' : '오늘도 제시간에 출석했어요!<br>멋져요 👏') + '</p></div></div>';
    } else if (t && t.st === '결석') {
      html = '<div class="dm-hero warn"><h1>오늘은 결석으로<br>기록됐어요</h1><p>수업에 왔다면 교실 QR을 다시 찍어 주세요.</p></div>' + scanCard();
    } else {
      html = '<div class="dm-hero"><h1>오늘은 ' + esc(CLS.dept) + ' 수업이 있어요</h1><p>' + CLS.time + ' · ' + CLS.room + ' · ' + CLS.teacher + ' 강사님</p></div>' + scanCard();
    }
    return html + numberPad(true) + stampBoard();
  }
  function scanCard() {
    return '<div class="dm-card dm-scanbox"><div class="qr"><i class="fa-solid fa-qrcode"></i></div><b style="font-size:1.04rem">교실 앞 QR을 찍으면 출석 완료!</b>' +
      '<span style="color:#667392;font-size:.82rem;line-height:1.6;margin:6px 0 16px">로그인도, 호명도 필요 없어요.<br>카메라로 한 번 찍기만 하면 돼요.</span>' +
      '<button class="dm-btn green block" data-act="scan"><i class="fa-solid fa-camera"></i> QR 스캔하기</button></div>';
  }

  function ring(rate) {
    var r = 36, c = 2 * Math.PI * r, dash = c * rate / 100;
    return '<svg width="96" height="96" viewBox="0 0 96 96" aria-hidden="true"><circle cx="48" cy="48" r="' + r + '" fill="none" stroke="#dff3e1" stroke-width="11"/>' +
      '<circle cx="48" cy="48" r="' + r + '" fill="none" stroke="#3f9d3f" stroke-width="11" stroke-linecap="round" stroke-dasharray="' + dash.toFixed(1) + ' ' + c.toFixed(1) + '" transform="rotate(-90 48 48)"/>' +
      '<text x="48" y="54" text-anchor="middle" font-size="20" font-weight="800" fill="#16203a" font-family="Pretendard,sans-serif">' + rate + '%</text></svg>';
  }
  function classCard(name, when, st, todayStrip) {
    return '<div class="dm-cls"><h3>' + esc(name) + '</h3><div class="when">' + when + '</div><div class="dm-ring">' + ring(st.rate) +
      '<div class="chips"><span class="dm-chip">누적 ' + st.total + '회 중 ' + st.present + '회</span><span class="dm-chip g">최근 ' + st.streak + '회 연속 출석</span></div></div>' + (todayStrip || '') + '</div>';
  }
  function recentList(rows) {
    return '<ul class="dm-recent">' + rows.map(function (r) {
      return '<li><span class="d">' + r.d + '</span><span class="m">' + r.m + '</span><span class="s ' + (r.cls || '') + '">' + r.s + '</span></li>';
    }).join('') + '</ul>';
  }

  /* 월별 출석 그래프: 지난 5개월은 가상 기록, 이번 달·직전 달 일부는 이 체험의 실제 출석 기록이 더해진다 */
  var MONTH_BASE = [[13, 12], [12, 12], [14, 12], [13, 13], [8, 8], [0, 0]];       // 5개월 전 → 이번 달(t: 수업 수, p: 출석 수)
  var MONTH_SAEROM = [[22, 20], [21, 21], [24, 21], [23, 22], [22, 21], [16, 15]];
  function monthKey(d) { return d.getFullYear() * 12 + d.getMonth(); }
  function monthlyRows(live) {
    var now = new Date(), rows = [], b;
    for (b = 5; b >= 0; b--) {
      var d = new Date(now.getFullYear(), now.getMonth() - b, 1), base = (live ? MONTH_BASE : MONTH_SAEROM)[5 - b];
      rows.push({ m: d.getMonth() + 1, key: monthKey(d), t: base[0], p: base[1], cur: b === 0 });
    }
    if (live) {
      sessions().forEach(function (s) {
        rows.forEach(function (r) { if (r.key === monthKey(s.date)) { r.t++; if (s.st === '출석') r.p++; } });
      });
    }
    return rows;
  }
  function monthChart(rows) {
    var T = 0, P = 0, cur = rows[rows.length - 1];
    rows.forEach(function (r) { T += r.t; P += r.p; });
    var pct = function (r) { return r.t ? Math.round(r.p * 100 / r.t) : 0; };
    return '<div class="dm-card dm-mchart"><div class="mc-head"><h2>월별 출석 기록</h2><span class="dm-chip">최근 6개월</span></div>' +
      '<p class="sub">이번 달 출석률 <b>' + pct(cur) + '%</b> · 6개월 평균 <b>' + (T ? Math.round(P * 100 / T) : 0) + '%</b></p>' +
      '<div class="mc-plot"><i class="gl g100"><u>100</u></i><i class="gl g50"><u>50</u></i><div class="mc-bars">' +
      rows.map(function (r) {
        return '<div class="mc-col' + (r.cur ? ' cur' : '') + '"><em class="v">' + (r.t ? pct(r) + '%' : '-') + '</em><div class="bar"><span style="height:' + pct(r) + '%"></span></div><b>' + r.m + '월</b><small>' + r.p + '/' + r.t + '회</small></div>';
      }).join('') + '</div></div><p class="mc-foot">막대는 그 달의 출석률(%)이고, 아래 숫자는 출석 횟수 / 수업 횟수예요.</p></div>';
  }

  /* 강사가 수업 종료를 누르면 그날 출석한 학생 모두가 하교 처리된다 */
  function counts() {
    var present = 0, left = 0;
    ROSTER.forEach(function (r) { var x = state.today[r.n]; if (x && x.st === '출석') { present++; if (x.out) left++; } });
    return { present: present, left: left };
  }
  function endClass() {
    var at = hm(), meBefore = mine(), meWas = meBefore && meBefore.st === '출석' && !meBefore.out;
    ROSTER.forEach(function (r) { var x = state.today[r.n]; if (x && x.st === '출석' && !x.out) x.out = at; });
    state.done.end = 1; save();
    if (meWas) addAlert({ type: 'attend', title: '하교 알림', body: ME + ' 학생이 ' + at + '에 ' + CLS.name + ' 수업을 마치고 하교했어요.' });
  }

  function parentView() {
    var kid = state.kid, html = '', s = stats(), t = mine();
    var unreadAttend = state.alerts.filter(function (a) { return !a.read && (a.type === 'attend' || a.type === 'absent'); })[0];
    html += '<div class="dm-hero"><h1>우리 아이 출석 한눈에</h1><p>자녀의 출석 현황과 출석률을 언제든 확인하세요</p></div>';
    if (unreadAttend) {
      html += '<button class="dm-strip-alert" data-act="goalerts"><i class="b fa-solid fa-bell"></i><span><b>새 알림이 도착했어요</b>' + esc(unreadAttend.body) + '</span></button>';
    }
    html += '<div class="dm-kidtabs">' + ['김하늘', '김새롬'].map(function (n) { return '<button data-act="kid" data-n="' + n + '" class="' + (kid === n ? 'on' : '') + '">' + n + '</button>'; }).join('') + '</div>';
    if (kid === ME) {
      var strip = t && t.st === '출석' && t.out ? '<div class="dm-today-strip b"><i class="fa-solid fa-house-circle-check"></i> 오늘 ' + t.out + '에 하교했어요 (' + t.at + ' 출석)</div>'
        : t && t.st === '출석' ? '<div class="dm-today-strip g"><i class="fa-solid fa-circle-check"></i> 오늘 ' + t.at + '에 출석했어요</div>'
        : t && t.st === '결석' ? '<div class="dm-today-strip r"><i class="fa-solid fa-circle-exclamation"></i> 오늘은 결석으로 기록됐어요</div>'
        : '<div class="dm-today-strip a"><i class="fa-solid fa-hourglass-half"></i> 오늘 수업은 ' + CLS.time.split('~')[0] + ' 시작 · 아직 출석 전이에요</div>';
      html += '<div class="dm-card"><div class="dm-kid"><div class="av">김</div><div><b>' + ME + '</b><span>새담초등학교 2학년</span></div></div>' +
        classCard(CLS.name, CLS.days + ' ' + CLS.time, s, strip) + '</div>';
      var rows = sessions().slice().reverse().slice(0, 5).map(function (x) {
        var left = x.st === '출석' && x.leave;
        return { d: md(x.date), m: x.st === '출석' ? (x.arrive + ' 도착' + (left ? ' · ' + x.leave + ' 하교' : ' · 수업 중')) : (x.note || '결석'), s: x.st === '결석' ? '결석' : left ? '하교' : '출석', cls: x.st === '결석' ? 'x' : left ? 'o' : '' };
      });
      html += '<div class="dm-card"><h2>최근 수업 기록</h2>' + recentList(rows) + '</div>';
      html += monthChart(monthlyRows(true));
    } else {
      html += '<div class="dm-card"><div class="dm-kid"><div class="av">김</div><div><b>김새롬</b><span>새담초등학교 4학년</span></div></div>' +
        SAEROM.map(function (c) {
          return classCard(c.name, c.when, { total: c.total, present: c.present, streak: c.streak, rate: Math.round(c.present * 100 / c.total) });
        }).join('') + '</div>';
      var rows2 = PAST.slice(-4).reverse().map(function (d, i) {
        return { d: md(d.date), m: (i % 2 ? '쿠킹클래스 A' : '주산암산 A') + ' · 15:0' + (i + 1) + ' 도착 · 16:' + (10 + i) + ' 하교', s: '하교', cls: 'o' };
      });
      html += '<div class="dm-card"><h2>최근 수업 기록</h2>' + recentList(rows2) + '</div>';
      html += monthChart(monthlyRows(false));
    }
    return html;
  }

  function endCard() {
    var c = counts(), all = c.present > 0 && c.left === c.present;
    return '<div class="dm-card dm-endcard"><div class="ec-t"><b>오늘 수업 마치기</b><span class="dm-chip' + (all ? ' b' : '') + '">출석 ' + c.present + '명 · 하교 ' + c.left + '명</span></div>' +
      '<p>수업이 끝나면 한 번만 눌러요. 출석한 학생이 모두 하교 처리되고, 학부모님께 하교 알림이 가요.</p>' +
      (all ? '<div class="ec-done"><i class="fa-solid fa-house-circle-check"></i> 전원 하교 처리했어요</div><button class="dm-link-btn" data-act="undoend">하교 처리 되돌리기</button>'
        : '<button class="dm-btn block" data-act="endclass"><i class="fa-solid fa-door-open"></i> 수업 종료 · 전원 하교 처리</button>') + '</div>';
  }
  function teacherView() {
    var present = ROSTER.filter(function (r) { var x = state.today[r.n]; return x && x.st === '출석'; }).length;
    var html = '<div class="dm-hero"><h1>교실 QR 화면</h1><p>' + esc(CLS.name) + ' · ' + CLS.room + ' · ' + CLS.time + '</p></div>' +
      '<div class="dm-card dm-qrcard"><h2>학생들이 이 QR을 찍어요</h2><p class="sub">다른 휴대폰 카메라로 이 QR을 찍어 보세요.<br>그 휴대폰에서 <b>학생 출석</b> 체험이 바로 시작돼요.</p>' +
      '<img src="/demo/qr.svg?tab=attendance&scan=1" alt="교실 QR" width="210" height="210"><div style="margin-top:12px"><button class="dm-btn ghost sm" data-act="asstudent"><i class="fa-solid fa-mobile-screen"></i> 이 휴대폰에서 학생으로 출석해 보기</button></div></div>' +
      numberPad(false) + endCard() +
      '<div class="dm-card"><div class="dm-live-head"><b>실시간 출석 현황</b><span class="dm-chip g">' + present + ' / ' + ROSTER.length + '명 출석</span></div>' +
      '<div class="dm-meter"><span style="width:' + Math.round(present * 100 / ROSTER.length) + '%"></span></div>' +
      '<ul class="dm-roster">' + ROSTER.map(function (r) {
        var x = state.today[r.n], st = x ? x.st : '대기';
        var chip = st === '출석' && x.out ? '<span class="dm-chip b">' + x.out + ' 하교</span>'
          : st === '출석' ? '<span class="dm-chip g">' + x.at + ' 출석' + (x.via === 'num' ? ' · 번호' : '') + '</span>' : st === '결석' ? '<span class="dm-chip r">결석</span>' : '<span class="dm-chip n">대기</span>';
        return '<li><span class="no">' + noOf(r.n) + '</span><span class="av" style="background:' + r.c + '">' + r.n.charAt(0) + '</span><span class="nm">' + r.n + (function () { var s = [r.n === ME ? '이 휴대폰의 학생' : '', x && x.out ? x.at + ' 출석' : ''].filter(Boolean).join(' · '); return s ? '<em>' + s + '</em>' : ''; })() + '</span>' + chip + '<button data-act="setst" data-n="' + r.n + '">변경</button></li>';
      }).join('') + '</ul><p class="sub" style="margin:10px 0 0">강사가 직접 출석·결석을 바꿀 수도 있어요. 김하늘 학생을 바꾸면 학부모 알림이 가요.</p></div>';
    return html;
  }

  function renderAttendance() {
    var r = state.role;
    var seg = '<div class="dm-seg">' + [['student', 'fa-user-graduate', '학생'], ['parent', 'fa-people-roof', '학부모'], ['teacher', 'fa-chalkboard-user', '강사']].map(function (x) {
      return '<button data-act="role" data-r="' + x[0] + '" class="' + (r === x[0] ? 'on' : '') + '"><i class="fa-solid ' + x[1] + '"></i>' + x[2] + ' 화면</button>';
    }).join('') + '</div>';
    return seg + (r === 'student' ? studentView() : r === 'parent' ? parentView() : teacherView());
  }

  /* ------------------------------------------------------------------ 그리기: 강사 */
  function renderInstructors() {
    return '<div class="dm-hero"><h1>우리 아이 강사님</h1><p>자녀가 등록된 강의부서의 강사님을 소개해요.</p></div>' +
      TEACHERS.map(function (t, i) {
        return '<div class="dm-card"><div class="dm-ins-head"><div class="av">' + t.kid.charAt(0) + '</div><div><b>' + t.kid + ' · ' + esc(t.cls) + '</b><span>' + t.grade + ' · ' + esc(t.dept) + '</span></div></div>' +
          '<div class="dm-ins-body">' + avatar(t.look) + '<div style="flex:1;min-width:0"><h3>' + t.name + ' 강사님 <button class="dm-call" data-act="call" data-i="' + i + '"><i class="fa-solid fa-phone"></i> 전화연결</button></h3><ul>' +
          t.bullets.map(function (b) { return '<li>' + esc(b) + '</li>'; }).join('') + '</ul></div></div>' +
          '<div class="dm-ins-foot"><button class="dm-btn ghost sm" data-act="room" data-id="' + t.roomId + '"><i class="fa-solid fa-map-location-dot"></i> ' + esc(t.where) + ' 가는 길</button></div></div>';
      }).join('') +
      '<p class="dm-note">강사 사진과 소개는 학교 담당자가 직접 올리고, 학부모는 자녀의 수업 강사님만 볼 수 있어요.<br>(체험 화면의 사진은 가상 그림이에요.)</p>';
  }

  /* ------------------------------------------------------------------ 그리기: 리플렛 */
  function renderLeaflet() {
    var qs = [4, 3, 2, 1], html = '<div class="dm-hero"><h1>방과후 e리플렛</h1><p>분기마다 새 리플렛이 올라와요</p></div>';
    html += '<div class="dm-qchips">' + qs.map(function (q, i) { return '<button data-act="quarter" data-q="' + q + '" class="' + (i === 0 ? 'on' : '') + '">' + q + '분기</button>'; }).join('') + '</div>';
    qs.forEach(function (q) {
      var list = LEAFLETS.filter(function (l) { return l.q === q; }), news = list.filter(function (l) { return l.isNew; }).length;
      html += '<div class="dm-card" id="lfq' + q + '"><div class="dm-qhead"><b>2026년 ' + q + '분기</b>' + (news ? '<span class="dm-chip a">NEW ' + news + '종</span>' : '<span class="dm-chip">' + list.length + '종</span>') + '</div><div class="dm-lf-grid">' +
        list.map(function (l) {
          return '<button class="dm-lf" data-act="lf" data-id="' + l.id + '">' + window.DM_LEAFLETS.cover(l) + '<b>' + esc(l.title) + '</b><span>' + l.pages.length + '쪽 · ' + l.month + '</span></button>';
        }).join('') + '</div></div>';
    });
    return html + '<p class="dm-note">표지를 누르면 책처럼 넘겨 볼 수 있어요. 학교 담당자가 올린 리플렛과 강사 홍보 자료가 한곳에 모여요.</p>';
  }


  var rd = null;
  function openReader(id) {
    var l = LEAFLETS.filter(function (x) { return x.id === id; })[0];
    if (!l) return;
    state.done.leaflet = 1; save();
    rd = { l: l, i: 0, n: l.pages.length };
    var el = $('#dmReader');
    el.innerHTML = '<div class="dm-rd-top"><b>' + esc(l.title) + '</b><button data-act="share" aria-label="공유"><i class="fa-solid fa-share-nodes"></i></button><button data-act="closerd" aria-label="닫기"><i class="fa-solid fa-xmark"></i></button></div>' +
      '<div class="dm-rd-view" id="dmRdView"><div class="dm-rd-track" id="dmRdTrack">' + l.pages.map(function (p) { return '<div class="dm-rd-page">' + window.DM_LEAFLETS.page(l, p) + '</div>'; }).join('') + '</div></div>' +
      '<div class="dm-rd-bar"><button data-act="rdprev" id="dmRdPrev" aria-label="이전"><i class="fa-solid fa-chevron-left"></i></button><div class="dm-rd-dots" id="dmRdDots">' + l.pages.map(function () { return '<i></i>'; }).join('') + '</div><span class="dm-rd-count" id="dmRdCount"></span><button data-act="rdnext" id="dmRdNext" aria-label="다음"><i class="fa-solid fa-chevron-right"></i></button></div>';
    el.hidden = false;
    bindSwipe();
    readerGo(0);
  }
  function readerGo(i) {
    if (!rd) return;
    rd.i = Math.max(0, Math.min(rd.n - 1, i));
    var tr = $('#dmRdTrack'); tr.style.transition = ''; tr.style.transform = 'translateX(-' + rd.i * 100 + '%)';
    $$('#dmRdDots i').forEach(function (d, k) { d.classList.toggle('on', k === rd.i); });
    $('#dmRdCount').textContent = (rd.i + 1) + ' / ' + rd.n;
    $('#dmRdPrev').disabled = rd.i === 0; $('#dmRdNext').disabled = rd.i === rd.n - 1;
  }
  function closeReader() { rd = null; var el = $('#dmReader'); el.hidden = true; el.innerHTML = ''; }
  function bindSwipe() {
    var view = $('#dmRdView'), track = $('#dmRdTrack'), x0 = null, dx = 0, w = 1;
    view.addEventListener('pointerdown', function (e) { x0 = e.clientX; dx = 0; w = view.clientWidth || 1; track.style.transition = 'none'; });
    view.addEventListener('pointermove', function (e) {
      if (x0 === null) return; dx = e.clientX - x0;
      var edge = (rd.i === 0 && dx > 0) || (rd.i === rd.n - 1 && dx < 0); if (edge) dx = dx * .3;
      track.style.transform = 'translateX(calc(-' + rd.i * 100 + '% + ' + dx + 'px))';
    });
    var end = function () { if (x0 === null) return; var moved = dx; x0 = null; if (Math.abs(moved) > Math.min(60, w * .18)) readerGo(rd.i + (moved < 0 ? 1 : -1)); else readerGo(rd.i); };
    view.addEventListener('pointerup', end); view.addEventListener('pointercancel', end); view.addEventListener('pointerleave', end);
  }

  /* ------------------------------------------------------------------ 그리기: 교실안내 · 알림 */
  function renderGuide() {
    var chips = GUIDE_CHIPS.map(function (c) { return '<button data-act="room" data-id="' + c.id + '" class="' + (ui.guideTo === c.id ? 'on' : '') + '">' + esc(c.t) + '<small>' + esc(c.s) + '</small></button>'; }).join('');
    if (ui.guideBuilt) { $$('#pane-guide .dm-guide-chips button').forEach(function (b, i) { b.classList.toggle('on', ui.guideTo === GUIDE_CHIPS[i].id); }); return null; }
    ui.guideBuilt = true;
    return '<div class="dm-hero"><h1>3D 교실 안내</h1><p>정문에서 가는 길을 3D 안내도로 확인하세요. 화면을 끌어서 돌리고, 두 손가락으로 확대할 수 있어요.</p></div>' +
      '<div class="dm-card"><h2>새담초등학교</h2><p class="sub">우리 아이 강좌를 누르면 교실까지 길을 안내해요.</p><div class="dm-guide-chips">' + chips + '</div></div>' +
      '<div class="dm-card dm-frame-card"><iframe class="dm-frame" id="dmGuideFrame" scrolling="no" title="3D 교실 안내" src="/demo/guide-3d' + (ui.guideTo ? '?to=' + ui.guideTo : '') + '" loading="lazy"></iframe></div>';
  }

  var AL_ICON = { attend: 'fa-circle-check', absent: 'fa-circle-exclamation', notice: 'fa-bullhorn', lesson: 'fa-book-open' };

  function permCard() {
    var st = notifState(), ios = /iPad|iPhone|iPod/.test(navigator.userAgent) && !(window.navigator.standalone);
    if (st === 'granted') return '<div class="dm-card"><div class="dm-perm on"><div class="ic"><i class="fa-solid fa-bell"></i></div><div><b>휴대폰 알림이 켜져 있어요</b><span class="t">새 소식이 오면 휴대폰 알림창에도 떠요.</span></div></div></div>';
    if (st === 'denied') return '<div class="dm-card"><div class="dm-perm"><div class="ic"><i class="fa-solid fa-bell-slash"></i></div><div><b>알림이 꺼져 있어요</b><span class="t">브라우저 설정에서 이 사이트의 알림을 허용하면 알림창으로도 받을 수 있어요. 지금처럼 이 화면 안에서는 계속 받아요.</span></div></div></div>';
    if (st === 'unsupported' || ios) return '<div class="dm-card"><div class="dm-perm"><div class="ic"><i class="fa-solid fa-mobile-screen"></i></div><div><b>홈 화면에 추가하면 알림창으로도 받아요</b><span class="t">' + (ios ? '아이폰은 공유 버튼 → [홈 화면에 추가] 후 열면 알림을 켤 수 있어요.' : '이 브라우저는 알림창을 지원하지 않아요. 이 화면 안에서는 그대로 받아요.') + '</span></div></div></div>';
    return '<div class="dm-card"><div class="dm-perm"><div class="ic"><i class="fa-solid fa-bell"></i></div><div style="flex:1"><b>이 휴대폰으로 알림 받기</b><span class="t">켜 두면 앱을 닫아도 휴대폰 알림창에 떠요.</span></div><button class="dm-btn sm" data-act="notif">알림 켜기</button></div></div>';
  }
  function renderAlerts() {
    var list = state.alerts.slice().sort(function (a, b) { return b.ts - a.ts; });
    var html = '<div class="dm-hero"><h1>알림</h1><p>출석 · 공지 · 수업 안내가 휴대폰으로 바로 도착해요.</p></div>' + permCard();
    html += '<div class="dm-card"><div class="dm-live-head"><h2 style="margin:0">받은 알림</h2>' + (unread() ? '<button class="dm-link-btn" data-act="readall">모두 읽음</button>' : '') + '</div>';
    html += list.length ? '<ul class="dm-alerts">' + list.map(function (a) {
      return '<li class="dm-al ' + (a.read ? '' : 'unread') + '" data-act="readone" data-id="' + a.id + '"><span class="ic ' + a.type + '"><i class="fa-solid ' + AL_ICON[a.type] + '"></i></span><span class="tx"><span class="tt"><b>' + esc(a.title) + '</b><em>' + timeLabel(a.ts) + '</em></span><p>' + esc(a.body) + '</p></span></li>';
    }).join('') + '</ul>' : '<div class="dm-empty">받은 알림이 없어요.</div>';
    html += '</div>';
    html += '<p class="dm-note">출석 알림은 [출석] 탭에서 학생 화면으로 QR 출석을 하면 바로 도착해요. 알림을 누르면 해당 화면으로 이동해요.</p>';
    return html;
  }

  /* ------------------------------------------------------------------ 화면 전환 */
  var RENDER = { home: renderHome, attendance: renderAttendance, instructors: renderInstructors, leaflet: renderLeaflet, guide: renderGuide, alerts: renderAlerts };
  var cur = BOOT.tab;

  function updateTop() {
    var sub = '학부모 홈', who = '김OO 학부모님';
    if (cur === 'home') sub = '방과후 플랫폼 체험';
    if (cur === 'attendance') {
      if (state.role === 'student') { sub = '학생 · 출석'; who = ME + ' 학생'; }
      else if (state.role === 'teacher') { sub = '강사 · 교실 QR'; who = CLS.teacher + ' 강사님'; }
    }
    $('#dmSub').textContent = sub; $('#dmWho').textContent = who;
  }
  function renderCurrent(keepScroll) {
    var pane = $('#pane-' + cur), scroller = $('#dmScroll'), top = scroller.scrollTop;
    var html = RENDER[cur]();
    if (html !== null) {
      pane.innerHTML = html;
      if (cur === 'guide') { ui.guideBuilt = true; hookGuideFrame(); }
    }
    ui.justChecked = false;
    updateTop(); updateBadge();
    if (keepScroll !== false) scroller.scrollTop = top;
  }
  function visit(tab) {
    if (tab === 'instructors') state.done.teachers = 1;
    if (tab === 'guide') state.done.guide = 1;
    if (tab === 'attendance' && state.role === 'parent') state.done.parent = 1;
    save();
  }
  function go(tab, opts) {
    opts = opts || {};
    if (BOOT.tabs.indexOf(tab) < 0) tab = 'home';
    var changed = tab !== cur;
    cur = tab; ui.cur = tab;
    $$('.dm-pane').forEach(function (p) { p.hidden = p.dataset.pane !== tab; });
    $$('.dm-nav a, .dm-side-menu a').forEach(function (a) { a.classList.toggle('on', a.dataset.go === tab); });
    visit(tab);
    renderCurrent(false);
    $('#dmScroll').scrollTop = 0;
    if (!opts.noPush && (changed || opts.force)) { try { history.pushState({ tab: tab }, '', pathOf(tab)); } catch (e) { /* 주소만 못 바꿈 */ } }
    var qr = $('#dmSideQr'); if (qr) qr.src = '/demo/qr.svg?tab=' + tab;
    document.title = '새담 방과후 플랫폼 체험';
  }
  function tabFromPath() { var m = location.pathname.match(/^\/demo\/?([a-z]*)/); return m && m[1] && BOOT.tabs.indexOf(m[1]) >= 0 ? m[1] : 'home'; }

  /* ------------------------------------------------------------------ 창들 */
  function openSheet(html) {
    var el = $('#dmSheet');
    el.innerHTML = '<div class="dm-sheet"><div class="grab"></div>' + html + '</div>'; el.hidden = false;
  }
  function closeSheet() { var el = $('#dmSheet'); el.hidden = true; el.innerHTML = ''; }

  var scanTimer = null;
  function openScanner(fast) {
    var el = $('#dmScan'), cells = '';
    for (var i = 0; i < 49; i++) { cells += '<i style="opacity:' + ((i * 37 % 11) > 4 ? 1 : 0) + '"></i>'; }
    el.innerHTML = '<div class="dm-vf" id="dmVf"><div class="qrg">' + cells + '</div><div class="line"></div><div class="okm"><i class="fa-solid fa-circle-check"></i></div></div>' +
      '<div><h2 id="dmScanH">교실 QR을 찾는 중…</h2><p id="dmScanP">교실 앞 QR 코드를 사각형 안에 맞춰 주세요.<br>(체험이라 잠시 뒤 자동으로 인식돼요)</p></div><button class="cancel" data-act="closescan">취소</button>';
    el.hidden = false;
    clearTimeout(scanTimer);
    scanTimer = setTimeout(function () {
      var vf = $('#dmVf'); if (!vf) return;
      vf.classList.add('hit');
      $('#dmScanH').textContent = '교실 QR 인식 완료';
      $('#dmScanP').innerHTML = esc(CLS.name) + ' · ' + CLS.room + '<br>출석을 기록하고 있어요…';
      scanTimer = setTimeout(function () { closeScanner(); checkIn(); }, 850);
    }, fast ? 650 : 1700);
  }
  function closeScanner() { clearTimeout(scanTimer); var el = $('#dmScan'); el.hidden = true; el.innerHTML = ''; }

  /* 3D 안내 틀을 안쪽 문서 높이에 맞춘다(같은 출처). 틀 안에 또 스크롤이 생기지 않고 앱의 스크롤 하나로 움직인다. */
  function fitGuideFrame() {
    var f = $('#dmGuideFrame');
    if (!f) return;
    try {
      var h = f.contentDocument.documentElement.scrollHeight;
      if (h > 300) f.style.height = h + 'px';
    } catch (e) { /* 못 재면 기본 높이 */ }
  }
  function hookGuideFrame() {
    var f = $('#dmGuideFrame');
    if (!f || f._hooked) return;
    f._hooked = true;
    f.addEventListener('load', function () {
      fitGuideFrame();
      try {
        var b = f.contentDocument.body;
        if (window.ResizeObserver) new ResizeObserver(fitGuideFrame).observe(b);
        else setInterval(fitGuideFrame, 1000);
      } catch (e) { /* 같은 출처가 아니면 건너뜀 */ }
    });
  }

  function pickRoom(id) {
    var wasBuilt = ui.guideBuilt;
    ui.guideTo = id;
    if (cur !== 'guide') { go('guide', { force: true }); }          // 처음 열면 이 안에서 ?to= 주소로 만들어진다
    var frame = $('#dmGuideFrame');
    if (frame && wasBuilt) { frame.src = '/demo/guide-3d?to=' + encodeURIComponent(id); }
    $$('#pane-guide .dm-guide-chips button').forEach(function (b, i) { b.classList.toggle('on', GUIDE_CHIPS[i].id === id); });
  }

  /* ------------------------------------------------------------------ 눌림 처리 */
  var ACT = {
    step: function (el) {
      var s = STEPS[+el.dataset.i]; if (s.role) { state.role = s.role; save(); }
      go(s.tab, { force: true });
    },
    role: function (el) { state.role = el.dataset.r; save(); visit('attendance'); renderCurrent(false); $('#dmScroll').scrollTop = 0; },
    scan: function () { openScanner(false); },
    endclass: function () {
      var c = counts();
      if (!c.present) { banner('아직 출석한 학생이 없어요', '', true); return; }
      openSheet('<h3>오늘 수업을 마칠까요?</h3><p>출석한 <b>' + c.present + '명</b>이 모두 하교 처리돼요.<br>학부모님께 하교 알림이 가요.</p><div class="btns"><button class="dm-btn block" data-act="doend"><i class="fa-solid fa-door-open"></i> 수업 종료 · 전원 하교</button><button class="dm-btn ghost block" data-act="closesheet">취소</button></div>');
    },
    doend: function () { closeSheet(); var c = counts(); endClass(); banner(c.present + '명을 하교 처리했어요', '', true); renderCurrent(); },
    undoend: function () { ROSTER.forEach(function (r) { var x = state.today[r.n]; if (x) delete x.out; }); save(); renderCurrent(); },
    numpick: function (el) {
      var n = el.dataset.n, no = noOf(n), x = state.today[n];
      if (x && x.st === '출석') { banner(no + '번 ' + n + ' 학생은 이미 출석했어요 ✓', '', true); return; }
      openSheet('<h3>' + no + '번 ' + esc(n) + ' 학생이 맞나요?</h3><p>내 번호일 때만 눌러 주세요.<br>출석이 기록되고 학부모님께 알림이 가요.</p><div class="btns">' +
        '<button class="dm-btn green block" data-act="numok" data-n="' + esc(n) + '"><i class="fa-solid fa-check"></i> 네, 내 번호예요</button><button class="dm-btn ghost block" data-act="closesheet">아니에요</button></div>');
    },
    numok: function (el) {
      var n = el.dataset.n, x = state.today[n];
      closeSheet();
      if (x && x.st === '출석') return;
      state.done.number = 1;
      if (n === ME) { checkIn('num'); $('#dmScroll').scrollTop = 0; return; }     // 이 휴대폰의 학생이면 출석 완료 화면까지 이어진다
      setStatus(n, '출석', 'num');
      banner(noOf(n) + '번 ' + n + ' 학생 출석 완료!', '', true);
      renderCurrent();
    },
    closescan: closeScanner,
    asstudent: function () { state.role = 'student'; save(); renderCurrent(false); $('#dmScroll').scrollTop = 0; openScanner(false); },
    kid: function (el) { state.kid = el.dataset.n; save(); renderCurrent(); },
    goalerts: function () { go('alerts'); },
    call: function (el) {
      var t = TEACHERS[+el.dataset.i];
      openSheet('<h3>' + t.name + ' 강사님께 전화할까요?</h3><p>체험 화면이라 실제 전화는 걸리지 않아요.<br>실제 서비스에서는 이 버튼으로 담당 강사님께 바로 전화가 연결돼요. 전화번호는 학교 담당자가 등록한 번호만 보여요.</p><div class="btns"><button class="dm-btn block" data-act="closesheet">확인</button></div>');
    },
    closesheet: closeSheet,
    room: function (el) { pickRoom(el.dataset.id); },
    quarter: function (el) {
      $$('.dm-qchips button').forEach(function (b) { b.classList.toggle('on', b === el); });
      var t = $('#lfq' + el.dataset.q); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
    lf: function (el) { openReader(el.dataset.id); },
    closerd: closeReader,
    rdprev: function () { readerGo(rd.i - 1); },
    rdnext: function () { readerGo(rd.i + 1); },
    share: function () {
      var url = location.origin + '/demo/leaflet', title = rd ? rd.l.title : 'e리플렛';
      if (navigator.share) { navigator.share({ title: title, url: url }).catch(function () { /* 취소 */ }); return; }
      if (navigator.clipboard) { navigator.clipboard.writeText(url).then(function () { banner('링크를 복사했어요', '', true); }); }
    },
    notif: function () {
      if (!('Notification' in window)) return;
      Notification.requestPermission().then(function (p) {
        renderCurrent();
        if (p === 'granted') { registerSW().then(function () { systemNotify('알림이 켜졌어요', '이제 출석·공지 알림이 이 휴대폰 알림창으로도 도착해요.'); }).catch(function () { banner('알림을 켰어요', '', true); }); }
      });
    },
    readall: function () { state.alerts.forEach(function (a) { a.read = true; }); save(); renderCurrent(); },
    readone: function (el) {
      var a = state.alerts.filter(function (x) { return x.id === el.dataset.id; })[0];
      if (!a) return;
      var wasRead = a.read;
      a.read = true;
      if (a.type === 'attend' || a.type === 'absent') state.done.alert = 1;
      save();
      if (a.go && BOOT.tabs.indexOf(a.go) >= 0) { go(a.go, { force: true }); return; }   // 새 리플렛 알림 등은 해당 화면으로
      if (!wasRead) renderCurrent();
    },
    setst: function (el) {
      var n = el.dataset.n, note = n === ME ? '<p>김하늘은 이 휴대폰의 학생이에요. 상태를 바꾸면 <b>학부모 알림</b>이 도착해요.</p>' : '<p>강사가 직접 출석 상태를 바꿀 수 있어요.</p>';
      openSheet('<h3>' + n + ' 학생</h3>' + note + '<div class="btns"><button class="dm-btn green block" data-act="applyst" data-n="' + n + '" data-s="출석">출석 처리</button><button class="dm-btn block" style="background:linear-gradient(135deg,#e11d48,#f43f5e);box-shadow:0 8px 18px rgba(225,29,72,.28)" data-act="applyst" data-n="' + n + '" data-s="결석">결석 처리</button><button class="dm-btn ghost block" data-act="applyst" data-n="' + n + '" data-s="대기">대기로 되돌리기</button></div>');
    },
    applyst: function (el) { closeSheet(); setStatus(el.dataset.n, el.dataset.s); renderCurrent(); },
    reset: function () {
      openSheet('<h3>체험을 처음부터 다시 할까요?</h3><p>출석 기록과 받은 알림이 모두 처음 상태로 돌아가요. 이 휴대폰에만 해당돼요.</p><div class="btns"><button class="dm-btn block" data-act="doreset">처음부터 다시</button><button class="dm-btn ghost block" data-act="closesheet">취소</button></div>');
    },
    doreset: function () {
      closeSheet(); closeReader(); closeScanner();
      try { localStorage.removeItem(KEY); } catch (e) { /* 없음 */ }
      state = fresh(); save(); ui.guideTo = '';
      var f = $('#dmGuideFrame'); if (f) f.src = '/demo/guide-3d';
      go('home', { force: true }); banner('처음 상태로 돌렸어요', '', true);
    }
  };

  document.addEventListener('click', function (e) {
    var a = e.target.closest('a[data-go]');
    if (a && !(e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1)) { e.preventDefault(); go(a.dataset.go, { force: true }); return; }
    var back = e.target.closest('#dmSheet'); if (back && e.target === back) { closeSheet(); return; }
    var t = e.target.closest('[data-act]');
    if (t && ACT[t.dataset.act]) { ACT[t.dataset.act](t); }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { if (!$('#dmSheet').hidden) closeSheet(); else if (rd) closeReader(); else if (!$('#dmScan').hidden) closeScanner(); }
    if (rd && e.key === 'ArrowRight') readerGo(rd.i + 1);
    if (rd && e.key === 'ArrowLeft') readerGo(rd.i - 1);
  });
  window.addEventListener('popstate', function () { go(tabFromPath(), { noPush: true }); });
  window.addEventListener('focus', function () { updateBadge(); });
  var sideReset = $('#dmSideReset'); if (sideReset) sideReset.addEventListener('click', function () { ACT.reset(); });

  /* ------------------------------------------------------------------ 시작 */
  state = load(); save();
  // 교실 QR을 다른 휴대폰 카메라로 찍어 들어온 경우(?scan=1)인지 주소를 정리하기 전에 읽어 둔다.
  var SCAN = /(^|[?&])scan=1(&|$)/.test(location.search) && BOOT.tab === 'attendance';
  go(BOOT.tab, { noPush: true });
  try { history.replaceState({ tab: BOOT.tab }, '', location.pathname); } catch (e) { /* 주소 정리 못 함 */ }

  // 학생 화면에서 바로 QR 인식 → 출석 흐름을 보여 준다.
  if (SCAN) {
    state.role = 'student'; save(); renderCurrent(false);
    setTimeout(function () { openScanner(true); }, 350);
  }
})();
