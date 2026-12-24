import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { generateKeyPairSync } from 'crypto';
import { sendNotification } from 'web-push';
import { db, resetDb } from './helpers/fake-supabase';
import { notify } from '@/lib/push';

vi.mock('@/lib/supabase', () => import('./helpers/fake-supabase'));
vi.mock('web-push', () => ({ sendNotification: vi.fn() }));

const { privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
});
const sent: { url: string; body: any }[] = [];

beforeEach(() => {
  sent.length = 0;
  resetDb({
    push_devices: [
      { user_id: 'a', kind: 'android', address: 'phone', keys: null },
      { user_id: 'a', kind: 'android', address: 'uninstalled', keys: null },
      { user_id: 'a', kind: 'web', address: 'https://fcm.googleapis.com/x', keys: { p256dh: 'p', auth: 'q' } },
      { user_id: 'b', kind: 'android', address: 'someone-else', keys: null },
    ],
  });
  vi.stubEnv('FIREBASE_SERVICE_ACCOUNT', JSON.stringify({ project_id: 'demo', client_email: 'x@demo', private_key: privateKey }));
  vi.stubEnv('VAPID_PUBLIC_KEY', 'pub');
  vi.stubEnv('VAPID_PRIVATE_KEY', 'priv');
  vi.stubGlobal('fetch', async (url: string, init: any) => {
    if (url.includes('oauth2')) return Response.json({ access_token: 't', expires_in: 3600 });
    const body = JSON.parse(init.body);
    sent.push({ url, body });
    return new Response('{}', { status: body.message.token === 'uninstalled' ? 404 : 200 });
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const note = { type: 'safety_alert', title: 'Help requested', body: 'Call now' } as const;

it('pushes the saved row to every device of that person and forgets dead ones', async () => {
  const web = vi.mocked(sendNotification).mockResolvedValue({} as any);
  expect(await notify(['a', 'a'], note)).toBe(1);
  const id = db.notifications[0].id;
  expect(sent.map((s) => s.body.message.token)).toEqual(['phone', 'uninstalled']);
  expect(sent[0].body.message).toMatchObject({ data: { id, title: 'Help requested' }, android: { priority: 'HIGH' } });
  expect(JSON.parse(web.mock.calls[0][1] as string).id).toBe(id);
  expect(db.push_devices.map((d) => d.address)).toEqual(['phone', 'https://fcm.googleapis.com/x', 'someone-else']);
});

it('still counts as told when push fails, because phones also fetch the saved row', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.mocked(sendNotification).mockRejectedValue(new Error('down'));
  expect(await notify(['a'], note)).toBe(1);
  expect(db.push_devices).toHaveLength(3);
});
