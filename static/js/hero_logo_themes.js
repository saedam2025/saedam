/* 메인 히어로 새담 로고 연출 30가지 (2026-12-14)
 * - 접속(메인화면을 열 때)마다 30가지 중 하나를 무작위로 고른다. 직전 연출은 피한다(localStorage 'saedam_logo_theme').
 * - 그림 칸([data-logo-themes] — 메인 .hx-art, 센터장 업무공간 .cw-art)을 누르면 다른 연출로 바뀐다.
 * - 로고 그림은 그대로 두고 뒤쪽 원판 색·주변 효과·로고 빛만 바꾼다. 스타일은 static/css/hero_logo_themes.css.
 * - 연출을 더하려면 THEMES 에 한 줄 더하면 된다(fx = 입자 묶음, deco = 장식, accent = 로고 강조).
 */
(function () {
    'use strict';

    var STORE_KEY = 'saedam_logo_theme';

    /* fx 항목: kind(움직임) · shape(모양) · layer(stage=원판 안 / out=그림 전체 / front=로고 앞) · n(개수)
       size·t(초)는 [최소, 최대], colors 중 무작위, icon 은 Font Awesome 이름 */
    var THEMES = [
        { key: 'sakura', name: '봄날 벚꽃', icon: 'fa-spa', accent: 'sweep', color: '#e86a9a',
          disc: 'radial-gradient(circle at 50% 40%, #fff 0%, #ffeef4 55%, #ffd9e6 100%)', shadow: 'rgba(232,106,154,.4)',
          deco: ['glow'], fx: [{ kind: 'fall', shape: 'petal', layer: 'out', n: 18, size: [9, 15], t: [8, 13], colors: ['#ffb3cb', '#ffc7d9', '#ff9ebe', '#ffd6e3'], sw: 26, r: 540 }] },
        { key: 'snow', name: '첫눈 오는 날', icon: 'fa-snowflake', accent: 'glow', glowLogo: 'rgba(160,210,255,.95)', color: '#4a9be0',
          disc: 'radial-gradient(circle at 50% 35%, #ffffff 0%, #eef6ff 55%, #d8e9fb 100%)',
          deco: ['glow'], fx: [{ kind: 'fall', shape: 'icon', icon: 'fa-snowflake', layer: 'out', n: 10, size: [10, 16], t: [9, 14], colors: ['#9cc8f2', '#b9d9f7', '#7fb4e8'], sw: 18, r: 300 },
                                { kind: 'fall', shape: 'dot', layer: 'out', n: 16, size: [3, 6], t: [7, 11], colors: ['#c4def7', '#aacfef'], sw: 12, r: 0 }] },
        { key: 'aurora', name: '오로라 물결', icon: 'fa-wand-magic-sparkles', accent: 'sweep', color: '#5e8bd8',
          disc: 'radial-gradient(circle at 50% 50%, #ffffff 0%, #f1f4ff 60%, #e3ebff 100%)',
          deco: ['aurora'], fx: [{ kind: 'twinkle', shape: 'star', layer: 'stage', ring: [30, 48], n: 10, size: [6, 11], t: [3, 6], colors: ['#ffffff', '#c9f5e7', '#ddd4ff'] }] },
        { key: 'rainbow', name: '무지개 고리', icon: 'fa-rainbow', accent: 'sweep', color: '#9b6bff',
          disc: 'radial-gradient(circle at 50% 45%, #ffffff 0%, #fbf7ff 60%, #f1ecff 100%)',
          deco: ['halo'], fx: [{ kind: 'twinkle', shape: 'star', layer: 'front', ring: [33, 44], n: 8, size: [10, 16], t: [3, 5], colors: ['#ffd36b', '#ff8fb1', '#5cc8ff', '#8fe08a'] }] },
        { key: 'bubble', name: '비눗방울 놀이', icon: 'fa-circle', accent: 'breathe', color: '#2aa5e0',
          disc: 'radial-gradient(circle at 50% 40%, #ffffff 0%, #eaf8ff 55%, #cfeefd 100%)',
          fx: [{ kind: 'rise', shape: 'bubble', layer: 'out', n: 14, size: [14, 34], t: [9, 15], colors: ['rgba(120,200,255,.55)', 'rgba(190,150,255,.45)', 'rgba(255,170,210,.45)', 'rgba(140,230,200,.5)'], sw: 22, o: .95 }] },
        { key: 'firefly', name: '반딧불 숲', icon: 'fa-tree', accent: 'glow', glowLogo: 'rgba(220,240,120,.9)', color: '#5aa83a',
          disc: 'radial-gradient(circle at 50% 45%, #fbfff2 0%, #eef8df 55%, #dcefc6 100%)',
          deco: ['glow'], fx: [{ kind: 'wander', shape: 'glow', layer: 'out', n: 16, size: [4, 7], t: [6, 11], colors: ['#d9f26b', '#f6e05e', '#b8f36b'], dx: 34, dy: 26 }] },
        { key: 'sunny', name: '햇살 가득', icon: 'fa-sun', accent: 'sweep', color: '#f0a020',
          disc: 'radial-gradient(circle at 50% 50%, #fffdf3 0%, #fff4cf 55%, #ffe6a3 100%)', shadow: 'rgba(240,160,32,.4)',
          deco: ['rays', 'glow'], fx: [{ kind: 'twinkle', shape: 'dot', layer: 'stage', ring: [22, 46], n: 12, size: [3, 6], t: [2.5, 4.5], colors: ['#ffffff', '#fff1b8'] }] },
        { key: 'ripple', name: '잔잔한 파문', icon: 'fa-water', accent: 'breathe', glowLogo: 'rgba(80,200,220,.8)', color: '#1ba3b8',
          disc: 'radial-gradient(circle at 50% 50%, #f6fdff 0%, #e2f7fb 55%, #c9eef5 100%)',
          fx: [{ kind: 'ripple', shape: 'ring', layer: 'stage', n: 4, size: [240, 240], t: [6, 6], even: true, colors: ['rgba(60,180,210,.55)'], o: .8, sizeCq: 100 }] },
        { key: 'confetti', name: '축하 꽃가루', icon: 'fa-champagne-glasses', accent: 'sweep', color: '#ff7a59',
          disc: 'radial-gradient(circle at 50% 45%, #ffffff 0%, #fff7f1 60%, #ffe9dc 100%)',
          fx: [{ kind: 'confetti', shape: 'rect', layer: 'out', n: 26, size: [7, 12], t: [6, 10], colors: ['#ff6b8b', '#ffc542', '#4cc3ff', '#7ed957', '#a78bfa', '#ff9f43'], sw: 30 }] },
        { key: 'orbit', name: '별빛 궤도', icon: 'fa-satellite', accent: 'glow', glowLogo: 'rgba(140,150,255,.9)', color: '#6a6ff0',
          disc: 'radial-gradient(circle at 50% 50%, #ffffff 0%, #f0f1ff 55%, #dfe2ff 100%)',
          deco: [{ type: 'ring', rw: '64cqw', t: 40, c: 'rgba(110,120,240,.45)' }, { type: 'ring', rw: '78cqw', t: 60, c: 'rgba(110,170,240,.35)', rev: true }],
          fx: [{ kind: 'orbit', shape: 'glow', layer: 'out', n: 3, size: [7, 9], t: [14, 14], rad: '32cqw', colors: ['#6a6ff0', '#9b8cff'], center: true },
               { kind: 'orbit', shape: 'glow', layer: 'out', n: 4, size: [5, 7], t: [22, 22], rad: '39cqw', colors: ['#4aa8f0', '#7cc8ff'], center: true, rev: true }] },
        { key: 'heart', name: '하트 뿅뿅', icon: 'fa-heart', accent: 'breathe', glowLogo: 'rgba(255,140,180,.85)', color: '#f0508a',
          disc: 'radial-gradient(circle at 50% 45%, #ffffff 0%, #fff0f5 55%, #ffdbe8 100%)',
          fx: [{ kind: 'rise', shape: 'icon', icon: 'fa-heart', layer: 'out', n: 14, size: [10, 20], t: [8, 13], colors: ['#ff7aa8', '#ff9ec0', '#ff5c8d', '#ffb8cf'], sw: 18 }] },
        { key: 'autumn', name: '가을 단풍', icon: 'fa-leaf', accent: 'sway', color: '#e2742b',
          disc: 'radial-gradient(circle at 50% 45%, #fffaf3 0%, #ffefdc 55%, #ffdcbc 100%)', shadow: 'rgba(226,116,43,.35)',
          fx: [{ kind: 'fall', shape: 'icon', icon: 'fa-leaf', layer: 'out', n: 15, size: [11, 18], t: [9, 14], colors: ['#f0883e', '#e85d3a', '#f4b63f', '#c9682a'], sw: 30, r: 420 }] },
        { key: 'butterfly', name: '나비 정원', icon: 'fa-feather', accent: 'sway', color: '#8b5cf6',
          disc: 'radial-gradient(circle at 50% 45%, #ffffff 0%, #f5fbea 55%, #e4f3cf 100%)',
          fx: [{ kind: 'wander', shape: 'bfly', layer: 'out', n: 7, size: [14, 20], t: [8, 12], colors: ['#a78bfa', '#ff9ec0', '#7cc8ff', '#ffc542'], dx: 40, dy: 30, o: .95 }] },
        { key: 'balloon', name: '풍선 여행', icon: 'fa-gift', accent: 'breathe', color: '#ff6b8b',
          disc: 'radial-gradient(circle at 50% 40%, #ffffff 0%, #eef7ff 60%, #d9ecff 100%)',
          fx: [{ kind: 'rise', shape: 'balloon', layer: 'out', n: 9, size: [14, 22], t: [11, 16], colors: ['#ff8fa8', '#ffc542', '#6cc6ff', '#8fe08a', '#b59bff'], sw: 14, o: .92 }] },
        { key: 'music', name: '음악 산책', icon: 'fa-music', accent: 'sway', color: '#7c5cd6',
          disc: 'radial-gradient(circle at 50% 45%, #ffffff 0%, #f6f2ff 55%, #e9e0ff 100%)',
          deco: [{ type: 'ring', rw: '68cqw', t: 50, c: 'rgba(124,92,214,.3)' }],
          fx: [{ kind: 'rise', shape: 'icon', icon: ['fa-music', 'fa-music', 'fa-headphones-simple'], layer: 'out', n: 12, size: [12, 20], t: [8, 12], colors: ['#7c5cd6', '#a78bfa', '#5aa9e6', '#ff8fb1'], sw: 24 }] },
        { key: 'plane', name: '종이비행기', icon: 'fa-paper-plane', accent: 'sweep', color: '#3d8fe0',
          disc: 'radial-gradient(circle at 50% 45%, #ffffff 0%, #eef6ff 60%, #dcebfd 100%)',
          fx: [{ kind: 'drift', shape: 'icon', icon: 'fa-paper-plane', layer: 'out', n: 5, size: [14, 20], t: [10, 15], colors: ['#5aa9e6', '#7cc8ff', '#a78bfa'], sw: 18, ang: 12, yr: [12, 82] },
               { kind: 'drift', shape: 'cloud', layer: 'stage', n: 3, size: [18, 26], t: [18, 26], colors: ['#fff'], sw: 4, yr: [20, 80] }] },
        { key: 'meteor', name: '유성우', icon: 'fa-meteor', accent: 'glow', glowLogo: 'rgba(150,170,255,.95)', color: '#5865d8',
          disc: 'radial-gradient(circle at 50% 40%, #ffffff 0%, #eef0ff 50%, #d9dcfb 100%)',
          fx: [{ kind: 'meteor', shape: 'meteor', layer: 'out', n: 7, size: [60, 100], t: [4, 7], colors: ['#7c8cff', '#5cc8ff', '#b59bff'], xr: [0, 60], yr: [0, 40], ang: 32 },
               { kind: 'twinkle', shape: 'star', layer: 'stage', ring: [28, 48], n: 10, size: [5, 9], t: [2.5, 4.5], colors: ['#ffffff', '#c7ccff'] }] },
        { key: 'bokeh', name: '보케 조명', icon: 'fa-lightbulb', accent: 'glow', glowLogo: 'rgba(255,200,120,.9)', color: '#e39a2d',
          disc: 'radial-gradient(circle at 50% 45%, #fffefa 0%, #fff6e6 55%, #ffe9cc 100%)',
          fx: [{ kind: 'float', shape: 'bokeh', layer: 'out', n: 12, size: [30, 70], t: [7, 12], colors: ['rgba(255,196,110,.55)', 'rgba(255,150,180,.45)', 'rgba(130,200,255,.45)', 'rgba(170,230,140,.45)'], dx: 26, dy: -22, o: .8 }] },
        { key: 'constellation', name: '별자리 이야기', icon: 'fa-star', accent: 'sweep', color: '#6d72e8',
          disc: 'radial-gradient(circle at 50% 45%, #ffffff 0%, #f0f2ff 55%, #e0e5ff 100%)',
          deco: ['const'], fx: [{ kind: 'twinkle', shape: 'star', layer: 'front', ring: [34, 46], n: 6, size: [9, 14], t: [3, 5], colors: ['#ffd36b', '#9ba6ff'] }] },
        { key: 'ocean', name: '푸른 바다', icon: 'fa-fish', accent: 'sway', color: '#1d8fd8',
          disc: 'linear-gradient(180deg, #f8fdff 0%, #e6f6ff 55%, #cdeafd 100%)',
          deco: [{ type: 'wave', wh: '30%', t: 9, c: 'rgba(42,165,224,.25)' }, { type: 'wave', wh: '22%', t: 6, c: 'rgba(42,165,224,.35)', rev: true }],
          fx: [{ kind: 'rise', shape: 'bubble', layer: 'stage', n: 10, size: [6, 14], t: [6, 10], colors: ['rgba(80,170,230,.6)'], sw: 8, o: .9 }] },
        { key: 'cloud', name: '구름 산책', icon: 'fa-cloud', accent: 'breathe', glowLogo: 'rgba(255,220,120,.85)', color: '#3f98e3',
          disc: 'linear-gradient(180deg, #cfe8ff 0%, #e6f3ff 60%, #fbfdff 100%)',
          deco: ['sun'], fx: [{ kind: 'drift', shape: 'cloud', layer: 'stage', n: 6, size: [18, 30], t: [16, 26], colors: ['#fff'], sw: 5, yr: [14, 86] }] },
        { key: 'kaleido', name: '만화경', icon: 'fa-dharmachakra', accent: 'sweep', color: '#e0559a',
          disc: 'radial-gradient(circle at 50% 50%, #ffffff 0%, #fffafc 50%, #f7f1ff 100%)',
          deco: ['kaleido', 'kaleido-rev'] },
        { key: 'neon', name: '네온 펄스', icon: 'fa-bolt', accent: 'glow', glowLogo: 'rgba(90,220,255,.95)', color: '#14a7d8',
          disc: 'radial-gradient(circle at 50% 50%, #ffffff 0%, #f1fbff 55%, #e2f3ff 100%)',
          fx: [{ kind: 'ripple', shape: 'ring', layer: 'out', n: 3, t: [4.5, 4.5], even: true, colors: ['rgba(40,200,255,.75)', 'rgba(255,90,200,.6)', 'rgba(120,110,255,.65)'], o: .9, sizeCq: 62, center: true }] },
        { key: 'dandelion', name: '민들레 홀씨', icon: 'fa-seedling', accent: 'sway', color: '#8bb33a',
          disc: 'radial-gradient(circle at 50% 45%, #fffff7 0%, #f8fbe6 55%, #ecf3cc 100%)',
          fx: [{ kind: 'rise', shape: 'seed', layer: 'out', n: 12, size: [17, 24], t: [12, 18], colors: ['rgba(115,130,95,.85)', 'rgba(145,155,115,.8)'], sw: 40, o: .85 }] },
        { key: 'watercolor', name: '수채화 물감', icon: 'fa-palette', accent: 'breathe', color: '#e2609c',
          disc: 'radial-gradient(circle at 50% 50%, #ffffff 0%, #fffdfb 70%, #fbf4ef 100%)',
          fx: [{ kind: 'blob', shape: 'blob', layer: 'stage', n: 6, size: [70, 120], t: [8, 13], colors: ['rgba(255,150,190,.55)', 'rgba(140,200,255,.55)', 'rgba(255,215,120,.55)', 'rgba(160,225,150,.5)', 'rgba(190,160,255,.5)'], dx: 16, dy: 14, xr: [18, 82], yr: [18, 82] }] },
        { key: 'crystal', name: '크리스털', icon: 'fa-gem', accent: 'sweep', color: '#3aa6c9',
          disc: 'linear-gradient(135deg, #f4fdff 0%, #ddf3fb 45%, #eef0ff 100%)',
          deco: ['hex', 'shine'], fx: [{ kind: 'twinkle', shape: 'star', layer: 'front', ring: [32, 45], n: 8, size: [9, 15], t: [2.6, 4.2], colors: ['#ffffff', '#bdefff', '#d9d2ff'] }] },
        { key: 'gold', name: '황금 반짝이', icon: 'fa-crown', accent: 'sweep', color: '#c99418',
          disc: 'radial-gradient(circle at 50% 45%, #fffdf5 0%, #fdf3d6 55%, #f6e2a8 100%)', shadow: 'rgba(201,148,24,.4)',
          deco: ['glow'], fx: [{ kind: 'twinkle', shape: 'star', layer: 'out', ring: [26, 46], n: 16, size: [7, 14], t: [2.4, 4.6], colors: ['#f4c542', '#ffdf7e', '#e8b02e', '#fff2b3'] },
                                { kind: 'fall', shape: 'dot', layer: 'stage', n: 14, size: [2, 4], t: [6, 10], colors: ['#e8b02e', '#f4c542'], sw: 8, r: 0, o: .8 }] },
        { key: 'planet', name: '행성 여행', icon: 'fa-earth-asia', accent: 'glow', glowLogo: 'rgba(130,170,255,.9)', color: '#4f7df0',
          disc: 'radial-gradient(circle at 50% 45%, #ffffff 0%, #eef3ff 55%, #dbe5ff 100%)',
          deco: [{ type: 'ring', rw: '72cqw', t: 70, c: 'rgba(79,125,240,.3)' }],
          fx: [{ kind: 'orbit', shape: 'planet', layer: 'out', n: 3, size: [12, 18], t: [24, 24], rad: '36cqw', colors: ['#ff9f6b', '#6cc6ff', '#b59bff'], center: true },
               { kind: 'twinkle', shape: 'star', layer: 'out', ring: [40, 50], n: 10, size: [5, 9], t: [2.5, 4.5], colors: ['#ffd36b', '#9ec0ff'] }] },
        { key: 'clover', name: '네잎클로버 행운', icon: 'fa-clover', accent: 'breathe', glowLogo: 'rgba(120,210,120,.85)', color: '#3aa35a',
          disc: 'radial-gradient(circle at 50% 45%, #ffffff 0%, #effaf0 55%, #d8f1dc 100%)',
          fx: [{ kind: 'fall', shape: 'clover', layer: 'out', n: 12, size: [12, 18], t: [10, 15], colors: ['#5cc46e', '#7fd68a', '#43b05c'], sw: 22, r: 360 },
               { kind: 'twinkle', shape: 'star', layer: 'front', ring: [34, 44], n: 5, size: [9, 13], t: [3, 5], colors: ['#ffd36b'] }] },
        { key: 'classic', name: '새담 블루', icon: 'fa-star', accent: '', color: '#1b6ec2', original: true }
    ];

    function rand(a, b) { return a + Math.random() * (b - a); }
    function pick(list) { return list[Math.floor(Math.random() * list.length)]; }
    function range(v, d) { return Array.isArray(v) ? v : (v == null ? d : [v, v]); }

    function el(tag, cls) { var e = document.createElement(tag); if (cls) e.className = cls; return e; }

    /* 원판(또는 그림 칸) 중심 둘레의 고리 안 무작위 위치. 원판 중심 = 50%, 그림 칸 기준이면 52%·51.5% */
    function ringPoint(ring, layer) {
        var ang = Math.random() * Math.PI * 2;
        var r = rand(ring[0], ring[1]);
        if (layer === 'stage') return [50 + Math.cos(ang) * r, 50 + Math.sin(ang) * r];
        // 그림 칸(500×330 비율): 가로 % 와 세로 % 의 비율을 맞춘다
        return [52 + Math.cos(ang) * r * 0.56, 51.5 + Math.sin(ang) * r * 0.8485];
    }

    function makeParticle(fx, i) {
        var p = el('i', 'lt-p k-' + fx.kind + ' sh-' + fx.shape);
        var size = range(fx.size, [8, 12]);
        var t = range(fx.t, [6, 10]);
        var dur = rand(t[0], t[1]);
        var s = p.style;
        s.setProperty('--s', rand(size[0], size[1]).toFixed(1) + 'px');
        s.setProperty('--t', dur.toFixed(2) + 's');
        s.setProperty('--c', pick(fx.colors || ['#fff']));
        if (fx.o != null) s.setProperty('--o', fx.o);
        // 처음부터 화면에 고르게 퍼져 있도록 음수 지연
        var delay = fx.even ? -(dur / fx.n) * i : -Math.random() * dur;
        s.setProperty('--d', delay.toFixed(2) + 's');

        var xr = fx.xr || [2, 98], yr = fx.yr || [6, 94];
        switch (fx.kind) {
            case 'fall': case 'confetti': case 'rise':
                s.setProperty('--x', rand(xr[0], xr[1]).toFixed(1) + '%');
                s.setProperty('--sw', (rand(-1, 1) * (fx.sw || 20)).toFixed(1) + 'px');
                s.setProperty('--r', (fx.r == null ? 360 : fx.r) * (Math.random() < 0.5 ? -1 : 1) + 'deg');
                break;
            case 'orbit':
                s.setProperty('--x', fx.center && fx.layer === 'out' ? '52%' : '50%');
                s.setProperty('--y', fx.center && fx.layer === 'out' ? '51.5%' : '50%');
                s.setProperty('--a', (360 / fx.n * i + rand(-15, 15)).toFixed(0) + 'deg');
                s.setProperty('--rad', fx.rad || '40cqw');
                s.setProperty('--d', '0s');
                if (fx.rev) s.setProperty('--dirn', 'reverse');
                break;
            case 'ripple':
                if (fx.center && fx.layer === 'out') { s.setProperty('--x', '52%'); s.setProperty('--y', '51.5%'); }
                if (fx.sizeCq) {
                    s.setProperty('--s', fx.sizeCq + 'cqw');
                }
                break;
            case 'meteor':
                s.setProperty('--x', rand(xr[0], xr[1]).toFixed(1) + '%');
                s.setProperty('--y', rand(yr[0], yr[1]).toFixed(1) + '%');
                s.setProperty('--ang', (fx.ang || 30) + rand(-6, 6) + 'deg');
                break;
            case 'drift':
                s.setProperty('--y', rand(yr[0], yr[1]).toFixed(1) + '%');
                s.setProperty('--sw', (rand(0.4, 1) * (fx.sw || 10)).toFixed(1) + 'px');
                if (fx.ang) s.setProperty('--ang', fx.ang + 'deg');
                break;
            default: { // twinkle · wander · float · blob
                var pt = fx.ring ? ringPoint(fx.ring, fx.layer) : [rand(xr[0], xr[1]), rand(yr[0], yr[1])];
                s.setProperty('--x', pt[0].toFixed(1) + '%');
                s.setProperty('--y', pt[1].toFixed(1) + '%');
                if (fx.dx) s.setProperty('--dx', (rand(-1, 1) * fx.dx).toFixed(1) + 'px');
                if (fx.dy) s.setProperty('--dy', (rand(-1, 1) * fx.dy).toFixed(1) + 'px');
            }
        }
        if (fx.shape === 'icon') {
            var icon = Array.isArray(fx.icon) ? pick(fx.icon) : fx.icon;
            p.appendChild(el('i', 'fa-solid ' + icon));
        }
        return p;
    }

    function makeConstellation() {
        var ns = 'http://www.w3.org/2000/svg';
        var svg = document.createElementNS(ns, 'svg');
        svg.setAttribute('class', 'lt-deco d-const');
        svg.setAttribute('viewBox', '0 0 100 100');
        var pts = [];
        var start = Math.random() * Math.PI * 2;
        for (var i = 0; i < 9; i++) {
            var ang = start + i * (Math.PI * 2 / 9) + rand(-0.2, 0.2);
            var r = rand(33, 46);
            pts.push([50 + Math.cos(ang) * r, 50 + Math.sin(ang) * r]);
        }
        pts.forEach(function (a, i) {
            var b = pts[(i + 1) % pts.length];
            var line = document.createElementNS(ns, 'line');
            line.setAttribute('x1', a[0].toFixed(1)); line.setAttribute('y1', a[1].toFixed(1));
            line.setAttribute('x2', b[0].toFixed(1)); line.setAttribute('y2', b[1].toFixed(1));
            line.style.animationDelay = (i * 0.25).toFixed(2) + 's';
            svg.appendChild(line);
            var dot = document.createElementNS(ns, 'circle');
            dot.setAttribute('cx', a[0].toFixed(1)); dot.setAttribute('cy', a[1].toFixed(1));
            dot.setAttribute('r', rand(0.8, 1.5).toFixed(2)); dot.setAttribute('fill', '#7d84ee');
            svg.appendChild(dot);
        });
        return svg;
    }

    function makeDeco(d) {
        if (typeof d !== 'string') {
            var x = el('span', 'lt-deco d-' + d.type);
            if (d.rw) x.style.setProperty('--rw', d.rw);
            if (d.wh) x.style.setProperty('--wh', d.wh);
            if (d.t) x.style.setProperty('--t', d.t + 's');
            if (d.c) x.style.setProperty('--c', d.c);
            if (d.rev) x.style.setProperty('--dirn', 'reverse');
            if (d.rev && d.type === 'wave') x.style.animationDirection = 'reverse';
            return [x];
        }
        switch (d) {
            case 'aurora': return ['a1', 'a2', 'a3'].map(function (c) { return el('span', 'lt-deco d-aurora ' + c); });
            case 'kaleido-rev': return [el('span', 'lt-deco d-kaleido rev')];
            case 'const': return [makeConstellation()];
            default: return [el('span', 'lt-deco d-' + d)];
        }
    }

    function clear(art) {
        art.querySelectorAll('.lt-stage, .lt-out, .lt-front, .lt-cap, .lt-sweep').forEach(function (n) { n.remove(); });
        art.classList.remove('lt-hide-sp', 'ac-sweep', 'ac-breathe', 'ac-sway', 'ac-glow');
        art.style.removeProperty('--lt-disc');
    }

    function apply(art, theme) {
        clear(art);
        art.classList.add('lt-on');
        art.dataset.logoTheme = theme.key;
        art.style.setProperty('--lt-accent', theme.color || '#1b6ec2');
        art.style.setProperty('--lt-glow-logo', theme.glowLogo || 'rgba(110,200,255,.8)');

        var logo = art.querySelector('.hx-logo, .cw-logo');
        if (!theme.original) {
            art.classList.add('lt-hide-sp');
            var stage = el('div', 'lt-stage');
            stage.style.setProperty('--lt-disc', theme.disc);
            if (theme.shadow) stage.style.setProperty('--lt-shadow', theme.shadow);
            var out = el('div', 'lt-out');
            var front = el('div', 'lt-front');
            var layers = { stage: stage, out: out, front: front };
            var halo = [];

            (theme.deco || []).forEach(function (d) {
                makeDeco(d).forEach(function (node) {
                    var isRing = (typeof d === 'string' && d === 'halo') || (d && d.type === 'ring');
                    if (isRing) halo.push(node); else stage.appendChild(node);
                });
            });
            if (theme.deco && theme.deco.indexOf('halo') >= 0) {
                var soft = el('span', 'lt-deco d-halo soft');
                halo.unshift(soft);
            }
            halo.forEach(function (node) { out.appendChild(node); });

            (theme.fx || []).forEach(function (fx) {
                for (var i = 0; i < fx.n; i++) layers[fx.layer || 'out'].appendChild(makeParticle(fx, i));
            });

            art.insertBefore(stage, logo);
            art.insertBefore(out, logo);
            if (front.childNodes.length) logo.parentNode.insertBefore(front, logo.nextSibling);

            if (theme.accent) art.classList.add('ac-' + theme.accent);
            if (theme.accent === 'sweep') {
                var img = logo.querySelector('img');
                var lf = logo.querySelector('.hx-lf, .cw-lf');
                if (img && lf) {
                    var sweep = el('span', 'lt-sweep');
                    sweep.style.setProperty('--lt-logo', 'url("' + img.getAttribute('src') + '")');
                    lf.appendChild(sweep);
                }
            }
        }

        var cap = el('span', 'lt-cap');
        var ci = el('i', 'fa-solid ' + (theme.icon || 'fa-star'));
        cap.appendChild(ci);
        cap.appendChild(document.createTextNode('오늘의 로고 연출 · ' + theme.name));
        art.appendChild(cap);
        art.title = '오늘의 로고 연출: ' + theme.name + ' (누르면 다른 연출로 바뀝니다)';
    }

    function choose(exceptKey) {
        var pool = THEMES.filter(function (t) { return t.key !== exceptKey; });
        return pick(pool);
    }

    function remember(key) { try { localStorage.setItem(STORE_KEY, key); } catch (e) { /* 저장 불가 환경은 무시 */ } }
    function lastKey() { try { return localStorage.getItem(STORE_KEY) || ''; } catch (e) { return ''; } }

    function init() {
        var art = document.querySelector('[data-logo-themes]');
        if (!art || art.dataset.ltReady) return;
        art.dataset.ltReady = '1';
        var forced = (location.search.match(/[?&]logo_theme=([\w-]+)/) || [])[1];
        var theme = THEMES.filter(function (t) { return t.key === forced; })[0] || choose(lastKey());
        apply(art, theme);
        remember(theme.key);
        art.addEventListener('click', function () {
            var next = choose(art.dataset.logoTheme);
            apply(art, next);
            remember(next.key);
        });
    }

    window.SaedamLogoThemes = { THEMES: THEMES, apply: apply, init: init };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
})();
