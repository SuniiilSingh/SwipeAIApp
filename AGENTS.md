# Expo HAS CHANGED

Read the exact versioned docs at https://docs.expo.dev/versions/v57.0.0/ before writing any code.

---

# AGENTS.md — BlunderR Mobile & Web App (`SwipeAIApp`)

This repository is the **BlunderR** client application (`com.blunderr.dating`, currently `v1.3.0`, Android `versionCode 36`), built with **Expo SDK `~57.0.20`**, **React Native `0.86.3`**, **React `19.2.3`**, **TypeScript `~6.0.3`**, and **Expo Router**.
The companion Spring Boot backend lives at `../SwipeAI` (default API `https://api.blunderr.in`, overridable via `EXPO_PUBLIC_API_URL`).

---

## Tech Stack & Key Dependencies (`package.json`)
- **Framework:** Expo SDK 57 (`expo-router`, `react-native-reanimated`, `react-native-gesture-handler`, `react-native-safe-area-context`)
- **Biometrics & Media:** `expo-camera`, `expo-image`, `expo-image-picker`, `expo-audio`, `expo-screen-capture`, `expo-sensors`, `expo-file-system`
- **Calling & Realtime:** `@livekit/react-native`, `@livekit/react-native-expo-plugin`, `@livekit/react-native-webrtc`, `livekit-client`
- **Billing & Platform:** `expo-iap`, `expo-notifications`, `expo-linking`, `expo-location`, `expo-contacts`, `expo-haptics`, `@react-native-async-storage/async-storage`
- **Path Aliases (`tsconfig.json`):** `@/*` -> `./src/*`, `@/assets/*` -> `./assets/*`

---

## Commands & Verification

```bash
# TypeScript type-check (strict mode)
npx tsc --noEmit

# Expo ESLint check
npm run lint

# Standalone feature verification scripts
node __tests__/features_wave2.test.mjs
node scripts/test-top5-features.js

# Local dev servers
npm start
npm run android
npm run ios
npm run web

# Android Play Store release AAB (run inside android/)
cd android && ./gradlew bundleRelease
```

---

## Codebase Map (`src/`)
- `src/app/` — File-based Expo Router screens:
  - Root & auth: `_layout.tsx`, `index.tsx`, `auth/index.tsx`, `auth/onboarding-decks.tsx`
  - Main tabs (`(tabs)/`): `index.tsx` (Discovery deck), `explore.tsx`, `matches.tsx`, `profile.tsx`, `store.tsx`
  - Detail flows: `chat/[id].tsx`, `safe-date/index.tsx`, `notifications/index.tsx`, `blocked-profiles/index.tsx`, `matches/icebreaker.tsx`, `support/index.tsx`
- `src/services/`:
  - `api.ts` — Centralized typed HTTP client talking to `/v1/*` on `SwipeAI` (`getBaseUrl()` defaults to `https://api.blunderr.in`, normalizes media URLs via `normalizeImageUrl`)
  - `phoneAuthService.ts` — Firebase Phone Auth + reCAPTCHA + automatic fallback to backend OTP dispatch
  - `iap.ts` & `payments.ts` — `expo-iap` store billing & SBI Direct UPI / payment rail orchestration
  - `notifications.ts` — Dynamic `expo-notifications` setup (safely skips unsupported Expo Go Android push paths)
  - `e2ee.ts`, `in-app-update.ts`, `liveness-recovery.ts`, `sound-service.ts`
- `src/components/` — Camera/biometric liveness & retake modals, Virtual Chai call modals/stages (`.native.tsx` vs `.tsx`), Vibe Quiz cards, Spark Note, Icebreaker bubbles, SafeDate & Luxury Date proposal modals, Kundali charts, Google/Phone/reCAPTCHA auth modals, Subscription gating modals
- `src/config/features.ts` — Compile-time `FEATURE_FLAGS` (`ENABLE_DIGILOCKER`, `ENABLE_WHATSAPP_AUTH`, `ENABLE_LIVENESS`, `ENABLE_ASYNC_LIVENESS_RECOVERY`, `ENABLE_SHADOW_SHIELD`, `ENABLE_UPI_PAYMENTS`, `ENABLE_CARD_PAYMENTS`, `ENABLE_STORE`, `ENABLE_CALLING`, `ENABLE_LIGHT_MODE`, `USE_MOCK_OTP`)
- `src/context/` (`call-context.tsx`, `theme-context.tsx`), `src/types/index.ts`, `src/constants/`, `src/utils/` (`livekit-globals`, `engagement-cadence`, `haptics`, `personality`, `validation`, etc.)

---

## Working Rules & Invariants
1. **Expo v57 First:** Always check https://docs.expo.dev/versions/v57.0.0/ before introducing or modifying Expo APIs (`expo-camera`, `expo-audio`, `expo-file-system`, `expo-notifications`, etc.).
2. **Dark-Mode Lock:** Unless `FEATURE_FLAGS.ENABLE_LIGHT_MODE` is intentionally changed, the app targets the Obsidian Dark aesthetic (`#08080E` / `#06070B`).
3. **Auth & Billing Checks:** Before modifying login or store screens, inspect `src/config/features.ts`, `src/services/phoneAuthService.ts`, `src/services/payments.ts`, and `app.json` (`android.package`: `com.blunderr.dating`, permissions).
4. **Backend Alignment:** Keep request/response types in `src/types/index.ts` and `src/services/api.ts` synchronized with `../SwipeAI` DTOs and controllers.
5. **Security & Secrets:** Never commit `.env*`, `google-services.json`, `.jks`/`.p8`/`.p12`/`.pem` keys, or `.aab`/`.apk` binaries.
6. **Verify Before Finishing:** Run `npx tsc --noEmit`, `node __tests__/features_wave2.test.mjs`, and `node scripts/test-top5-features.js` after making code changes.
