"""학교지원 > 방과후 플랫폼.

예전에 따로 있던 [학생출석관리]·[강사 프로필 안내]·[e리플렛]·[교실안내]·[학부모알림전송]
(그리고 [학부모·강사 통합지원]·[수업안내])을 메뉴 하나로 모은 통합 화면이다.

- /platform/            : 큰 아이콘 5개(출석관리·강사프로필안내·e리플렛·교실안내·학부모알림) + 학교별 준비 현황.
- /platform/<구역>      : 그 구역에서 할 일을 ①②③ 순서로 나열. 할 일을 누르면 기존 기능 화면이
                          같은 틀(iframe name=platFrame) 안에 열려 어느 구역에서든 같은 방식으로 쓴다.

기능 화면(과목·학생·강사 등록, 출석 운영, 리플렛, 교실 배치도, 학부모 안내·푸시알림, 수업안내)은 예전 모듈이
그대로 맡고, 이 모듈은 길 안내와 현황 계산만 한다(권한도 각 기능의 메뉴 키를 그대로 따른다).
"""

from __future__ import annotations

from flask import Blueprint, abort, redirect, render_template, request, url_for

from . import instructor_hub as hub
from . import support_hub
from .database import get_db
from .security import has_menu_permission, menu_permission_required

afterschool_bp = Blueprint('afterschool', __name__)

MENU_KEY = 'school_afterschool_platform'
FRAME_NAME = 'platFrame'

# 구역(큰 아이콘) 정의. emphasis 는 제목에서 색을 입혀 강조하는 낱말이다. 예) [출석]관리
SECTIONS = (
    {
        'key': 'attendance', 'label': '출석관리', 'emphasis': '출석', 'rest': '관리', 'icon': 'fa-clipboard-user',
        'accent': '#16a34a', 'accent2': '#4ade80',
        'summary': '과목과 학생을 등록하고, 수업마다 출석을 확인해요.',
        'lead': '과목을 만들고 학생을 등록한 다음, 수업 때 실시간 출석을 확인하고 월별 출석부를 받아 보세요.',
    },
    {
        'key': 'instructors', 'label': '강사프로필안내', 'emphasis': '강사', 'rest': '프로필안내', 'icon': 'fa-chalkboard-user',
        'accent': '#2563eb', 'accent2': '#60a5fa',
        'summary': '강사를 등록하고 사진·소개글을 올려 학부모에게 알려요.',
        'lead': '학교별 강사를 등록하고, 학부모가 보는 담당강사 사진과 소개글을 본사에서 채워 주세요.',
    },
    {
        'key': 'leaflet', 'label': 'e리플렛', 'emphasis': 'e리플렛', 'rest': '', 'icon': 'fa-book-open-reader',
        'accent': '#d97706', 'accent2': '#fbbf24',
        'summary': '학교 방과후 안내 리플렛을 만들고 학부모에게 공개해요.',
        'lead': '본사 안내 쪽과 강사별 홍보 쪽을 합쳐 학교 리플렛 한 권을 만들고, 학부모 화면에 보이게 하세요.',
    },
    {
        'key': 'guide', 'label': '교실안내', 'emphasis': '교실안내', 'rest': '', 'icon': 'fa-location-dot',
        'accent': '#0d9488', 'accent2': '#2dd4bf',
        'summary': '학교 교실 배치도를 만들고 강의반 위치를 안내해요.',
        'lead': '교실 배치도를 만들고, 강의반을 교실에 연결하면 학부모가 자녀 교실까지 길 안내를 받아요.',
    },
    {
        'key': 'parents', 'label': '학부모알림', 'emphasis': '학부모', 'rest': '알림', 'icon': 'fa-bell',
        'accent': '#e11d48', 'accent2': '#fb7185',
        'summary': '학부모 안내 링크를 보내고 알림·수업안내를 전해요.',
        'lead': '학부모가 들어올 안내 링크를 문자·알림톡으로 보내고, 푸시알림과 수업안내 글로 소식을 전하세요.',
    },
)
SECTION_BY_KEY = {section['key']: section for section in SECTIONS}

