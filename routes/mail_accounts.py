"""통합관리 > 메일계정 관리.

메일을 보내는 모든 메뉴의 발송 계정을 한곳에서 살피고 바꾼다.

* 메뉴마다 발송 계정을 정하는 방식을 고른다(`mail_feature_settings`).
    - default: 그 메뉴의 기존 방식 그대로(사용자가 메뉴에서 고른 계정 / 서버 기본 계정)
    - member : 특정 회원이 등록한 발송계정(`ai_mail_senders`) 하나로 고정
    - central: 이 화면에서 등록한 공용 계정(`mail_central_accounts`)으로 고정
* 이 화면에서 등록한 공용 계정의 앱 비밀번호·SMTP 토큰은 스마트메일과 같은 방식으로 암호화해 저장한다.
* 모든 SMTP 발송(`smtplib.SMTP.sendmail`)을 한 곳에서 기록한다(`mail_send_log`): 메뉴·사용 계정·수신자 수·성공/실패.
  어느 메뉴의 발송인지는 각 메뉴의 발송 함수에 붙인 `@feature('메뉴키')`(스레드별 표식)로 안다.

다른 모듈이 이 파일을 불러 쓰므로 모듈 맨 위에서는 다른 routes 모듈을 가져오지 않는다(순환 방지).
"""
from __future__ import annotations

import base64
import functools
import hashlib
import re
import smtplib
import threading
from datetime import datetime, timedelta, timezone

from cryptography.fernet import Fernet, InvalidToken
from flask import Blueprint, jsonify, render_template, request, session

from .database import get_db
from .security import admin_required, load_credential_secret

mail_accounts_bp = Blueprint('mail_accounts', __name__)

KST = timezone(timedelta(hours=9))
MENU_KEY = 'admin_mail_accounts'
MAX_CENTRAL_ACCOUNTS = 20
LOG_KEEP_DAYS = 400
RECENT_LIMIT = 100
EMAIL_RE = re.compile(r'^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$')

SOURCE_DEFAULT, SOURCE_MEMBER, SOURCE_CENTRAL = 'default', 'member', 'central'
SOURCES = (SOURCE_DEFAULT, SOURCE_MEMBER, SOURCE_CENTRAL)
SOURCE_LABELS = {SOURCE_DEFAULT: '기존 방식', SOURCE_MEMBER: '특정 회원 계정', SOURCE_CENTRAL: '공용 계정'}

# kind: sender = 사용자가 메뉴에서 발송계정을 고른다 / server = 서버 기본 계정(MAIL_USERNAME) / mixed = 둘 다
FEATURES = (
    {'key': 'ai_mail', 'label': '스마트 메일 발송', 'menu': '업무지원', 'kind': 'sender',
     'how': '사용자가 메뉴에서 고른 본인 발송계정'},
    {'key': 'payroll', 'label': '스마트 명세서 발송', 'menu': '업무지원', 'kind': 'sender',
     'how': '사용자가 메뉴에서 고른 본인 발송계정'},
    {'key': 'document', 'label': '증명서 발급관리', 'menu': '사내결재', 'kind': 'sender',
     'how': '작업그룹에 연결한 발송계정(없으면 서버 기본 계정)'},
    {'key': 'verified_contract', 'label': '강사·임직원 전자계약', 'menu': '사내결재', 'kind': 'sender',
     'how': '양식관리 > 발송메일계정에서 고른 계정'},
    {'key': 'school_billing', 'label': '청구업무(학교회원 초대)', 'menu': '학교지원', 'kind': 'sender',
     'how': '담당자가 고른 본인 발송계정'},
    {'key': 'membership', 'label': '가입초대·가입결과·사번 안내', 'menu': '조직관리·인사관리', 'kind': 'mixed',
     'how': '초대 메일은 발송계정, 가입 결과·사번 안내는 서버 기본 계정'},
    {'key': 'contacts', 'label': '본사연락망 명함 메일', 'menu': '조직관리', 'kind': 'server',
     'how': '서버 기본 계정'},
    {'key': 'expense', 'label': '지출결의 안내 메일', 'menu': '사내결재', 'kind': 'server',
     'how': '서버 기본 계정'},
    {'key': 'interview', 'label': '면접관리 안내 메일', 'menu': '조직관리', 'kind': 'server',
     'how': '서버 기본 계정'},
    {'key': 'bid_notice', 'label': '입찰공고 알림 메일', 'menu': '업무지원', 'kind': 'server',
     'how': '서버 기본 계정'},
)
FEATURE_BY_KEY = {item['key']: item for item in FEATURES}
OTHER_FEATURE = {'key': 'other', 'label': '기타(분류 안 된 발송)', 'menu': '', 'kind': 'server', 'how': ''}

PROVIDERS = {
    'gmail': {'label': 'Google Gmail', 'smtp_host': 'smtp.gmail.com', 'smtp_port': 587, 'smtp_security': 'tls',
              'credential_name': '구글 앱 비밀번호'},
    'zeptomail': {'label': 'Zoho ZeptoMail', 'smtp_host': 'smtp.zeptomail.com', 'smtp_port': 587,
                  'smtp_security': 'tls', 'credential_name': 'ZeptoMail SMTP 토큰'},
}

