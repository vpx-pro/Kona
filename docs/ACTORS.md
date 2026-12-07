# Kona 1.0 · Who uses it and what they can do

Scope: the first Android release (APK 1.0.0, 5 Dec 2026). Everything below exists in the app today
and is enforced by the server, not just the screen. Future items are listed at the end.

**One line.** Kona lets anyone spot a place that needs cleaning, organize a cleanup there, and prove
it was done. Hours only count when the proof is in.

---

## Actors at a glance

| Actor | Who they are | What Kona is to them |
|---|---|---|
| **Volunteer** | Anyone who installs the app | A map of dirty corners nearby, cleanups to join, and a record of verified hours |
| **Organizer** | A volunteer who creates a cleanup | A tool to rally people to a spot, run the event, and close it with proof |
| **Group member** | A volunteer who joined a trust/club with its code | Same as a volunteer, plus a shared banner and shared impact totals |
| **Group lead** | A member promoted by an admin or another lead | Runs the group inside Kona: invites, promotes, removes |
| **Group** (the organisation) | e.g. Shiv Ganga Trust, Rishikesh | A page with its cleanups, members and totals, and a code to onboard volunteers |
| **Superadmin** | The Kona team | Sees every city, creates groups, watches headline numbers |

Roles are server-managed. A volunteer cannot make themselves a lead or an admin from the app.

---

## 1. Volunteer

**Getting in.** Enter an email, type the 6-digit code from the email. First time: name, city,
availability (weekday mornings/evenings, Saturdays, Sundays), optional phone, optional group code.
No password to remember.

**Map tab.** Spots within 25 km, coloured by status: *Needs cleaning*, *Cleanup planned*, *Cleaned*.
Tap a spot for photos, the drawn area, and any cleanups on it.

**Spot tab: report a place.**
- Stand there and draw the area around you, or walk a path along a shoreline or road.
- Or spot remotely: search a place, paste "lat, lng" or a Google Maps link, drop a pin, draw around it.
- Name it, add a photo and a note ("plastic along the tide line…"), register.
- Limits: area up to 2 km², path up to 20 km, 10 spots a day. Only the person who spotted it can delete it, and not once a cleanup is planned there.

**Cleanups tab.** *Your cleanups* (joined or organized), *Upcoming in <your city>*, *Past*. Tap Join.
A reminder is scheduled on the phone for the start.

**At the cleanup.**
- **Check in** from inside the area; opens 30 minutes before start. Must have joined first.
- **Check out** when done; allowed until 2 hours after the scheduled end.
- Minutes between check-in and check-out become **verified hours** once the organizer's before *and* after photos are in. Until then they show as pending.

**Me tab.** Verified hours, cleanups done, kilos collected (shared credit from the cleanups you were in); spots you reported; edit profile; volunteer groups; privacy policy; sign out; delete account (removes profile, spots, cleanups organized, photos and hours).

**SocialCoins.** 10 coins for every verified hour (1 per 6 minutes). 15 coins = one chai, based on the first Shiv Ganga cleanup where 1.5 hours of work earned a sponsored ₹20 chai. The Me tab shows the balance and progress to the next chai. Redeeming at partner cafés is not built yet.

**Safety and content.** Report a spot or photo that shouldn't be there; reported content auto-hides
after enough reports. Daily limits stop spam.

**Share.** Any cleanup or group can be shared as text (WhatsApp, etc.) with the join link.

---

## 2. Organizer (any volunteer who creates a cleanup)

**Create.** From a spot: title, date and start time, duration (1–4 h), meeting point, max volunteers
(1–500), details. If you're in a group: *Organize as <group>* or *Just me*. Up to 5 cleanups a day.
The spot flips to *Cleanup planned*.

**Before the event.** See the volunteer roster (organizer only). Cancel if needed (the spot goes back
to *Needs cleaning*).

**Run it.**
1. **Take the before photo** from inside the area; this starts the cleanup (*Happening now*).
2. Volunteers check in and out as above.
3. **Take the after photo & finish**; the cleanup becomes *Completed*, the spot becomes *Cleaned*, and everyone's pending minutes become verified.
4. **Record what was collected**: kilos (approx.) and bags, editable for 48 hours. This feeds every participant's "Collected" number and the group's total.