# 할 일(작업) 정의. kind 에 따라 열 화면 주소가 정해진다.
#   hub    : 학부모·강사 통합지원의 탭 하나(tab)
#   page   : 그 자체로 하나의 화면(path). school_arg 가 있으면 학교를 주소에 실어 보낸다.
TASKS = {
    'attendance': (
        {'key': 'roster', 'title': '과목·수강생 관리', 'icon': 'fa-children', 'menu': 'school_support_hub',
         'kind': 'hub', 'tab': 'roster',
         'desc': '학교의 과목(강의부서·강의반·요일·시간)을 만들고 수강생 명단을 확인해요.',
         'can': ('과목 만들기', '강사 연결', '수강생 명단', '휴대폰 등록 풀기')},
        {'key': 'students', 'title': '학생 등록', 'icon': 'fa-user-graduate', 'menu': 'school_support_hub',
         'kind': 'hub', 'tab': 'students',
         'desc': '학생을 한 명씩, 붙여넣기로, 엑셀로 등록해요. 강사에게 등록 링크를 문자로 보낼 수도 있어요.',
         'can': ('한 명씩', '붙여넣기', '엑셀 일괄', '강사용 등록 링크')},
        {'key': 'run', 'title': '출석 운영·확인', 'icon': 'fa-user-check', 'menu': 'school_student_attendance',
         'kind': 'page', 'path': '/student-attendance',
         'desc': '수업 중 실시간 출석을 보고, 교실 QR을 띄우고, 월별 출석부를 엑셀로 받아요.',
         'can': ('실시간 출석', '교실 QR', '월별 출석부', '결석 처리')},
    ),
    'instructors': (
        {'key': 'register', 'title': '강사 등록·관리', 'icon': 'fa-user-plus', 'menu': 'school_support_hub',
         'kind': 'hub', 'tab': 'instructors',
         'desc': '강사를 등록하고 접속 링크·비밀번호를 문자로 보내요. 강의부서도 이곳에서 정해요.',
         'can': ('한 명씩', '엑셀 일괄', '접속정보 문자', '비밀번호 재발급')},
        {'key': 'profile', 'title': '담당강사 소개 입력', 'icon': 'fa-id-card-clip', 'menu': 'school_support_hub',
         'kind': 'hub', 'tab': 'teachers',
         'desc': '강사 사진과 소개글을 올리면 학부모 화면의 [강사] 탭에 바로 보여요.',
         'can': ('사진 올리기', '소개글 작성', '바로 공개')},
    ),
    'leaflet': (
        {'key': 'hq', 'title': '학교 리플렛 구성', 'icon': 'fa-book-open', 'menu': 'school_support_hub',
         'kind': 'hub', 'tab': 'leaflet',
         'desc': '본사 앞·뒤쪽과 강사별 홍보 쪽을 모아 학교 리플렛 한 권을 만들고 링크를 확인해요.',
         'can': ('앞·뒤쪽 올리기', '강사 홍보 쪽', '링크·미리보기', '학부모 화면 보임')},
        {'key': 'library', 'title': 'e리플렛 제작·보관함', 'icon': 'fa-folder-open', 'menu': 'ebook_library',
         'kind': 'page', 'path': '/ebook/',
         'desc': '넘겨 보는 e리플렛을 따로 만들고 보관해요. 만든 리플렛은 링크로 공유할 수 있어요.',
         'can': ('새로 만들기', '쪽 편집', '링크 공유')},
    ),
    'guide': (
        {'key': 'editor', 'title': '교실 배치도 만들기', 'icon': 'fa-pen-ruler', 'menu': 'school_classroom_guide',
         'kind': 'page', 'path': '/school/guide/', 'school_arg': 'school_id',
         'desc': '도면 사진으로 교실 배치도를 만들고, 공유 링크와 QR을 만들어요.',
         'can': ('도면 올리기', '교실 편집', '공유 링크·QR')},
        {'key': 'link', 'title': '강의반 연결·학부모 공개', 'icon': 'fa-link', 'menu': 'school_support_hub',
         'kind': 'hub', 'tab': 'guide',
         'desc': '강의반이 어느 교실인지 연결 상태를 확인하고, 학부모 화면의 [교실안내] 탭 공개를 켜고 꺼요.',
         'can': ('연결 현황', '공유 켜기·끄기', '학부모 화면 보임')},
    ),
    'parents': (
        {'key': 'portal', 'title': '학부모 안내 링크 보내기', 'icon': 'fa-paper-plane', 'menu': 'school_support_hub',
         'kind': 'hub', 'tab': 'portal',
         'desc': '학부모 화면(포털)을 열고, 안내 링크를 문자·알림톡으로 보내요. QR 안내문도 인쇄할 수 있어요.',
         'can': ('포털 열기', '문자·알림톡 발송', 'QR 안내문', '화면 디자인')},
        {'key': 'push', 'title': '푸시알림 보내기', 'icon': 'fa-bell', 'menu': 'parent_notifications',
         'kind': 'page', 'path': '/parent-notifications',
         'desc': '휴강·준비물·안내문을 학부모 휴대폰 알림으로 보내고 발송 기록을 확인해요.',
         'can': ('알림 발송', '대상 선택', '발송 기록')},
        {'key': 'lessons', 'title': '수업안내 올리기', 'icon': 'fa-clipboard-list', 'menu': 'school_lesson_info',
         'kind': 'page', 'path': '/lesson-info/', 'school_arg': 'school',
         'desc': '시간표·안내장·소식지를 올리면 학부모 화면의 [수업안내]에 나와요.',
         'can': ('시간표', '안내장', '소식지', '공개·숨김')},
    ),
}

