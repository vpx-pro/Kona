# Kona build checkpoints

One entry per working session that shipped something. Newest at the bottom. Raw material for the
launch-day timeline and for #BuildInPublic posts on X (#LeaveCleaner #HarKonaSaaf).

Day numbers count from 24 Oct 2026 (day 1), the day the database was reset and the app took shape.

## 2026-10-24 · Day 1 · Fresh start
- Chose Supabase project block-hero, dropped the old tables, wrote the Kona schema from scratch.
- Core loop built in Expo (SDK 57): Spot an area (perimeter or path, photos), Mobilize (onboarding,
  create/join cleanups), Clean & prove (GPS check-in/out inside the area, organizer before/after photos),
  verified hours on the profile.
- First test data: spot "Freedom ghat", Rishikesh, and a cleanup scheduled for 31 Oct.

## 2026-10-28 · Day 5 · Repo on GitHub
- Whole project pushed to github.com/vpx-pro/Kona (initial commit).
- Reports with auto-hide, daily limits, hourly auto-close of lapsed cleanups, account deletion,
  organizer-entered kilos and bags per cleanup.

## 2026-10-30 · Day 7 · Expo SDK 58, Play Store assets
- Upgraded to Expo SDK 58 (Expo Go on the iPhone had auto-updated), linked EAS project.
- Play Store listing, icon, feature graphic, privacy policy and data-safety answers written.
- Google Play Console account "DarpnPro" removed by Google for identity verification; new document
  uploaded the same evening.

## 2026-10-31 · Day 8 · First Android APK
- Google Maps Android key created; first EAS preview build (crashed at launch: no Supabase env).
- Login emails fixed: Brevo SMTP was blocking Supabase's IPs; sender "Kona" now delivers the 6-digit code.

## 2026-11-01 · Day 9 · First APK that runs
- Root cause of every launch crash found with a local Android emulator: R8 stripped a Room constructor
  pulled in by react-native-maps. Fixed with keep rules.
- Build 6 verified on the emulator and shared with volunteers as a direct APK link.
- All build-time secrets moved to EAS environment variables.

## 2026-11-16 · Day 24 · Roles, remote spotting, Play housekeeping
- Superadmin role (server-managed). Founder account sees every spot and cleanup; volunteers stay local
  (25 km on the map, own city on the Cleanups tab).
- Admin dashboard: spots / cleanups / volunteers / verified hours / kilos, every spot grouped by city.
- Remote spotting: search a place, paste "lat, lng" or a Google Maps link (incl. share links), drop a
  pin, draw the area around it. First remote spot: "Maidan garhi talab", New Delhi.
- Spot screen redesign: floating search on the map, one row of context-aware buttons, arrow-only back
  button, iOS 26 translucent-header fix on all scrolling screens.
- Play Console: trader status declared (non-trader); identity document under Google review.

## 2026-12-01 · Day 39 · Volunteer groups, Play account restored
- Google Play Console identity verification approved; only a "dormant account" warning remains
  (publish an app by 17 Jan 2027).
