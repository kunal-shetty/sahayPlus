# Notifications

The server creates every notification in `web/lib/push.ts`: it saves a row, then
pushes it. If push fails or isn't set up, the row is still there and the Android
app collects it.

The medicine alarm on the receiver's phone is separate. The phone sets it
itself, so it needs neither push nor a connection.

## Who is told

| What happened | Who is told |
| --- | --- |
| A dose is taken, or someone corrects one | The other caregivers |
| A dose is 15 minutes late | Caregivers, once per medicine per day |
| SOS | Every other caregiver in the circle |
| No answer to "Are you okay?" for 5 minutes | Caregivers |
| The receiver checks in with how they feel | Caregivers |
| The SOS is ended, or the safety check is answered | Everyone else in the circle |
| A medicine is running low | Caregivers |
| A new message | Everyone else in the circle |

A change to the medicines also sends a silent message, so the receiver's phone
updates its alarms.

## Without push

A closed Android app asks for news about every 15 minutes, which is the most
often Android allows. A browser shows nothing while Sahay+ is closed. **Set up
push before anyone relies on SOS.**

## Turn on browser push

1. In `web/`, run `npx web-push generate-vapid-keys`.
2. Set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` (your site's
   address, or a `mailto:` address) on the server, and redeploy.
3. Each caregiver turns notifications on under Settings on the dashboard.

Changing the keys later signs every browser out of push.

## Turn on Android push

1. Create a Firebase project and add an Android app named `com.sahayplus.app`.
2. Create a service account key. Set its whole JSON as
   `FIREBASE_SERVICE_ACCOUNT` on the server, and redeploy.
3. Put the app's values in `~/.gradle/gradle.properties` and build the app again:

   ```properties
   firebaseAppId=...
   firebaseApiKey=...
   firebaseProjectId=...
   firebaseSenderId=...
   ```

## Check that it works

1. Sign in as a caregiver on one device and as the receiver on another.
2. Close the caregiver's app and lock the phone.
3. Send a message from the receiver. It should arrive within seconds.
4. Repeat with an SOS, and tell the family first that it is a test.
