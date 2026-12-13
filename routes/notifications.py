from flask import Blueprint, render_template, session, jsonify
from .socketio_ext import socketio
from .database import get_db

noti_bp = Blueprint('noti', __name__)

# 메인 화면 [내가 결재할 문서] 목록에 보여 줄 최대 건수
PENDING_DOC_LIMIT = 4


@socketio.on('connect', namespace='/notifications')
def notification_socket_connect():
    if not session.get('emp_no'):
        return False
    return True


def emit_notification_refresh(reason='changed'):
    """연결된 메인 화면에 업무 알림 재조회 신호를 보낸다."""
    socketio.emit(
        'notifications_changed',
        {'reason': str(reason or 'changed')},
        namespace='/notifications',
    )


# 메인 아이콘 메뉴의 서브메뉴 아이콘에 다는 대기 숫자 뱃지: (메뉴 키, 화면 주소, 세는 방법)
BADGE_CERT_TABLES = (
    ('document_instructor', '/document/instructor/admin', 'instructor_certificate_requests'),
    ('document_employee', '/document/employee/admin', 'employee_certificate_requests'),
    ('document_excellent', '/document/excellent/admin', 'excellent_certificate_requests'),
)
BADGE_CONTRACT_TABLES = (
    ('verified_contract_instructor', '/verified-contract/instructor/admin', 'instructor_verified_contracts'),
    ('verified_contract_employee', '/verified-contract/employee/admin', 'employee_verified_contracts'),
)


def _safe_count(conn, sql, params=()):
    try:
        row = conn.execute(sql, params).fetchone()
        return int(row[0] or 0) if row else 0
    except Exception:
        return 0


@noti_bp.route('/api/main/menu-badges')
def main_menu_badges():
    """메인 아이콘 메뉴의 서브메뉴(위성) 아이콘에 달 대기 숫자. 접근 권한이 있는 메뉴만 돌려준다.

    사내결재 = 내가 결재할 문서, 증명서 3종 = 발급 대기, 지출결의 관리 = 결재 대기,
    강사·임직원 전자계약 = 등록대기·서명대기·만료(계약 화면의 [대기] 합계와 같은 기준).
    """
    if not session.get('user_name'):
        return jsonify({'badges': {}}), 401
    from .menu_access import menu_is_allowed

    current_user = session.get('user_name', '')
    badges = {}
    conn = get_db()
    try:
        if menu_is_allowed('approval_main'):
            badges['/approval'] = _safe_count(
                conn,
                "SELECT COUNT(*) FROM approvals WHERE (approver_1 = ? AND status = '대기') OR (approver_2 = ? AND status = '1차승인')",
                (current_user, current_user))
        for key, href, table in BADGE_CONTRACT_TABLES:
            if menu_is_allowed(key):
                badges[href] = _safe_count(conn, f"SELECT COUNT(*) FROM {table} WHERE status IN ('draft','pending','expired')")
        for key, href, table in BADGE_CERT_TABLES:
            if menu_is_allowed(key):
                badges[href] = _safe_count(conn, f"SELECT COUNT(*) FROM {table} WHERE status = '대기'")
        if menu_is_allowed('expense_main'):
            badges['/expense'] = _safe_count(
                conn, "SELECT COUNT(*) FROM expense_reports WHERE COALESCE(doc_status, '대기') NOT IN ('완료', '반려')")
    finally:
        conn.close()
    response = jsonify({'badges': badges})
    response.headers['Cache-Control'] = 'no-store'
    return response