- Volunteer groups: an NGO/trust/club onboards under one banner (first target: Shiv Ganga Trust,
  Rishikesh). Superadmins create a group with a join code; volunteers enter the code during onboarding,
  on Edit profile, or via an invite link (kona://join/CODE, join.html on the site). One group per
  volunteer; individual profiles and hours unchanged.
- Group page: verified hours, cleanups done, kilos, members (leads can promote/remove), invite share.
- Cleanups can be organized "as" the group; cards and the Cleanups tab show "With <group>" and a
  group filter. Admin dashboard links to all groups.

## Still to do (from the pitch deck)
- SocialCoins ledger + partner redemption
- AI before/after verification + waste estimate
- Hotspot map (areas that get dirty again)
- City-wide impact metrics on the home screen
- Play Store Internal testing upload (account restored 2026-12-01) — see docs/RELEASE.md

## 2026-12-05 · Day 43 · Logo, release checklist
- New brand mark: white corner bracket with a leaf sprouting from the crook and an amber spark on a teal gradient. Full icon set regenerated (icon, adaptive foreground/background/monochrome, splash, favicon); SVG sources + Play feature graphic + lockup in `docs/brand/` (`generate.sh` rebuilds everything with Quick Look + sips, no extra tools).
- 13 Dec 2026: brand mark replaced by a K monogram (white bar + mint chevron, a corner turned on its side; no spark), chosen from four options. `docs/brand/generate.sh`, the icon set in `app/assets`, the lockup, the feature graphic and `docs/posts/make-status.py` regenerated. Takes effect in the app on the next build; the Play Store icon and feature graphic need re-uploading.
- `docs/RELEASE.md`: two-path release checklist (direct APK today; Play Console steps, data-safety answers, listing copy). Known Play blocker: reviewer sign-in needs a password account because login is OTP-only.
- Dev-client testing on the Android phone over LAN (build c7f7133b); Mac IP moved to 192.168.1.2.
- Release APK built (EAS preview a428640d, versionCode 1): https://expo.dev/artifacts/eas/6VE0oD1PMU0ZJVgVxEJ0E7DbrIqjG1j6VbPkOsLewtU.apk — manifest has in.kona.app + Maps key, bundle has the Supabase URL + groups code; verified on the emulator (icon, splash, sign-in, no crash). Linked from docs/index.html.

## 2026-12-07 · Day 45 · SocialCoins v1, group leads run cleanups, UI direction
- SocialCoins earned: 10 per verified hour (1 per 6 min), 15 coins = one chai. Normalised on the first Shiv Ganga cleanup (1.5 h, 15 volunteers, 300+ kg, a sponsored ₹20 chai each). Derived from verified minutes in `volunteer_hours.coins` and `group_summary.coins`; no ledger or redemption yet. Me tab shows balance + progress to next chai; group page shows the group total.
- A lead of the group a cleanup is organized under can now run it (before/after photos, end, roster, kilos, cancel), not only the creator. Server rule `private.runs_event`; migration 20261207120000 applied to block-hero and tested in a rolled-back transaction.
- UI redesign direction: 12 screens on a design canvas (not implemented yet). `docs/ACTORS.md` describes every actor and the 1.0 feature set.
- Release APK rebuilt with the above (EAS preview 1cfcc930, versionCode 2): https://expo.dev/artifacts/eas/y4Vzald31qlTaOyq8m-wz-wFbfYxC0XDk5lpHxv0uk4.apk — installed on the emulator: icon, sign-in screen, no crash; bundle contains the coins code. EAS artifact links expire after 14 days (this one 2026-12-21). `preview` profile now auto-increments versionCode. Linked from docs/index.html.
- Site live: repo made public and GitHub Pages enabled from main `/docs` (https://vpx-pro.github.io/Kona/ — home, terms, privacy, join). History scanned first: no secrets; `backup/` holds placeholder data only.
- Terms of Use page added (`docs/terms.html`, plain-language, not lawyer-reviewed); the app's Terms link no longer points at kona.app.
- Release APK versionCode 3 (EAS preview 07e8a4eb) with the fixed link, checked on the emulator (installs, sign-in screen, no crash). Permanent download: https://github.com/vpx-pro/Kona/raw/apk/kona.apk — the orphan `apk` branch holds only `kona.apk`; force-replace it on each release (EAS artifact links expire after 14 days).

## 2026-12-16 · Day 54 · New website, password sign-in for Play review
- Landing page rebuilt in the Kona theme with the K logo and live on GitHub Pages (commit 7c32cc9).
- Sign-in screen: "Sign in with password" link under the emailed-code button, for accounts given a password in Supabase (the Google Play review account). It never creates an account; everyone else keeps the emailed code.
- Review account created in Supabase as a confirmed user; its credentials stay out of this repo and go into Play Console → App access.
- Test APK versionCode 4 (EAS preview f0688510) with the password sign-in and the new K logo; the review account signed in on 16 Dec. The public download is still versionCode 3.
