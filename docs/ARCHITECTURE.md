# Architecture

```mermaid
flowchart LR
  R[Care receiver<br/>Android app] -->|"GET /api/home<br/>POST /api/sync"| API
  C[Caregiver<br/>Android app] -->|"GET /api/home<br/>POST /api/sync"| API
  W[Caregiver<br/>web app] -->|REST| API
  API[Next.js API on Vercel] -->|service role| DB[(Supabase<br/>Postgres and Auth)]
  DB -.->|Realtime, read only| W
  API -->|speech to text| G[Groq]
  API -->|push| P[Firebase and Web Push]
  P -.-> R & C & W
```

One Next.js project holds the website and the API that both apps use.

## Main ideas

**The server decides.** All rules about who may do what are in
`web/lib/server-auth.ts`. Doses, check-ins, messages and alerts sent by the phone
are recorded in `web/lib/record.ts`.

**The phone works without the server.** An alarm must ring even with no signal,
so the Android app keeps today's data and sets its own alarms.

**Sending twice is harmless.** The phone gives each action an id before sending
it. If the answer gets lost it sends the action again, and the server recognises it.

**Saved first, pushed second.** Each notification is a row in the database. Push
only makes it arrive sooner, and phones also collect new rows by themselves.

**One time zone.** Days and medicine times are in Indian time (Asia/Kolkata) on
the server and in both apps, whatever the device is set to.

## Care circles

A circle has one care receiver and any number of caregivers. One of them is the
primary caregiver, who manages medicines, contacts and the team. The full table
is in [Database and API](BACKEND_SCHEMA.md#2b-care_members).

## What happens to a dose

```mermaid
sequenceDiagram
  participant P as Receiver's phone
  participant S as Server
  participant C as Caregivers
  Note over P: Alarm rings on time, offline too
  P->>P: "I took it" is saved on the phone
  P->>S: POST /api/sync, now or once online
  S->>S: Records the dose and the timeline event
  C->>S: Next refresh shows it as taken
  Note over P,S: 15 minutes late: the phone reports it
  S->>C: "Not taken yet"
  Note over C: 30 minutes late: a caregiver's phone checks by itself
```

## How fresh is it?

| Where | How it updates |
| --- | --- |
| Website, open | Every 3 seconds, and at once with Supabase Realtime |
| Android, open | Every 20 seconds, and at once with push |
| Android, closed | About every 15 minutes, and at once with push |
| Browser, closed | Only with push |

## Limits to know about

- Rate limits are kept in memory, so each server counts for itself.
- Falls are only noticed while the receiver has the app open.
- A caregiver's phone can only warn at 30 minutes about medicines it already knows.
