"""방과후 플랫폼 체험(데모) — 제안설명회용 공개 화면.

링크 하나로 누구나 휴대폰에서 출석·강사·리플렛·교실안내·알림을 직접 눌러 보는 샘플이다.
- 로그인·DB·외부 발송이 전혀 없다. 학교·학생·강사는 모두 가상 자료이고, 체험 중 바뀐 상태는 방문자 브라우저(localStorage)에만 남는다.
- 3D 교실안내만 서버가 가상 학교 배치도를 만들어 실제 3D 안내도(viewer.js)에 넘긴다.
- 화면 본체는 static/js/platform_demo.js 가 그린다(자료도 그 안에 있다).
"""
import io
from functools import lru_cache

import segno
from flask import Blueprint, Response, abort, render_template, request

from .classroom_guide import normalize_layout

demo_bp = Blueprint('platform_demo', __name__, url_prefix='/demo')

# 아래쪽 메뉴 순서. (키, 이름, 아이콘, 포인트 색, 한 줄 설명)
TABS = (
    ('home', '홈', 'fa-house', '#2563eb', '체험 순서와 오늘의 수업을 한눈에 봐요.'),
    ('attendance', '출석', 'fa-clipboard-check', '#16a34a', '교실 QR을 찍으면 학부모에게 바로 알려 줘요.'),
    ('instructors', '강사', 'fa-chalkboard-user', '#2563eb', '우리 아이 강사님을 사진·소개와 함께 만나요.'),
    ('leaflet', '리플렛', 'fa-book-open-reader', '#d97706', '분기마다 올라오는 e리플렛을 넘겨 봐요.'),
    ('guide', '교실안내', 'fa-map-location-dot', '#0d9488', '3D 안내도로 교실까지 가는 길을 찾아요.'),
    ('alerts', '알림', 'fa-bell', '#e11d48', '학교 소식이 휴대폰으로 바로 도착해요.'),
)
TAB_KEYS = tuple(item[0] for item in TABS)


def _origin():
    """QR·안내에 적을 주소의 앞부분. 프록시 뒤(Render)에서도 https 로 나오게 헤더를 본다."""
    scheme = (request.headers.get('X-Forwarded-Proto') or request.scheme or 'https').split(',')[0].strip()
    host = (request.headers.get('X-Forwarded-Host') or request.host).split(',')[0].strip()
    return f'{scheme}://{host}'


def tab_link(key, scan=False):
    path = '/demo/' if key == 'home' else f'/demo/{key}'
    return f'{_origin()}{path}{"?scan=1" if scan else ""}'


def _no_store(response):
    response.headers['Cache-Control'] = 'no-store'
    response.headers['X-Robots-Tag'] = 'noindex, nofollow'
    return response


# ---------------------------------------------------------------- 가상 학교 3D 배치도
def _room(rid, floor, kind, x, z, w, d, name, no='', courses=None, **extra):
    room = {'id': rid, 'floor': floor, 'type': kind, 'x': x, 'z': z, 'w': w, 'd': d, 'name': name, 'no': no}
    if courses:
        room['courses'] = courses
    room.update(extra)
    return room


def _course(name, teacher, time, grade):
    return {'name': name, 'teacher': teacher, 'time': time, 'grade': grade}


def _floor(cols, floor, specs, z=0, d=4):
    """한 줄(복도 한쪽)의 칸을 왼쪽부터 차례로 놓는다. specs = (id, 종류, 폭, 이름[, 번호[, 강좌 목록]]).

    계단·엘리베이터가 층마다 같은 가로 위치에 오도록 층마다 같은 폭 배열을 쓴다. 건물 폭을 넘으면 오류.
    """
    x = 0
    rooms = []
    for spec in specs:
        rid, kind, w, name = spec[:4]
        no = spec[4] if len(spec) > 4 else ''
        courses = spec[5] if len(spec) > 5 else None
        rooms.append(_room(rid, floor, kind, x, z, w, d, name, no, courses))
        x += w
    if x != cols:
        raise ValueError(f'{floor}층 칸 폭 합계 {x}가 건물 폭 {cols}과 다릅니다.')
    return rooms


# 한 칸 = 2m. 건물은 가운데 복도(폭 2칸=4m) 양쪽에 교실(깊이 4칸=8m, 폭 5칸=10m)을 둔 '중복도형'이다.
# 복도 위쪽 줄(z=0)과 아래쪽 줄(z=6) 사이 z=4~6이 복도이고, 양끝에는 계단, 가운데에는 엘리베이터가 있다.
BLD_COLS, BLD_ROWS = 38, 10
NORTH_Z, SOUTH_Z = 0, 6
EL_X = 18          # 엘리베이터 가로 위치(모든 층 같음)