**If it never happens.** A cleanup that was never started auto-closes 2 hours after its end time, and
the spot goes back to *Needs cleaning*.

---

## 3. Group member

Everything a volunteer has, plus:
- **Join a group** with its code during onboarding, on Edit profile, or by opening an invite link
  (`kona://join/CODE` or the web join page). One group per volunteer; switching groups is allowed.
- **Group banner** on the Me tab; tap for the group page.
- **Group filter** on the Cleanups tab: *Upcoming with <group>*.
- **Organize as the group**: the cleanup shows "With <group>" on cards and the event page, and counts toward the group's impact.
- **Leave the group** any time; your personal hours stay yours.

## 4. Group lead

Everything a member has, plus on the group page:
- **Invite**: share the code and link in one tap.
- **Make / remove lead** for any member.
- **Remove a member** from the group.
- **Run any cleanup organized under the group**, even one a member created: take the before/after photos, end it, see the roster, record kilos, cancel.

Leads can't create groups or change the group's name or code; that's the admin.

## 5. The group itself (e.g. Shiv Ganga Trust)

What the organisation gets without any extra login:
- A **group page** anyone in Kona can open: city, description, member count, verified hours (big),
  cleanups done, kilos collected, upcoming and past cleanups, member list with leads marked.
- A **join code** (4–12 letters/digits, e.g. SHIVGANGA) and a web join page to put on posters or WhatsApp.
- Volunteers keep individual profiles and hours; the group total is the sum of its members' verified work.

## 6. Superadmin (Kona team)

- **All cities** toggle on the Map and Cleanups tabs (volunteers see only their city / 25 km).
- **Admin dashboard**: spots (needs cleaning / planned / cleaned), upcoming / completed / lapsed cleanups, volunteers, verified hours, kilos, groups; every spot grouped by city.
- **Create groups** (name, city, code, description) and see every group's code.
- Can do anything a group lead can, in any group.

---

## Feature matrix

| Feature | Volunteer | Organizer | Group member | Group lead | Superadmin |
|---|:-:|:-:|:-:|:-:|:-:|
| Email-code sign-in, onboarding, profile | ● | ● | ● | ● | ● |
| Map of spots (25 km) | ● | ● | ● | ● | ● all cities |
| Report a spot (on site or remote) | ● | ● | ● | ● | ● |
| Join / leave a cleanup, reminders | ● | ● | ● | ● | ● |
| GPS check-in / check-out | ● | ● | ● | ● | ● |
| Verified hours, cleanups, kg on profile | ● | ● | ● | ● | ● |
| Create cleanup, roster, before/after photos, kilos, cancel | | ● | ● | ● | ● |
| Join group by code / link, group page, group filter | | | ● | ● | ● |
| Organize "as the group" | | | ● | ● | ● |
| Invite, promote/demote leads, remove members | | | | ● | ● |
| Create groups, admin dashboard, all cities | | | | | ● |
| Report content, share, delete own account | ● | ● | ● | ● | ● |

---

## Rules the server enforces (so the numbers can be trusted)

- Photos for a cleanup are taken **from inside the drawn area** and only **during the event**.
- Check-in opens **30 min before** start; check-out closes **2 h after** the scheduled end.
- Hours are verified only when **both** organizer photos exist.
- Kilos/bags can be edited only by the organizer and only within **48 h**.
- Limits per volunteer per day: **10 spots**, **5 cleanups**. Areas ≤ **2 km²**, paths ≤ **20 km**.
- Only the organizer, or a lead of the group the cleanup is under, sees the roster, takes the photos, records waste, or cancels.
- Coins come only from verified minutes. Kilos don't earn coins, because the organizer types them in.
- A spot with a cleanup on it can't be deleted. Reported content auto-hides.
- Group membership, lead status and admin status are set server-side; a cleanup can only be organized under the organizer's own group.

## Not in this release

- Google Play listing (APK direct download only for now); iOS build.
- SocialCoins redemption at partner cafés (coins are earned and shown; there is no spending yet).
- AI before/after verification and waste estimate.
- Hotspot map (places that get dirty again) and city-wide impact on the home screen.
- Push notifications (reminders are local to the phone).
- In-app chat; groups talk on WhatsApp and share Kona links.
