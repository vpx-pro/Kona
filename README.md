# Kona

Leave every corner cleaner. #LeaveCleaner · #HarKonaSaaf — see [kona-spec.md](kona-spec.md).

```
app/        Expo (SDK 57) React Native app — Android first
supabase/   SQL migrations, applied to Supabase project "block-hero" (svanyuoyyueumtlxlmhu, ap-south-1)
backup/     JSON dump of the old block-hero tables, taken 2026-10-24 before they were dropped
```

## MVP scope (v1)

| Spec step | In the app | Enforced on the server |
|---|---|---|
| Spot | Draw an area (tap corners) or a path (tap or record a walk), add 1–5 photos | `create_spot` validates shape, max 2 km² / 20 km |
| Mobilize | Onboarding (name, city, phone, availability); organize a cleanup on a spot; join/leave | `create_event`, `join_event` (capacity), `leave_event`, `cancel_event` |
| Clean & prove | GPS check-in/out; organizer takes before/after photos on site | `check_in`/`check_out` require GPS inside the area (15 m margin, path buffer for paths); check-in opens 30 min before start; photos pinned by GPS |
| Hours | Profile shows verified + pending hours | Minutes = check-out − check-in, capped at end + 1 h; verified only once the event has before **and** after photos |

Safety & moderation: users can report spots/cleanups (3 reports auto-hide them — review in the
`content_reports` table); creators can delete their own spot; limits of 10 spots and 5 cleanups per user per day;
a pg_cron job (`kona-close-stale-events`, hourly) closes cleanups 2 h after they end.

Decisions taken for open questions in the spec:
- **Platform:** Android app first (same code can ship to iOS later).
- **Group photos:** one before/after pair per event, taken by the organizer.
- **Login:** email one-time code / sign-in link (no SMS provider needed).
- Phone numbers are visible only to organizers of events you joined.

Later (per spec): SocialCoins, partner redemption, AI photo verification, hotspot maps.

## Run it on your phone

```bash
cd app
npm install
npx eas-cli@latest login                 # free Expo account
npx eas-cli@latest build --profile development --platform android
# install the APK it gives you, then:
npx expo start
```

Maps need a development build (not Expo Go) once a Google Maps key is set.

## Launch checklist (Play Store)

1. **Login emails:** Brevo SMTP is configured in Supabase (done 2026-10-30). Still to do: update the *Magic Link*
   and *Confirm signup* templates to show `{{ .Token }}` so users get a 6-digit code (drafts in `store/`).
2. **Google Maps key:** Google Cloud → enable *Maps SDK for Android* → create an API key restricted to package
   `in.kona.app` + your Play app-signing SHA-1 → put it in `app/.env` as `GOOGLE_MAPS_ANDROID_API_KEY`.
3. **Package name:** `in.kona.app` in `app/app.config.ts` — permanent after first upload, change now if needed.
4. **Icon & splash:** done — generated from `store/kona-mark.svg`. Play icon + feature graphic are in `store/`.
5. **Privacy policy:** `docs/privacy.html` is served by GitHub Pages once enabled (repo Settings → Pages →
   branch `main`, folder `/docs`). `PRIVACY_URL` in `app/src/lib/theme.ts` already points at it.
6. **Play Console:** existing account under identity re-verification (uploaded 2026-10-30). Listing text,
   Data safety answers and content-rating answers are in `store/`.
7. Build and submit:
   ```bash
   # EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_KEY and GOOGLE_MAPS_ANDROID_API_KEY are stored as EAS environment variables (preview + production)
   # on project @darpn/kona — see `npx eas-cli env:list`. Local .env is only for `expo start`.
   cd app
   npx eas-cli@latest build --profile preview --platform android      # shareable APK
   npx eas-cli@latest build --profile production --platform android   # Play Store bundle
   npx eas-cli@latest submit --platform android      # goes to the Internal testing track as a draft
   ```
   The Play account predates Nov 2023, so the 12-tester closed test does not apply.
   EAS project: `@darpn/kona` (logged in as `darpn`).

## Database

Migrations live in `supabase/migrations/`. They were applied with the Supabase Management API; to manage
them with the CLI instead: `npx supabase link --project-ref svanyuoyyueumtlxlmhu`.

All writes go through `SECURITY DEFINER` RPCs that check the rules above; tables are read-only to the app
via RLS. Photos go to the private `kona-photos` bucket under `<user-id>/…` and are served by signed URL.
