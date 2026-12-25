# Privacy

What the software stores and where it goes. This describes the code. It is not a
legal privacy policy: whoever runs Sahay+ for real families needs their own.

## What is stored

| Data | Who can see it |
| --- | --- |
| Name, email, role | The person and their care circle |
| Medicines, doses, supply, pill photos | The care circle |
| How the person feels, and notes | The care circle |
| Messages, including a location sent with an SOS | The care circle |
| Emergency and pharmacist contacts | The care circle |
| Alerts and safety checks | The care circle |
| Push addresses of phones and browsers | The server only |

A caregiver who is waiting for approval sees none of it.

## Where it goes

| Service | What it gets |
| --- | --- |
| Supabase | Everything above, and passwords in hashed form |
| Vercel | Requests to the website and API, and page view statistics |
| Groq | Voice recordings and the text of what was said, only when someone uses voice |
| Google Firebase and browser push services | The text of notifications, if push is on |
| WhatsApp, email, phone | Only what a caregiver chooses to share or call |

## On the device

The Android app keeps today's data and the sign-in on the phone, in storage
other apps can't read, and leaves it out of backups. The website keeps the
sign-in and some settings in the browser.

- **Location** is read only when an SOS is sent, and only if it was allowed. It
  is saved as a message in the conversation.
- **The microphone** records only after someone taps the voice button.
- **Movement** is checked on the phone while the receiver has the app open. The
  readings are not sent.

## Not there yet

- No button deletes an account or exports all its data. Whoever runs the
  database has to do it.
- Nothing is deleted automatically with age. Care notes leave their page after
  7 days but stay in the database.