# 테스트에서는 기록을 바로(동기로) 남긴다. 운영에서는 발송을 붙잡지 않게 따로 쓴다.
SYNC_LOG = False


def now_text() -> str:
    return datetime.now(KST).strftime('%Y-%m-%d %H:%M:%S')


def _clean(value, limit=200) -> str:
    return str(value or '').strip()[:limit]


# ───────────────────────── 암호화(스마트메일과 같은 방식) ─────────────────────────

def _fernet() -> Fernet:
    digest = hashlib.sha256(str(load_credential_secret()).encode('utf-8')).digest()
    return Fernet(base64.urlsafe_b64encode(digest))


def encrypt_secret(value) -> str:
    compact = re.sub(r'\s+', '', str(value or ''))
    if not compact:
        raise ValueError('앱 비밀번호(토큰)를 입력해 주세요.')
    return _fernet().encrypt(compact.encode('utf-8')).decode('ascii')


def decrypt_secret(token) -> str:
    try:
        return _fernet().decrypt(str(token).encode('ascii')).decode('utf-8')
    except (InvalidToken, ValueError, TypeError) as exc:
        raise RuntimeError('저장된 앱 비밀번호를 복호화할 수 없습니다.') from exc


# ───────────────────────── 표 ─────────────────────────

def ensure_schema(conn=None) -> None:
    own = conn is None
    conn = conn or get_db()
    try:
        conn.execute('''CREATE TABLE IF NOT EXISTS mail_central_accounts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            label TEXT NOT NULL,
            email TEXT NOT NULL COLLATE NOCASE,
            encrypted_app_password TEXT NOT NULL,
            provider TEXT NOT NULL DEFAULT 'gmail',
            smtp_host TEXT,
            smtp_port INTEGER,
            smtp_security TEXT,
            smtp_username TEXT,
            is_active INTEGER NOT NULL DEFAULT 1,
            last_tested_at TEXT,
            last_test_status TEXT,
            last_test_error TEXT,
            created_at TEXT,
            updated_at TEXT
        )''')
        conn.execute('''CREATE TABLE IF NOT EXISTS mail_feature_settings (
            feature_key TEXT PRIMARY KEY,
            source TEXT NOT NULL DEFAULT 'default',
            member_sender_id INTEGER,
            central_account_id INTEGER,
            updated_by TEXT,
            updated_at TEXT
        )''')
        conn.execute('''CREATE TABLE IF NOT EXISTS mail_send_log (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            feature_key TEXT NOT NULL,
            account_email TEXT,
            source TEXT NOT NULL DEFAULT 'default',
            status TEXT NOT NULL,
            recipient_count INTEGER NOT NULL DEFAULT 1,
            error TEXT,
            created_at TEXT NOT NULL
        )''')
        conn.execute('CREATE INDEX IF NOT EXISTS idx_mail_send_log_created ON mail_send_log(created_at)')
        conn.execute('CREATE INDEX IF NOT EXISTS idx_mail_send_log_feature ON mail_send_log(feature_key, created_at)')
        cutoff = (datetime.now(KST) - timedelta(days=LOG_KEEP_DAYS)).strftime('%Y-%m-%d %H:%M:%S')
        conn.execute('DELETE FROM mail_send_log WHERE created_at < ?', (cutoff,))
        conn.commit()
    finally:
        if own:
            conn.close()


def init_mail_accounts_schema() -> None:
    ensure_schema()


# ───────────────────────── 스레드별 "지금 어느 메뉴의 발송인가" ─────────────────────────

_ctx = threading.local()


def _get():
    return (getattr(_ctx, 'feature', ''), getattr(_ctx, 'source', SOURCE_DEFAULT), getattr(_ctx, 'account', None))


def _set(feature_key='', source=SOURCE_DEFAULT, account=None) -> None:
    _ctx.feature, _ctx.source, _ctx.account = feature_key, source, account


def current_feature() -> str:
    return _get()[0]


def clear_context(_exc=None) -> None:
    _set()


def feature(key):
    """함수 실행 동안 이 스레드의 발송을 `key` 메뉴의 것으로 기록한다(스레드로 도는 발송 작업에도 쓸 수 있다)."""
    def decorator(func):
        @functools.wraps(func)
        def wrapper(*args, **kwargs):
            previous = _get()
            _set(key)
            try:
                return func(*args, **kwargs)
            finally:
                _set(*previous)
        return wrapper
    return decorator


def init_app(app) -> None:
    """요청이 끝날 때 스레드 표식을 지운다(요청 스레드가 다시 쓰여도 앞 요청의 표식이 남지 않게)."""
    app.teardown_request(clear_context)


# ───────────────────────── 설정 읽기 ─────────────────────────

def _row_dict(row):
    return dict(row) if row is not None else None


def load_setting(conn, feature_key) -> dict:
    row = conn.execute('SELECT * FROM mail_feature_settings WHERE feature_key=?', (feature_key,)).fetchone()
    if not row:
        return {'feature_key': feature_key, 'source': SOURCE_DEFAULT, 'member_sender_id': None,
                'central_account_id': None, 'updated_by': '', 'updated_at': ''}
    item = dict(row)
    if item.get('source') not in SOURCES:
        item['source'] = SOURCE_DEFAULT
    return item