# [학부모·강사 통합지원]의 준비 점검 항목(탭 이름) → 플랫폼에서 여는 곳(구역, 할 일)
CHECK_TARGET = {
    'instructors': ('instructors', 'register'),
    'roster': ('attendance', 'roster'),
    'students': ('attendance', 'students'),
    'teachers': ('instructors', 'profile'),
    'leaflet': ('leaflet', 'hq'),
    'guide': ('guide', 'link'),
    'portal': ('parents', 'portal'),
}
# 준비 점검 중 학부모에게 꼭 필요한 순서(선택 항목 optional 은 건너뛴다)
READY_STEPS = ('instructors', 'roster', 'students', 'portal')


# ---------------------------------------------------------------- 도우미

def _allowed_tasks(section_key):
    return [task for task in TASKS[section_key] if has_menu_permission(task['menu'])]


def visible_sections():
    """지금 사용자가 하나라도 열 수 있는 구역만 돌려준다."""
    return [section for section in SECTIONS if _allowed_tasks(section['key'])]


def task_url(task, selected):
    """할 일 화면의 실제 주소(기능 화면 주소). 학교를 골랐으면 같이 실어 보낸다."""
    name = selected['name'] if selected else ''
    if task['kind'] == 'hub':
        return url_for('support_hub.admin_page', tab=task['tab'], school=name)
    arg = task.get('school_arg')
    if not arg:
        return task['path']
    if arg == 'school_id':
        school_id = selected['school_id'] if selected else None
        return f"{task['path']}?school={school_id}" if school_id else task['path']
    return f"{task['path']}?school={name}" if name else task['path']


def platform_url(section_key=None, task_key=None, school=None):
    if not section_key:
        return url_for('afterschool.home', school=school)
    return url_for('afterschool.section', section=section_key, task=task_key, school=school)


def _badge(state, text):
    return {'state': state, 'text': text}