def _wing(prefix, floor, north, south):
    """복도 양쪽 줄을 한 층으로 합친다. south 안에는 반드시 폭 2짜리 엘리베이터(id=<prefix><층>_el)가 EL_X에 온다."""
    return _floor(BLD_COLS, floor, north, NORTH_Z) + _floor(BLD_COLS, floor, south, SOUTH_Z)


def _classroom_floor(fl, north_names, south_specs):
    """일반 교실 층: 위쪽 줄 교실 6개(계단 사이), 아래쪽 줄은 화장실·교실·엘리베이터·교실·화장실."""
    north = [(f'm{fl}_st1', 'stairs', 4, '계단')]
    north += [(f'm{fl}_c{i + 1}', 'general', 5, n, f'{fl}0{i + 1}') for i, n in enumerate(north_names)]
    north += [(f'm{fl}_st2', 'stairs', 4, '계단')]
    south = [(f'm{fl}_wc1', 'restroom', 3, '화장실')]
    south += [(f'm{fl}_s{i + 1}', kind, 5, n, f'{fl}{i + 7:02d}') for i, (kind, n) in enumerate(south_specs[:3])]
    south += [(f'm{fl}_el', 'elevator', 2, '엘리베이터')]
    south += [(f'm{fl}_s{i + 4}', kind, 5, n, f'{fl}{i + 10:02d}') for i, (kind, n) in enumerate(south_specs[3:])]
    south += [(f'm{fl}_wc2', 'restroom', 3, '화장실')]
    return _wing('m', fl, north, south)


def _main_rooms():
    """본관 4층: 1층 교장실·교무실·행정실·상담실·보건실 + 중앙현관, 2~4층 학년별 교실."""
    rooms = _wing('m', 1, [
        ('m1_st1', 'stairs', 4, '계단'), ('m1_prin', 'office', 5, '교장실', '101'), ('m1_off', 'office', 10, '교무실', '102'),
        ('m1_adm', 'office', 5, '행정실', '103'), ('m1_wee', 'general', 5, '상담실(Wee클래스)', '104'),
        ('m1_nurse', 'general', 5, '보건실', '105'), ('m1_st2', 'stairs', 4, '계단')], [
        ('m1_wc1', 'restroom', 3, '화장실'), ('m1_res', 'general', 5, '교재연구실', '106'),
        ('m1_ent', 'entrance', 10, '중앙현관'), ('m1_el', 'elevator', 2, '엘리베이터'),
        ('m1_meet', 'general', 10, '학부모회의실', '107'), ('m1_bro', 'general', 5, '방송실', '108'),
        ('m1_wc2', 'restroom', 3, '화장실')])
    rooms += _classroom_floor(2, ['1학년 1반', '1학년 2반', '1학년 3반', '2학년 1반', '2학년 2반', '2학년 3반'], [
        ('general', '1학년 4반'), ('general', '2학년 4반'), ('general', '영어전용실'),
        ('general', '학년 연구실'), ('general', '학습 지원실'), ('general', '자료실')])
    rooms += _classroom_floor(3, ['3학년 1반', '3학년 2반', '3학년 3반', '4학년 1반', '4학년 2반', '4학년 3반'], [
        ('general', '3학년 4반'), ('general', '4학년 4반'), ('general', '학년 연구실'),
        ('general', '교과전담실'), ('general', '학습 지원실'), ('general', '자료실')])
    rooms += _classroom_floor(4, ['5학년 1반', '5학년 2반', '5학년 3반', '6학년 1반', '6학년 2반', '6학년 3반'], [
        ('general', '5학년 4반'), ('general', '6학년 4반'), ('general', '학년 연구실'),
        ('general', '수학전용실'), ('general', '학습 지원실'), ('general', '자료실')])
    return rooms


