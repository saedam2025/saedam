/* 휴대폰 메뉴 (2026-12-14)
   PC 상단 메뉴(.navbar .menu-list)는 마우스를 올려 여는 드롭다운이라 휴대폰에서는 서브메뉴로 들어갈 수 없었다.
   폭 900px 이하에서는 상단 메뉴 대신 [☰] 버튼을 보이고, 누르면 아래에서 올라오는 전체 메뉴 창을 연다.
   메뉴 자료는 PC 상단 메뉴를 그대로 읽는다(권한이 이미 반영되어 있어 메뉴를 따로 관리하지 않는다).
   휴대폰 메인(main_mobile.html)의 [전체메뉴] 창도 같은 자료(SaedamMobileNav.html())로 그린다. */
(function () {
    'use strict';

    var SKIP_ICON = /^fa-(solid|regular|brands|light|thin|duotone|fw|lg|xs|sm|2x|3x)$/;

    function iconOf(el, fallback) {
        var i = el && el.querySelector('i');
        var name = i ? (i.className || '').split(/\s+/).filter(function (t) { return /^fa-/.test(t) && !SKIP_ICON.test(t); })[0] : '';
        var style = i && /fa-regular/.test(i.className) ? 'fa-regular' : 'fa-solid';
        return style + ' ' + (name || fallback || 'fa-layer-group');
    }

    function textOf(el) {
        return (el ? el.textContent : '').replace(/\s+/g, ' ').trim();
    }

    function esc(text) {
        return String(text == null ? '' : text).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    function cleanPath(href) {
        try { return new URL(href, location.href).pathname.replace(/\/$/, '') || '/'; } catch (e) { return ''; }
    }

    // PC 상단 메뉴 → [{label, icon, items:[{href, label, icon}]}]
    function groups() {
        var list = document.querySelector('.navbar .menu-list');
        if (!list) return [];
        var out = [];
        Array.prototype.forEach.call(list.children, function (li) {
            var head = li.querySelector(':scope > .menu-item');
            if (!head) return;
            var links = li.querySelectorAll('.dropdown-content a[href]');
            if (!links.length) return;      // 메인메뉴(홈)는 창 맨 위 [처음 화면]으로 대신한다
            var items = [];
            Array.prototype.forEach.call(links, function (a) {
                if (a.hasAttribute('data-sitemap-trigger')) return;      // 사이트맵은 휴대폰에서 쓰지 않는다
                var href = a.getAttribute('href') || '';
                if (!href || href.charAt(0) === '#' || /^javascript:/i.test(href)) return;
                items.push({ href: href, label: textOf(a), icon: iconOf(a) });
            });
            if (items.length) out.push({ label: textOf(head), icon: iconOf(head), items: items });
        });
        return out;
    }

    // 지금 화면 주소와 가장 길게 맞는 메뉴 항목
    function currentHref(all) {
        var path = location.pathname.replace(/\/$/, '') || '/';
        var best = '', bestLen = 0;
        all.forEach(function (g) {
            g.items.forEach(function (it) {
                var p = cleanPath(it.href);
                if (p.length > 1 && p.length > bestLen && (path === p || path.indexOf(p + '/') === 0)) { best = it.href; bestLen = p.length; }
            });
        });
        return best;
    }

    // 묶음마다 접었다 펴는 목록. 지금 화면이 든 묶음은 펼쳐 둔다(없으면 모두 접음).
    function html(options) {
        options = options || {};
        var all = groups();
        if (!all.length) return '';
        var cur = currentHref(all);
        return '<div class="mnav-groups">' + all.map(function (g, gi) {
            var open = cur && g.items.some(function (it) { return it.href === cur; });
            if (options.openAll) open = true;
            return '<section class="mnav-g' + (open ? ' is-open' : '') + '" style="--mg:' + (gi % 8) + '">' +
                '<button type="button" class="mnav-g-head" aria-expanded="' + (open ? 'true' : 'false') + '">' +
                    '<span class="mnav-g-ico"><i class="' + esc(g.icon) + '"></i></span>' +
                    '<span class="mnav-g-name">' + esc(g.label) + '</span>' +
                    '<span class="mnav-g-cnt">' + g.items.length + '</span>' +
                    '<i class="fa-solid fa-chevron-down mnav-g-arrow" aria-hidden="true"></i>' +
                '</button>' +
                '<div class="mnav-g-list">' + g.items.map(function (it) {
                    return '<a class="mnav-link' + (it.href === cur ? ' is-current' : '') + '" href="' + esc(it.href) + '">' +
                        '<i class="' + esc(it.icon) + '"></i><span>' + esc(it.label) + '</span></a>';
                }).join('') + '</div>' +
            '</section>';
        }).join('') + '</div>';
    }

    function bindGroups(root) {
        root.addEventListener('click', function (event) {
            var head = event.target.closest('.mnav-g-head');
            if (!head || !root.contains(head)) return;
            var sec = head.parentNode;
            var open = !sec.classList.contains('is-open');
            sec.classList.toggle('is-open', open);
            head.setAttribute('aria-expanded', open ? 'true' : 'false');
        });
    }

    // ---- 서브화면 상단바의 [☰] + 전체 메뉴 창 ----
    var back = null;

    function build() {
        var body = html();
        if (!body) return null;
        var logout = document.querySelector('.navbar .btn-logout');
        var logo = document.querySelector('.navbar .logo-img');
        back = document.createElement('div');
        back.className = 'mnav-back';
        back.id = 'mnavBack';
        back.hidden = true;
        back.innerHTML =
            '<aside class="mnav-sheet" role="dialog" aria-modal="true" aria-label="전체 메뉴">' +
                '<div class="mnav-handle" aria-hidden="true"></div>' +
                '<header class="mnav-head">' +
                    '<a class="mnav-home" href="/">' + (logo ? '<img src="' + esc(logo.getAttribute('src')) + '" alt="">' : '') + '<span>처음 화면</span></a>' +
                    '<button type="button" class="mnav-x" aria-label="메뉴 닫기"><i class="fa-solid fa-xmark"></i></button>' +
                '</header>' +
                '<div class="mnav-body">' + body + '</div>' +
                '<footer class="mnav-foot">' +
                    (typeof window.openMyInfoModal === 'function' ? '<button type="button" class="mnav-foot-btn" data-mnav-me><i class="fa-solid fa-user-gear"></i>내 정보</button>' : '') +
                    (logout ? '<a class="mnav-foot-btn is-out" href="' + esc(logout.getAttribute('href')) + '"><i class="fa-solid fa-right-from-bracket"></i>로그아웃</a>' : '') +
                '</footer>' +
            '</aside>';
        document.body.appendChild(back);
        bindGroups(back);
        back.addEventListener('click', function (event) {
            if (event.target === back || event.target.closest('.mnav-x')) { close(); return; }
            if (event.target.closest('[data-mnav-me]')) { close(); window.openMyInfoModal(); }
        });
        return back;
    }

    function open() {
        if (!back && !build()) return;
        back.hidden = false;
        document.documentElement.classList.add('mnav-open');
        requestAnimationFrame(function () { back.classList.add('is-on'); });
        var cur = back.querySelector('.mnav-link.is-current');
        if (cur) cur.scrollIntoView({ block: 'center' });
    }

    function close() {
        if (!back || back.hidden) return;
        back.classList.remove('is-on');
        document.documentElement.classList.remove('mnav-open');
        setTimeout(function () { if (!back.classList.contains('is-on')) back.hidden = true; }, 220);
    }

    function addToggle() {
        var bar = document.querySelector('.navbar .nav-container');
        if (!bar || bar.querySelector('.mnav-toggle') || !groups().length) return;
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'mnav-toggle';
        btn.setAttribute('aria-label', '전체 메뉴 열기');
        btn.innerHTML = '<i class="fa-solid fa-bars"></i><span>메뉴</span>';
        btn.addEventListener('click', open);
        bar.appendChild(btn);
    }

    document.addEventListener('keydown', function (event) { if (event.key === 'Escape') close(); });
    window.addEventListener('resize', function () { if (window.innerWidth > 900) close(); });

    window.SaedamMobileNav = { groups: groups, html: html, bindGroups: bindGroups, open: open, close: close };

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addToggle);
    else addToggle();
})();
