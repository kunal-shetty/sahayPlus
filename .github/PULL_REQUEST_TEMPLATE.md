## What changes, and why

## How I checked it

- [ ] Web: `npx tsc --noEmit` and `npm run test:unit`
- [ ] Web pages: `npm run test:e2e -- --project=chromium`
- [ ] Android: `./gradlew testDebugUnitTest lintDebug`

## Good to know

- [ ] It changes the database (say which script to run)
- [ ] It needs a new environment variable (added to `web/.env.example`)
- [ ] Screens changed (screenshots below, with made-up names)
