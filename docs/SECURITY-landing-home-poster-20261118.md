# 보안·라이선스 점검 — 랜딩 본문 안내 그림 (2026-11-18)

## 변경 요약
홈 본문의 두 글 섹션을 같은 출처의 `home.png`로 바꿨습니다. QR·공유·방문 수 스크립트와 APK 주소는 그대로입니다.

## 취약점·보안
| 항목 | 결과 |
|------|------|
| XSS | 새 스크립트 없음. 그림 주소는 고정 경로 `/home.png` |
| 외부 리소스 | 원격 그림·원격 글꼴·CDN 추가 없음. CSP `img-src 'self'`와 맞음 |
| 클릭재킹 | 기존 `X-Frame-Options: DENY` 유지 |
| 개인정보 | 새 수집 항목 없음. 사진·위치는 기기에만 둔다는 안내 유지 |
| 파일 | PNG만 제공. HTML로 해석되지 않음 |

## 라이선스·GPL
- 신규 npm 패키지 없음
- GPL을 새로 가져오지 않음. 기존 `jszip`의 MIT OR GPL-3.0-or-later는 이번 변경과 무관하며 MIT로만 사용
- 그림은 저장소에 있던 `home.png`를 `public/`으로 복사. 외부 제품 화면을 코드로 재구현하지 않음

## 글꼴
- 페이지 글꼴은 OS `system-ui` 계열
- 프로젝트에 번들된 글꼴 파일은 없고, 이번에도 OFL 글꼴 파일을 넣지 않음
- 그림 안의 글자는 픽셀입니다. 어떤 글꼴 파일로 그렸는지는 이 그림 파일만으로 확인하지 않습니다

## 파일 구분
### 새로 작성
- `public/home.png` (루트 `home.png` 복사)
- `restore-landing-home-poster.bat`
- `public.pre-landing-home-poster/`
- `docs/DESIGN-landing-home-poster-20261118.md`
- `docs/SECURITY-landing-home-poster-20261118.md`

### 변경(기존 파일)
- `public/landing.html`
- `public/help.html`
- `RESTORE.md`
- `수정기록.txt`
- `docs/CHANGELOG.md`
- `docs/LICENSE-NOTICE.md`
- `docs/README.md`

## 검증
| 항목 | 결과 |
|------|------|
| Git diff | `landing.html`에서 본문 두 섹션만 그림으로 교체. `help.html`은 웹 진입 문장 한 줄. 패키지 파일은 이번 커밋에 넣지 않음 |
| GitHub 코드 검색 | `home.png alt VoiceStamp` 검색 결과 없음 |
| 라이선스 | `package.json` 의존성 27개 유지. `jszip` 3.10.1은 MIT OR GPL-3.0-or-later이며 MIT로만 사용. 신규 GPL 없음 |
| 글꼴 파일 | 저장소에 ttf·otf·woff 없음 |
| 화면 | 로컬 `landing.html`에서 기존 두 제목이 없고 `/home.png`가 보임. 다음 절은 개인정보 안내 |
| 특허 대비 | 정적 그림만. 신규 기술 구성 없음. 비침해는 보장하지 않음 |

## Play 스토어
- 권한·패키지·서명·수집 데이터 변경 없음
- 스토어 목록 이미지는 이번 범위 밖. 랜딩의 APK 직접 설치 안내는 유지
