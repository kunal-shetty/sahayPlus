# Sahay+

A medicine routine shared by one family. The care receiver sees one medicine at
a time and confirms it by tapping or saying "I took it". Caregivers see the day
update live, get told when a dose is late, and are alerted by SOS.

Care receivers and caregivers both use the Android app. Caregivers can also use
the web app; care receivers can't.

The web app and API are Next.js, React, Tailwind CSS and Supabase. The Android
app is native Java. Voice uses Groq.

## Folders

| Folder | What is in it |
| --- | --- |
| `web/` | The caregiver web app, the API for both apps, and tests |
| `app/` | The native Android app for care receivers and caregivers |
| `landing/` | The static marketing page |
| `database/` | Supabase schema, reset and seed scripts |
| `docs/` | Backend schema and testing roadmap |
| `demo-video/` | The demo video, made with Remotion |

## Web app setup

You need Node 22.12 or newer and a Supabase project.

1. Put your keys in `web/.env`: `NEXT_PUBLIC_SUPABASE_URL`,
   `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and
   `GROQ_API_KEY` for voice. `NEXT_PUBLIC_DEMO_MODE=true` is optional and shows
   the test alarm and simulated alert buttons in a production build.
2. In the Supabase SQL editor run `database/full-reset.sql`.
   **It wipes all app data** (sign-in accounts are kept).
3. Turn on Supabase Realtime for `notifications`, `timeline_events`,
   `medications`, `medication_logs`, `wellness_entries` and `handovers`. The
   scripts don't do this. Without it the app still refreshes every 3 seconds,
   but notification pop-ups don't arrive.
4. In `web/`, run `npm ci`, then `npm run dev`, and create accounts at `/login`.

For a project that already has data, run `database/push.sql` instead of step 2.
It adds what notifications need and deletes nothing. Run it before deploying.

### Demo data

`database/seed-oct15-nov1.sql`, then `database/seed-nov2.sql`, fill in a demo
family. They only work in the original demo project, because they expect its
three sign-in accounts (fixed user ids) to exist already.

Demo logins (password `Sahay@2026`, set by the first seed file):
`harsh@gmail.com` (care receiver), `kunal@gmail.com` (primary caregiver),
`sakshi@gmail.com` (caregiver).

## Accounts and care teams

- Sign in with email and password (Supabase Auth).
- A care receiver gets a 6-character care code. The first caregiver to enter it
  becomes the primary caregiver. Anyone after that joins once the primary
  approves them at `/caregiver/roles`.
- A caregiver can look after several people and switch between them on the
  dashboard.
- Only the primary caregiver can change medicines, contacts, handovers and the
  care team, and they can pass the primary role on. `docs/BACKEND_SCHEMA.md` has the full permission table.

## Screens

| Route | For | What it does |
| --- | --- | --- |
| `/dashboard` | Caregiver | Alerts, today's medicines, check-in, recent activity |
| `/caregiver/*` | Caregiver | Messages, emergency contacts, timeline, analytics, notes, wellness, history, doctor summary, pharmacist, roles |
| `/login`, `/care-code`, `/onboarding` | Caregiver | Accounts and linking |
| `/get-app` | Care receiver | Sends them to the Android app |

SOS alerts the caregivers. It does not call emergency services by itself; it
shows buttons to phone a contact or 112.

## Android app

Open `app/` in Android Studio, or run `./gradlew assembleDebug` inside it. It
talks to the live site unless you give it another address:

The care receiver's screens are for older people: large type that also follows the
phone's text size, tall buttons, one main action, and a question before a dose that
isn't due for over an hour. `IntroScreen.java` is the introduction, shown once.

```sh
./gradlew installDebug -PapiUrl=http://10.0.2.2:3000   # emulator
```

How it works:

- `GET /api/home` brings everything for today. The phone keeps it, so screens
  and medicine alarms work offline (`Api.java`).
- Everything a person does is saved on the phone first, then sent in order to
  `POST /api/sync` (`Outbox.java`). Android sends it later if there is no
  connection, even if the app is closed (`Sync.java`).
- The receiver's phone rings when a dose is due, rings louder at 15 minutes and
  tells the server. A caregiver's phone checks at 30 minutes in case the
  receiver's phone is off (`Doses.java`, `Alarms.java`).
- Hard jolts are only noticed while the receiver has the app open.

## Notifications

The server creates every notification (`web/lib/push.ts`). Push is optional:
without it a closed Android app asks for news about every 15 minutes, and
browsers show nothing while Sahay+ is closed. To turn it on:

1. **Browsers.** Run `npx web-push generate-vapid-keys` in `web/` and set
   `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` (your site's
   address or `mailto:` address) on the server. Caregivers turn notifications
   on in the dashboard settings.
2. **Android.** Create a Firebase project with an Android app called
   `com.sahayplus.app`. Create a service account key and set its whole JSON as
   `FIREBASE_SERVICE_ACCOUNT` on the server. Put the app's values in
   `~/.gradle/gradle.properties` and build again:

   ```properties
   firebaseAppId=...
   firebaseApiKey=...
   firebaseProjectId=...
   firebaseSenderId=...
   ```

## Deployment

On Vercel, the project's Root Directory must be `web`.

## Tests

Run these inside `web/`:

```sh
npx tsc --noEmit
npm run test:unit
npx playwright install chromium   # first time only
npm run test:e2e -- --project=chromium
```

The end-to-end tests start the dev server themselves and mock the API, so they
don't need a database, but the Supabase variables must be set (any value works).
Without `--project`, they also run twice in Microsoft Edge.

For Android, inside `app/`:

```sh
./gradlew testDebugUnitTest lintDebug
```
