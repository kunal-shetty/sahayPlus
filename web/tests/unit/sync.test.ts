import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'crypto';
import { broken, db, resetDb, tokens } from './helpers/fake-supabase';
import { POST as syncRoute } from '@/app/api/sync/route';
import { POST as pushRoute } from '@/app/api/push/route';
import { loadHome } from '@/lib/home';

vi.mock('@/lib/supabase', () => import('./helpers/fake-supabase'));

/** What the Android app sends, run through the real route against an in-memory database. */

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const RECEIVER = id(1), PRIMARY = id(2), MEMBER = id(3), PENDING = id(4), STRANGER = id(5);
const CIRCLE = id(10), OTHER_CIRCLE = id(11);
const MORNING = id(20), EVENING = id(21), FOREIGN = id(22);

const person = (uid: string, name: string, role: string) => ({ id: uid, email: `${name}@x.com`, name, nickname: null, role, care_code: null });
const med = (mid: string, name: string, time: string, more = {}) => ({
  id: mid, care_relationship_id: CIRCLE, name, dosage: '5mg', time_of_day: 'morning', time, notes: null,
  simple_explanation: null, refill_days_left: 20, is_active: true, created_at: '2026-11-01T00:00:00Z', ...more,
});

/** With the circle nested in it, as the join in lib/circles.ts returns it. */
const member = (circle: string, user_id: string, member_role: string, status: string) => ({
  id: randomUUID(), care_relationship_id: circle, user_id, member_role, status, created_at: '2026-11-01T00:00:00Z',
  care_relationships: { id: CIRCLE, caregiver_id: PRIMARY, care_receiver_id: RECEIVER },
});

async function sync(uid: string, ...items: any[]) {
  const res = await syncRoute(
    new Request('http://x/api/sync', {
      method: 'POST',
      headers: { Authorization: `Bearer ${uid}` },
      body: JSON.stringify({ items: items.map((i) => ({ id: randomUUID(), circle: CIRCLE, at: new Date().toISOString(), ...i })) }),
    }) as any,
  );
  return { status: res.status, ...(await res.json()) };
}
const told = (uid: string) => (db.notifications || []).filter((n) => n.user_id === uid).map((n) => n.title);
const dose = (medication_id: string, taken: boolean, more = {}) => ({ kind: 'dose', medication_id, taken, ...more });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-24T03:00:00Z') }); // 08:30 in India
  resetDb({
    users: [
      person(RECEIVER, 'Ramesh', 'care_receiver'), person(PRIMARY, 'Anita', 'caregiver'), person(MEMBER, 'Vikram', 'caregiver'),
      person(PENDING, 'Pooja', 'caregiver'), person(STRANGER, 'Eve', 'caregiver'),
    ],
    care_relationships: [
      { id: CIRCLE, caregiver_id: PRIMARY, care_receiver_id: RECEIVER },
      { id: OTHER_CIRCLE, caregiver_id: STRANGER, care_receiver_id: id(6) },
    ],
    care_members: [
      member(CIRCLE, PRIMARY, 'primary', 'active'), member(CIRCLE, MEMBER, 'member', 'active'),
      member(CIRCLE, PENDING, 'member', 'pending'),
      { ...member(OTHER_CIRCLE, STRANGER, 'primary', 'active'), care_relationships: null },
    ],
    medications: [
      med(MORNING, 'Amlodipine', '08:00:00'), med(EVENING, 'Metformin', '19:00:00'),
      med(FOREIGN, 'Secret', '08:00:00', { care_relationship_id: OTHER_CIRCLE }),
    ],
  });
  for (const u of [RECEIVER, PRIMARY, MEMBER, PENDING, STRANGER]) tokens[u] = u;
});
afterEach(() => vi.useRealTimers());

