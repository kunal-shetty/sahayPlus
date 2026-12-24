# Sahay+ Backend Database Schema

The tables, permissions and API routes behind Sahay+. The source of truth is
`database/schema.sql` for tables and `web/app/api/` for routes.

The browser can only read, and only its own circles (row level security). Every
write goes through an API route, which uses the service role key and checks
permissions in `web/lib/server-auth.ts`.

---

## Database Tables

### 1. `users`

One row per account. `id` is the same as in Supabase `auth.users`.

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID | Primary key |
| `email` | CITEXT | Unique, case-insensitive |
| `phone` | VARCHAR(20) | Phone number |
| `name` | VARCHAR(100) | Display name |
| `nickname` | VARCHAR(100) | Name displayed to Caregiver/Care-receiver |
| `role` | ENUM | `caregiver`, `care_receiver`, `pharmacist` (sign-up only offers the first two) |
| `care_code` | VARCHAR(6) | Unique code caregivers enter to link; care receivers only |
| `prefer_voice_confirm` | BOOLEAN | Voice confirmation mode |
| `push_token` | TEXT | Not used yet |
| `created_at` | TIMESTAMP | Account creation time |
| `updated_at` | TIMESTAMP | Last update time |

---

### 2. `care_relationships`

The "care circle": exactly one per care receiver. Every caregiver in it is
listed in `care_members` (2b).

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID | Primary key |
| `caregiver_id` | UUID | FK → users. The **primary** caregiver (kept in sync with `care_members`) |
| `care_receiver_id` | UUID | FK → users, **unique** |
| `caregiver_status` | ENUM | `active`, `away`, `independent` |
| `away_until` | TIMESTAMP | When caregiver returns |
| `independent_times` | ENUM[] | `morning`, `afternoon`, `evening`. Times care receiver manages alone |
| `current_streak` | INTEGER | Current consecutive days |
| `longest_streak` | INTEGER | Best streak |
| `total_days_tracked` | INTEGER | Total days using app |
| `created_at` | TIMESTAMP | Relationship start date |

---

### 2b. `care_members`

Many caregivers per care receiver, and many care receivers per caregiver.

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID | Primary key |
| `care_relationship_id` | UUID | FK → care_relationships |
| `user_id` | UUID | FK → users (a caregiver) |
| `member_role` | ENUM | `primary`, `member` (one primary per circle) |
| `status` | ENUM | `pending` (waiting for approval), `active` |
| `approved_by` | UUID | FK → users |
| `approved_at` | TIMESTAMP | |
| `created_at` | TIMESTAMP | |

Unique on (`care_relationship_id`, `user_id`).

**Who can do what**

| Action | Care receiver | Primary caregiver | Caregiver (member) |
|--------|:---:|:---:|:---:|
| See the circle's data | Yes | Yes | Yes |
| Mark doses, message, add notes, wellness, SOS | Yes | Yes | Yes |
| Delete a note | own | any | own |
| Close the day, set caregiver status and independent times | | Yes | Yes |
| Add / edit / delete medicines | | Yes | |
| Update refill count, pharmacist note | | Yes | Yes |
| Add / remove emergency and pharmacist contacts | | Yes | |
| Start / end a handover | | Yes | |
| Approve, remove, promote caregivers | | Yes | |
| Leave the care team | | (hand over primary first) | Yes |

A pending caregiver sees nothing until approved.

---

### 3. `medications`

Medication definitions and settings.

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID | Primary key |
| `care_relationship_id` | UUID | FK → care_relationships |
| `name` | VARCHAR(100) | Medication name |
| `dosage` | VARCHAR(50) | Dosage (e.g., "500mg") |
| `time_of_day` | ENUM | `morning`, `afternoon`, `evening` |
| `time` | TIME | Time of day |
| `notes` | TEXT | General notes |
| `simple_explanation` | TEXT | Human-friendly explanation |
| `refill_days_left` | INTEGER | Days until refill needed |
| `pharmacist_note` | TEXT | Note from pharmacist |
| `is_active` | BOOLEAN | Currently prescribed |
| `created_at` | TIMESTAMP | When added |
| `updated_at` | TIMESTAMP | Last update |

---

### 4. `medication_logs`

Daily medication taken/skipped records.

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID | Primary key |
| `medication_id` | UUID | FK → medications |
| `date` | DATE | The date |
| `taken` | BOOLEAN | Was it taken? |
| `taken_at` | TIMESTAMP | When it was taken |
| `marked_by` | UUID | FK → users (who marked it) |
| `streak` | INTEGER | Consecutive days at logging time |
| `created_at` | TIMESTAMP | Log creation time |

Unique on (`medication_id`, `date`): one log per medicine per day, so a
double tap can't record a dose twice.