def _central_account(conn, account_id):
    if not account_id:
        return None
    return _row_dict(conn.execute(
        'SELECT * FROM mail_central_accounts WHERE id=? AND is_active=1', (account_id,)).fetchone())


def _member_sender(conn, sender_id):
    if not sender_id:
        return None
    try:
        return _row_dict(conn.execute(
            'SELECT * FROM ai_mail_senders WHERE id=? AND is_active=1', (sender_id,)).fetchone())
    except Exception:
        return None


def _sender_shape(account: dict) -> dict:
    """공용 계정을 스마트메일 발송계정 행과 같은 모양으로 바꾼다(발송 코드가 그대로 쓴다)."""
    provider = account.get('provider') or 'gmail'
    config = PROVIDERS.get(provider, PROVIDERS['gmail'])
    return {
        'id': None,
        'owner_emp_no': 'mail_accounts',
        'label': account.get('label') or '',
        'email': account.get('email') or '',
        'encrypted_app_password': account.get('encrypted_app_password') or '',
        'provider': provider,
        'smtp_host': account.get('smtp_host') or config['smtp_host'],
        'smtp_port': int(account.get('smtp_port') or config['smtp_port']),
        'smtp_security': account.get('smtp_security') or config['smtp_security'],
        'smtp_username': account.get('smtp_username') or (account.get('email') if provider == 'gmail' else 'emailapikey'),
        'is_active': 1,
    }


def resolve_override(feature_key):
    """이 메뉴가 바꿔 쓸 발송계정(스마트메일 발송계정 행 모양). 기존 방식이면 None."""
    if not feature_key:
        return None, SOURCE_DEFAULT
    conn = None
    try:
        conn = get_db()
        setting = load_setting(conn, feature_key)
        if setting['source'] == SOURCE_MEMBER:
            row = _member_sender(conn, setting.get('member_sender_id'))
            if row:
                return row, SOURCE_MEMBER
        elif setting['source'] == SOURCE_CENTRAL:
            account = _central_account(conn, setting.get('central_account_id'))
            if account:
                return _sender_shape(account), SOURCE_CENTRAL
    except Exception:
        pass            # 설정을 읽지 못해도 발송은 기존 방식으로 계속한다
    finally:
        if conn is not None:
            conn.close()
    return None, SOURCE_DEFAULT


def override_sender(feature_key, sender):
    """메뉴가 쓰려던 발송계정 `sender`(행·dict·None)를, 설정이 있으면 지정한 계정으로 바꿔 돌려준다."""
    _set(feature_key)
    account, source = resolve_override(feature_key)
    if account is None:
        return sender
    _set(feature_key, source, account)
    return account


def override_server_credentials(email, password, feature_key=None):
    """서버 기본 계정(메일주소, 비밀번호)을 쓰는 메뉴가 설정에 따라 다른 계정을 쓰게 한다."""
    feature_key = feature_key or current_feature()
    if feature_key:
        _set(feature_key)
    account, source = resolve_override(feature_key)
    if account is None:
        return email, password
    try:
        secret = decrypt_secret(account['encrypted_app_password'])
    except RuntimeError:
        return email, password
    _set(feature_key, source, account)
    return str(account['email']).strip(), secret.replace(' ', '')


def open_smtp(email, password, timeout=30):
    """로그인까지 마친 SMTP 연결. 공용·회원 계정이 지정돼 있으면 그 계정의 메일 서비스(Gmail/ZeptoMail)로 연결한다."""
    _feature, _source, account = _get()
    if account and str(account.get('email') or '').strip().lower() == str(email or '').strip().lower() \
            and (account.get('provider') or 'gmail') != 'gmail':
        from .payroll import _smtp_login_for_sender
        return _smtp_login_for_sender(account, password)
    server = smtplib.SMTP('smtp.gmail.com', 587, timeout=timeout)
    try:
        server.starttls()
        server.login(email, password)
        return server
    except Exception:
        try:
            server.close()
        except Exception:
            pass
        raise


# ───────────────────────── 발송 기록(모든 SMTP 발송을 한 곳에서) ─────────────────────────

_INSERT_LOG = ('INSERT INTO mail_send_log (feature_key, account_email, source, status, recipient_count, error, created_at) '
               'VALUES (?, ?, ?, ?, ?, ?, ?)')


def _write_log(entry: dict) -> None:
    conn = None
    values = (entry['feature'], entry['account'], entry['source'], entry['status'], entry['count'],
              entry['error'], entry['at'])
    try:
        conn = get_db()
        try:
            conn.execute(_INSERT_LOG, values)
        except Exception:
            ensure_schema(conn)          # 표가 아직 없으면 만들고 한 번 더
            conn.execute(_INSERT_LOG, values)
        conn.commit()
    except Exception:
        pass            # 기록이 실패해도 메일 발송에는 영향이 없다
    finally:
        if conn is not None:
            conn.close()


def record_send(from_addr, count, status, error='') -> None:
    feature_key, source, account = _get()
    entry = {
        'feature': feature_key or 'other',
        'account': _clean(from_addr, 254).lower(),
        'source': source,
        'status': status,
        'count': max(1, int(count or 1)),
        'error': _clean(error, 300),
        'at': now_text(),
    }
    if SYNC_LOG:
        _write_log(entry)
    else:
        threading.Thread(target=_write_log, args=(entry,), daemon=True).start()


