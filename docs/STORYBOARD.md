# Kona storyboard

Raw narrative material for posts, reels, threads and decks. Each chapter has the story beat, the
human moment, the visuals that exist, and ready-to-use hooks. Newest chapter at the bottom.
Technical detail lives in CHECKPOINTS.md; this file is the *story*.

**Cast.** Vipul (builder, Mumbai, building solo with an AI pair-programmer in the evenings),
the volunteers who sideload the APK, Shiv Ganga Trust (Ganga cleanups in Rishikesh, the first group
to onboard as a banner), and Kona itself, the app that insists on proof before it counts an hour.

**Premise.** "Kona" is Hindi for corner. India's dirtiest places are corners: behind the ghat steps,
under the flyover, the end of the lane nobody owns. Kona lets anyone spot a corner, rally a cleanup,
and prove it was cleaned with before/after photos and GPS check-ins. Only verified hours count.
Tagline: *Leave every corner cleaner.* Hashtags: #LeaveCleaner #HarKonaSaaf #BuildInPublic

---

## Chapter 1 · The reset (24 Oct 2026, Day 1)
**Beat.** Dropped the old database and started Kona from an empty schema. By midnight the core loop
existed: Spot → Mobilize → Clean & prove → Verified hours.
**Human moment.** The first test spot was "Freedom ghat", Rishikesh, with a cleanup scheduled a week
out. The app had a destination before it had an icon.
**Hook.** "Day 1: I deleted everything and kept one idea. Hours only count if you can prove them."

## Chapter 2 · The week nothing would launch (30 Oct – 1 Nov, Days 7–9)
**Beat.** First Android build crashed on every phone. Then the second. Then the third. Login emails
weren't arriving either. Meanwhile Google removed the Play developer account for identity re-verification.
**Turn.** A local emulator finally showed the real culprit: the release build's code shrinker was
deleting a constructor a maps library needed. Two keep rules fixed three days of crashes. The email
problem was an IP block at the mail provider.
**Human moment.** Build 6 was the first one a volunteer could open. It went out as a plain download link.
**Hook.** "Three builds crashed before I could even see the login screen. The bug was 2 lines. The lesson was 'test on a real device *before* sharing the link'."

## Chapter 3 · Seeing the whole city (16 Nov, Day 24)
**Beat.** A superadmin role, a dashboard of every spot in every city, and *remote spotting*: paste a
Google Maps link and draw the area without standing there. First remote spot: "Maidan garhi talab", New Delhi.
**Hook.** "You can now report a dirty corner from 1,400 km away. Someone local still has to clean it. That's the point."

## Chapter 4 · Groups, and the account comes back (1 Dec, Day 39)
**Beat.** Google approved the identity verification after a month. Same day, Kona got volunteer
groups: a trust or club onboards under one banner with a join code, volunteers still have their own
profile and hours, and the group page totals the impact.
**Human moment.** This was built *for* a conversation with Shiv Ganga Trust in Rishikesh, who clean the
Ganga banks. Their code will be SHIVGANGA. Cleanups can be organized "as" the group and show "With Shiv Ganga Trust".
**Hook.** "An NGO asked if their volunteers could sign up together. Four days later: groups. One code, one banner, everyone's hours still their own."

## Chapter 5 · The logo and the first release (5 Dec 2026, Day 43)
**Beat.** Release day prep in one sitting:
1. Checked the app was pointed at the right database (it was: block-hero, 13 volunteers already in it).
2. Got the dev build running on an Android phone over home Wi-Fi so changes hot-reload.
3. Designed the logo: a white **corner bracket** (the kona), a mint **leaf** growing out of the crook,
   a small amber **spark**, on Kona teal. The old icon's transparent layers turned out to be solid white
   squares, a rendering bug nobody had noticed; the new set is correct and fits Android's round launcher mask.
4. Wrote the release checklist, two paths: direct APK today, Play Store next.
5. Built the release APK on EAS, installed it on the emulator, watched the new icon, the splash and
   the sign-in screen come up with zero errors. Linked it from the site.
**What shipped.** Kona 1.0.0 as a direct-download Android APK, with the groups feature inside.
**What didn't, and why.** Play Store needs a password-based review account (Kona only has
email-code login, which Google's reviewers can't receive), phone screenshots, and the Play signing
fingerprint added to the Maps key. Account deadline to publish something: 17 Jan 2027.
**Visuals available.** `docs/brand/icon-1024.png` (icon), `docs/brand/logo-lockup.png` (wordmark),
`docs/brand/feature-graphic.png` (1024×500 banner). Status graphics for X and Instagram in `docs/posts/2026-12-05-status-*.png`
(theme + generator in `docs/posts/THEME.md`, so every future status post matches).
**Hooks.**
- "Kona means corner. So the logo is a corner, with something green growing out of it."
- "Day 43: first release. Not on the Play Store yet. A link you can install today, built for one trust in Rishikesh that cleans the Ganga."
- "Found out today our app icon had been a white square for 5 weeks. Nobody noticed because nothing launched long enough to look."
**Suggested post (X).** 
> Day 43 of building Kona in public. Today: a real logo (a corner, with a leaf growing out of it) and the first release APK, with volunteer groups inside so @ShivGangaTrust-style collectives can onboard under one banner. Play Store next. #LeaveCleaner #HarKonaSaaf #BuildInPublic

---

## Running numbers (update when you post)
| As of | Volunteers | Spots | Cleanups | Groups | Cities |
|---|---|---|---|---|---|
| 5 Dec 2026 | 13 | 2 | 1 | 0 (first will be Shiv Ganga Trust) | Rishikesh, New Delhi, Mumbai |

## Threads to pull on later
- The month without a developer account: what identity verification feels like as a solo builder.
- Why "proof" is the product: GPS inside the area, before/after from the organizer, nothing self-reported.
- SocialCoins: verified hours → coffee at partner cafés (not built yet; promised on the Me tab).
- Hotspots: corners that get dirty again, and what that says about the city.

## Chapter 6 · What is an hour worth? (7 Dec 2026, Day 45)
**Beat.** The first Shiv Ganga weekend: 15 volunteers, about 1.5 hours, 300+ kg of plastic off the bank. At the end someone sponsored chai for everyone, ₹20 a cup. That became Kona's exchange rate: 1.5 verified hours = 15 SocialCoins = one chai.
**Human moment.** Nobody planned the chai. The points system was normalised on a stranger's kindness.
**Also.** The trust's lead can now end any cleanup run under the trust's banner, so the person with the phone doesn't have to be the person who created the event.
**Hooks.**
- "We needed to decide what an hour of cleaning is worth. A stranger answered it for us with 15 cups of chai."
- "10 coins an hour. 15 coins a chai. Only hours with before and after photos count."
