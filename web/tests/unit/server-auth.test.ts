import { describe, it, expect, vi, beforeEach } from 'vitest';
// vi.mock below is hoisted above these imports by vitest.
import {
  requireUser,
  requireCircle,
  requireRowInCircle,
  circleCaregiverIds,
  clampInt,
  rateLimit,
  isUuid,
  HttpError,
} from '@/lib/server-auth';
import { generateCareCode } from '@/lib/circles';

/**
 * Authorization rules for the API routes, checked against a tiny in-memory
 * stand-in for Supabase (only the query methods server-auth uses).
 */

type Row = Record<string, any>;
const db: Record<string, Row[]> = {};
const tokens: Record<string, string> = {}; // access token -> user id

function query(table: string) {
  let rows = [...(db[table] || [])];
  const builder: any = {
    select: () => builder,
    eq: (col: string, val: any) => {
      rows = rows.filter((r) => r[col] === val);
      return builder;
    },
    maybeSingle: async () => ({ data: rows[0] ?? null, error: null }),
    then: (resolve: any) => resolve({ data: rows, error: null }),
  };
  return builder;
}

vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: (table: string) => query(table),
    auth: {
      getClaims: async (token: string) =>
        tokens[token]
          ? { data: { claims: { sub: tokens[token] } }, error: null }
          : { data: null, error: { message: 'invalid JWT' } },
    },
  },
}));


const REL = '6bf08cde-e688-4991-8609-ae77bbeaf981';
const OTHER_REL = '7cf08cde-e688-4991-8609-ae77bbeaf982';
const MED = '11111111-0000-4000-8000-000000000001';
const user = (id: string, role: string) => ({ id, email: `${id}@x.com`, name: id, nickname: null, role, care_code: null });

function req(token?: string) {
  return new Request('http://localhost/api/x', {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
}

async function status(p: Promise<unknown>): Promise<number> {
  try {
    await p;
    return 200;
  } catch (e) {
    if (e instanceof HttpError) return e.status;
    throw e;
  }
}

beforeEach(() => {
  db.users = [
    user('harsh', 'care_receiver'),
    user('kunal', 'caregiver'),
    user('sakshi', 'caregiver'),
    user('pending', 'caregiver'),
    user('stranger', 'caregiver'),
  ];
  db.care_relationships = [
    { id: REL, caregiver_id: 'kunal', care_receiver_id: 'harsh' },
    { id: OTHER_REL, caregiver_id: 'stranger', care_receiver_id: 'someone' },
  ];
  db.care_members = [
    { care_relationship_id: REL, user_id: 'kunal', member_role: 'primary', status: 'active' },
    { care_relationship_id: REL, user_id: 'sakshi', member_role: 'member', status: 'active' },
    { care_relationship_id: REL, user_id: 'pending', member_role: 'member', status: 'pending' },
    { care_relationship_id: OTHER_REL, user_id: 'stranger', member_role: 'primary', status: 'active' },
  ];
  db.medications = [{ id: MED, care_relationship_id: REL, name: 'Metformin' }];
  for (const k of Object.keys(tokens)) delete tokens[k];
  for (const u of db.users) tokens[`t-${u.id}`] = u.id;
});

describe('requireUser', () => {
  it('rejects requests without a token', async () => {
    expect(await status(requireUser(req()))).toBe(401);
  });

  it('rejects invalid tokens', async () => {
    expect(await status(requireUser(req('forged')))).toBe(401);
  });

  it('identifies the caller from the token, not the request body', async () => {
    const u = await requireUser(req('t-kunal'));
    expect(u.id).toBe('kunal');
  });
});

describe('requireCircle', () => {
  it('gives the receiver, primary and members their access level', async () => {
    expect((await requireCircle(req('t-harsh'), REL)).access).toBe('receiver');
    expect((await requireCircle(req('t-kunal'), REL)).access).toBe('primary');
    expect((await requireCircle(req('t-sakshi'), REL)).access).toBe('member');
  });

  it('blocks caregivers from circles they are not in', async () => {
    expect(await status(requireCircle(req('t-stranger'), REL))).toBe(403);
  });

  it('blocks caregivers whose request is still pending', async () => {
    expect(await status(requireCircle(req('t-pending'), REL))).toBe(403);
  });

  it('only lets the primary caregiver manage', async () => {
    expect(await status(requireCircle(req('t-kunal'), REL, { manage: true }))).toBe(200);
    expect(await status(requireCircle(req('t-sakshi'), REL, { manage: true }))).toBe(403);
    expect(await status(requireCircle(req('t-harsh'), REL, { manage: true }))).toBe(403);
  });

  it('keeps receivers out of caregiver-only actions', async () => {
    expect(await status(requireCircle(req('t-harsh'), REL, { caregiverOnly: true }))).toBe(403);
    expect(await status(requireCircle(req('t-sakshi'), REL, { caregiverOnly: true }))).toBe(200);
  });

  it('requires a relationship id', async () => {
    expect(await status(requireCircle(req('t-kunal'), null))).toBe(400);
  });
});

describe('requireRowInCircle', () => {
  it('returns rows from your own circle', async () => {
    const { row } = await requireRowInCircle(req('t-sakshi'), 'medications', MED);
    expect(row.name).toBe('Metformin');
  });

  it('answers 404 for rows in other circles, so ids cannot be probed', async () => {
    expect(await status(requireRowInCircle(req('t-stranger'), 'medications', MED))).toBe(404);
    expect(await status(requireRowInCircle(req('t-kunal'), 'medications', 'not-a-uuid'))).toBe(404);
  });
});

describe('circleCaregiverIds', () => {
  it('lists active caregivers only, minus the sender', async () => {
    expect((await circleCaregiverIds(REL)).sort()).toEqual(['kunal', 'sakshi']);
    expect(await circleCaregiverIds(REL, 'kunal')).toEqual(['sakshi']);
  });
});

describe('helpers', () => {
  it('clampInt keeps values in range and falls back on junk', () => {
    expect(clampInt('20', 50, 1, 100)).toBe(20);
    expect(clampInt('100000', 50, 1, 100)).toBe(100);
    expect(clampInt('-5', 50, 1, 100)).toBe(1);
    expect(clampInt('abc', 50, 1, 100)).toBe(50);
    expect(clampInt(null, 50, 1, 100)).toBe(50);
  });

  it('rateLimit allows up to the limit, then blocks', () => {
    const key = `test-${Math.random()}`;
    expect([1, 2, 3].map(() => rateLimit(key, 3, 60_000))).toEqual([true, true, true]);
    expect(rateLimit(key, 3, 60_000)).toBe(false);
  });

  it('isUuid accepts only UUIDs', () => {
    expect(isUuid(REL)).toBe(true);
    expect(isUuid('abc')).toBe(false);
    expect(isUuid(undefined)).toBe(false);
  });

  it('care codes are 6 unambiguous characters', () => {
    for (let i = 0; i < 200; i++) {
      expect(generateCareCode()).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
    }
  });
});