def _annex_rooms():
    """후관 3층: 도서실·특별교실·방과후교실·돌봄교실. 체험에 쓰는 강좌 교실 id(r_music·r_abacus·r_cook …)가 여기 있다."""
    rooms = _wing('a', 1, [
        ('a1_st1', 'stairs', 4, '계단'), ('a1_lib', 'special', 10, '도서실', '101'), ('a1_eng', 'special', 10, '영어체험실', '102'),
        ('a1_av', 'special', 10, '시청각실', '103'), ('a1_st2', 'stairs', 4, '계단')], [
        ('a1_wc1', 'restroom', 3, '화장실'),
        ('r_abacus', 'afterschool', 5, '방과후교실1', '104', [_course('주산암산 A', '강수연', '월·수 15:00~16:00', '1~4학년')]),
        ('r_cook', 'afterschool', 5, '방과후교실2', '105', [_course('쿠킹클래스 A', '한유진', '화·금 15:00~16:30', '2~6학년')]),
        ('r_art2', 'afterschool', 5, '방과후교실3', '106', [_course('독서논술 A', '최은서', '수 14:30~15:30', '2~5학년')]),
        ('a1_el', 'elevator', 2, '엘리베이터'),
        ('a1_ent', 'entrance', 10, '후관 현관'), ('a1_care', 'care', 5, '돌봄교실', '107'), ('a1_wc2', 'restroom', 3, '화장실')])
    rooms += _wing('a', 2, [
        ('a2_st1', 'stairs', 4, '계단'),
        ('r_music', 'special', 10, '음악실', '201', [_course('바이올린 초급 A', '정하은', '월·수·목 14:45~15:45', '1~3학년')]),
        ('s2_art', 'special', 10, '미술실', '202', [_course('창의미술 B', '박서연', '금 14:30~16:00', '1~6학년')]),
        ('r_robot', 'special', 10, '과학실', '203', [_course('로봇과학 A', '이도윤', '화·목 15:00~16:00', '3~6학년')]),
        ('a2_st2', 'stairs', 4, '계단')], [
        ('a2_wc1', 'restroom', 3, '화장실'),
        ('r_dance', 'special', 10, '다목적실', '204', [_course('방송댄스', '오지후', '수 15:00~16:00', '3~6학년')]),
        ('r_coding', 'afterschool', 5, '방과후교실4', '205', [_course('코딩 입문', '윤서진', '목 15:00~16:00', '3~6학년')]),
        ('a2_el', 'elevator', 2, '엘리베이터'),
        ('a2_chess', 'afterschool', 5, '방과후교실5', '206', [_course('보드게임·체스', '임도현', '금 15:00~16:00', '1~6학년')]),
        ('a2_off', 'office', 5, '방과후 사무실', '207'), ('a2_store', 'etc', 5, '교구실', '208'), ('a2_wc2', 'restroom', 3, '화장실')])
    rooms += _wing('a', 3, [
        ('a3_st1', 'stairs', 4, '계단'), ('s3_com', 'special', 10, '컴퓨터실', '301'), ('s3_home', 'special', 10, '실과실', '302'),
        ('s3_maker', 'special', 10, '창의융합실', '303'), ('a3_st2', 'stairs', 4, '계단')], [
        ('a3_wc1', 'restroom', 3, '화장실'),
        ('a3_c1', 'afterschool', 5, '방과후교실6', '304'), ('a3_c2', 'afterschool', 5, '방과후교실7', '305'),
        ('a3_c3', 'afterschool', 5, '방과후교실8', '306'), ('a3_el', 'elevator', 2, '엘리베이터'),
        ('a3_c4', 'afterschool', 5, '방과후교실9', '307'), ('a3_c5', 'etc', 5, '교구실', '308'),
        ('a3_c6', 'etc', 5, '휴게공간', '309'), ('a3_wc2', 'restroom', 3, '화장실')])
    return rooms


