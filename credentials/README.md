# Play 업로드 서명 자격증명 (Git 제외)

이 폴더에는 **업로드 keystore·비밀번호를 두지 마세요.**  
생성 스크립트는 기본으로 `C:\VoiceStamp-secrets\` (저장소 밖)에 씁니다.

| 항목 | 경로 |
|------|------|
| Keystore 생성 | `..\scripts\create-upload-keystore.bat` |
| 운영 문서 | [../docs/RELEASE-CHANNELS.md](../docs/RELEASE-CHANNELS.md) · [../docs/PLAY-STORE-QA.md](../docs/PLAY-STORE-QA.md) |
| EAS 등록 | `eas credentials` (Android → production) |

`.gitignore`가 `credentials/*` 와 `*.jks` 를 무시합니다. 이 README만 커밋됩니다.