describe('doses', () => {
  it('saves a dose once, tells every active caregiver, and shows it on the home screen', async () => {
    const op = { ...dose(MORNING, true), id: randomUUID() };
    expect(await sync(RECEIVER, op)).toMatchObject({ status: 200, done: 1, refused: [] });
    await sync(RECEIVER, op); // the phone didn't hear back, so it sends it again
    expect(db.medication_logs).toHaveLength(1);
    expect(db.timeline_events).toHaveLength(1);
    expect(told(PRIMARY)).toEqual(['Amlodipine taken']);
    expect(told(MEMBER)).toEqual(['Amlodipine taken']);
    expect(told(PENDING)).toEqual([]);
    expect(told(RECEIVER)).toEqual([]);

    const home: any = (await loadHome(RECEIVER)).circles[0];
    expect(home.medicines.map((m: any) => [m.name, m.time, m.taken])).toEqual([['Amlodipine', '08:00', true], ['Metformin', '19:00', false]]);
  });

  it('keeps the day a dose was taken, not the day it arrived, and stays quiet about old ones', async () => {
    await sync(RECEIVER, dose(MORNING, true, { at: '2026-12-23T02:45:00Z' }));
    expect(db.medication_logs[0]).toMatchObject({ date: '2026-12-23', taken_at: '2026-12-23T02:45:00.000Z' });
    expect(told(PRIMARY)).toEqual([]);
  });

  it('undo makes the dose due again and corrects what caregivers were told', async () => {
    await sync(RECEIVER, dose(MORNING, true));
    const undo = dose(MORNING, false, { undo: true });
    await sync(RECEIVER, undo);
    await sync(RECEIVER, undo); // repeating it must not turn into a skip
    expect(db.medication_logs).toHaveLength(0);
    expect(told(PRIMARY)).toEqual(['Amlodipine taken', 'Amlodipine not taken']);
    await sync(RECEIVER, { kind: 'missed', medication_id: MORNING });
    expect(told(PRIMARY)).toContain('Amlodipine not taken yet');
  });

  it('an old offline undo does not cancel a newer confirmation', async () => {
    await sync(PRIMARY, dose(MORNING, true));
    await sync(RECEIVER, dose(MORNING, false, { undo: true, at: '2026-12-24T02:50:00Z' }));
    expect(db.medication_logs[0].taken).toBe(true);
  });
});

describe('missed doses', () => {
  const missed = (m: string) => ({ kind: 'missed', medication_id: m });

  it('tells each caregiver once, however many phones report it', async () => {
    await sync(RECEIVER, missed(MORNING));
    await sync(PRIMARY, missed(MORNING));
    await sync(MEMBER, missed(MORNING));
    expect(told(PRIMARY)).toEqual(['Amlodipine not taken yet']);
    expect(told(MEMBER)).toEqual(['Amlodipine not taken yet']);
    expect(db.notifications[0].body).toMatch(/Ramesh has not confirmed Amlodipine \(5mg\), due 8:00/);
  });

  it('is ignored when the dose is taken, skipped, not late, or newer than its time', async () => {
    await sync(RECEIVER, missed(EVENING));
    db.medication_logs = [{ id: id(90), medication_id: MORNING, date: '2026-12-24', taken: false, taken_at: null }];
    await sync(RECEIVER, missed(MORNING));
    db.medication_logs = [];
    db.medications[0].created_at = '2026-12-24T02:55:00Z';
    await sync(RECEIVER, missed(MORNING));
    expect(db.notifications || []).toEqual([]);
  });
});

describe('SOS', () => {
  it('reaches active caregivers, then "safe" ends it', async () => {
    await sync(RECEIVER, { kind: 'sos' });
    expect(told(PRIMARY)).toEqual(['Help requested']);
    expect(((await loadHome(PRIMARY)).circles[0] as any).sos).not.toBeNull();
    await sync(RECEIVER, { kind: 'safe' });
    expect(told(MEMBER)).toEqual(['Help requested', 'Ramesh is safe']);
    expect(((await loadHome(PRIMARY)).circles[0] as any).sos).toBeNull();
  });

  it('asks the phone to try again when nobody could be told', async () => {
    const op = { kind: 'sos', id: randomUUID() };
    broken.add('notifications');
    expect((await sync(RECEIVER, op)).status).toBe(500);
    broken.clear();
    expect(await sync(RECEIVER, op)).toMatchObject({ status: 200, done: 1 });
    expect(db.timeline_events).toHaveLength(1);
    expect(told(PRIMARY)).toEqual(['Help requested']);
  });
});