def demo_layout_raw():
    """새담초등학교(가상): 본관 4층 + 후관 3층, 두 건물 모두 가운데 복도 양쪽에 교실이 있는 중복도형.
    운동장·놀이터·농구장·학교숲·텃밭·주차장은 건물 밖 표시. 정문은 남쪽, 후문은 동쪽. 한 칸 = 2m."""
    def building(bid, name, kind, x, z, floors, info, door_at, door_label, rooms):
        return {'id': bid, 'name': name, 'kind': kind, 'x': x, 'z': z, 'cols': BLD_COLS, 'rows': BLD_ROWS, 'floors': floors,
                'floorInfo': info, 'doors': [{'id': f'd_{bid}', 'label': door_label, 'side': 's', 'at': door_at, 'w': 4}],
                'rooms': rooms}

    return {
        'cell': 2,
        'site': {'cols': 100, 'rows': 62},
        'north': 0,
        'gates': [
            {'id': 'g_main', 'kind': 'main', 'label': '정문', 'side': 's', 'at': 46, 'w': 6},
            {'id': 'g_back', 'kind': 'back', 'label': '후문', 'side': 'e', 'at': 18, 'w': 3},
        ],
        'landmarks': [
            {'id': 'l_field', 'type': 'field', 'label': '운동장', 'x': 30, 'z': 2, 'w': 64, 'd': 22},
            {'id': 'l_stand', 'type': 'etc', 'label': '스탠드', 'x': 30, 'z': 24, 'w': 64, 'd': 2},
            {'id': 'l_forest', 'type': 'garden', 'label': '학교숲', 'x': 2, 'z': 2, 'w': 24, 'd': 14},
            {'id': 'l_veg', 'type': 'garden', 'label': '텃밭', 'x': 2, 'z': 18, 'w': 24, 'd': 7},
            {'id': 'l_garden', 'type': 'garden', 'label': '정원', 'x': 46, 'z': 30, 'w': 8, 'd': 9},
            {'id': 'l_play', 'type': 'playground', 'label': '놀이터', 'x': 2, 'z': 42, 'w': 12, 'd': 9},
            {'id': 'l_park', 'type': 'parking', 'label': '주차장', 'x': 66, 'z': 54, 'w': 30, 'd': 7},
            {'id': 'l_court', 'type': 'etc', 'label': '농구장', 'x': 86, 'z': 42, 'w': 12, 'd': 10},
            {'id': 'l_bike', 'type': 'etc', 'label': '자전거 보관소', 'x': 60, 'z': 42, 'w': 6, 'd': 3},
            {'id': 'l_flag', 'type': 'etc', 'label': '국기게양대', 'x': 41, 'z': 48, 'w': 2, 'd': 2},
        ],
        'buildings': [
            building('b_main', '본관', 'main', 6, 28, 4,
                     {'1': '교장실·교무실·행정실·상담실·보건실', '2': '1·2학년 교실', '3': '3·4학년 교실', '4': '5·6학년 교실'},
                     11, '중앙현관', _main_rooms()),
            building('b_annex', '후관', 'annex', 56, 28, 3,
                     {'1': '도서실·영어체험실·시청각실·방과후교실·돌봄교실', '2': '음악실·미술실·과학실·다목적실·방과후교실', '3': '컴퓨터실·실과실·창의융합실·방과후교실'},
                     23, '후관 현관', _annex_rooms()),
        ],
    }


@lru_cache(maxsize=1)
def demo_layout():
    """검증을 거친 배치도(실제 교실안내가 저장하기 전에 거치는 것과 같은 정리)."""
    return normalize_layout(demo_layout_raw())


# ---------------------------------------------------------------- 화면
def _render_app(tab):
    response = Response(render_template('demo/app.html', tab=tab, tabs=TABS, origin=_origin()))
    return _no_store(response)


@demo_bp.route('/')
def home():
    return _render_app('home')


@demo_bp.route('/links')
def links():
    """제안서·발표 자료에 붙일 체험 링크와 QR 모음."""
    items = [{'key': key, 'label': label, 'icon': icon, 'color': color, 'desc': desc, 'url': tab_link(key)}
             for key, label, icon, color, desc in TABS]
    return _no_store(Response(render_template('demo/links.html', items=items, origin=_origin())))


@demo_bp.route('/guide-3d')
def guide_3d():
    """체험 화면 속 [교실안내]가 끼워 넣는 실제 3D 안내도(가상 학교)."""
    response = Response(render_template(
        'classroom_guide/public.html', layout=demo_layout(), school_name='새담초등학교', embed=True))
    return _no_store(response)


@demo_bp.route('/qr.svg')
def qr():
    """체험 주소 QR. tab=<메뉴 키>, scan=1 이면 교실 QR(출석 체험으로 바로 들어가는 주소)."""
    tab = request.args.get('tab') or 'home'
    if tab not in TAB_KEYS:
        abort(404)
    buffer = io.BytesIO()
    segno.make(tab_link(tab, scan=request.args.get('scan') == '1' and tab == 'attendance'), error='m') \
        .save(buffer, kind='svg', scale=6, border=2, dark='#0f172a')
    return _no_store(Response(buffer.getvalue(), mimetype='image/svg+xml'))


# 체험 중 보내는 알림을 휴대폰 알림창에 띄우기 위한 아주 작은 서비스 워커(서버로 구독 정보를 보내지 않는다).
_SW = '''self.addEventListener('install', function (e) { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var target = (e.notification.data && e.notification.data.url) || '/demo/alerts';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) { if (list[i].url.indexOf('/demo/') >= 0 && 'focus' in list[i]) { return list[i].focus(); } }
    return self.clients.openWindow(target);
  }));
});
'''


@demo_bp.route('/sw.js')
def service_worker():
    response = Response(_SW, mimetype='text/javascript')
    response.headers['Cache-Control'] = 'no-cache'
    response.headers['Service-Worker-Allowed'] = '/demo/'
    return response


@demo_bp.route('/<tab>')
def tab_page(tab):
    if tab not in TAB_KEYS:
        abort(404)
    return _render_app(tab)
