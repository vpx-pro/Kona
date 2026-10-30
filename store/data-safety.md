# Play Console Data safety form answers for Kona

**Does your app collect or share any of the required user data types?** Yes

**Is all of the user data collected by your app encrypted in transit?** Yes

**Do you provide a way for users to request that their data is deleted?** Yes (in-app, Me tab, "Delete account")

**Does your app follow the Families policy?** No (not targeting children)

## Data types

For every row: Collected = Yes, Shared = No, Processed ephemerally = No, Required or optional as noted.

| Category | Data type | Required? | Purposes |
|---|---|---|---|
| Location | Precise location | Required for check-in; optional for browsing | App functionality |
| Personal info | Name | Required | App functionality |
| Personal info | Email address | Required | App functionality, Account management |
| Personal info | Phone number | Optional | App functionality |
| Personal info | Address (city only) | Required | App functionality |
| Photos and videos | Photos | Optional | App functionality |
| App activity | Other user-generated content (spot descriptions, cleanup titles, reports) | Optional | App functionality |
| App activity | Other actions (check-in/out times, cleanups joined) | Required | App functionality |

## Not collected

Financial info, health and fitness, messages, audio, files and docs, calendar, contacts, web browsing, app info and performance, device or other IDs, approximate location (we use precise only), ethnicity, political or religious beliefs, sexual orientation.

## Notes for the form

- Location is used only in the foreground. Answer "No" to background location.
- Photos are uploaded to our servers (Supabase, Mumbai region). They are visible to other users, but this is "collected", not "shared", because no third party receives them for their own purposes.
- Email is also sent to Brevo to deliver the sign-in code. Brevo is a processor acting on our behalf, so this does not count as "shared" under Play's definition.
- No data is used for advertising, analytics, or personalisation.