def _recipient_count(to_addrs) -> int:
    if isinstance(to_addrs, (list, tuple, set)):
        return len(to_addrs) or 1
    return 1


_original_sendmail = getattr(smtplib.SMTP.sendmail, '_mail_accounts_original', smtplib.SMTP.sendmail)


def _logged_sendmail(self, from_addr, to_addrs, msg, *args, **kwargs):
    count = _recipient_count(to_addrs)
    try:
        refused = _original_sendmail(self, from_addr, to_addrs, msg, *args, **kwargs)
    except Exception as exc:
        record_send(from_addr, count, 'failed', exc)
        raise
    refused = refused or {}
    record_send(from_addr, count, 'sent' if len(refused) < count else 'failed',
                f'수신 거부 {len(refused)}건' if refused else '')
    return refused


_logged_sendmail._mail_accounts_original = _original_sendmail
smtplib.SMTP.sendmail = _logged_sendmail         # send_message·yagmail 도 내부에서 sendmail 을 부른다


# ───────────────────────── 화면용 요약 ─────────────────────────

def server_default_account() -> str:
    """서버 기본 계정(환경변수 MAIL_USERNAME 또는 mail_settings.json)의 메일주소. 없으면 빈 글."""
    try:
        from .contacts import _mail_credentials
        email, password = _mail_credentials()
        return email if email and password else ''
    except Exception:
        return ''


def _public_account(row) -> dict:
    item = dict(row)
    item.pop('encrypted_app_password', None)
    item['is_active'] = bool(item.get('is_active'))
    provider = item.get('provider') or 'gmail'
    item['provider_label'] = PROVIDERS.get(provider, PROVIDERS['gmail'])['label']
    return item


def member_sender_choices(conn) -> list:
    try:
        from .payroll import _ensure_sender_schema
        _ensure_sender_schema(conn)
    except Exception:
        pass
    try:
        rows = conn.execute(
            'SELECT s.id, s.label, s.email, s.provider, s.last_test_status, s.owner_emp_no, '
            'COALESCE(u.name, s.owner_emp_no) AS owner_name '
            'FROM ai_mail_senders s LEFT JOIN users u ON u.emp_no = s.owner_emp_no '
            'WHERE s.is_active=1 ORDER BY owner_name, s.email'
        ).fetchall()
    except Exception:
        return []
    return [dict(row) for row in rows]


TEST_LABELS = {'success': '연결 확인됨', 'error': '연결 실패'}


def server_account_info() -> dict:
    """서버 기본 계정(환경변수 → mail_settings.json). 비밀번호는 절대 돌려주지 않는다."""
    import os
    email = ''
    password = ''
    origin = '설정 없음'
    try:
        from .contacts import _mail_credentials
        clear = _get()
        _set()
        try:
            email, password = _mail_credentials()
        finally:
            _set(*clear)
        env_ok = bool(os.environ.get('MAIL_USERNAME', '').strip() and os.environ.get('MAIL_PASSWORD', '').strip())
        if email and password:
            origin = '서버 환경변수(MAIL_USERNAME / MAIL_PASSWORD)' if env_ok else 'mail_settings.json 파일'
    except Exception:
        pass
    return {'email': email if (email and password) else '', 'origin': origin, 'ready': bool(email and password)}


def _sender_row(item, owner_label=None) -> dict:
    provider = (item.get('provider') or 'gmail')
    status = item.get('last_test_status') or ''
    owner = owner_label if owner_label is not None else (item.get('owner_name') or item.get('owner_emp_no') or '')
    parts = [part for part in (item.get('label'), PROVIDERS.get(provider, PROVIDERS['gmail'])['label'],
                               TEST_LABELS.get(status, '연결 미확인')) if part]
    return {'title': f'{owner}' if owner else '발송계정', 'email': item.get('email') or '',
            'sub': ' · '.join(parts), 'state': 'ok' if status == 'success' else ('bad' if status == 'error' else 'none')}


def _server_row(server: dict, title='서버 기본 계정') -> dict:
    return {'title': title, 'email': server['email'] or '(없음)', 'sub': server['origin'] + ' · Gmail',
            'state': 'ok' if server['ready'] else 'bad'}


