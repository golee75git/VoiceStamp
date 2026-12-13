# LEG-05 — Play 스토어 리스팅 (스크린샷·문구)

| 항목 | 내용 |
|------|------|
| 작성 | 2026-08-11 |
| 상태 | **초안·자산 가이드** — 콘솔 업로드·최종 카피는 Production 전 확정 |
| 관련 | [PLAY-STORE-QA.md](./PLAY-STORE-QA.md) · [PLAN.md](./PLAN.md) LEG-05 · [PRIVACY.md](./PRIVACY.md) |

패키지: `com.voicestamp.app` · 정책 URL: `https://voicestamp-gilt.vercel.app/privacy`

---

## 1. 스토어 문구 (초안)

### 앱 이름

VoiceStamp

### 짧은 설명 (80자 이내)

사진에 음성·위치·메모를 남겨 현장 스탬프로 저장하고 PDF·엑셀로 보냅니다.

### 전체 설명 (초안)

VoiceStamp는 현장·점검·여행 기록을 위한 스탬프 앱입니다.

• 카메라로 찍고 제목·메모를 남깁니다. 한국어 음성 입력으로 빠르게 적을 수 있습니다.  
• 위치(선택)로 근처 학교·장소명을 제목에 반영할 수 있습니다.  
• 목록에서 PDF, 엑셀(XLSX), 한글(HWPX)로 보내기.  
• Android에서 갤러리 저장, 온디바이스 개인정보 가리기(얼굴·숫자 모자이크), OCR·장면 키워드(설정에서 켬).  
• 선택: 사업 QR로 여러 기기의 사진을 잠시 모아 가져오기(클라우드 옵트인).

대부분의 데이터는 기기에만 저장됩니다. 자세한 내용은 개인정보 처리 안내를 보세요.

### 카테고리 (권장)

생산성 또는 도구

### 문의·정책

| 항목 | 값 |
|------|-----|
| 개인정보처리방침 | https://voicestamp-gilt.vercel.app/privacy |
| 앱 내 | 설정 → 앱 정보 → 개인정보·라이선스·도움말 |
| 문의 메일 | *(콘솔에 등록할 운영 메일 — 기입 후 확정)* |
| 웹 | https://voicestamp-gilt.vercel.app |

---

## 2. 스크린샷 가이드

Play 전화 스크린샷: **16:9 또는 9:16**, 최소 2장(권장 4~8). 실제 UI만 — 가짜 폰 프레임·과장 배지 지양.

| # | 화면 | 촬영 팁 |
|---|------|---------|
| 1 | 카메라/홈 | 촬영 준비 또는 방금 찍은 미리보기 |
| 2 | 저장 모달 | 제목·메모·(선택) 음성/위치 보임 |
| 3 | 목록 | 스탬프 카드 여러 장 |
| 4 | 보내기 | PDF/엑셀 등 공유 시트 직전 |
| 5 | 설정 | 갤러리·개인정보 가리기 등 (선택) |
| 6 | 사업 취합 QR (선택) | 기능 홍보 시만 |

저장 폴더(권장): `docs/store-assets/screenshots/` (대용량 PNG는 Git LFS 또는 콘솔 직접 업로드; 빈 자리표시만 커밋 가능).

피처 그래픽(선택): 1024×500 — 브랜드명 VoiceStamp + 현장 사진 톤.

---

## 3. Content rating · 대상

- 만 14세 미만 대상 아님 ([PRIVACY.md](./PRIVACY.md) §6).
- IARC/설문: 사용자 생성 콘텐츠(사진·메모), 위치(선택), 공유 — 실제 설문 답에 맞출 것.
- 폭력·도박·광고 SDK 없음(현재).

---

## 4. Production 전환 시

1. 본 초안을 콘솔에 반영·맞춤법 검수  
2. [LICENSE-NOTICE.md](./LICENSE-NOTICE.md) 배포 단계 → **Play**  
3. 랜딩에 Play 뱃지/링크 CTA (dated APK는 베타 유지) — [RELEASE-CHANNELS.md](./RELEASE-CHANNELS.md)  
4. [PLAN.md](./PLAN.md) LEG-05 상태를 ✅로 갱신  

스크린샷 원본·최종 카피 확정 전에도 Internal testing은 [PLAY-STORE-QA.md](./PLAY-STORE-QA.md) Phase 0~2로 진행 가능합니다.
