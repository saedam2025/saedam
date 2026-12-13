"""인트라넷 테마 카탈로그(100개)를 만들어 static/js/saedam_theme_catalog.js 로 저장한다.

- 테마는 정확히 100개이고, 모두 밝은 바탕 + 어두운 글자로 만든다(시인성 우선).
- 글자·버튼 색은 WCAG 대비(contrast)를 코드로 맞춘다. 대비가 모자라면 색을 어둡게 조정한다.
- 배경 움직임(액션) 효과는 없다. 정적인 그라데이션 바탕만 쓴다.

실행: python scripts/generate_theme_catalog.py
테마를 고치려면 아래 THEME_ROWS를 바꾼 뒤 다시 실행한다(문항 번호·키는 목록 순서).
"""
from __future__ import annotations

import colorsys
import json
from pathlib import Path

CATALOG_VERSION = 2
MAX_THEMES = 100

OUTPUT_PATH = Path(__file__).resolve().parents[1] / 'static' / 'js' / 'saedam_theme_catalog.js'

# 분류 키 → 화면에 보이는 이름 (분류당 10개씩)
GROUPS = [
    ('blue', '블루'),
    ('teal', '틸·민트'),
    ('green', '그린'),
    ('gold', '옐로·골드'),
    ('orange', '오렌지·코랄'),
    ('red', '레드·로즈'),
    ('pink', '핑크·마젠타'),
    ('purple', '퍼플·라벤더'),
    ('earth', '어스·브라운'),
    ('neutral', '뉴트럴·슬레이트'),
]

# 배경 색조: (채도, (왼쪽 위 밝기, 가운데 밝기, 오른쪽 아래 밝기))
TONES = {
    '소프트': (45, (96, 94, 96)),
    '미스트': (24, (95, 93, 96)),
    '페이퍼': (14, (98, 96, 98)),
    '리치': (52, (92, 89, 93)),
}
SURFACES = ('유리', '솔리드', '소프트', '라인')

