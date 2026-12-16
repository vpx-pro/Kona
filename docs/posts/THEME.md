# Kona post theme

Every status/progress graphic comes from `make-status.py` + one JSON spec, so posts on X and
Instagram look like one series. Don't hand-edit PNGs; change the spec (or the script) and re-render.

## Generate

```bash
cd docs/posts
python3 -I make-status.py 2026-12-05-status.json          # x + ig + igp
python3 -I make-status.py 2026-12-05-status.json x        # one format
```

Outputs next to the spec: `<name>-x.png` 1600×900 (X / LinkedIn), `<name>-ig.png` 1080×1080
(Instagram feed), `<name>-igp.png` 1080×1350 (Instagram portrait, most feed space). Needs only macOS
(Quick Look + sips). Captions go in `<name>.md` beside the spec.

## Visual system

| Element | Rule |
|---|---|
| Background | Kona teal gradient `#17A397 → #0F766E → #0A5A53`, top-left to bottom-right |
| Mark | K monogram: white upright bar + mint chevron, no spark (from `docs/brand/icon.svg`, chosen 13 Dec 2026), top-left, never recoloured |
| Wordmark | "Kona", Helvetica Neue 800, white, always the same size relative to the mark |
| Tagline | "Leave every corner cleaner. Spot it · Clean it · Prove it", mint `#CCFBF1`, under the wordmark. Keep verbatim. |
| Day badge | Amber pill `#FBBF24`, ink text `#063F3A`, "DAY N", 900 weight, top-right. The hero of the header. Label under it (STATUS / LAUNCH / MILESTONE …) in mint, letter-spaced. |
| Shipped card | White at 10 % opacity, title white, green check bullets `#34D399` |
| Pending card | Ink `#063F3A` at 45 % opacity, title amber-light `#FDE68A`, hollow amber ring bullets |
| Body text | Helvetica Neue 500, paper `#F0FDFA` |
| Footer | Left: one bold line (the news) + hashtags in mint. Right: one context line (who/where). |
| Hashtags | Always `#LeaveCleaner #HarKonaSaaf #BuildInPublic`, in that order |

Fonts fall back to Arial outside macOS; the PNGs are the source of truth for posting.

## Copy rules

- Items are fragments, not sentences, no trailing full stop. Max ~44 characters on X, ~50 on Instagram
  (the script shrinks text if a card gets tall, but it never wraps lines).
- 4–6 shipped items, 3–5 pending items. Put the newest thing last with "(NEW)".
- `pending_note`: one reassuring line of truth (e.g. "Account verified. No 14-day test needed.").
- `footer`: the single most shareable fact ("Android APK out now", "Live on Google Play").
- `footer_right`: a person, group or place — never a URL (links go in the caption).
- Day number = days since 24 Oct 2026 (day 1). `date` is informational.

## Spec fields

```json
{
  "day": 43, "date": "2026-12-05", "label": "STATUS",
  "tagline": "Leave every corner cleaner. Spot it · Clean it · Prove it",
  "shipped_title": "SHIPPED · Android APK 1.0.0", "shipped": ["…"],
  "pending_title": "BEFORE PLAY STORE", "pending": ["…"], "pending_note": "…",
  "footer": "Android APK out now",
  "hashtags": "#LeaveCleaner #HarKonaSaaf #BuildInPublic",
  "footer_right": "First group onboarding: Shiv Ganga Trust, Rishikesh"
}
```

## Posting

- X: attach `-x.png`, text from the `.md` ("Post (main)"), link in the first reply.
- Instagram: `-igp.png` for the feed (or `-ig.png`), caption = main post + replies joined, hashtags at the end, link in bio.
- Each post gets a chapter in `docs/STORYBOARD.md`.
