# 보안·라이선스 점검 — 카메라 홈 메뉴 글자 (2026-12-07)

## 변경 요약
카메라 홈 옆 아이콘 아래에 모으기·템플릿·목록·설정을 표시한다. 네트워크, 저장, 권한, 서명 경로는 바꾸지 않는다.

## 취약점·보안
| 항목 | 결과 |
|------|------|
| 입력 | 글자는 소스에 고정. 사용자 입력을 화면에 넣지 않음 |
| XSS·인젝션 | 웹 도움말은 기존 정적 HTML. 스크립트·외부 URL 추가 없음 |
| 권한 | 카메라·마이크·위치·저장소 권한 변경 없음 |
| 개인정보 | 새 수집·전송 없음. 글자는 기기 안에서만 그려짐 |
| 비밀값 | 키·토큰·로그 추가 없음 |
| 클릭재킹 | 웹 보안 헤더 변경 없음 |

## 라이선스·GPL
- 신규 npm·네이티브 라이브러리 없음
- GPL을 새로 가져오지 않음
- 기존 `jszip@3.10.1`은 MIT OR GPL-3.0-or-later이며, 앱은 MIT 조건만 사용한다
- 기존 `node-forge`는 BSD-3-Clause OR GPL-2.0이며, 앱은 BSD-3-Clause만 사용한다
- 이번 변경은 두 패키지를 호출하지 않는다

## 글꼴
- `src`에서 `fontFamily`는 코드 표시용 `monospace`만 있다
- 저장소에 ttf·otf·woff 파일이 없다. 이번에도 글꼴 파일을 넣지 않는다
- 메뉴 글자는 기기 시스템 글꼴이다. 헬스체크 기준은 시스템 글꼴 또는 상용 허용 OFL이며, 글꼴 파일 추가는 하지 않는다
- 프로젝트에 번들된 OFL 글꼴은 없다

## 파일 구분
### 새로 작성
- `restore-home-nav-captions.bat`
- `src.pre-home-nav-captions/` (되돌리기용 복사)
- `public.pre-home-nav-captions/`
- `docs/DESIGN-home-nav-captions-20261207.md`
- `docs/SECURITY-home-nav-captions-20261207.md`

### 변경(기존 파일)
- `src/components/CameraScreen.tsx`
- `public/help.html`
- `RESTORE.md`
- `수정기록.txt`
- `docs/CHANGELOG.md`
- `docs/README.md`

설정 화면의 앱 정보 줄은 이미 `VoiceStamp {버전} · {APK 파일명}`이다. `build-apk.bat`가 빌드 시각 파일명을 `src/constants/apkBuildLabel.ts`에 쓴 뒤 APK에 들어간다. 이번 기능 수정으로 그 줄을 다시 짜지 않는다.

## 검증
| 항목 | 결과 |
|------|------|
| Git diff | `CameraScreen.tsx`는 기존 버튼 안에 글자와 스타일만 추가. `help.html`은 홈 메뉴 문장 3곳 |
| GitHub 코드 검색 | `navCaptionOnLight`는 Unity 테마 색 이름 `NavCaptionOnLightFill`과 겹쳐 스타일 이름을 `cameraHomeMenuLabel`로 바꿈. 그 이름과 `homeMenuWordOnLight` 검색 결과는 없음 |
| 라이선스 | 직접 의존성 31개. GPL 단독 패키지 없음. `jszip`만 MIT OR GPL-3.0-or-later이며 MIT로 사용. 신규 패키지 없음 |
| 글꼴 파일 | ttf·otf·woff 없음 |

## 특허
보이는 이름만 더한 구성이다. 청구항과 대조할 신규 기술 구성은 없다. 특허 비침해를 보장하지 않는다.

## Play 스토어
- 권한·패키지·데이터 안전 항목·버전명 `1.0.0` 변경 없음
- 이번 산출물은 테스터 채널 APK다. Play App Signing용 AAB는 별도이며, 이 글자는 다음 스토어 빌드에 소스 그대로 포함된다
- 스토어 목록 문구·스크린샷은 이번 범위에서 바꾸지 않는다
