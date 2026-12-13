# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Important

Always read the exact versioned Expo docs at https://docs.expo.dev/versions/v56.0.0/ before writing any code. Expo APIs change between versions.

## Commands

```bash
# Dev server
npm start              # interactive platform chooser
npm run android        # native Android build (not Expo Go)
npm run web            # browser via Metro

# Local APK build (Windows only, ~10-30 min first time)
build-apk.bat          # release APK → VoiceStamp_YYYYMMDD_HHmmss.apk + VoiceStamp.apk
build-apk.bat debug    # debug APK (needs Metro running)

# EAS cloud build (requires `eas login`)
eas build --profile preview --platform android
npm run build:android:preview       # same, via npm script
npm run build:android:production    # AAB → Play internal track (draft)
npm run submit:android:internal     # eas submit for the production profile

# Web deploy (Vercel)
npm run build:web      # exports to dist/

# Regenerate bundled school database from CSV
npm run build:schools-db   # data/*.csv → assets/schools.sqlite
```

There is no test runner or linter configured in this project.

## Architecture

VoiceStamp is an Expo SDK 56 / React Native 0.85 app (TypeScript). Users take a photo, add a title and memo (optionally via Korean speech recognition), attach GPS coordinates and a floor label, then save as a "stamp." Stamps can be listed, exported to PDF/XLSX/HWPX, and shared.

The app runs on Android (primary target), iOS, and web. `npm run build:web` exports the Expo web app to `dist/`, then `scripts/post-export-web-layout.mjs` moves the exported app to `dist/app/` and promotes `public/landing.html` to `dist/index.html` — so on the deployed Vercel site `/` is a marketing landing page and `/app` is the actual Expo web app (routing defined in `vercel.json`). `public/` also hosts standalone HTML for info, privacy, license, help, project-join, and report-viewer pages. `docs/README.md` indexes the full docs set (PRD, PROJECT, PLAN, per-feature DESIGN/SECURITY notes, changelog).

### App phases and navigation

`App.tsx` manages a `boot → intro → start → main` phase sequence (web additionally inserts a one-time `webNotice` phase before `main`). First launch shows an onboarding intro, then a start screen; subsequent launches skip to main. `App.tsx` also captures incoming deep links via `stashProjectJoinUrl` before the phase resolves; `MainScreen` replays the stashed URL once mounted (see below).

`MainScreen` (`src/screens/MainScreen.tsx` — the only file in `src/screens/`; every actual screen component lives in `src/components/`) uses `useState<Screen>` to switch between `camera | list | settings | trash | ossLicenses | projectCollect` — there is no React Navigation or router. Android hardware back is handled via `BackHandler`. A `refreshKey` counter is bumped on save/delete so child screens re-fetch. `projectCollect` (`ProjectCollectScreen`) is also the target of project-join deep links: `parseProjectJoinLink`/`takePendingJoinUrl` (`projectJoinLink.ts`) resolve the URL stashed by `App.tsx` and route straight into the join flow.

Note: the repo root also has a handful of untracked, stale duplicates of project-collect files (`ProjectCollectScreen.tsx`, `projectCollectSettings.ts`, `ProjectImportedList.tsx`, `projectImportedStamps.ts`, `projectImportService.ts`, plus empty `components/`/`services/` dirs) left over from a past extraction. They aren't imported anywhere — the real code is under `src/components/` and `src/services/` as above. Don't edit the root copies.

### Data flow for saving a stamp

```
CameraScreen (takePictureAsync or ImagePicker)
  → StampSaveModal (title + memo via VoiceInputField / useSpeechInput)
    → saveStamp (services/saveStamp.ts)
      → persistImage (services/fileService.ts)   — copies temp URI to documentDirectory/stamps/
      → insertStamp (services/stampRepository.ts) — writes row to SQLite
```

### Storage

- **SQLite** (`expo-sqlite`): `stamps` table + `app_settings` table, opened lazily via `getDatabase()` singleton in `src/db/database.ts`. Schema migrations are column-add ALTERs in `src/db/schema.ts`.
- **File system** (`expo-file-system/legacy`): images stored in `documentDirectory/stamps/<id>.(jpg|png)`. The DB stores paths *relative to* `documentDirectory`. `resolveImageUri` in `fileService.ts` reconstructs full URIs.
- **Schools DB**: a bundled `assets/schools.sqlite` (built from `data/*.csv` via `scripts/build-schools-db.mjs`). Installed to the device at first use by `src/services/schoolDatabase.ts` with version-checking.

### Location and place labels

`locationService.ts` gets GPS coords with a 6-second timeout and caches recent results. Place labels come from two sources in order: local school DB lookup (`schoolLookup.ts` — finds nearest school within radius) → Kakao Local API fallback (`kakaoLocal.ts` — reverse geocoding via `EXPO_PUBLIC_KAKAO_REST_KEY` in `.env`).

