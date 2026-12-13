# VoiceStamp 배포 채널 · 서명 · 버전 정책

| 항목 | 내용 |
|------|------|
| 문서 작성 | 2026-08-08 (갱신 2026-08-11 — Play production AAB·QA 문서) |
| 배포 단계 | **베타·내부 테스트** (Play Internal 준비) — [LICENSE-NOTICE.md](./LICENSE-NOTICE.md) |
| QA 런북 | [PLAY-STORE-QA.md](./PLAY-STORE-QA.md) |
| 관련 | [BUILD-APK.md](../BUILD-APK.md) · [PLAN.md](./PLAN.md) LEG-05 · [LEG-05-STORE-LISTING.md](./LEG-05-STORE-LISTING.md) · `eas.json` |

`app.json` 앱 버전명(`versionName`)은 **1.0.0** 유지(스토어 표기 상승 시에만 변경). 테스터 빌드 구분은 **APK 파일명(빌드 시각)** 과 설정 화면 `apkBuildLabel.ts` 표시.

---

## 1. 채널 요약

| | **테스터 APK (현재 주 채널)** | **스토어 릴리스** |
|--|-------------------------------|-------------------|
| 빌드 | `build-apk.bat` → Release APK | EAS `production` → **AAB** |
| 배포 | GitHub `releases/` + 랜딩 다운로드 | Play Console (Internal → Closed → Production) |
| 서명 | 로컬 Gradle **debug keystore** | **Play App Signing** + 업로드 keystore |
| 버전 표기 | `VoiceStamp_YYYYMMDD_HHmmss.apk` | `versionName` + 단조 증가 `versionCode` (EAS remote) |
| `eas.json` | `preview` = internal APK | `production` = app-bundle + `autoIncrement` |

---

## 2. 테스터 채널 규칙 (유지)

1. 산출물은 dated APK만. 목적: 현장 파일럿·빠른 검증.
2. 설정 「앱 정보」의 APK 파일명 = **테스터 빌드 ID** (스토어 `versionName`과 혼동하지 않음).
3. 랜딩·`/info` 다운로드는 테스터 APK. 「베타」 성격 유지.
4. 서명 키가 바뀌면 기존 앱 삭제 후 재설치.
5. 정식 출시본으로 홍보하지 않음.
6. Play 업로드 키와 **다름** → 사이드로드 APK를 Play 빌드로 덮어설치 **불가**. Play 전환 시 삭제 후 재설치.

---

## 3. 스토어 채널 규칙

1. Play에는 **AAB만** 업로드. 사이드로드 APK는 테스터 채널로 분리.
2. 업로드 keystore는 Git에 넣지 않음. 생성: `scripts\create-upload-keystore.bat` → 기본 `C:\VoiceStamp-secrets\` · 금고 백업.
3. 패키지 ID는 **`com.voicestamp.app` 단일**. 테스터/스토어는 서명·배포처로만 구분 (`.beta` suffix 미사용).
4. 트랙: Internal testing → Closed → Production. Production 전 **LEG-05** 콘솔 반영 완료.
5. **versionCode 진실 원천:** EAS `cli.appVersionSource: "remote"` + `build.production.autoIncrement: true`. 로컬 `build-apk.bat`의 Gradle `versionCode`는 스토어와 무관(테스터 전용).

```bash
eas build --profile production --platform android
eas submit --profile production --platform android
```

`submit.production` 기본: track **`internal`**, releaseStatus **`draft`**.

---

## 4. 병행 운영

| 상황 | 규칙 |
|------|------|
| 같은 날 테스터 + Play | 기능 커밋/태그 동일, 산출물만 구분 |
| 핫픽스 | 테스터 APK 검증 → 같은 커밋으로 AAB |
| 사이트 | 출시 전·후 모두 dated APK는 베타 채널. Play 링크는 출시 후 별도 CTA |
| 진실 원천 | Play `versionCode` (스토어) / APK 파일명 (테스터) |

---

## 5. 전환 체크리스트 (LEG-05 연계)

상세 실행·스모크 표: [PLAY-STORE-QA.md](./PLAY-STORE-QA.md)

- [x] `eas.json`에 `production` AAB 프로필 + submit internal draft
- [x] versionCode = EAS remote + autoIncrement 문서화
- [x] 업로드 keystore 생성 스크립트·패키지/키 정책 문서화
- [x] Data safety 초안 · 스토어 문구·스크린샷 가이드 ([PLAY-DATA-SAFETY.md](./PLAY-DATA-SAFETY.md) · [LEG-05-STORE-LISTING.md](./LEG-05-STORE-LISTING.md))
- [ ] 업로드 keystore 실생성·금고 백업 (운영자)
- [ ] Play App Signing 등록 (운영자)
- [ ] Internal testing AAB 1회 + 테스터 APK 기능 동등성 (실기기)
- [ ] Data safety ↔ `/privacy` 콘솔 입력 · 스크린샷·문구 업로드
- [ ] `LICENSE-NOTICE` 배포 단계「베타」→「Play」갱신 (Production 당일)
- [ ] Production + 랜딩 Play CTA; dated APK는 베타로 유지

---

## 6. 최소 전환 순서

1. `scripts\create-upload-keystore.bat` → 백업 → `eas credentials`  
2. `eas build --profile production --platform android`  
3. Internal testing (`eas submit` 또는 콘솔 업로드) + [PLAY-STORE-QA.md](./PLAY-STORE-QA.md) §3 동등성  
4. `versionCode`·CHANGELOG에 스토어 빌드 행 시작  
5. LEG-05 콘솔 반영 → Production 및 사이트 링크 정리  

특허 비침해를 보장하지 않음. 본 문서는 배포·버전 운영 정리이며 법무 확정이 아님.
