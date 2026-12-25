# Deployment

## Database

1. Create a Supabase project.
2. In its SQL editor, run the right script from `database/`:

   | Script | When | Deletes data? |
   | --- | --- | :---: |
   | `full-reset.sql` | New project | **Yes, all app data** |
   | `push.sql` | Existing project without `push_devices` | No |
   | `schema.sql` | To read, or for an empty database | No |
   | `reset.sql` | To start again; run `schema.sql` straight after | **Yes** |
   | `seed-*.sql` | Demo family, in the original demo project only | Adds data |

3. Turn on Realtime for `notifications`, `timeline_events`, `medications`,
   `medication_logs`, `wellness_entries` and `handovers`.

## Website and API

1. Import the repository into Vercel and set **Root Directory** to `web`.
2. Add the variables from [`web/.env.example`](../web/.env.example).
3. Deploy.

If Vercel is connected to the repository, **every push to `main` goes live**.
Run database scripts first, because new code may need the new tables.

## Android release

1. Raise `versionCode` and `versionName` in `app/app/build.gradle`.
2. If your site isn't the default one, pass `-PapiUrl=https://your-site`.
3. Set the Firebase values, as in [Notifications](NOTIFICATIONS.md).
4. Build and sign it in Android Studio: **Build > Generate Signed App Bundle or
   APK**. From the command line, `./gradlew assembleRelease` makes an unsigned APK.

Back up the signing key somewhere safe, and never commit it. Without it you
can't update the app for people who already installed it.

## Before real families use it

- [ ] `database/push.sql` has been run
- [ ] Push works on a locked phone ([how to check](NOTIFICATIONS.md#check-that-it-works))
- [ ] An alarm rings with the phone locked and offline, and after a restart
- [ ] An SOS reaches every caregiver
- [ ] Demo accounts are gone, or their passwords have been changed
- [ ] `NEXT_PUBLIC_DEMO_MODE` is not `true`
- [ ] You have a way to back up the database