# (분류, 이름, 색상각, 포인트 채도, 배경 색조, 카드 스타일, 배경 색상 이동각)
THEME_ROWS = [
    # --- 블루 ---
    ('blue', '맑은 하늘', 204, 78, '소프트', '유리', 20),
    ('blue', '새벽 바다', 212, 70, '미스트', '솔리드', 16),
    ('blue', '코발트', 218, 76, '소프트', '라인', -18),
    ('blue', '클래식 블루', 222, 72, '페이퍼', '솔리드', 14),
    ('blue', '아이스', 205, 55, '리치', '유리', 22),
    ('blue', '데님', 214, 48, '미스트', '소프트', -14),
    ('blue', '포그 블루', 208, 30, '페이퍼', '솔리드', 10),
    ('blue', '로열 블루', 226, 68, '소프트', '유리', -20),
    ('blue', '여름 호수', 198, 74, '리치', '솔리드', 24),
    ('blue', '사파이어', 220, 80, '미스트', '라인', 18),
    # --- 틸·민트 ---
    ('teal', '민트 소다', 168, 60, '소프트', '유리', 20),
    ('teal', '에메랄드 레이크', 174, 72, '미스트', '솔리드', -16),
    ('teal', '청록 숲', 180, 62, '페이퍼', '라인', 14),
    ('teal', '터콰이즈', 186, 74, '소프트', '솔리드', 18),
    ('teal', '아쿠아', 190, 70, '리치', '유리', -20),
    ('teal', '라군', 178, 52, '미스트', '소프트', 22),
    ('teal', '비취', 164, 50, '페이퍼', '솔리드', -12),
    ('teal', '해안 안개', 184, 30, '소프트', '유리', 14),
    ('teal', '딥 틸', 172, 78, '미스트', '라인', -18),
    ('teal', '박하', 156, 48, '리치', '솔리드', 16),
    # --- 그린 ---
    ('green', '새싹', 128, 54, '소프트', '유리', 22),
    ('green', '숲속 아침', 138, 56, '미스트', '솔리드', -16),
    ('green', '라임 정원', 98, 60, '페이퍼', '라인', 20),
    ('green', '올리브 정원', 82, 42, '소프트', '소프트', 14),
    ('green', '잔디', 118, 58, '리치', '솔리드', -18),
    ('green', '이끼', 144, 36, '미스트', '유리', 16),
    ('green', '청사과', 108, 56, '소프트', '라인', -14),
    ('green', '세이지', 132, 26, '페이퍼', '소프트', 12),
    ('green', '솔잎', 150, 48, '미스트', '솔리드', -20),
    ('green', '정글', 140, 66, '리치', '유리', 18),
    # --- 옐로·골드 ---
    ('gold', '레몬 크림', 52, 80, '소프트', '유리', 18),
    ('gold', '선플라워', 46, 82, '미스트', '솔리드', -14),
    ('gold', '허니 골드', 42, 78, '페이퍼', '라인', 20),
    ('gold', '바나나', 56, 70, '소프트', '소프트', -16),
    ('gold', '앰버', 38, 84, '리치', '솔리드', 16),
    ('gold', '샴페인', 48, 38, '미스트', '유리', 14),
    ('gold', '머스터드', 50, 70, '페이퍼', '솔리드', -18),
    ('gold', '버터', 54, 50, '소프트', '라인', 12),
    ('gold', '황금 들판', 44, 74, '리치', '유리', 20),
    ('gold', '호박', 34, 80, '미스트', '소프트', -12),
    # --- 오렌지·코랄 ---
    ('orange', '귤빛', 28, 88, '소프트', '유리', 16),
    ('orange', '테라코타', 16, 62, '미스트', '솔리드', -12),
    ('orange', '코랄 리프', 8, 78, '페이퍼', '라인', 18),
    ('orange', '선셋', 22, 84, '소프트', '소프트', -16),
    ('orange', '살구', 26, 70, '리치', '솔리드', 14),
    ('orange', '시나몬', 20, 52, '미스트', '유리', 12),
    ('orange', '만다린', 32, 90, '페이퍼', '솔리드', -14),
    ('orange', '석양 노을', 14, 76, '소프트', '라인', 20),
    ('orange', '파파야', 24, 80, '리치', '유리', -18),
    ('orange', '구리', 18, 56, '미스트', '소프트', 14),
    # --- 레드·로즈 ---
    ('red', '체리', 352, 74, '소프트', '유리', 16),
    ('red', '루비', 348, 78, '미스트', '솔리드', -12),
    ('red', '와인', 342, 56, '페이퍼', '라인', 14),
    ('red', '크림슨', 356, 72, '소프트', '소프트', -14),
    ('red', '로즈우드', 350, 44, '리치', '솔리드', 12),
    ('red', '딸기', 354, 78, '미스트', '유리', 18),
    ('red', '석류', 346, 70, '페이퍼', '솔리드', -16),
    ('red', '벽돌', 6, 58, '소프트', '라인', 14),
    ('red', '홍시', 4, 78, '리치', '유리', -12),
    ('red', '버건디', 340, 54, '미스트', '소프트', 16),
    # --- 핑크·마젠타 ---
    ('pink', '벚꽃', 336, 60, '소프트', '유리', 16),
    ('pink', '피오니', 328, 66, '미스트', '솔리드', -14),
    ('pink', '로즈 쿼츠', 340, 42, '페이퍼', '소프트', 12),
    ('pink', '마젠타', 318, 68, '소프트', '라인', -16),
    ('pink', '캔디', 332, 72, '리치', '유리', 18),
    ('pink', '플라밍고', 344, 70, '미스트', '솔리드', -14),
    ('pink', '라즈베리', 326, 70, '페이퍼', '라인', 16),
    ('pink', '오키드', 314, 52, '소프트', '소프트', -12),
    ('pink', '핑크 샴페인', 338, 38, '미스트', '유리', 14),
    ('pink', '베리', 322, 64, '리치', '솔리드', -18),
    # --- 퍼플·라벤더 ---
    ('purple', '라벤더', 262, 52, '소프트', '유리', 18),
    ('purple', '아이리스', 254, 62, '미스트', '솔리드', -14),
    ('purple', '바이올렛', 272, 64, '페이퍼', '라인', 16),
    ('purple', '자수정', 280, 56, '소프트', '소프트', -12),
    ('purple', '라일락', 268, 44, '리치', '솔리드', 14),
    ('purple', '인디고', 244, 62, '미스트', '유리', 18),
    ('purple', '포도', 290, 54, '페이퍼', '솔리드', -16),
    ('purple', '안개 보라', 258, 28, '소프트', '라인', 12),
    ('purple', '퍼플 드림', 276, 70, '리치', '유리', -18),
    ('purple', '플럼', 300, 48, '미스트', '소프트', 14),
    # --- 어스·브라운 ---
    ('earth', '모카', 28, 36, '소프트', '유리', 12),
    ('earth', '카라멜', 32, 52, '미스트', '솔리드', -10),
    ('earth', '코코아', 22, 34, '페이퍼', '라인', 14),
    ('earth', '샌드', 38, 34, '소프트', '소프트', -12),
    ('earth', '도토리', 30, 44, '리치', '솔리드', 10),
    ('earth', '밀크티', 34, 28, '미스트', '유리', 12),
    ('earth', '타프', 24, 22, '페이퍼', '솔리드', -10),
    ('earth', '헤이즐넛', 36, 46, '소프트', '라인', 14),
    ('earth', '흙길', 26, 40, '리치', '유리', -12),
    ('earth', '아몬드', 40, 30, '미스트', '소프트', 10),
    # --- 뉴트럴·슬레이트 ---
    ('neutral', '슬레이트', 215, 22, '소프트', '유리', 10),
    ('neutral', '그래파이트', 220, 14, '미스트', '솔리드', -10),
    ('neutral', '실버', 210, 10, '페이퍼', '라인', 8),
    ('neutral', '스틸', 205, 20, '소프트', '소프트', -10),
    ('neutral', '미스트 아이', 200, 14, '리치', '솔리드', 8),
    ('neutral', '페블', 30, 8, '미스트', '유리', 6),
    ('neutral', '클라우드', 220, 12, '페이퍼', '솔리드', -8),
    ('neutral', '콘크리트', 195, 10, '소프트', '라인', 8),
    ('neutral', '오피스 블루그레이', 212, 28, '리치', '유리', -10),
    ('neutral', '모노톤', 220, 6, '미스트', '소프트', 6),
]

