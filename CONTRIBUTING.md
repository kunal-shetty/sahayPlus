# Contributing

Bug reports, ideas and pull requests are welcome.

## Set up

Follow [Getting started](README.md#getting-started). You can work on the web
pages without a database: the end-to-end tests mock the API.

## Before you open a pull request

Run what matches your change. CI runs the type check, unit tests, build and
Android checks again.

```sh
# in web/
npx tsc --noEmit
npm run test:unit
npm run test:e2e -- --project=chromium

# in app/
./gradlew testDebugUnitTest lintDebug
```

## How we write code

- **Permissions belong on the server.** Every API route checks the caller with
  the helpers in `web/lib/server-auth.ts`. Hiding a button is not a permission.
- **Never trust an id from the request.** The caller comes from the access token.
- **What the phone sends must be safe to repeat.** It resends when a connection
  drops, so a repeat must not record or alert twice.
- **One place for shared looks.** Buttons, fields, cards and page widths are in
  `web/components/caregiver/ui.tsx`; Android styles are in
  `app/app/src/main/res/values/`.
- **Design for older eyes and hands.** Read [the design guide](docs/DESIGN.md).
  Use icons, not emoji.
- Comments say why, not what.

## Commits

Keep each commit to one small change, with a
[conventional](https://www.conventionalcommits.org) message:

```
fix(web): show new messages without a reload
```

Common scopes are `web`, `app`, `database`, `docs` and `landing`.

Never commit keys, `.env` files or real people's health data. Use made-up names
in tests and screenshots.

## Database changes

Change `database/schema.sql`, make the same change in `database/full-reset.sql`,
and add a script that upgrades an existing project without deleting anything,
as `database/push.sql` does. Update [the schema guide](docs/BACKEND_SCHEMA.md).

By contributing you agree that your work is under the [MIT License](LICENSE).
