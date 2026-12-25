# Android app

Native Java 17 with XML layouts, in `app/`. It runs on Android 8 (API 26) and
newer. One app serves both sides and shows the right screens after sign-in.

## Build and run

You need JDK 17 or newer (CI uses 21) and the Android SDK.

```sh
cd app
./gradlew installDebug                                   # uses the live site
./gradlew installDebug -PapiUrl=http://10.0.2.2:3000     # emulator, local server
adb reverse tcp:3000 tcp:3000                            # phone on a cable, then:
./gradlew installDebug -PapiUrl=http://localhost:3000
```

A release build refuses an address that isn't `https://`.

## Where things are

All classes are in `app/app/src/main/java/com/sahayplus/app/`.

| Classes | What they do |
| --- | --- |
| `MainActivity`, `Screen`, `*Screen` | One activity that shows one screen at a time |
| `Api` | Signs in, talks to the server, keeps today's copy |
| `Outbox` | Actions waiting to be sent, in order |
| `Offline` | Applies those actions to the saved copy, so the screen is right at once |
| `Sync` | Sends and refreshes while the app is closed (WorkManager) |
| `Doses` | When a medicine rings and when it is late. No Android code, so it is easy to test |
| `Alarms`, `AlarmActivity` | Sets exact alarms and rings over the lock screen |
| `Notes`, `Push`, `PushService` | Notifications, from polling or Firebase |
| `Help` | SOS: a 10 second countdown, then location if allowed |
| `Jolts`, `Check` | Notices a possible fall and asks "Are you okay?" |
| `Voice` | Records up to 8 seconds of "I took it" |

## Alarm times

| Minutes after the time | Receiver's phone | Caregiver's phone |
| --- | --- | --- |
| 0 to 2 | Rings softly | |
| 15 to 20 | Rings louder, and tells the server | Gets "not taken yet" |
| 30 | | Checks by itself and warns |
| 180 | Takes the reminder off the screen | |

"Remind me later" waits 10 minutes. The numbers are at the top of `Doses.java`.
The 15 minutes must match `MISSED_AFTER_MIN` in `web/lib/record.ts`.

## Permissions

| Permission | Why |
| --- | --- |
| Notifications | Reminders and alerts |
| Exact alarms, full screen, vibrate | Ring on time over the lock screen |
| Run at start-up | Set the alarms again after a restart |
| Microphone | Saying "I took it"; optional |
| Location | Sent with an SOS; optional |

## Tests

```sh
./gradlew testDebugUnitTest lintDebug
```

`DosesTest` covers ringing and late doses. `OfflineTest` covers changes made
without a connection. Alarms, restarts and screens need a real phone.
