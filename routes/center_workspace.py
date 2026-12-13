"""센터장 전용 업무공간 첫 화면(아이콘 메뉴·업무 현황)에 쓰는 자료를 만든다.

화면(`templates/school_bp.html`)과 분리해 두어, 임시 DB만으로 숫자를 검증할 수 있게 했다.
조회만 하며 DB를 바꾸지 않는다.
"""
from datetime import date, datetime, timedelta

# 게시판(카테고리 id)마다 아이콘 알약의 그라데이션과 그림자 색.
CATEGORY_STYLES = {
    'community': ('linear-gradient(135deg,#ef4b4b,#ff8a7a)', 'rgba(239,75,75,.7)'),
    'notice': ('linear-gradient(135deg,#2f80ed,#56ccf2)', 'rgba(47,128,237,.7)'),
    'weekly_report': ('linear-gradient(135deg,#0f9d8a,#6fe0b6)', 'rgba(15,157,138,.7)'),
    'open_class': ('linear-gradient(135deg,#8b5cf6,#c4b5fd)', 'rgba(139,92,246,.7)'),
    'expense': ('linear-gradient(135deg,#f0568c,#ff9a9e)', 'rgba(240,86,140,.7)'),
    'item_request': ('linear-gradient(135deg,#f59e0b,#fcd34d)', 'rgba(245,158,11,.7)'),
    'work_schedule': ('linear-gradient(135deg,#16a34a,#86efac)', 'rgba(22,163,74,.7)'),
    'billing': ('linear-gradient(135deg,#4f46e5,#818cf8)', 'rgba(79,70,229,.7)'),
    'survey': ('linear-gradient(135deg,#a855f7,#d8b4fe)', 'rgba(168,85,247,.7)'),
    'reference': ('linear-gradient(135deg,#06b6d4,#67e8f9)', 'rgba(6,182,212,.7)'),
    'director_resources': ('linear-gradient(135deg,#64748b,#cbd5e1)', 'rgba(100,116,139,.6)'),
    'team_review': ('linear-gradient(135deg,#0b1b33,#3b5b8c)', 'rgba(11,27,51,.6)'),
}
DEFAULT_STYLE = ('linear-gradient(135deg,#1b6ec2,#2aa5e0)', 'rgba(27,110,194,.7)')

# 접수 현황 카드에 올리는 게시판(본사가 처리하거나 확인하는 글이 오가는 곳). 순서대로 보인다.
STATUS_BOARD_IDS = (
    'item_request', 'billing', 'work_schedule', 'weekly_report',
    'open_class', 'survey', 'notice', 'director_resources',
)
FINISHED_STATUSES = ('완료',)
NOTICE_DAYS = 30          # 이 기간 안에 올라온 본부공지만 '확인할 공지'로 본다
NOTICE_NEW_DAYS = 3       # 이 기간 안의 글에는 N 표시
UPCOMING_DAYS = 14        # 다가오는 학교 일정 범위
# 처음 화면 본부공지사항 칸에 보이는 글 수
NOTICE_LATEST_LIMIT = 6
WEEKDAYS = ('월', '화', '수', '목', '금', '토', '일')


def category_style(category_id):
    return CATEGORY_STYLES.get(category_id, DEFAULT_STYLE)


def category_values(category_id, aliases):
    """게시글에는 id 또는 예전 한글 이름이 저장돼 있어 둘 다 찾는다."""
    values = [category_id]
    for alias, mapped in aliases.items():
        if mapped == category_id and alias not in values:
            values.append(alias)
    return values


def _date_text(value):
    return str(value or '')[:10]


def unconfirmed_notices(conn, emp_no, aliases, today=None, limit=4):
    """내가 아직 '확인'을 누르지 않은 최근 본부공지(건수와 최근 글)."""
    today = today or date.today()
    values = category_values('community', aliases)
    since = (today - timedelta(days=NOTICE_DAYS)).isoformat()
    marks = ','.join('?' for _ in values)
    where = f'''
        p.category IN ({marks})
        AND substr(COALESCE(p.created_at, ''), 1, 10) >= ?
        AND NOT EXISTS (
            SELECT 1 FROM school_post_confirmations c
            WHERE c.post_id = p.id AND c.user_emp_no = ?
        )
    '''
    params = [*values, since, str(emp_no or '')]
    try:
        count = conn.execute(f'SELECT COUNT(*) FROM school_posts p WHERE {where}', params).fetchone()[0]
        rows = conn.execute(
            f'SELECT p.id, p.title, p.author, p.created_at FROM school_posts p WHERE {where} '
            'ORDER BY p.created_at DESC, p.id DESC LIMIT ?',
            [*params, limit],
        ).fetchall()
    except Exception:
        return {'count': 0, 'items': []}
    new_since = (today - timedelta(days=NOTICE_NEW_DAYS)).isoformat()
    items = [{
        'id': row['id'],
        'title': str(row['title'] or ''),
        'author': str(row['author'] or ''),
        'date': _date_text(row['created_at'])[5:],
        'is_new': _date_text(row['created_at']) >= new_since,
    } for row in rows]
    return {'count': int(count or 0), 'items': items}