WHITE = (255, 255, 255)

# 포인트 색(흰 글자 버튼)과 본문 글자가 지켜야 할 최소 대비
MIN_PRIMARY_ON_WHITE = 5.0
MIN_TEXT_ON_SURFACE = 4.6
MIN_DARK_TEXT = 12.0


def hsl_rgb(hue: float, sat: float, light: float) -> tuple[int, int, int]:
    r, g, b = colorsys.hls_to_rgb((hue % 360) / 360.0, light / 100.0, sat / 100.0)
    return round(r * 255), round(g * 255), round(b * 255)


def to_hex(rgb: tuple[int, int, int]) -> str:
    return '#{:02x}{:02x}{:02x}'.format(*rgb)


def luminance(rgb: tuple[int, int, int]) -> float:
    def channel(value: int) -> float:
        v = value / 255.0
        return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4

    r, g, b = (channel(c) for c in rgb)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast(a: tuple[int, int, int], b: tuple[int, int, int]) -> float:
    la, lb = luminance(a), luminance(b)
    hi, lo = max(la, lb), min(la, lb)
    return (hi + 0.05) / (lo + 0.05)


def blend(fg: tuple[int, int, int], alpha: float, bg: tuple[int, int, int]) -> tuple[int, int, int]:
    return tuple(round(f * alpha + b * (1 - alpha)) for f, b in zip(fg, bg))  # type: ignore[return-value]


def darkest(colors: list[tuple[int, int, int]]) -> tuple[int, int, int]:
    return min(colors, key=luminance)


