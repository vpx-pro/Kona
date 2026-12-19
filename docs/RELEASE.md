# Kona release checklist

Two release paths. **A** can ship today. **B** needs the Play Console work below.

## A. Direct APK (share a link, volunteers sideload)

- [x] App icon, adaptive icon, monochrome icon, splash, favicon (`app/assets`, sources in `docs/brand`)
- [x] Production values on EAS (`eas env:list --environment production`): Supabase URL + publishable key, Google Maps Android key
- [x] Maps key restricted to `in.kona.app` + EAS keystore SHA-1 (works for EAS-signed APKs)
- [x] Privacy policy hosted: https://vpx-pro.github.io/Kona/privacy.html (linked from Me tab)
- [x] Delete-account flow in app (`delete_my_account`)
- [x] Groups migration applied to block-hero; `events_view`/`groups_view` live
- [x] `npx tsc --noEmit` and `npx expo lint` clean
- [x] Commit, then `cd app && npx eas-cli build --profile preview --platform android` → build a428640d, 2026-12-05; rebuilt 07e8a4eb (versionCode 3: coins, group-lead controls, Terms link), 2026-12-07; published to the `apk` branch → https://github.com/vpx-pro/Kona/raw/apk/kona.apk
- [x] Emulator check 2026-12-05: installs, launcher icon + splash correct, sign-in screen renders, no fatal errors (signed-in flows need an OTP, so test those on a phone)
- [x] Download link on `docs/index.html` updated (push pending)
- [ ] Share the link with Shiv Ganga Trust + X post (#LeaveCleaner #HarKonaSaaf #BuildInPublic)

Install steps for volunteers: open the link on the phone → Download → tap the file → allow "Install unknown apps" for the browser → Install → open Kona → enter email → type the 6-digit code.

## B. Google Play (Internal testing → Production)

Account DarpnPro is verified (2026-12-01) and predates Nov 2023, so the 12-tester / 14-day closed-test rule does **not** apply. Dormant-account deadline: publish by **2027-01-17**.

### Before uploading
- [x] **Reviewer sign-in.** "Sign in with password" is on the sign-in screen and the review account exists in Supabase (built and signed in 16 Dec 2026).
- [x] **Block user.** Flag button on a spot or cleanup offers Report or Block; Me tab has "Blocked users" (code 19 Dec 2026).
- [x] `supabase/migrations/20261219120000_block_users.sql` applied to block-hero 19 Dec 2026; checked in SQL with two accounts (8 spots → 5 while blocked → 8 after unblock)
- [ ] Tap through Report / Block / Unblock on a phone in the next build (not yet seen running in the app)
- [x] **Account deletion web page:** `docs/delete-account.html` → https://vpx-pro.github.io/Kona/delete-account.html (live once pushed). Enter this URL in Play Console → Data safety → "Delete account URL".
- [ ] Enter the review account's credentials in Play Console → App content → App access (never in this repo)
- [ ] Phone screenshots: at least 2, ideally 4–8, 1080×1920 or 1080×2400 (capture from the emulator: Map, Spot, Cleanup, Group page, Me)
- [ ] 512×512 icon: `sips -z 512 512 docs/brand/icon-1024.png --out icon-512.png`
- [ ] Feature graphic 1024×500: `docs/brand/feature-graphic.png`
- [ ] Short description (≤80 chars) and full description (≤4000 chars) — draft in `docs/RELEASE.md` § Listing copy

### Play Console
- [ ] Create app: name "Kona", default language English (India), App, Free
- [ ] Store listing: texts, icon, feature graphic, screenshots, category Social (or Lifestyle), contact email gullyvolunteers@gmail.com, privacy policy URL
- [ ] App content: privacy policy · Ads = No · App access = login required, supply reviewer credentials · Content rating questionnaire (Social/communication) · Target audience 18+ · News app = No · Data safety (below) · Government app = No · Financial features = No · Health = No
- [ ] Data safety form: collected — email, name, city/availability, precise + approximate location (spot reporting, check-in), photos, user ID, crash logs none. Shared with third parties: No. Encrypted in transit: Yes. Deletion: in-app "Delete account". Required for app function: yes (location optional for browsing).
- [ ] Countries: India (add more later)

### Build and upload
- [ ] `cd app && npx eas-cli build --profile production --platform android` (AAB; version code auto-increments on EAS)
- [ ] Upload the AAB to **Internal testing**, add tester emails, accept Play App Signing
- [ ] **Add the Play App Signing SHA-1** (Play Console → Setup → App signing → "App signing key certificate") to the Maps key restrictions in Google Cloud project `kona-513315` under vipulpandey13@gmail.com. Without this the map is blank in Play-installed builds.
- [ ] Install from the Internal testing link on a phone: map renders, sign-in works, photos upload
- [ ] Promote Internal → Production, full rollout; submit for review (first review typically 1–7 days)

### Listing copy (draft)

**Short:** Spot it, clean it, prove it. Organize cleanups and log verified hours.

**Full:**
Kona (कोना = corner) helps you leave every corner cleaner.

• Spot — drop a pin on a place that needs cleaning, with a photo.
• Organize — pick a spot, set a time, invite volunteers. Groups like Shiv Ganga Trust can run cleanups under their own banner.
• Prove — organizers take before and after photos from inside the area; volunteers check in on location. Only then do hours count.
• Track — verified hours, cleanups done and kilograms collected, for you and your group.

Start in your city: Mumbai, Rishikesh or anywhere in India. #HarKonaSaaf