def feature_detail(conn, key, members, server) -> dict:
    """[기존 방식]으로 둘 때 이 메뉴가 어떤 계정을 어떻게 쓰는지(등록 현황)."""
    meta = FEATURE_BY_KEY[key]
    by_id = {item['id']: item for item in members}
    rows = []
    note = ''
    if key in ('ai_mail', 'payroll', 'school_billing'):
        rows = [_sender_row(item) for item in members]
        note = (f'사용자가 메일을 보낼 때마다 본인이 등록한 발송계정 중에서 직접 고릅니다. 지금 등록된 발송계정은 {len(rows)}개입니다.'
                if rows else '등록된 발송계정이 없습니다. 먼저 해당 메뉴에서 발송계정을 등록해야 메일을 보낼 수 있습니다.')
    elif key == 'document':
        note = '작업그룹마다 연결한 발송계정으로 보냅니다. 발송계정이 연결되지 않은 작업그룹은 서버 기본 계정으로 보냅니다.'
        try:
            for row in conn.execute(
                'SELECT w.name, w.is_active, w.sender_id, c.company_name, s.email, s.label, s.provider, '
                's.last_test_status, COALESCE(u.name, s.owner_emp_no) AS owner_name '
                'FROM certificate_workgroups w LEFT JOIN certificate_companies c ON c.id = w.company_id '
                'LEFT JOIN ai_mail_senders s ON s.id = w.sender_id LEFT JOIN users u ON u.emp_no = s.owner_emp_no '
                'ORDER BY w.id').fetchall():
                item = dict(row)
                title = f"작업그룹 {item['name']}" + ('' if item['is_active'] else ' (중지)')
                if item.get('email'):
                    entry = _sender_row(item, owner_label=title)
                    entry['sub'] = f"{item.get('company_name') or '회사 미지정'} · {item['owner_name']} 님 계정 · " + entry['sub']
                else:
                    entry = {'title': title, 'email': server['email'] or '(없음)', 'state': 'none',
                             'sub': '발송계정 미연결 → 서버 기본 계정으로 발송'}
                rows.append(entry)
        except Exception:
            rows = []
        if not rows:
            note += ' (등록된 작업그룹이 없습니다.)'
    elif key == 'verified_contract':
        note = '양식관리 > 발송메일계정에서 고른 계정 하나로 모든 계약 메일(서명 요청·인증번호·완료)을 보냅니다.'
        selected = ''
        try:
            from .verified_contract import _active_sender_id
            selected = _active_sender_id()
        except Exception:
            selected = ''
        item = None
        if selected.isdigit():
            row = conn.execute('SELECT s.*, COALESCE(u.name, s.owner_emp_no) AS owner_name FROM ai_mail_senders s '
                               'LEFT JOIN users u ON u.emp_no = s.owner_emp_no WHERE s.id=?', (int(selected),)).fetchone()
            item = dict(row) if row else None
        if item:
            rows = [_sender_row(item)]
            if not item.get('is_active'):
                rows[0]['sub'] += ' · 중지된 계정'
                rows[0]['state'] = 'bad'
        else:
            rows = [{'title': '지정된 계정 없음', 'email': '', 'state': 'bad',
                     'sub': '양식관리에서 발송메일계정을 고르지 않으면 전자계약 메일을 보낼 수 없습니다.'}]
    elif key == 'membership':
        note = '가입 초대 메일은 관리자가 [가입초대] 화면에서 고른 본인 발송계정으로, 가입 결과·사번/임시비밀번호 안내는 서버 기본 계정으로 보냅니다.'
        try:
            for row in conn.execute("SELECT key, value FROM admin_settings WHERE key LIKE 'user_invite_sender_id:%'").fetchall():
                owner = str(row['key']).split(':', 1)[1]
                try:
                    sender = by_id.get(int(row['value']))
                except (TypeError, ValueError):
                    sender = None
                if sender:
                    rows.append(_sender_row(sender, owner_label=f'초대 메일 · 관리자 {owner}'))
        except Exception:
            pass
        if not rows:
            rows.append({'title': '초대 메일', 'email': '', 'state': 'none',
                         'sub': '관리자가 가입초대 화면에서 고른 발송계정이 아직 없습니다(보낼 때 선택).'})
        rows.append(_server_row(server, '가입 결과·사번 안내'))
    else:
        note = '인트라넷 서버에 설정된 기본 메일 계정(Gmail) 하나로 보냅니다.'
        rows = [_server_row(server)]
    return {'note': note, 'rows': rows, 'kind': meta['kind']}


def feature_overview(conn) -> list:
    server = server_account_info()
    server_email = server['email']
    centrals = {row['id']: row for row in conn.execute('SELECT * FROM mail_central_accounts').fetchall()}
    members = {item['id']: item for item in member_sender_choices(conn)}
    try:
        own_count = conn.execute('SELECT COUNT(*) FROM ai_mail_senders WHERE is_active=1').fetchone()[0]
    except Exception:
        own_count = 0
    result = []
    for meta in FEATURES:
        setting = load_setting(conn, meta['key'])
        status = {'state': 'ok', 'text': '', 'email': ''}
        if setting['source'] == SOURCE_MEMBER:
            item = members.get(setting.get('member_sender_id'))
            if item:
                status = {'state': 'ok' if item.get('last_test_status') != 'error' else 'warn',
                          'text': f"{item['owner_name']} 님의 계정", 'email': item['email']}
            else:
                status = {'state': 'warn', 'email': '',
                          'text': '지정한 회원 계정을 찾을 수 없어 기존 방식으로 보냅니다'}
        elif setting['source'] == SOURCE_CENTRAL:
            row = centrals.get(setting.get('central_account_id'))
            if row and row['is_active']:
                status = {'state': 'ok' if row['last_test_status'] != 'error' else 'warn',
                          'text': f"공용 계정 · {row['label']}", 'email': row['email']}
            else:
                status = {'state': 'warn', 'email': '',
                          'text': '지정한 공용 계정을 쓸 수 없어 기존 방식으로 보냅니다'}
        else:
            if meta['kind'] == 'sender':
                status = {'state': 'ok' if own_count else 'warn', 'email': '',
                          'text': meta['how'] + (f' (등록된 발송계정 {own_count}개)' if own_count else ' (등록된 발송계정 없음)')}
            elif meta['kind'] == 'mixed':
                status = {'state': 'ok' if server_email else 'warn', 'email': server_email, 'text': meta['how']}
            else:
                status = {'state': 'ok' if server_email else 'warn', 'email': server_email,
                          'text': '서버 기본 계정' if server_email else '서버 기본 계정이 설정되어 있지 않습니다'}
        result.append({**meta, 'setting': {
            'source': setting['source'],
            'member_sender_id': setting.get('member_sender_id'),
            'central_account_id': setting.get('central_account_id'),
            'updated_by': setting.get('updated_by') or '',
            'updated_at': setting.get('updated_at') or '',
        }, 'status': status, 'detail': feature_detail(conn, meta['key'], list(members.values()), server)})
    return result


