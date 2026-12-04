# 전진우 포트폴리오

회계 × AI 자동화 포트폴리오 사이트입니다. 빌드 과정 없이 `index.html` 하나와 `assets/` 폴더로 동작합니다.

- `index.html` — 내용과 스타일
- `assets/site.js` — 계기판 위젯, 등장 애니메이션, 기록 분류·정렬
- `assets/fonts/` — Anybody, JetBrains Mono, Pretendard, Barlow Semi Condensed (모두 SIL Open Font License)

디자인은 ROLLIN 앱의 규칙(그래파이트 바탕, 블루 액션, 30° 사선)을 따릅니다.

## 앱에서 옮겨 온 계기판 위젯

ROLLIN 앱(Flutter)의 계기판 위젯을 같은 그리기 규칙과 색, 임계값으로 웹에 옮겨 섹션마다 배치했습니다.

| 위젯 | 원본 | 쓰인 곳 |
| --- | --- | --- |
| RPM LED 바 | `rpm_led_bar.dart` | 히어로의 레드존 애니메이션 |
| RPM 눈금 | `rpm_scale_widget.dart` | 히어로의 레드존 애니메이션 |
| 수치 카드 | `metric_widgets.dart` | 히어로 수치, Work의 프로젝트 수치 |
| 기어 | `metric_widgets.dart` | 부품표 깊이(7단계), ROLLIN 프리셋 수(8개) |
| 원형 다이얼 | `arc_gauge_widget.dart` | ROLLIN 자동 테스트 통과 비율 |
| 막대 게이지 | `bar_gauge_widget.dart` | Skills의 도구 수, Record의 표시 건수 |
| 세로 게이지 | `metric_widgets.dart` | Record의 월별 기록 수 |

## 내용 고치기

글은 `index.html`에서 바로 고치면 됩니다. 기록을 추가할 때는 `<ol class="rec">` 안의 `<li>` 한 줄을 복사해 `data-cat`(분류)과 `data-date`(정렬 기준 날짜)를 바꿉니다.