def _task_badges(selected, checks, guide, filled, teacher_total):
    """할 일마다 붙는 현황 배지. 학교를 고르지 않았으면 비어 있다."""
    if not selected:
        return {}
    by_tab = {item['tab']: item for item in checks if item.get('tab')}
    students = selected['students']
    guardians = selected['guardians']
    portal = selected.get('portal')
    badges = {
        ('attendance', 'roster'): _badge('ok' if selected['classes'] else 'todo', f"과목 {selected['classes']}개" if selected['classes'] else '과목을 먼저 만들어요'),
        ('attendance', 'students'): _badge('ok' if students else 'todo', f'학생 {students}명 · 보호자 {guardians}명' if students else '학생을 등록해요'),
        ('attendance', 'run'): _badge('ok' if students else 'info', '출석 운영 준비됨' if students else '학생 등록 뒤에 써요'),
        ('instructors', 'register'): _badge('ok' if selected['instructors'] else 'todo', f"강사 {selected['instructors']}명" if selected['instructors'] else '강사를 등록해요'),
        ('instructors', 'profile'): _badge('ok' if teacher_total and filled >= teacher_total else ('todo' if teacher_total else 'info'),
                                          f'{filled}/{teacher_total}명 입력' if teacher_total else '강사 등록 뒤에 써요'),
        ('leaflet', 'hq'): _badge('ok' if by_tab.get('leaflet', {}).get('ok') else 'todo', by_tab.get('leaflet', {}).get('note', '') or '아직 없음'),
        ('guide', 'editor'): _badge('ok' if guide.get('has_layout') else 'todo', '배치도 있음' if guide.get('has_layout') else '배치도가 아직 없어요'),
        ('guide', 'link'): _badge('ok' if guide.get('rooms') and guide.get('linked_rooms') else ('todo' if guide.get('has_layout') else 'info'),
                                  (f"교실 {guide.get('linked_rooms', 0)}/{len(guide.get('rooms') or [])} 연결" if guide.get('rooms')
                                   else ('과목 만든 뒤 연결해요' if guide.get('has_layout') else '배치도 뒤에 써요'))),
        ('parents', 'portal'): _badge('ok' if portal and portal['active'] else 'todo',
                                      '공개 중' if portal and portal['active'] else ('비공개' if portal else '포털을 열어요')),
        ('parents', 'push'): _badge('ok' if selected['push'] else 'info', f"알림 켠 보호자 {selected['push']}/{guardians}명" if guardians else '보호자 등록 뒤에 써요'),
    }
    return badges


def _section_stats(selected, badges):
    """구역 큰 아이콘 아래에 보이는 현황 줄(학교를 고른 경우)."""
    if not selected:
        return {}
    portal = selected.get('portal') or {}
    return {
        'attendance': [f"과목 {selected['classes']}개", f"학생 {selected['students']}명"],
        'instructors': [f"강사 {selected['instructors']}명", f"강의부서 {selected['departments']}개"],
        'leaflet': [f"리플렛 {portal.get('leaflet_pages', 0)}쪽" if portal else '포털 개설 전'],
        'guide': [badges.get(('guide', 'link'), {}).get('text') or badges.get(('guide', 'editor'), {}).get('text', '')],
        'parents': [f"알림 켠 보호자 {selected['push']}/{selected['guardians']}명"],
    }


def _school_progress(item):
    """학교 목록에서 쓰는 간단한 준비 정도(5단계: 강사·과목·학생·리플렛·학부모 포털 공개)."""
    portal = item.get('portal') or {}
    steps = (item['instructors'] > 0, item['classes'] > 0, item['students'] > 0,
             bool(portal.get('leaflet_pages')), bool(portal.get('active')))
    return sum(steps), len(steps)


def _context(conn):
    """모든 구역 화면이 공유하는 자료: 학교 목록·고른 학교·현황 배지."""
    schools, legacy, _pending = support_hub._school_state(conn)
    selected = hub._selected_school(schools, legacy)
    checks, guide, filled, teacher_total = [], {}, 0, 0
    if selected:
        checks = support_hub._portal_context(conn, selected)['checks']
        guide = support_hub._guide_context(conn, selected)
        teachers = hub._teacher_rows(conn, selected['name'])
        teacher_total = len(teachers)
        filled = sum(1 for row in teachers if row['profile']['has_content'])
    badges = _task_badges(selected, checks, guide, filled, teacher_total)
    return {
        'schools': schools, 'legacy': legacy, 'selected': selected, 'checks': checks,
        'badges': badges, 'sections': visible_sections(), 'frame_name': FRAME_NAME,
    }