def _period_start(days: int):
    if not days:
        return ''
    day = datetime.now(KST).date() - timedelta(days=max(0, days - 1))
    return day.strftime('%Y-%m-%d 00:00:00')


def send_stats(conn, days: int = 7) -> dict:
    start = _period_start(days)
    where, params = ('WHERE created_at >= ?', (start,)) if start else ('', ())
    summary_row = conn.execute(
        f"SELECT COALESCE(SUM(CASE WHEN status='sent' THEN 1 ELSE 0 END),0) AS sent, "
        f"COALESCE(SUM(CASE WHEN status='failed' THEN 1 ELSE 0 END),0) AS failed, "
        f"COALESCE(SUM(CASE WHEN status='sent' THEN recipient_count ELSE 0 END),0) AS recipients "
        f"FROM mail_send_log {where}", params).fetchone()
    labels = {item['key']: item for item in FEATURES}
    labels['other'] = OTHER_FEATURE
    by_feature = []
    for row in conn.execute(
        f"SELECT feature_key, SUM(CASE WHEN status='sent' THEN 1 ELSE 0 END) AS sent, "
        f"SUM(CASE WHEN status='failed' THEN 1 ELSE 0 END) AS failed, "
        f"SUM(CASE WHEN status='sent' THEN recipient_count ELSE 0 END) AS recipients, MAX(created_at) AS last_at "
        f"FROM mail_send_log {where} GROUP BY feature_key", params).fetchall():
        last = conn.execute(
            'SELECT account_email, source FROM mail_send_log WHERE feature_key=? ORDER BY id DESC LIMIT 1',
            (row['feature_key'],)).fetchone()
        meta = labels.get(row['feature_key'], {'label': row['feature_key'], 'menu': ''})
        by_feature.append({
            'key': row['feature_key'], 'label': meta['label'], 'menu': meta.get('menu', ''),
            'sent': row['sent'], 'failed': row['failed'], 'recipients': row['recipients'],
            'last_at': row['last_at'], 'last_account': last['account_email'] if last else '',
            'last_source': last['source'] if last else SOURCE_DEFAULT,
        })
    by_feature.sort(key=lambda item: (-(item['sent'] + item['failed']), item['label']))
    by_account = []
    for row in conn.execute(
        f"SELECT account_email, SUM(CASE WHEN status='sent' THEN 1 ELSE 0 END) AS sent, "
        f"SUM(CASE WHEN status='failed' THEN 1 ELSE 0 END) AS failed, "
        f"SUM(CASE WHEN status='sent' THEN recipient_count ELSE 0 END) AS recipients, MAX(created_at) AS last_at, "
        f"GROUP_CONCAT(DISTINCT feature_key) AS features "
        f"FROM mail_send_log {where} GROUP BY account_email", params).fetchall():
        names = [labels.get(key, {'label': key})['label'] for key in str(row['features'] or '').split(',') if key]
        by_account.append({
            'account': row['account_email'] or '(알 수 없음)', 'sent': row['sent'], 'failed': row['failed'],
            'recipients': row['recipients'], 'last_at': row['last_at'], 'features': names,
        })
    by_account.sort(key=lambda item: (-(item['sent'] + item['failed']), item['account']))
    recent = []
    for row in conn.execute(
        f"SELECT * FROM mail_send_log {where} ORDER BY id DESC LIMIT {RECENT_LIMIT}", params).fetchall():
        meta = labels.get(row['feature_key'], {'label': row['feature_key']})
        recent.append({
            'at': row['created_at'], 'feature': meta['label'], 'account': row['account_email'],
            'source': row['source'], 'source_label': SOURCE_LABELS.get(row['source'], row['source']),
            'status': row['status'], 'count': row['recipient_count'], 'error': row['error'] or '',
        })
    return {
        'days': days,
        'summary': {'sent': summary_row['sent'], 'failed': summary_row['failed'], 'recipients': summary_row['recipients']},
        'by_feature': by_feature, 'by_account': by_account, 'recent': recent,
    }


# ───────────────────────── 화면·API ─────────────────────────

def _csrf_token() -> str:
    import secrets
    token = session.get('mail_accounts_csrf')
    if not token:
        token = secrets.token_urlsafe(32)
        session['mail_accounts_csrf'] = token
    return token


def _json(status, message='', code=200, **extra):
    return jsonify({'status': status, 'message': message, **extra}), code


def _csrf_ok() -> bool:
    import hmac
    supplied = request.headers.get('X-CSRF-Token', '')
    expected = session.get('mail_accounts_csrf', '')
    return bool(expected and supplied and hmac.compare_digest(str(expected), str(supplied)))


