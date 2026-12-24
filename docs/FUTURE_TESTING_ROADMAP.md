# Testing roadmap

What the tests cover today, and what is worth adding next.

## Covered now

| Layer | Runner | Tests | Covers |
| --- | --- | :---: | --- |
| Unit | Vitest (`web/tests/unit/`) | 47 | API authorization, voice matching (including Hindi), overdue timing, refill countdown, medicine metadata |
| End-to-end | Playwright (`web/tests/e2e/`) | 38 | Onboarding, sign-in, care code linking, most caregiver pages, dose alarm, wellness, messages, safety check, SOS, day closure, role redirects |

The end-to-end tests mock the API (`web/tests/e2e/helpers/mock-api.ts`), so they
don't exercise the real routes or the database.

## Still to add

### Care code linking

Related: `web/app/care-code/page.tsx`, `web/app/api/care-relationships/link/route.ts`

- A wrong code shows "No care receiver found with that code. Please check and try again."
- A second caregiver sees a pending notice and no care data until approved.
- The primary caregiver approves, declines, removes and promotes caregivers.
- A care receiver replaces their code and the old one stops working.

### Analytics

Related: `web/app/caregiver/analytics/page.tsx`, `web/lib/overdue-utils.ts`

- The 7-day chart shows the right percentage for each day.
- A missed dose lowers that day only.
- The streak grows after consecutive complete days.

### Late doses

Related: `web/app/care-receiver/page.tsx`, `web/app/dashboard/page.tsx`, `web/lib/overdue-utils.ts`

- 15 minutes after the scheduled time, the care receiver's open app notifies caregivers once.
- 30 minutes after it, the dashboard shows the dose as late.
- Acknowledging the alert hides it for the rest of the day.

### Timeline and history

Related: `web/app/caregiver/timeline/page.tsx`, `web/app/caregiver/history/page.tsx`

- Neither page has a test yet: check that events list correctly and that filters and search work.

### Handover

Related: `web/app/caregiver/roles/page.tsx`, `web/app/api/handover/`

- A handover ends by itself after its end date.
- Caregivers who are not primary cannot start or end one.

### Safety check

Related: `web/components/care-receiver/safety-check-prompt.tsx`, `web/app/api/safety-check/`

- An ignored prompt escalates to the caregiver after 5 minutes.

### Doctor summary

Related: `web/app/caregiver/doctor-prep/page.tsx`

- The 7, 14 and 30 day ranges change the figures.
- The print layout hides the navigation.

### Accessibility

Related: `web/app/care-receiver/page.tsx`, `web/components/care-receiver/intake-alarm-modal.tsx`

- Light, dark and automatic night mode on the care receiver screen.
- Buttons on the care receiver screen are at least 48px high.
- Text contrast is at least 4.5:1.

### Real database

Run a small set of tests against a separate Supabase test project, to cover the
API routes and row level security. This needs its own Playwright config, which
does not exist yet.

## Running the tests

```sh
npm run test:unit                        # unit tests once
npm test                                 # unit tests in watch mode
npm run test:e2e -- --project=chromium   # end-to-end, headless
npm run test:e2e:ui                      # end-to-end, Playwright UI
npm run test:all                         # both; also needs Microsoft Edge
```