def _next_step(checks, sections):
    """아직 안 끝난 필수 단계 중 가장 앞의 것. 없으면 None."""
    allowed = {section['key'] for section in sections}
    by_tab = {item['tab']: item for item in checks if item.get('tab')}
    for tab in READY_STEPS:
        item = by_tab.get(tab)
        if not item or item['ok']:
            continue
        section_key, task_key = CHECK_TARGET[tab]
        task = next((t for t in TASKS[section_key] if t['key'] == task_key), None)
        if section_key in allowed and task and has_menu_permission(task['menu']):
            return {'label': item['label'], 'note': item['note'], 'section': section_key, 'task': task_key,
                    'title': task['title']}
    return None


# ---------------------------------------------------------------- 화면

@afterschool_bp.route('/platform/')
@afterschool_bp.route('/platform')
@menu_permission_required(MENU_KEY)
def home():
    conn = get_db()
    try:
        context = _context(conn)
        selected = context['selected']
        context['stats'] = _section_stats(selected, context['badges'])
        context['next_step'] = _next_step(context['checks'], context['sections']) if selected else None
        context['ready_done'] = sum(1 for item in context['checks'] if item['ok'] and not item.get('optional'))
        context['ready_total'] = sum(1 for item in context['checks'] if not item.get('optional'))
        context['check_links'] = {item['tab']: CHECK_TARGET.get(item['tab']) for item in context['checks'] if item.get('tab')}
        overview = []
        if not selected:
            for item in context['schools'] + context['legacy']:
                done, total = _school_progress(item)
                overview.append(dict(item, done=done, total=total))
            overview.sort(key=lambda s: (-(s['done'] > 0), -s['done'], s['name']))
        context['overview'] = overview
        context['portal_url'] = ''
        if selected and selected.get('portal'):
            from . import parent_hub as ph
            portal = ph.portal_for_school(conn, selected['name'], active_only=False)
            if portal:
                context['portal_url'] = ph._portal_url(portal)
        return render_template('afterschool/home.html', **context)
    finally:
        conn.close()


@afterschool_bp.route('/platform/<section>')
@afterschool_bp.route('/platform/<section>/')
@menu_permission_required(MENU_KEY)
def section(section):
    info = SECTION_BY_KEY.get(section)
    if not info:
        abort(404)
    conn = get_db()
    try:
        context = _context(conn)
    finally:
        conn.close()
    tasks = _allowed_tasks(section)
    if not tasks:
        abort(403)
    selected = context['selected']
    wanted = request.args.get('task', '')
    current = next((t for t in tasks if t['key'] == wanted), None)
    steps = []
    for number, task in enumerate(tasks, 1):
        steps.append(dict(task, number=number, url=task_url(task, selected),
                          page_url=platform_url(section, task['key'], selected['name'] if selected else ''),
                          badge=context['badges'].get((section, task['key']))))
    # 틀 안의 화면이 다른 탭·구역으로 옮겨 가도 위쪽 표시를 맞출 수 있게, 모든 할 일의 위치표를 내려 준다.
    index = []
    for sec in context['sections']:
        for number, task in enumerate(_allowed_tasks(sec['key']), 1):
            index.append({'section': sec['key'], 'task': task['key'], 'kind': task['kind'],
                          'path': task['path'] if task['kind'] == 'page' else '/support-hub/',
                          'tab': task.get('tab', ''), 'url': platform_url(sec['key'], task['key'], selected['name'] if selected else '')})
    context.update(section=info, steps=steps, current=current, task_index=index,
                   school_name=selected['name'] if selected else '',
                   school_id=selected['school_id'] if selected else '')
    return render_template('afterschool/section.html', **context)


@afterschool_bp.route('/platform/go/<section>/<task>')
@menu_permission_required(MENU_KEY)
def go(section, task):
    """다른 화면(예전 메뉴 안내 문구 등)에서 플랫폼의 특정 할 일로 바로 들어오는 주소."""
    if section not in SECTION_BY_KEY or not any(t['key'] == task for t in TASKS[section]):
        abort(404)
    return redirect(platform_url(section, task, request.args.get('school')))
