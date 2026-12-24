# Sahay+

A medicine routine shared by one family. The care receiver sees one medicine at
a time and confirms it by tapping or saying "I took it". Caregivers see the day
update live, get told when a dose is late, and are alerted by SOS.

Built with Next.js, React, Tailwind CSS and Supabase. Voice uses Groq.

## Setup

You need Node 22.12 or newer and a Supabase project.

1. Put your keys in `.env`: `NEXT_PUBLIC_SUPABASE_URL`,
   `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and
   `GROQ_API_KEY` for voice. `NEXT_PUBLIC_DEMO_MODE=true` is optional and shows
   the test alarm and simulated alert buttons in a production build.
2. In the Supabase SQL editor run `supabase/full-reset.sql`.
   **It wipes all app data** (sign-in accounts are kept).
3. Turn on Supabase Realtime for `notifications`, `timeline_events`,
   `medications`, `medication_logs`, `wellness_entries` and `handovers`. The
   scripts don't do this. Without it the app still refreshes every 3 seconds,
   but notification pop-ups don't arrive.
4. Run `npm ci`, then `npm run dev`, and create accounts at `/login`.

### Demo data

`supabase/seed-oct15-nov1.sql`, then `supabase/seed-nov2.sql`, fill in a demo
family. They only work in the original demo project, because they expect its
three sign-in accounts (fixed user ids) to exist already.

Known issue: both files insert `notifications` rows without the required `type`
column, so on the current schema they fail and roll back.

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
| `/care-receiver` | Care receiver | Next medicine, voice intake, check-in, messages, SOS |
| `/dashboard` | Caregiver | Alerts, today's medicines, check-in, recent activity |
| `/caregiver/*` | Caregiver | Messages, emergency contacts, timeline, analytics, notes, wellness, history, doctor summary, pharmacist, roles |
| `/login`, `/care-code`, `/onboarding` | Everyone | Accounts and linking |

SOS alerts the caregiver app. It does not call emergency services by itself; it
shows buttons to phone a contact or 112.

## Tests

```sh
npx tsc --noEmit
npm run test:unit
npx playwright install chromium   # first time only
npm run test:e2e -- --project=chromium
```

The end-to-end tests start the dev server themselves and mock the API, so they
don't need a database, but the Supabase variables must be set (any value works).
Without `--project`, they also run twice in Microsoft Edge.

## Folders

- `app/`, `components/`, `hooks/`, `lib/`: the web app and its API routes
- `supabase/`: schema, reset and seed scripts
- `landing-page/`: static marketing page
- `tests/`: Vitest unit tests and Playwright end-to-end tests
- `docs/`: backend schema and testing roadmap