def build_theme(number: int, row: tuple) -> dict:
    group, label, hue, primary_sat, tone, surface, shift = row
    bg_sat, (l1, l2, l3) = TONES[tone]

    # 배경: 같은 계열의 세 색을 대각선으로 이어 부드럽게 보이게 한다.
    stops = [
        hsl_rgb(hue - shift * 0.6, bg_sat, l1),
        hsl_rgb(hue, bg_sat + 4, l2),
        hsl_rgb(hue + shift, bg_sat, l3),
    ]
    body_bg = 'linear-gradient(135deg, {0} 0%, {1} 52%, {2} 100%)'.format(*(to_hex(c) for c in stops))
    mid = stops[1]
    worst_bg = darkest(stops)

    # 카드·위젯·입력칸 (유리만 반투명, 나머지는 불투명)
    if surface == '유리':
        card_alpha, widget_alpha = 0.74, 0.64
        card_rgb = blend(WHITE, card_alpha, worst_bg)
        widget_rgb = blend(WHITE, widget_alpha, worst_bg)
        card_bg = 'rgba(255, 255, 255, 0.74)'
        widget_bg = 'rgba(255, 255, 255, 0.64)'
        widget_hover = 'rgba(255, 255, 255, 0.92)'
        hover_rgb = blend(WHITE, 0.92, worst_bg)
        nav_bg = 'rgba(255, 255, 255, 0.82)'
        backdrop = 'blur(18px) saturate(1.1)'
        card_border = to_hex(hsl_rgb(hue, 34, 80))
        widget_border = to_hex(hsl_rgb(hue, 32, 82))
        shadow = '0 12px 32px {}'.format(_hsla(hue, 45, 28, 0.10))
    elif surface == '솔리드':
        card_rgb = WHITE
        widget_rgb = hsl_rgb(hue, 40, 97)
        hover_rgb = hsl_rgb(hue, 45, 93)
        card_bg, widget_bg, widget_hover = '#ffffff', to_hex(widget_rgb), to_hex(hover_rgb)
        nav_bg = '#ffffff'
        backdrop = 'none'
        card_border = to_hex(hsl_rgb(hue, 30, 86))
        widget_border = to_hex(hsl_rgb(hue, 30, 88))
        shadow = '0 10px 28px {}'.format(_hsla(hue, 40, 25, 0.08))
    elif surface == '소프트':
        card_rgb = hsl_rgb(hue, 45, 98)
        widget_rgb = hsl_rgb(hue, 42, 95)
        hover_rgb = hsl_rgb(hue, 48, 91)
        card_bg, widget_bg, widget_hover = to_hex(card_rgb), to_hex(widget_rgb), to_hex(hover_rgb)
        nav_bg = to_hex(card_rgb)
        backdrop = 'none'
        card_border = to_hex(hsl_rgb(hue, 30, 84))
        widget_border = to_hex(hsl_rgb(hue, 30, 86))
        shadow = '0 6px 18px {}'.format(_hsla(hue, 40, 28, 0.08))
    else:  # 라인
        card_rgb = WHITE
        widget_rgb = hsl_rgb(hue, 36, 98)
        hover_rgb = hsl_rgb(hue, 44, 94)
        card_bg, widget_bg, widget_hover = '#ffffff', to_hex(widget_rgb), to_hex(hover_rgb)
        nav_bg = '#ffffff'
        backdrop = 'none'
        card_border = to_hex(hsl_rgb(hue, 42, 70))
        widget_border = to_hex(hsl_rgb(hue, 40, 76))
        shadow = '0 4px 14px {}'.format(_hsla(hue, 40, 28, 0.06))

    input_rgb = hsl_rgb(hue, 40, 98)
    primary_light_rgb = hsl_rgb(hue, min(80, primary_sat + 10), 94)

    # 포인트 색: 흰 글자 버튼, 연한 포인트 배경 위 글자 모두 읽히도록 어둡게 맞춘다.
    lightness = 47
    while lightness > 12:
        primary_rgb = hsl_rgb(hue, primary_sat, lightness)
        if (
            contrast(primary_rgb, WHITE) >= MIN_PRIMARY_ON_WHITE
            and contrast(primary_rgb, primary_light_rgb) >= MIN_TEXT_ON_SURFACE
            and contrast(primary_rgb, card_rgb) >= MIN_TEXT_ON_SURFACE
            and contrast(primary_rgb, hover_rgb) >= MIN_TEXT_ON_SURFACE
            and contrast(primary_rgb, worst_bg) >= MIN_TEXT_ON_SURFACE
        ):
            break
        lightness -= 1
    primary_dark_rgb = hsl_rgb(hue, primary_sat, max(10, lightness - 9))

    text_dark_rgb = hsl_rgb(hue, 38, 10)
    surfaces = [worst_bg, card_rgb, widget_rgb, hover_rgb, input_rgb, primary_light_rgb]
    gray_light = 42
    while gray_light > 8:
        gray_rgb = hsl_rgb(hue, 16, gray_light)
        if all(contrast(gray_rgb, s) >= MIN_TEXT_ON_SURFACE for s in surfaces):
            break
        gray_light -= 1

    accent_a = hsl_rgb(hue + shift * 1.6, 62, 46)
    accent_b = hsl_rgb(hue - shift * 1.2, 58, 54)
    vars_map = {
        '--body-bg': body_bg,
        '--app-bg': to_hex(mid),
        '--main-bg': to_hex(mid),
        '--nav-bg': nav_bg,
        '--nav-shadow': '0 1px 0 {}, 0 8px 24px {}'.format(card_border, _hsla(hue, 40, 25, 0.07)),
        '--primary-color': to_hex(primary_rgb),
        '--primary-light': to_hex(primary_light_rgb),
        '--primary-dark': to_hex(primary_dark_rgb),
        '--text-dark': to_hex(text_dark_rgb),
        '--text-gray': to_hex(gray_rgb),
        '--border-color': to_hex(hsl_rgb(hue, 32, 84)),
        '--border-light': to_hex(hsl_rgb(hue, 30, 92)),
        '--theme-line-color': card_border,
        '--dashboard-top-line': 'linear-gradient(90deg, {0} 0%, {1} 55%, {2} 100%)'.format(
            to_hex(primary_rgb), to_hex(accent_a), to_hex(accent_b)
        ),
        '--card-bg': card_bg,
        '--card-border': card_border,
        '--card-backdrop': backdrop,
        '--card-shadow': shadow,
        '--input-bg': to_hex(input_rgb),
        '--input-text': to_hex(text_dark_rgb),
        '--widget-bg': widget_bg,
        '--widget-hover': widget_hover,
        '--widget-border': widget_border,
        '--tooltip-bg': to_hex(hsl_rgb(hue, 35, 14)),
        '--tooltip-text': '#ffffff',
    }

    # 생성 직후 검증: 글자 대비가 모자라면 만들다 말고 알려 준다.
    assert contrast(text_dark_rgb, worst_bg) >= MIN_DARK_TEXT, (label, 'text-dark')
    assert contrast(gray_rgb, worst_bg) >= MIN_TEXT_ON_SURFACE, (label, 'text-gray')
    assert contrast(primary_rgb, WHITE) >= MIN_PRIMARY_ON_WHITE, (label, 'primary')

    group_name = dict(GROUPS)[group]
    return {
        'key': 'theme:{}'.format(number),
        'number': number,
        'name': '[{}] {}'.format(group_name, label),
        'label': label,
        'group': group,
        'style': surface,
        'tone': tone,
        'vars': vars_map,
    }