describe('safety check', () => {
  it('stays quiet when answered, and alerts when not', async () => {
    const [ok, no] = [randomUUID(), randomUUID()];
    await sync(RECEIVER, { kind: 'check', id: ok }, { kind: 'check_ok', check_id: ok }, { kind: 'check_alert', check_id: ok });
    expect(told(PRIMARY)).toEqual([]);
    await sync(RECEIVER, { kind: 'check', id: no }, { kind: 'check_alert', check_id: no });
    expect(told(PRIMARY)).toEqual(['Ramesh is not answering']);
    await sync(RECEIVER, { kind: 'check_ok', check_id: no });
    expect(told(PRIMARY)).toEqual(['Ramesh is not answering', 'All is well']);
  });
});

describe('messages and check-ins', () => {
  it('sends a message to everyone else, once, and reading clears the count', async () => {
    const op = { kind: 'message', id: randomUUID(), text: 'Call me' };
    await sync(PRIMARY, op);
    await sync(PRIMARY, op);
    expect(db.messages).toHaveLength(1);
    expect([told(RECEIVER), told(MEMBER), told(PRIMARY)]).toEqual([['Anita'], ['Anita'], []]);
    expect(((await loadHome(RECEIVER)).circles[0] as any).unread).toBe(1);
    await sync(RECEIVER, { kind: 'read' });
    expect(((await loadHome(RECEIVER)).circles[0] as any).unread).toBe(0);
  });

  it('says so when the receiver is not feeling good', async () => {
    await sync(RECEIVER, { kind: 'wellness', level: 'not_great', note: 'Dizzy' });
    expect(told(PRIMARY)).toEqual(['Ramesh is not feeling good']);
  });
});

describe('who may do what', () => {
  it('refuses strangers, pending caregivers and other circles, without blocking the rest', async () => {
    expect((await sync(STRANGER, { kind: 'message', text: 'hi' })).refused).toHaveLength(1);
    expect((await sync(PENDING, { kind: 'sos' })).refused).toHaveLength(1);
    const mixed = await sync(RECEIVER, dose(FOREIGN, true), { kind: 'constructor' }, dose(MORNING, true));
    expect(mixed).toMatchObject({ done: 3 });
    expect(mixed.refused).toHaveLength(2);
    expect(db.medication_logs).toHaveLength(1);
    expect(db.messages || []).toHaveLength(0);
    expect((await sync('nobody', { kind: 'sos' })).status).toBe(401);
  });

  it('a pending caregiver sees the name and nothing else', async () => {
    expect((await loadHome(PENDING)).circles).toEqual([
      { id: CIRCLE, access: 'member', status: 'pending', receiver: { id: RECEIVER, name: 'Ramesh' } },
    ]);
  });

  it('only accepts real push services as browser addresses', async () => {
    const register = async (endpoint: string) =>
      (await pushRoute(new Request('http://x/api/push', {
        method: 'POST', headers: { Authorization: `Bearer ${PRIMARY}` },
        body: JSON.stringify({ kind: 'web', subscription: { endpoint, keys: { p256dh: 'a', auth: 'b' } } }),
      }) as any)).status;
    expect(await register('https://fcm.googleapis.com/fcm/send/abc')).toBe(200);
    for (const bad of ['http://fcm.googleapis.com/x', 'https://169.254.169.254/x', 'https://evilfcm.googleapis.com.x.io/', 'https://fcm.googleapis.com:8080/x', 'nope']) {
      expect(await register(bad), bad).toBe(400);
    }
    expect(db.push_devices).toHaveLength(1);
  });
});