def latest_notices(conn, emp_no, aliases, today=None, limit=NOTICE_LATEST_LIMIT):
    """공지사항 칸에 보일 최근 본부공지(내가 확인하지 않은 글은 unconfirmed)."""
    today = today or date.today()
    values = category_values('community', aliases)
    marks = ','.join('?' for _ in values)
    try:
        rows = conn.execute(
            f'''SELECT p.id, p.title, p.created_at,
                       CASE WHEN EXISTS (SELECT 1 FROM school_post_confirmations c
                                         WHERE c.post_id = p.id AND c.user_emp_no = ?)
                            THEN 0 ELSE 1 END AS unconfirmed
                FROM school_posts p
                WHERE p.category IN ({marks})
                ORDER BY p.created_at DESC, p.id DESC LIMIT ?''',
            [str(emp_no or ''), *values, limit],
        ).fetchall()
    except Exception:
        return []
    new_since = (today - timedelta(days=NOTICE_NEW_DAYS)).isoformat()
    return [{
        'id': row['id'],
        'title': str(row['title'] or ''),
        'date': _date_text(row['created_at'])[5:],
        'unconfirmed': bool(row['unconfirmed']),
        'is_new': _date_text(row['created_at']) >= new_since,
    } for row in rows]


def week_grid(conn, school_id, owner_variants, colors=None, today=None, restore=None, per_day=4):
    """이번 주(월~금) 5칸 달력: 이 학교 일정과 내가 등록한 일정을 함께 보여 준다."""
    today = today or date.today()
    colors = colors or {}
    restore = restore or (lambda value: str(value or ''))
    owners = [str(name) for name in (owner_variants or []) if name]
    monday = today - timedelta(days=today.weekday())
    sunday = monday + timedelta(days=4)  # 토·일은 보여 주지 않는다(금요일까지)
    days = [{
        'date': (monday + timedelta(days=i)).isoformat(),
        'num': (monday + timedelta(days=i)).day,
        'dow': WEEKDAYS[i],
        'is_today': monday + timedelta(days=i) == today,
        'is_past': monday + timedelta(days=i) < today,
        'is_sat': i == 5, 'is_sun': i == 6,
        'events': [], 'more': 0,
    } for i in range(5)]
    owner_marks = ','.join('?' for _ in owners)
    owner_clause = f' OR owner IN ({owner_marks})' if owners else ''
    try:
        rows = conn.execute(
            f'''SELECT id, school_id, title, note, start_date, end_date, start_time, owner
                FROM school_tasks
                WHERE (school_id = ?{owner_clause})
                  AND substr(start_date, 1, 10) <= ?
                  AND substr(COALESCE(NULLIF(end_date, ''), start_date), 1, 10) >= ?
                ORDER BY start_time ASC, id ASC''',
            [school_id, *owners, sunday.isoformat(), monday.isoformat()],
        ).fetchall()
    except Exception:
        return {'days': days, 'range': '', 'total': 0}
    total = 0
    for row in rows:
        try:
            start = datetime.strptime(_date_text(row['start_date']), '%Y-%m-%d').date()
            end = datetime.strptime(_date_text(row['end_date'] or row['start_date']), '%Y-%m-%d').date()
        except ValueError:
            continue
        title = restore(row['title']) or '일정'
        note = restore(row['note']).strip()
        mine = str(row['owner'] or '') in owners
        for index, day in enumerate(days):
            current = monday + timedelta(days=index)
            if start <= current <= max(end, start):
                total += 1
                if len(day['events']) >= per_day:
                    day['more'] += 1
                    continue
                day['events'].append({
                    'title': title, 'note': note,
                    'time': str(row['start_time'] or '').strip() if current == start else '',
                    'color': colors.get(title, '#2563eb'),
                    'mine': mine,
                })
    return {'days': days, 'range': f'{monday.month}/{monday.day} ~ {sunday.month}/{sunday.day}', 'total': total}


def board_status(conn, school_id, categories, aliases):
    """우리 학교가 올린 글의 처리 현황(진행 중·완료)을 게시판별로 센다."""
    by_id = {cat['id']: cat for cat in categories}
    rows = []
    total_waiting = 0
    for category_id in STATUS_BOARD_IDS:
        cat = by_id.get(category_id)
        if not cat:
            continue
        values = category_values(category_id, aliases)
        marks = ','.join('?' for _ in values)
        try:
            row = conn.execute(
                f'''SELECT COUNT(*) AS total,
                           SUM(CASE WHEN COALESCE(status, '접수') IN ({','.join('?' for _ in FINISHED_STATUSES)})
                                    THEN 1 ELSE 0 END) AS done,
                           MAX(created_at) AS last_at
                    FROM school_posts
                    WHERE school_id = ? AND category IN ({marks})''',
                [*FINISHED_STATUSES, school_id, *values],
            ).fetchone()
        except Exception:
            continue
        total = int(row['total'] or 0)
        if not total:
            continue
        done = int(row['done'] or 0)
        waiting = total - done
        total_waiting += waiting
        rows.append({
            'id': category_id,
            'name': cat['name'],
            'icon': cat.get('icon') or 'fa-file',
            'style': category_style(category_id),
            'total': total,
            'done': done,
            'waiting': waiting,
            'percent': int(round(done * 100 / total)),
            'last_date': _date_text(row['last_at'])[5:],
        })
    rows.sort(key=lambda item: (-item['waiting'], STATUS_BOARD_IDS.index(item['id'])))
    return {'rows': rows, 'waiting': total_waiting}