def mutating(view):
    @functools.wraps(view)
    def wrapped(*args, **kwargs):
        if not _csrf_ok():
            return _json('error', '보안 확인값이 만료되었습니다. 화면을 새로고침해 주세요.', 403)
        return view(*args, **kwargs)
    return wrapped


@mail_accounts_bp.route('/')
@admin_required
def page():
    return render_template('mail_accounts.html', csrf_token=_csrf_token(), features=FEATURES, providers=PROVIDERS)


@mail_accounts_bp.route('/api/overview')
@admin_required
def api_overview():
    conn = get_db()
    try:
        ensure_schema(conn)
        accounts = [_public_account(row) for row in conn.execute(
            'SELECT * FROM mail_central_accounts ORDER BY is_active DESC, id').fetchall()]
        response = jsonify({
            'status': 'success',
            'features': feature_overview(conn),
            'accounts': accounts,
            'members': member_sender_choices(conn),
            'server_account': server_default_account(),
        })
        response.headers['Cache-Control'] = 'no-store'
        return response
    finally:
        conn.close()


def _account_values(form: dict, current=None):
    label = _clean(form.get('label'), 40)
    email = _clean(form.get('email'), 254).lower()
    provider = _clean(form.get('provider') or 'gmail', 20).lower()
    password = str(form.get('password') or '')
    if provider not in PROVIDERS:
        raise ValueError('지원하지 않는 메일 서비스입니다.')
    if not label:
        raise ValueError('계정 이름을 입력해 주세요.')
    if not EMAIL_RE.match(email):
        raise ValueError('발송 메일주소 형식이 올바르지 않습니다.')
    if provider == 'zeptomail':
        from .payroll import _validate_sender_address
        _validate_sender_address(provider, email)
    config = PROVIDERS[provider]
    encrypted = current['encrypted_app_password'] if current else ''
    if password.strip():
        encrypted = encrypt_secret(password)
    if not encrypted:
        raise ValueError(f"{config['credential_name']}를 입력해 주세요.")
    return {
        'label': label, 'email': email, 'provider': provider, 'encrypted_app_password': encrypted,
        'smtp_host': config['smtp_host'], 'smtp_port': config['smtp_port'], 'smtp_security': config['smtp_security'],
        'smtp_username': email if provider == 'gmail' else 'emailapikey',
        'is_active': 0 if str(form.get('is_active', '1')) in ('0', 'false', 'False') else 1,
    }


@mail_accounts_bp.route('/api/accounts', methods=['POST'])
@admin_required
@mutating
def api_account_create():
    form = request.get_json(silent=True) or {}
    conn = get_db()
    try:
        ensure_schema(conn)
        if conn.execute('SELECT COUNT(*) FROM mail_central_accounts').fetchone()[0] >= MAX_CENTRAL_ACCOUNTS:
            return _json('error', f'공용 계정은 {MAX_CENTRAL_ACCOUNTS}개까지 등록할 수 있습니다.', 400)
        try:
            values = _account_values(form)
        except ValueError as exc:
            return _json('error', str(exc), 400)
        now = now_text()
        cursor = conn.execute(
            'INSERT INTO mail_central_accounts (label, email, encrypted_app_password, provider, smtp_host, smtp_port, '
            'smtp_security, smtp_username, is_active, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
            (values['label'], values['email'], values['encrypted_app_password'], values['provider'],
             values['smtp_host'], values['smtp_port'], values['smtp_security'], values['smtp_username'],
             values['is_active'], now, now))
        conn.commit()
        row = conn.execute('SELECT * FROM mail_central_accounts WHERE id=?', (cursor.lastrowid,)).fetchone()
        return _json('success', '공용 계정을 등록했습니다.', account=_public_account(row))
    finally:
        conn.close()


@mail_accounts_bp.route('/api/accounts/<int:account_id>', methods=['POST'])
@admin_required
@mutating
def api_account_update(account_id):
    form = request.get_json(silent=True) or {}
    conn = get_db()
    try:
        ensure_schema(conn)
        current = conn.execute('SELECT * FROM mail_central_accounts WHERE id=?', (account_id,)).fetchone()
        if not current:
            return _json('error', '계정을 찾을 수 없습니다.', 404)
        try:
            values = _account_values(form, dict(current))
        except ValueError as exc:
            return _json('error', str(exc), 400)
        conn.execute(
            'UPDATE mail_central_accounts SET label=?, email=?, encrypted_app_password=?, provider=?, smtp_host=?, '
            'smtp_port=?, smtp_security=?, smtp_username=?, is_active=?, last_tested_at=NULL, last_test_status=NULL, '
            'last_test_error=NULL, updated_at=? WHERE id=?',
            (values['label'], values['email'], values['encrypted_app_password'], values['provider'],
             values['smtp_host'], values['smtp_port'], values['smtp_security'], values['smtp_username'],
             values['is_active'], now_text(), account_id))
        conn.commit()
        row = conn.execute('SELECT * FROM mail_central_accounts WHERE id=?', (account_id,)).fetchone()
        return _json('success', '공용 계정을 수정했습니다.', account=_public_account(row))
    finally:
        conn.close()


