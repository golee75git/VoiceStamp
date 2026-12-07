# 보안·라이선스 점검 — Android 기기 카메라 앱 촬영 (2026-12-07)

## 변경 요약
Android 시스템 촬영만 앱 액티비티가 기기 카메라 앱을 열도록 바꿨다. 사진은 앱 캐시에 잠시 두고, 기존 저장이 복사한다. 네트워크 전송은 없다.

## 취약점·보안
| 항목 | 결과 |
|------|------|
| 권한 | `CAMERA`는 기존과 같다. 새 권한 없음 |
| 파일 공유 | FileProvider는 `exported=false`. 공개 경로는 캐시 `device-shots/` 뿐. 다른 앱 저장소·스탬프 폴더는 열지 않음 |
| 주소 권한 | 카메라 앱에는 그 촬영 파일 주소만 잠깐 넘긴다 |
| 입력 | 파일 이름은 임의 식별자다. 사용자가 넣은 글자를 경로에 넣지 않음 |
| 취소·실패 | 사진이 없으면 임시 파일을 지운다. 캐시가 12개를 넘으면 오래된 임시 파일부터 지운다 |
| 개인정보 | 사진과 EXIF는 기기 안에 남는다. 이번 경로에서 서버로 보내지 않음 |
| 로그 | 사진 주소·파일 내용을 로그로 남기지 않음 |
| XSS | 도움말은 정적 HTML. 스크립트·외부 주소를 추가하지 않음 |
| 비밀값 | 없음 |

## 라이선스·GPL
- 신규 npm·네이티브 라이브러리 없음
- 촬영 계약과 FileProvider는 이미 들어 있는 AndroidX(Apache-2.0)다
- GPL을 새로 가져오지 않음
- `jszip@3.10.1`은 MIT OR GPL-3.0-or-later이며 앱은 MIT만 사용한다. 이번 변경은 호출하지 않음
- `node-forge`는 BSD-3-Clause OR GPL-2.0이며 앱은 BSD-3-Clause만 사용한다. 이번 변경은 호출하지 않음

## 글꼴
- 저장소에 ttf·otf·woff 없음. OFL 글꼴 파일을 넣지 않음
- 프로젝트에 번들된 OFL 글꼴은 없다
- 도움말·앱 글자는 `system-ui`와 글꼴 미지정으로 기기 시스템 글꼴만 쓴다

## 파일 구분
### 새로 작성
- `android/app/src/main/java/com/voicestamp/app/DeviceShotBridge.kt`
- `android/app/src/main/res/xml/device_shot_paths.xml`
- `restore-device-shot.bat`
- `android.pre-device-shot/`
- `src.pre-device-shot/`
- `public.pre-device-shot/`
- `docs/DESIGN-device-shot-20261207.md`
- `docs/SECURITY-device-shot-20261207.md`

### 변경(기존 파일)
- `android/app/src/main/java/com/voicestamp/app/MainActivity.kt`
- `android/app/src/main/java/com/voicestamp/app/MainApplication.kt`
- `android/app/src/main/AndroidManifest.xml`
- `src/services/pickStampImage.ts`
- `public/help.html`
- `RESTORE.md`
- `수정기록.txt`
- `docs/CHANGELOG.md`
- `docs/README.md`

설정 앱 정보의 APK 파일명 줄은 기존 `apkBuildLabel`을 빌드 스크립트가 덮어쓴다.

## 검증
| 항목 | 결과 |
|------|------|
| 네이티브 컴파일 | `compileReleaseKotlin` 성공 |
| 릴리스 APK | `assembleRelease` 성공. 묶인 스크립트에 `VoiceStamp_20261207_183312.apk`가 있음 |
| 실기기 촬영 | 기기에서 셔터를 누르는 확인은 하지 않음 |
| GitHub 코드 검색 | `VoiceStampDeviceShot`, `beginDeviceShot`, `DeviceShotFiles` 공개 코드 일치 없음 |
| 특허 | 아래 비교. 비침해를 보장하지 않음 |

## 특허로 볼 구성
이번 변경은 기기의 카메라 앱을 열어 JPEG 파일 하나를 앱 캐시에 받는 것이다. 영상 인식, 워터마크, 합성, 압축 방식을 새로 만들지 않는다.

| 우리 구성 | 청구항과 겹치는지 |
|-----------|-------------------|
| 화면 시작 전에 플랫폼 촬영 계약을 등록하고, 캐시 파일 주소를 카메라 앱에 넘긴다 | 운영체제 기본 촬영 호출. 별도 영상 처리 청구항과 대응할 신규 단계가 없다 |
| 파일 EXIF에서 촬영 시각 문자열을 읽는다 | 기존 `readShotDateTimeFromFile` 재사용. 새 시각 추정 알고리즘 없음 |
| 글자 크기 등 구성 변경 때 화면을 유지한다 | 매니페스트 플래그. 렌더링 특허와 무관한 수명 설정 |

검토가 더 필요한 신규 알고리즘은 없다. 특허 비침해는 보장하지 않는다.

## Play 스토어
- 권한·패키지 이름·데이터 수집 항목 변경 없음. 사진은 기기 안에 둔다
- 버전명 `1.0.0` 유지
- 이번 파일은 테스터 APK다. 스토어 AAB는 다음 스토어 빌드에 이 소스가 들어간다. 서명 키는 테스터 APK와 다르다