---

### 5. `timeline_events`

Shared activity timeline.

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID | Primary key |
| `care_relationship_id` | UUID | FK → care_relationships |
| `type` | ENUM | Event type (see below) |
| `medication_id` | UUID | FK → medications (optional) |
| `note` | TEXT | Additional context |
| `actor_id` | UUID | FK → users |
| `actor_type` | ENUM | `caregiver`, `care_receiver`, `pharmacist` |
| `created_at` | TIMESTAMP | Event time |

**Event Types:**
- `medication_taken`, `medication_skipped`
- `dose_changed`, `medication_added`, `medication_removed`
- `refill_noted`, `note_added`, `check_in`
- `day_closed`, `wellness_logged`
- `voice_confirmed`, `message_sent`
- `safety_check_triggered`, `safety_check_dismissed`, `safety_check_escalated`
- `fine_check_in`, `help_requested`
- `handover_started`, `handover_ended`
- `routine_changed`

---

### 6. `contextual_notes`

Notes linked to either a medication or a day, never both.

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID | Primary key |
| `care_relationship_id` | UUID | FK → care_relationships |
| `text` | TEXT | Note content |
| `linked_type` | ENUM | `medication` or `day` |
| `linked_medication_id` | UUID | FK → medications (optional) |
| `linked_date` | DATE | Specific date (optional) |
| `created_at` | TIMESTAMP | Note creation time |
| `created_by` | UUID | FK → users |

---

### 7. `day_closures`

End-of-day summaries. Unique on (`care_relationship_id`, `date`).

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID | Primary key |
| `care_relationship_id` | UUID | FK → care_relationships |
| `date` | DATE | The date |
| `closed_at` | TIMESTAMP | When day was closed |
| `all_taken` | BOOLEAN | Were all meds taken? |
| `total_meds` | INTEGER | Total medications that day |
| `taken_count` | INTEGER | How many were taken |
| `closed_by` | UUID | FK → users |

---

### 8. `wellness_entries`

Daily wellness check-ins.

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID | Primary key |
| `care_relationship_id` | UUID | FK → care_relationships |
| `user_id` | UUID | FK → users |
| `date` | DATE | The date |
| `level` | ENUM | `great`, `okay`, `not_great` |
| `note` | TEXT | Optional note |
| `created_at` | TIMESTAMP | Entry time |

---

### 9. `messages`

Care messages between users.

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID | Primary key |
| `care_relationship_id` | UUID | FK → care_relationships |
| `from_user_id` | UUID | FK → users |
| `text` | TEXT | Message content |
| `is_read` | BOOLEAN | Read by a recipient |
| `created_at` | TIMESTAMP | Sent time |

---

### 10. `emergency_contacts`

Emergency contact information per care relationship.

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID | Primary key |
| `care_relationship_id` | UUID | FK → care_relationships |
| `name` | VARCHAR(100) | Contact name |
| `relationship` | VARCHAR(50) | e.g., "Family Doctor", "Hospital" |
| `phone` | VARCHAR(20) | Phone number |
| `is_primary` | BOOLEAN | Primary contact? |
| `created_at` | TIMESTAMP | When added |

---

### 11. `pharmacist_contacts`

Pharmacy information per care relationship.

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID | Primary key |
| `care_relationship_id` | UUID | FK → care_relationships |
| `name` | VARCHAR(100) | Pharmacy name |
| `phone` | VARCHAR(20) | Phone number |
| `address` | TEXT | Address |
| `last_refill_confirm` | TIMESTAMP | Last refill pickup |
| `note` | TEXT | Notes (e.g., "Ask for Mr. Sharma") |
| `created_at` | TIMESTAMP | When added |

---

### 12. `handovers`

Temporary care handover records.

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID | Primary key |
| `care_relationship_id` | UUID | FK → care_relationships |
| `from_caregiver_id` | UUID | FK → users |
| `to_person_name` | VARCHAR(100) | Can be non-registered user |
| `start_date` | TIMESTAMP | Handover start |
| `end_date` | TIMESTAMP | Handover end |
| `is_active` | BOOLEAN | Currently active? |
| `created_at` | TIMESTAMP | When created |

---

### 13. `safety_checks`

Safety check events and escalations.

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID | Primary key |
| `care_relationship_id` | UUID | FK → care_relationships |
| `status` | ENUM | `pending_check`, `escalating`, `idle` (resolved) |
| `triggered_at` | TIMESTAMP | When triggered |
| `resolved_at` | TIMESTAMP | When resolved |
| `escalated_to` | UUID | FK → users (optional) |

---

### 14. `notifications`