@mail_accounts_bp.route('/api/accounts/<int:account_id>/delete', methods=['POST'])
@admin_required
@mutating
def api_account_delete(account_id):
    conn = get_db()
    try:
        ensure_schema(conn)
        if not conn.execute('SELECT id FROM mail_central_accounts WHERE id=?', (account_id,)).fetchone():
            return _json('error', '계정을 찾을 수 없습니다.', 404)
        used = [FEATURE_BY_KEY[row['feature_key']]['label'] for row in conn.execute(
            "SELECT feature_key FROM mail_feature_settings WHERE source='central' AND central_account_id=?",
            (account_id,)).fetchall() if row['feature_key'] in FEATURE_BY_KEY]
        if used:
            return _json('error', '아래 메뉴가 이 계정을 쓰고 있습니다. 먼저 그 메뉴의 방식을 바꿔 주세요: ' + ', '.join(used), 409)
        conn.execute('DELETE FROM mail_central_accounts WHERE id=?', (account_id,))
        conn.commit()
        return _json('success', '공용 계정을 삭제했습니다.')
    finally:
        conn.close()


@mail_accounts_bp.route('/api/accounts/<int:account_id>/test', methods=['POST'])
@admin_required
@mutating
def api_account_test(account_id):
    """메일 서버에 로그인만 해 본다(메일은 보내지 않는다)."""
    conn = get_db()
    try:
        ensure_schema(conn)
        row = conn.execute('SELECT * FROM mail_central_accounts WHERE id=?', (account_id,)).fetchone()
        if not row:
            return _json('error', '계정을 찾을 수 없습니다.', 404)
        account = _sender_shape(dict(row))
        try:
            from .payroll import _smtp_login_for_sender
            server = _smtp_login_for_sender(account, decrypt_secret(account['encrypted_app_password']))
            try:
                server.quit()
            except Exception:
                pass
            conn.execute(
                "UPDATE mail_central_accounts SET last_tested_at=?, last_test_status='success', last_test_error=NULL WHERE id=?",
                (now_text(), account_id))
            conn.commit()
            message, code, status = '메일 서버 로그인에 성공했습니다.', 200, 'success'
        except Exception as exc:
            text = _clean(exc, 300) or '메일 서버에 연결하지 못했습니다.'
            conn.execute(
                "UPDATE mail_central_accounts SET last_tested_at=?, last_test_status='error', last_test_error=? WHERE id=?",
                (now_text(), text, account_id))
            conn.commit()
            message, code, status = f'연결 실패: {text}', 200, 'error'
        row = conn.execute('SELECT * FROM mail_central_accounts WHERE id=?', (account_id,)).fetchone()
        return _json(status, message, code, account=_public_account(row))
    finally:
        conn.close()


@mail_accounts_bp.route('/api/features/<key>', methods=['POST'])
@admin_required
@mutating
def api_feature_save(key):
    if key not in FEATURE_BY_KEY:
        return _json('error', '알 수 없는 메뉴입니다.', 404)
    form = request.get_json(silent=True) or {}
    source = _clean(form.get('source') or SOURCE_DEFAULT, 20)
    if source not in SOURCES:
        return _json('error', '발송 계정 방식이 올바르지 않습니다.', 400)
    member_id = central_id = None
    conn = get_db()
    try:
        ensure_schema(conn)
        if source == SOURCE_MEMBER:
            try:
                member_id = int(form.get('member_sender_id'))
            except (TypeError, ValueError):
                return _json('error', '사용할 회원 계정을 골라 주세요.', 400)
            if not _member_sender(conn, member_id):
                return _json('error', '선택한 회원 계정을 사용할 수 없습니다.', 400)
        elif source == SOURCE_CENTRAL:
            try:
                central_id = int(form.get('central_account_id'))
            except (TypeError, ValueError):
                return _json('error', '사용할 공용 계정을 골라 주세요.', 400)
            if not _central_account(conn, central_id):
                return _json('error', '선택한 공용 계정을 사용할 수 없습니다.', 400)
        conn.execute(
            'INSERT INTO mail_feature_settings (feature_key, source, member_sender_id, central_account_id, updated_by, updated_at) '
            'VALUES (?,?,?,?,?,?) ON CONFLICT(feature_key) DO UPDATE SET source=excluded.source, '
            'member_sender_id=excluded.member_sender_id, central_account_id=excluded.central_account_id, '
            'updated_by=excluded.updated_by, updated_at=excluded.updated_at',
            (key, source, member_id, central_id, str(session.get('user_name') or session.get('emp_no') or ''), now_text()))
        conn.commit()
        item = next(entry for entry in feature_overview(conn) if entry['key'] == key)
        return _json('success', f"{FEATURE_BY_KEY[key]['label']}의 발송 계정을 저장했습니다.", feature=item)
    finally:
        conn.close()


@mail_accounts_bp.route('/api/stats')
@admin_required
def api_stats():
    try:
        days = int(request.args.get('days', 7))
    except (TypeError, ValueError):
        days = 7
    if days not in (1, 7, 30, 0):
        days = 7
    conn = get_db()
    try:
        ensure_schema(conn)
        response = jsonify({'status': 'success', **send_stats(conn, days)})
        response.headers['Cache-Control'] = 'no-store'
        return response
    finally:
        conn.close()
