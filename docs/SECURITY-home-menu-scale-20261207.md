# 보안·라이선스 점검 — 카메라 홈 메뉴 크기 (2026-12-07)

## 변경 요약
카메라 홈 옆 메뉴의 아이콘·글자 크기와 위쪽 그림 여백만 바꾼다. 네트워크, 저장, 권한, 서명 경로는 바꾸지 않는다.

## 취약점·보안
| 항목 | 결과 |
|------|------|
| 입력 | 크기는 창 높이로만 계산. 사용자 글을 넣지 않음 |
| XSS | 도움말은 기존 정적 HTML. 스크립트·외부 주소 추가 없음 |
| 권한 | 변경 없음 |
| 개인정보 | 창 높이는 기기 안에만 사용. 전송하지 않음 |
| 비밀값 | 없음 |

## 라이선스·GPL
- 신규 npm·네이티브 라이브러리 없음
- GPL을 새로 가져오지 않음
- `jszip@3.10.1`은 MIT OR GPL-3.0-or-later이며 앱은 MIT만 사용한다. 이번 변경은 호출하지 않음
- `node-forge`는 BSD-3-Clause OR GPL-2.0이며 앱은 BSD-3-Clause만 사용한다. 이번 변경은 호출하지 않음

## 글꼴
- 저장소에 ttf·otf·woff 없음. OFL 글꼴 파일을 넣지 않음
- 메뉴 글자는 `fontFamily`를 지정하지 않아 기기 시스템 글꼴을 사용한다
- 헬스체크는 시스템 글꼴 또는 상용 허용 OFL만 허용하고, 글꼴 파일 추가는 하지 않는다

## 파일 구분
### 새로 작성
- `restore-home-menu-scale.bat`
- `src.pre-home-menu-scale/`
- `public.pre-home-menu-scale/`
- `docs/DESIGN-home-menu-scale-20261207.md`
- `docs/SECURITY-home-menu-scale-20261207.md`

### 변경(기존 파일)
- `src/components/CameraScreen.tsx`
- `public/help.html`
- `RESTORE.md`
- `수정기록.txt`
- `docs/CHANGELOG.md`
- `docs/README.md`

설정 앱 정보의 APK 파일명 줄은 기존 `apkBuildLabel`을 빌드 스크립트가 덮어쓴다.

## 검증
| 항목 | 결과 |
|------|------|
| GitHub 코드 검색 | `cameraHomeMenuFit` 검색 결과 없음 |
| 특허 | 창 높이에 맞춰 기존 버튼 크기를 줄이는 구성. 청구항과 대조할 신규 기술 구성은 없다. 비침해는 보장하지 않음 |

## Play 스토어
- 권한·패키지·데이터 안전·버전명 `1.0.0` 변경 없음
- 이번 파일은 테스터 APK다. 스토어 AAB는 다음 스토어 빌드에 이 소스가 포함된다