@noti_bp.route('/widget/notifications')
def widget_notifications():
    current_user = session.get('user_name', '배호영') 
    conn = get_db()
    
    # 기본값 설정
    approval_pending_count = 0
    approval_pending_docs = []   # 내가 지금 결재해야 할 문서(최근 순 일부)
    approval_draft_count = 0
    expense_wait_count = 0
    school_task_wait_count = 0
    cert_wait_count = 0      # 증명서 대기
    contract_miss_count = 0  # 인증전자계약 미완료
    
    # 1. 결재 및 쪽지, 학교업무 (SQLite DB 조회)
    try:
        # 수신대기
        pending = conn.execute("SELECT COUNT(*) FROM approvals WHERE (approver_1 = ? AND status = '대기') OR (approver_2 = ? AND status = '1차승인')", (current_user, current_user)).fetchone()
        approval_pending_count = pending[0] if pending else 0

        # 수신대기 문서 목록: 제목·기안자·종류를 보여 줘서 바로 열 수 있게 한다.
        if approval_pending_count:
            doc_rows = conn.execute(
                """
                SELECT id, doc_type, title, drafter, status, created_at
                FROM approvals
                WHERE (approver_1 = ? AND status = '대기')
                   OR (approver_2 = ? AND status = '1차승인')
                ORDER BY created_at DESC, id DESC
                LIMIT ?
                """,
                (current_user, current_user, PENDING_DOC_LIMIT),
            ).fetchall()
            approval_pending_docs = [
                {
                    'id': row['id'],
                    'doc_type': row['doc_type'] or '결재',
                    'title': row['title'] or '(제목 없음)',
                    'drafter': row['drafter'] or '',
                    'stage': '2차 결재' if row['status'] == '1차승인' else '1차 결재',
                    'date': str(row['created_at'] or '')[:10],
                }
                for row in doc_rows
            ]

        # 기안함 전체
        draft = conn.execute(
            "SELECT COUNT(*) FROM approvals WHERE drafter = ? AND status <> '임시저장'",
            (current_user,)
        ).fetchone()
        approval_draft_count = draft[0] if draft else 0
        
        # 학교업무 접수 (본부 공지/자료실은 처리 대상이 아닌 공유 게시판)
        task = conn.execute("""
            SELECT COUNT(*)
            FROM school_posts
            WHERE (status = '접수' OR status IS NULL OR status = '')
              AND TRIM(COALESCE(category, '')) NOT IN (
                  'community', '본부공지사항', 'reference', '자료실'
              )
        """).fetchone()
        school_task_wait_count = task[0] if task else 0
        
        # 지출결의 대기
        expense_wait = conn.execute("""
            SELECT COUNT(*)
            FROM expense_reports
            WHERE COALESCE(doc_status, '대기') NOT IN ('완료', '반려')
        """).fetchone()
        expense_wait_count = expense_wait[0] if expense_wait else 0

        # 증명서 발급 대기
        # 강사 / 임직원 / 우수강사 증명서는 테이블이 분리돼 있어 모두 합산한다.
        for cert_table in (
            'instructor_certificate_requests',
            'employee_certificate_requests',
            'excellent_certificate_requests',
        ):
            try:
                cert_wait_count += conn.execute(
                    f"SELECT COUNT(*) FROM {cert_table} WHERE status = '대기'"
                ).fetchone()[0]
            except Exception:
                pass
    except Exception as e:
        print("메인 DB 조회 오류:", e)
    finally:
        conn.close()

    # 2. 인증전자계약 미완료 건수 (saedam.db 통합 테이블)
    c_conn = None
    try:
        c_conn = get_db()
        from .verified_contract_repository import contract_source
        c_row = c_conn.execute(
            f"SELECT COUNT(*) FROM {contract_source()} "
            "WHERE LOWER(COALESCE(status,'')) NOT IN ('completed','signed')"
        ).fetchone()
        contract_miss_count = c_row[0] if c_row else 0
    except Exception as e:
        print("인증전자계약 DB 조회 오류:", e)
    finally:
        if c_conn is not None:
            c_conn.close()

    notification_data = {
        'approval_docs': approval_pending_docs,
        'approval_vacation': approval_pending_count,
        'approval_draft': approval_draft_count,       
        'board_new': school_task_wait_count,          
        'cert_wait': cert_wait_count,                 # 🚀 이제 정확하게 연동됩니다
        'expense_wait': expense_wait_count,
        'contract_miss': contract_miss_count
    }

    return render_template('notifications.html', data=notification_data)
