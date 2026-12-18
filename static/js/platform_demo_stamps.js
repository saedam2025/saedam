/* 방과후 플랫폼 체험 — 출석 도장 모양.
 * 별·하트·꽃 같은 10가지 모양이 돌아가며 찍힌다. SVG로 그린 가상 그림이며 서버·저장소를 쓰지 않는다.
 * (platform_demo.js 가 window.DM_STAMPS 를 쓴다)
 */
(function () {
  'use strict';

  /* ------------------------------------------------------------------ 출석 도장 */
  function face(cx, cy, s) {
    return '<g fill="#3b2a4a" opacity=".78"><circle cx="' + (cx - 5 * s) + '" cy="' + (cy - 1.5 * s) + '" r="' + 1.9 * s + '"/><circle cx="' + (cx + 5 * s) + '" cy="' + (cy - 1.5 * s) + '" r="' + 1.9 * s + '"/></g>' +
      '<path d="M' + (cx - 3.2 * s) + ' ' + (cy + 2.6 * s) + 'q' + 3.2 * s + ' ' + 3.4 * s + ' ' + 6.4 * s + ' 0" fill="none" stroke="#3b2a4a" stroke-opacity=".78" stroke-width="' + 1.6 * s + '" stroke-linecap="round"/>' +
      '<circle cx="' + (cx - 8 * s) + '" cy="' + (cy + 2.4 * s) + '" r="' + 2.1 * s + '" fill="#ff6f91" opacity=".45"/><circle cx="' + (cx + 8 * s) + '" cy="' + (cy + 2.4 * s) + '" r="' + 2.1 * s + '" fill="#ff6f91" opacity=".45"/>';
  }
  var SHAPES = [
    { k: 'star', n: '별', d: function (f) { return '<path d="M24 3.5l6.1 13.2 14.4 1.6-10.8 9.7 3.1 14.2L24 34.8 11.2 42.2l3.1-14.2L3.5 18.3l14.4-1.6z" fill="' + f + '"/>'; }, f: [24, 24, 1] },
    { k: 'heart', n: '하트', d: function (f) { return '<path d="M24 43C8 31 4 22 4 15.6 4 9.8 8.6 6 13.8 6c4 0 7.4 2.3 10.2 6.4C26.8 8.3 30.2 6 34.2 6 39.4 6 44 9.8 44 15.6 44 22 40 31 24 43z" fill="' + f + '"/>'; }, f: [24, 22, 1] },
    { k: 'flower', n: '꽃', d: function (f) {
      return [[24, 11], [36, 20], [31.5, 34.5], [16.5, 34.5], [12, 20]].map(function (p) { return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="9.5" fill="' + f + '"/>'; }).join('') + '<circle cx="24" cy="25" r="10" fill="#ffe08a"/>'; }, f: [24, 25, .9] },
    { k: 'cloud', n: '구름', d: function (f) { return '<path d="M13 38a9 9 0 0 1-1-17.9 11.5 11.5 0 0 1 22.2-2.4A10 10 0 0 1 35 38z" fill="' + f + '"/>'; }, f: [24, 29, 1] },
    { k: 'moon', n: '달', d: function (f) { return '<path d="M31 5a19 19 0 1 0 12 31A16 16 0 0 1 31 5z" fill="' + f + '"/>'; }, f: [17, 27, .8] },
    { k: 'sun', n: '해', d: function (f) {
      var rays = '', i, a;
      for (i = 0; i < 8; i++) { a = i * Math.PI / 4; rays += '<line x1="' + (24 + 16 * Math.cos(a)).toFixed(1) + '" y1="' + (24 + 16 * Math.sin(a)).toFixed(1) + '" x2="' + (24 + 21 * Math.cos(a)).toFixed(1) + '" y2="' + (24 + 21 * Math.sin(a)).toFixed(1) + '" stroke="' + f + '" stroke-width="4" stroke-linecap="round"/>'; }
      return rays + '<circle cx="24" cy="24" r="13" fill="' + f + '"/>'; }, f: [24, 24, 1] },
    { k: 'clover', n: '네잎클로버', d: function (f) {
      return [[24, 11.5], [36.5, 24], [24, 36.5], [11.5, 24]].map(function (p) { return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="8.6" fill="' + f + '"/>'; }).join('') + '<circle cx="24" cy="24" r="8" fill="' + f + '"/><path d="M30 30q8 8 10 14" fill="none" stroke="' + f + '" stroke-width="3" stroke-linecap="round"/>'; }, f: [24, 24, .9] },
    { k: 'paw', n: '발바닥', d: function (f) {
      return '<ellipse cx="24" cy="32" rx="12" ry="10" fill="' + f + '"/><circle cx="11" cy="23" r="5" fill="' + f + '"/><circle cx="19.5" cy="14" r="5.6" fill="' + f + '"/><circle cx="28.5" cy="14" r="5.6" fill="' + f + '"/><circle cx="37" cy="23" r="5" fill="' + f + '"/>'; }, f: [24, 32, .8] },
    { k: 'gem', n: '보석', d: function (f) { return '<path d="M13 7h22l10 13L24 43 3 20z" fill="' + f + '"/><path d="M3 20h42M17 7l-4 13 11 23M31 7l4 13-11 23" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1.6" stroke-linejoin="round"/>'; }, f: null },
    { k: 'smile', n: '웃는 얼굴', d: function (f) { return '<circle cx="24" cy="24" r="20" fill="' + f + '"/>'; }, f: [24, 24, 1.1] }
  ];
  var COLORS = ['#ffb703', '#ff6b8b', '#8b7cf6', '#33b5e5', '#2fc08a', '#ff8a3d', '#e86bd1', '#5b8def', '#7bc74d', '#f4a000'];

  function stamp(i, absent) {
    var s = SHAPES[i % SHAPES.length], col = COLORS[(i * 3 + 1) % COLORS.length];
    if (absent) {
      return '<svg class="stp x" viewBox="0 0 48 48" aria-hidden="true"><g fill="#f1f4fa" stroke="#c3cee3" stroke-width="2" stroke-dasharray="3.5 3.5" stroke-linejoin="round">' + s.d('#f1f4fa') + '</g></svg>';
    }
    return '<svg class="stp" viewBox="0 0 48 48" aria-hidden="true"><g stroke="rgba(40,25,70,.2)" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">' + s.d(col) + '</g>' +
      '<ellipse cx="15" cy="13" rx="4.2" ry="2.2" fill="#fff" opacity=".5" transform="rotate(-35 15 13)"/>' + (s.f ? face(s.f[0], s.f[1], s.f[2]) : '<g fill="#3b2a4a" opacity=".75"><circle cx="20" cy="22" r="1.9"/><circle cx="28" cy="22" r="1.9"/><path d="M21 27q3 3 6 0" fill="none" stroke="#3b2a4a" stroke-width="1.6" stroke-linecap="round"/></g>') + '</svg>';
  }

  window.DM_STAMPS = { stamp: stamp, SHAPES: SHAPES };
})();
