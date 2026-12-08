# 보안·라이선스·특허 메모 — 저장 없이 나가기 확인 (2026-12-08)

특허 비침해를 보장하지 않는다. 아래는 이번 변경이 어떤 구성인지 적는 메모다.

## 변경 요약
저장·수정 시트를 저장 없이 닫기 전에 기존 확인 창으로 한 번 묻는다. 네트워크, 저장 형식, 권한은 바꾸지 않는다.

## 파일 구분
| 구분 | 경로 |
|------|------|
| **신규** | `src/services/saveSheetLeaveGate.ts` |
| **신규** | `restore-save-sheet-leave.bat` |
| **신규** | 본 문서, `docs/DESIGN-save-sheet-leave-20261208.md` |
| **재사용·수정** | `src/components/StampSaveModal.tsx`, `src/screens/MainScreen.tsx`, `src/utils/confirmAlert.ts` |
| **재사용·수정** | `public/help.html`, `public/landing.html`, `public/info.html` |
| **재사용·수정** | `src/constants/apkBuildLabel.ts` (빌드 스크립트가 파일명을 기록) |
| **재사용·수정** | `RESTORE.md`, `docs/CHANGELOG.md`, `docs/README.md`, `수정기록.txt` |
| **스냅샷** | `src.pre-save-sheet-leave/`, `public.pre-save-sheet-leave/` |

## 글꼴
- 글꼴 파일을 추가하지 않았다. 저장소에 `.ttf` `.otf` `.woff` 파일이 없다.
- 앱 글자와 도움말·안내 페이지는 `system-ui`와 `sans-serif`만 쓴다. 기기 시스템 글꼴이다.
- OFL 글꼴 파일을 넣지 않았으므로, 이번 변경에서 OFL 고지 대상 글꼴은 없다. 상용 전용으로 묶은 글꼴도 없다.

## 의존성·GPL
- npm 패키지를 추가하지 않았다.
- 직접 의존성의 라이선스는 작업 후 `node_modules`의 `package.json` `license` 필드로 확인한다. 결과는 `수정기록.txt`에 적는다.
- GPL·AGPL 패키지를 이번에 넣지 않는다.

## 취약점·보안
| 항목 | 결과 |
|------|------|
| 네트워크 | 없음. 확인 문구는 기기 안에서만 보여 준다. |
| 파일 삭제 | 새 사진의 임시 파일은 사용자가 나가기를 누른 뒤 기존 닫기 처리에서만 지운다. 취소하면 지우지 않는다. |
| 저장 중 | 저장이 진행 중이면 시트도 참여 화면도 바꾸지 않는다. |
| 참여 링크 | 취소를 누르면 그 링크를 열어 두지 않고, 다음에 앱이 켜질 때 다시 열리지 않게 대기 값을 비운다. |
| 확인 창 | 버튼 없이 닫히면 취소로 끝난다. 같은 확인이 두 번 겹치지 않는다. |
| 권한·로그·비밀값 | 새 권한, 새 로그, 비밀값 없음. |

## Play 스토어
- 새 권한·새 데이터 수집 없음. Data safety 항목을 바꾸지 않는다.
- 버전명은 `1.0.0` 유지. 구분자는 APK 파일명이다.
- 이 파일은 테스터용 로컬 APK다. Play 서명 AAB와 서명이 다르다.

## 저작권
- 식별자 `saveSheetLeaveGate`, `confirmStampSheetLeave`, `bindSaveSheetLeaveAsk`, `askSaveSheetLeave`는 이 저장소용으로 새로 지었다.
- 공개 저장소의 구현을 복사·번역하지 않았다. 확인 창은 프로젝트에 있던 `confirmAlert`를 그대로 호출한다.
- 문구 「저장하지 않고 나가시겠습니까?」는 요청된 문장이다.

## 특허 검토 메모 (보장 아님)
- 구성: 저장 시트가 열려 있으면 예/아니오로 물은 뒤에만 시트를 닫거나 참여 화면으로 옮긴다.
- 촬영, 워터마크, 압축, 음성, 위치 계산은 이번 변경에 없다.
- 폼을 닫기 전에 확인 창을 띄우는 일은 일반 화면 동작에 가깝다. 특정 청구항과 같은 절차·매개변수는 넣지 않았다.
- **특허 비침해를 보장하지 않는다.**

## 라이선스 검사 (직접 의존성, 이번 추가 없음)
- 직접 의존성은 MIT 또는 Apache-2.0이다.
- `jszip@3.10.1`만 `(MIT OR GPL-3.0-or-later)`이다. 이 프로젝트는 기존과 같이 MIT 쪽을 쓴다. 이번에 넣지 않았고, GPL 단독 조건으로 배포하지 않는다.

## 식별자 검색
- `gh search code`와 웹 검색에서 `confirmStampSheetLeave`, `saveSheetLeaveGate`, `bindSaveSheetLeaveAsk`와 같은 공개 구현은 찾지 못했다. 검색어가 「leave」「gate」로 풀리면 출결·출입 관리 코드가 보이지만, 그 이름·절차·문구를 쓰지 않았다.

## 배포
- APK: `VoiceStamp_20261208_165033.apk`
- 다운로드: https://raw.githubusercontent.com/golee75git/VoiceStamp/main/releases/VoiceStamp_20261208_165033.apk

## 롤백
`restore-save-sheet-leave.bat`
