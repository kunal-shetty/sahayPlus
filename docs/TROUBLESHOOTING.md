# Troubleshooting

## Phone

**The medicine alarm doesn't ring.** Open **More** in the app and allow whatever
it lists. Check that the medicine has a time and that the alarm volume is up.
Some phones stop apps to save battery: set Sahay+ to "unrestricted" in the
phone's battery settings.

**Alerts arrive up to 15 minutes late.** Push isn't set up. See
[Notifications](NOTIFICATIONS.md).

**A change made on the phone isn't on the website.** It is waiting for a
connection. Open the app while online and it is sent.

**The app can't reach a local server.** On a cable, run
`adb reverse tcp:3000 tcp:3000` and build with `-PapiUrl=http://localhost:3000`.
On an emulator use `http://10.0.2.2:3000`.

**An alarm for a medicine added today didn't ring.** If it was added after its
time, it starts tomorrow.

## Website

**No notification pop-ups.** The browser may be blocking them: allow them for
the site, then turn them on under Settings. With no tab open, they need VAPID keys.

**Pages update only every few seconds.** Turn on Realtime for the tables listed
in [Deployment](DEPLOYMENT.md#database).

**"Waiting for approval."** The primary caregiver has to approve you under
Roles & status.

**The voice button says it is not configured.** Set `GROQ_API_KEY`.

## Development

**The build says a Supabase variable is missing.** Copy `web/.env.example` to
`web/.env` and fill it in. For tests, any value works.

**The build fails on `next/font`.** Building downloads the Nunito font from
Google. Check the connection and build again.

**Registering a phone or browser for push fails.** Run `database/push.sql`.

**Gradle can't find the SDK.** Set `ANDROID_HOME`, or create
`app/local.properties` with `sdk.dir=` and its path.