def _hsla(hue: float, sat: float, light: float, alpha: float) -> str:
    return 'hsla({}, {}%, {}%, {})'.format(round(hue % 360), round(sat), round(light), alpha)


def build_catalog() -> list[dict]:
    if len(THEME_ROWS) != MAX_THEMES:
        raise SystemExit('테마는 정확히 {}개여야 합니다(현재 {}개).'.format(MAX_THEMES, len(THEME_ROWS)))
    themes = [build_theme(index + 1, row) for index, row in enumerate(THEME_ROWS)]
    names = [t['name'] for t in themes]
    if len(set(names)) != len(names):
        raise SystemExit('테마 이름이 겹칩니다.')
    return themes


JS_TEMPLATE = """/*
 * 새담 인트라넷 테마 카탈로그 (자동 생성 파일 — 직접 고치지 마세요)
 * 만드는 곳: scripts/generate_theme_catalog.py
 *
 * - 테마는 정확히 100개입니다. 모두 밝은 바탕 + 어두운 글자이며 글자 대비를 맞췄습니다.
 * - 배경 움직임(액션) 효과는 없습니다.
 * - 0번 '테마없음'은 테마를 쓰지 않는 기본 화면이라 100개에 포함하지 않습니다.
 */
(function (global) {
    'use strict';

    const CATALOG_VERSION = __VERSION__;
    const MAX_THEMES = __MAX__;
    const groups = Object.freeze(__GROUPS__);

    /*THEMES_JSON_START*/
    const themeData = __THEMES__;
    /*THEMES_JSON_END*/

    const defaultTheme = Object.freeze({
        key: 'default:0',
        number: 0,
        name: '[기본] 테마없음',
        label: '테마없음',
        group: 'default',
        style: '기본',
        isDefault: true,
        vars: Object.freeze({
            '--body-bg': '#f5f6f8',
            '--app-bg': '#f5f6f8',
            '--main-bg': '#f5f6f8',
            '--primary-color': '#2563eb',
            '--primary-light': '#eff6ff',
            '--primary-dark': '#1d4ed8',
            '--text-dark': '#0f172a',
            '--text-gray': '#64748b',
            '--border-color': '#e2e8f0',
            '--border-light': '#f1f5f9',
            '--widget-hover': '#f8fafc',
            '--card-bg': '#ffffff',
            '--card-border': '#e2e8f0',
            '--card-shadow': '0 0 0 rgba(0, 0, 0, 0)',
            '--card-backdrop': 'none',
            '--input-bg': '#f8fafc',
            '--input-text': '#1e293b',
            '--widget-bg': '#ffffff',
            '--widget-border': '#e2e8f0'
        })
    });

    function cloneTheme(theme) {
        return Object.assign({}, theme, { vars: Object.assign({}, theme.vars) });
    }

    // 화면에서 값을 바꿔 써도 원본이 망가지지 않도록 복사본을 돌려준다.
    function createThemeCatalog() {
        return themeData.map(cloneTheme);
    }

    function findThemeByKey(key) {
        if (key === defaultTheme.key) return cloneTheme(defaultTheme);
        const found = themeData.find(theme => theme.key === key);
        return found ? cloneTheme(found) : null;
    }

    function getThemeDisplayNumber(theme) {
        if (!theme) return 0;
        if (theme.isDefault || theme.key === defaultTheme.key) return 0;
        return Number(theme.number) || 0;
    }

    global.SaedamThemeCatalog = {
        version: CATALOG_VERSION,
        maxThemes: MAX_THEMES,
        groups,
        defaultTheme,
        createThemeCatalog,
        findThemeByKey,
        getThemeDisplayNumber
    };
})(window);
"""


def render_js(themes: list[dict]) -> str:
    groups_json = json.dumps([{'key': k, 'name': n} for k, n in GROUPS], ensure_ascii=False)
    themes_json = '[\n' + ',\n'.join(json.dumps(t, ensure_ascii=False) for t in themes) + '\n]'
    return (
        JS_TEMPLATE
        .replace('__VERSION__', str(CATALOG_VERSION))
        .replace('__MAX__', str(MAX_THEMES))
        .replace('__GROUPS__', groups_json)
        .replace('__THEMES__', themes_json)
    )


def main() -> None:
    themes = build_catalog()
    OUTPUT_PATH.write_text(render_js(themes), encoding='utf-8')
    print('테마 {}개를 {} 에 저장했습니다.'.format(len(themes), OUTPUT_PATH))


if __name__ == '__main__':
    main()
