# Security

Sahay+ stores health information, so please report problems privately.

## Reporting a problem

Use **Security > Report a vulnerability** on the GitHub repository. Please don't
open a public issue. If that button is missing, ask a maintainer through their
GitHub profile for a private way to talk, without giving details.

Tell us what you found, how to repeat it, and what someone could do with it.
Use only your own accounts and data. Don't open other people's data, and don't
send test alerts to real families.

The newest version on `main` is the one that gets fixes.

## How data is protected

- Supabase Auth keeps passwords. Every API route takes the caller from their
  access token, never from the request body.
- A person only sees care circles they belong to. A new caregiver sees nothing
  until the primary caregiver approves them.
- The browser can only read the database, limited by row level security. All
  writes go through the API, which checks permissions
  (`web/lib/server-auth.ts`).
- Sign-up, sign-in, care codes, sync and voice are rate-limited. The limits are
  kept in each server's memory, so with many servers they are looser.
- The Android app turns off backups, so its saved copy stays on the phone.

## Keys

| Key | May be public? |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `VAPID_PUBLIC_KEY` | Yes |
| Firebase app values in the Android build | Yes, they identify the app |
| `SUPABASE_SERVICE_ROLE_KEY` | **No.** It skips every database rule |
| `GROQ_API_KEY`, `VAPID_PRIVATE_KEY`, `FIREBASE_SERVICE_ACCOUNT` | **No** |

If a secret key leaks, replace it at its provider first, then redeploy.