In-app notifications. No push service is connected.

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID | Primary key |
| `user_id` | UUID | FK → users |
| `type` | ENUM | Notification type |
| `title` | VARCHAR(200) | Notification title |
| `body` | TEXT | Notification body |
| `created_at` | TIMESTAMP | When created |
| `sent_at` | TIMESTAMP | When sent |
| `dedupe_key` | TEXT | Optional; unique per user, so a missed dose is only told once |

**Notification Types:**
- `medication_reminder`
- `refill_warning`
- `safety_alert`
- `wellness_reminder`
- `message`
- `check_in_suggestion`
- `medication_taken`

### 15. `push_devices`

Phones and browsers that get notifications. Only the API can read it.

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID | Primary key |
| `user_id` | UUID | Who is signed in there |
| `kind` | TEXT | `android` or `web` |
| `address` | TEXT | Firebase token or web push endpoint; unique |
| `keys` | JSONB | Web push only |
| `updated_at` | TIMESTAMP | Last registered |

---

## API Endpoints

Paths are under `/api`. Every endpoint except `/auth/register`, `/auth/session` and `GET /push` needs `Authorization: Bearer <Supabase
access token>`. The caller is always taken from that token, never from the
request body, and every endpoint checks the caller belongs to the care
circle it touches (`web/lib/server-auth.ts`). The web app signs in directly
against Supabase Auth (`supabase.auth.signInWithPassword`); the Android app uses `/auth/session`.

### Authentication
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/auth/register` | Create account (email, password, name, role); rate-limited |
| POST | `/auth/session` | Android: `login`, `refresh` and `logout`; rate-limited |
| GET | `/auth/me` | Current user and all their care circles |
| POST | `/care-code/regenerate` | Care receiver gets a new care code |

### Android app
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/home` | Today for each care circle, in one answer |
| POST | `/sync` | What a person did, oldest first: doses, missed doses, check-ins, messages, SOS, safety checks. Safe to repeat |

### Care Relationships
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/care-relationships` | List my care circles |
| POST | `/care-relationships/link` | Caregiver enters a care code (first = primary, later = pending); rate-limited |
| GET | `/care-relationships/:id` | Circle, receiver, primary caregiver, my access |
| PATCH | `/care-relationships/:id` | Caregiver status, independent times (caregivers only) |
| GET | `/care-relationships/:id/members` | Care team |
| PATCH | `/care-relationships/:id/members/:userId` | `approve` or `make_primary` (primary only) |
| DELETE | `/care-relationships/:id/members/:userId` | Remove / decline (primary) or leave (self) |

### Medications
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/medications` | List medications |
| POST | `/medications` | Add medication |
| GET | `/medications/:id` | Get medication |
| PATCH | `/medications/:id` | Update medication |
| DELETE | `/medications/:id` | Remove medication |
| POST | `/medications/:id/take` | Mark as taken |
| POST | `/medications/:id/skip` | Mark as skipped; on a dose already taken, makes it due again |
| GET | `/medication-logs` | Dose logs for a circle, optionally for one date |

### Timeline & Notes
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/timeline` | Fetch timeline |
| POST | `/timeline` | Add an event (only types without their own route) |
| PATCH | `/timeline` | Mark help requests as resolved |
| POST | `/notes` | Add contextual note |
| GET | `/notes` | List notes |
| DELETE | `/notes/:id` | Remove note (author or primary) |

### Wellness & Day Closure
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/wellness` | Log wellness |
| GET | `/wellness` | Get wellness history |
| POST | `/day/close` | Close the day (caregivers only) |
| GET | `/day/history` | Day closure history |

### Messages
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/messages` | Get messages |
| POST | `/messages` | Send message |
| PATCH | `/messages/:id/read` | Mark a received message as read |

### Safety & Contacts
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/emergency-contacts` | List contacts |
| POST | `/emergency-contacts` | Add contact |
| DELETE | `/emergency-contacts/:id` | Remove contact |
| GET | `/pharmacist-contacts` | List pharmacist contacts |
| POST | `/pharmacist-contacts` | Add pharmacist contact |
| DELETE | `/pharmacist-contacts?id=` | Remove pharmacist contact |

### Handover
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/handover/start` | Start handover |
| POST | `/handover/end` | End handover |
| GET | `/handover/current` | Get active handover |

### Notifications
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/notifications` | My notifications |
| GET | `/push` | Key a browser needs for push, or null |
| POST | `/push` | Register this phone or browser |
| DELETE | `/push` | Stop push on one device |

### Voice
All use Groq, need `GROQ_API_KEY`, and are rate-limited.

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/voice/transcribe` | Audio to text |
| POST | `/voice/process` | Works out which medication a transcript refers to |
| POST | `/voice/intake` | Android: a recording of "I took it" to the medicine it means |