### Speech recognition

`useSpeechInput` wraps `expo-speech-recognition`, hardcoded to `lang: 'ko-KR'` with `interimResults: true`. `StampSaveModal` tracks which field (`title` | `memo`) is the active speech target.

### Export formats

Stamps export to PDF (`exportPdf.ts` via `expo-print`), XLSX (`exportXlsx.ts` via `exceljs`), HWPX (`exportHwpx.ts` via `jszip`), and project ZIP (`exportProject.ts`). Native image export with watermark overlay uses `react-native-image-marker` through `renderStampWatermarkNative.ts`. These heavy exporters are not imported directly by screens — `exportOnDemand.ts` wraps each in a dynamic `import()` so `exceljs`/`jszip`/etc. only enter the JS bundle when the user actually triggers an export, keeping the camera-home bundle small (see `docs/HEALTHCHECK.md`).

### Key types

`Stamp` (camelCase, used in JS) ↔ `StampRow` (snake_case, raw DB columns) — mapping happens in `stampRepository.ts:mapRow`.

### Settings

All user preferences are stored in the `app_settings` SQLite table (key-value). `settingsService.ts` is the central accessor — it covers PDF layout, text alignment, camera hand, watermark style, overlay text, gallery save mode, floor display mode, title datetime mode, and more.

### Native modules (`modules/`)

`voicestamp-gallery` and `voicestamp-mlkit` are local Expo native modules (linked via `file:` deps in `package.json`), each with a `src/index.ts` JS API backed by Android native code under `android/src`. `voicestamp-gallery` handles gallery save/read (`DISPLAY_NAME`, EXIF); `voicestamp-mlkit` provides on-device ML Kit features (OCR, scene labeling, face/number blur — see `docs/DESIGN-ML-KIT-*.md` and `docs/DESIGN-PRIVACY-BLUR.md`).

### Backend (Vercel serverless functions in `api/`)

Any file under `api/` is deployed by Vercel as a standalone Node serverless function (not part of the Expo app). Two exist:

- **`api/project.js`** — backs the "project" feature (multi-device stamp collection via QR/PIN join). A single action-routed handler (`?action=create|prepareUpload|completeUpload|manifest|downloadUrl|importAck|close|rotateUploadCode|setInviteTemplate|lookup|ncpProbe`) that signs S3-compatible SigV4 requests against NCP Object Storage (`kr.object.ncloudstorage.com`) directly with Node's `crypto`/`https` (no AWS SDK). Reads `NCP_ACCESS_KEY`, `NCP_SECRET_KEY`, `NCP_BUCKET`, and optional `PROJECT_PIN_SALT` from env.
- **`api/visitor.js`** — landing-page visit counter proxied through CountAPI, with a best-effort per-IP POST throttle (in-memory, so not shared across serverless instances).

### Rollback / restore pattern

Every feature change creates a `restore-<feature>.bat` script and a matching `<dir>.pre-<feature>/` snapshot directory — usually `src.pre-<feature>/`, but `api.pre-<feature>/`, `assets.pre-<feature>/`, `public.pre-<feature>/`, etc. exist too when a feature touches those directories. Running the bat file copies the snapshot back over the corresponding directory. This is the project's undo mechanism. See `RESTORE.md` for the full index.

### Performance / health check

For performance or health-check requests, read **`docs/HEALTHCHECK.md` first** (also enforced by `.cursor/rules/healthcheck.mdc`). Bundles A/B/C are already applied — verify regression only; pick next work from §2. If the user says not to modify source, keep changes to docs only.

### Metro config

`metro.config.js` adds `wasm`, `hwpx`, `sqlite` to asset extensions and sets COEP/COOP headers for web SharedArrayBuffer support.

### Babel

`react-native-reanimated/plugin` must be the last Babel plugin (configured in `babel.config.js`).

### EAS / Build

`eas.json` defines a `preview` profile (internal APK, EAS-built) and a `production` profile (`app-bundle`, `autoIncrement: true`, submitted to Play `internal` track as a draft). `appVersionSource: "remote"` means the version is managed in the EAS dashboard, not `app.json`.

There are two separate release channels, documented in `docs/RELEASE-CHANNELS.md`: the **tester channel** (`build-apk.bat` → dated local APK, signed with the Gradle debug keystore, distributed via GitHub releases / landing-page download) and the **store channel** (EAS `production` → AAB, Play App Signing + a separate upload keystore, distributed via Play Console). Both use the same package ID (`com.voicestamp.app`); a device can only have one of the two installed at a time since the signing keys differ.

`credentials/` in the repo holds only a README — `.gitignore` excludes `credentials/*` and `*.jks`, so the actual upload keystore lives outside the repo (default `C:\VoiceStamp-secrets\`, created by `scripts/create-upload-keystore.bat`) and is registered separately via `eas credentials`.
