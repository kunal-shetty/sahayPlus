import { describe, expect, it } from 'vitest';
import { mergeThread, toThread } from '@/lib/messages';

const now = Date.parse('2026-12-24T12:00:00Z');
const row = (id: string, from: string, text: string, extra = {}) => ({ id, from_user_id: from, from_name: from, from_role: from === 'ramesh' ? 'care_receiver' : 'caregiver', text, created_at: '2026-12-24T11:59:55Z', is_read: false, ...extra });

describe('message thread', () => {
  it('is oldest first and names everyone but me', () => {
    const t = toThread([row('3', 'priya', 'c'), row('2', 'anita', 'b'), row('1', 'ramesh', 'a')], 'anita');
    expect(t.map((m) => [m.id, m.from, m.senderName])).toEqual([['1', 'careReceiver', 'ramesh'], ['2', 'caregiver', undefined], ['3', 'caregiver', 'priya']]);
  });
  it('adds new messages and keeps read ones read', () => {
    const shown = toThread([row('1', 'ramesh', 'a')], 'anita').map((m) => ({ ...m, isRead: true }));
    const t = mergeThread(shown, toThread([row('2', 'ramesh', 'b'), row('1', 'ramesh', 'a')], 'anita'), now);
    expect(t.map((m) => [m.id, m.isRead])).toEqual([['1', true], ['2', false]]);
  });
  it('keeps a message that is still being sent, once', () => {
    const sending = toThread([row('temp', 'anita', 'hi')], 'anita');
    expect(mergeThread(sending, [], now).map((m) => m.id)).toEqual(['temp']);
    expect(mergeThread(sending, toThread([row('9', 'anita', 'hi')], 'anita'), now).map((m) => m.id)).toEqual(['9']);
    expect(mergeThread(sending, [], now + 60_000)).toEqual([]);
  });
});