def upcoming_school_tasks(conn, school_id, colors=None, today=None, days=UPCOMING_DAYS, limit=6):
    """이 학교 일정 중 오늘부터 며칠 안에 있는 것(진행 중인 일정 포함)."""
    today = today or date.today()
    end = today + timedelta(days=days)
    colors = colors or {}
    try:
        rows = conn.execute(
            '''SELECT title, note, start_date, end_date, start_time, end_time
               FROM school_tasks
               WHERE school_id = ?
                 AND substr(start_date, 1, 10) <= ?
                 AND substr(COALESCE(NULLIF(end_date, ''), start_date), 1, 10) >= ?
               ORDER BY start_date ASC, start_time ASC, id ASC''',
            (school_id, end.isoformat(), today.isoformat()),
        ).fetchall()
    except Exception:
        return {'count': 0, 'items': []}
    items = []
    for row in rows:
        try:
            start = datetime.strptime(_date_text(row['start_date']), '%Y-%m-%d').date()
        except ValueError:
            continue
        shown = max(start, today)
        gap = (shown - today).days
        time_text = str(row['start_time'] or '').strip()
        if time_text and str(row['end_time'] or '').strip():
            time_text = f"{time_text}~{str(row['end_time']).strip()}"
        title = str(row['title'] or '일정')
        items.append({
            'title': title,
            'note': str(row['note'] or '').strip(),
            'time': time_text,
            'date_label': f'{shown.month}/{shown.day}',
            'day_name': WEEKDAYS[shown.weekday()],
            'dday': '진행 중' if start < today else ('오늘' if gap == 0 else ('내일' if gap == 1 else f'D-{gap}')),
            'is_soon': gap <= 1,
            'color': colors.get(title, '#2563eb'),
        })
    return {'count': len(items), 'items': items[:limit]}


def team_review_waiting(conn, team_name):
    """팀장이 확인할 근무표·청구관련 접수 글 수(같은 별도 팀 센터장이 올린 것)."""
    team_name = str(team_name or '').strip()
    if not team_name:
        return 0
    from routes.school_team_review import TEAM_REVIEW_REQUIRED_CATEGORIES
    categories = sorted(TEAM_REVIEW_REQUIRED_CATEGORIES)
    marks = ','.join('?' for _ in categories)
    try:
        row = conn.execute(
            f'''SELECT COUNT(*) FROM school_posts p
                WHERE p.category IN ({marks})
                  AND COALESCE(p.status, '접수') = '접수'
                  AND EXISTS (
                      SELECT 1 FROM users u
                      WHERE TRIM(COALESCE(u.custom_team, '')) = ?
                        AND CAST(COALESCE(u.level, 99) AS INTEGER) IN (7, 8)
                        AND ((TRIM(COALESCE(p.author_emp_no, '')) <> '' AND u.emp_no = p.author_emp_no)
                          OR (TRIM(COALESCE(p.author_emp_no, '')) = '' AND u.name = p.author))
                  )''',
            [*categories, team_name],
        ).fetchone()
    except Exception:
        return 0
    return int(row[0] or 0)


def build_center_work_status(conn, school_id, emp_no, categories, aliases,
                             colors=None, team_name=None, today=None,
                             owner_variants=None, restore=None):
    """업무 현황 카드에 필요한 모든 숫자·목록을 한 번에 돌려준다."""
    today = today or date.today()
    can_see = {cat['id'] for cat in categories}
    notices = (unconfirmed_notices(conn, emp_no, aliases, today)
               if 'community' in can_see else {'count': 0, 'items': []})
    boards = board_status(conn, school_id, categories, aliases)
    upcoming = upcoming_school_tasks(conn, school_id, colors, today)
    review = team_review_waiting(conn, team_name) if team_name is not None else None
    if 'community' in can_see:
        notices['latest'] = latest_notices(conn, emp_no, aliases, today)
    else:
        notices['latest'] = []
    return {
        'notices': notices,
        'week': week_grid(conn, school_id, owner_variants, colors, today, restore),
        'boards': boards,
        'upcoming': upcoming,
        'team_review': review,
        'has_community': 'community' in can_see,
        'attention': notices['count'] + boards['waiting'] + (review or 0),
    }
