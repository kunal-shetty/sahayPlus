import { Page } from '@playwright/test';

export const mockSeniorUser = {
  id: 'cr-user-1',
  email: 'senior@sahay.app',
  name: 'Ramesh Patel',
  role: 'care_receiver' as const,
  care_code: 'SAHAY9',
  care_relationship_id: 'rel-1',
};

export const mockCaregiverUser = {
  id: 'cg-user-1',
  email: 'anita@sahay.app',
  name: 'Anita Patel',
  role: 'caregiver' as const,
  care_code: 'SAHAY9',
  care_relationship_id: 'rel-1',
};

export const mockCareRelationship = {
  id: 'rel-1',
  caregiver_id: 'cg-user-1',
  care_receiver_id: 'cr-user-1',
  care_code: 'SAHAY9',
  status: 'active',
  created_at: new Date().toISOString(),
};

export const mockMedications = [
  {
    id: 'med-1',
    name: 'Amlodipine',
    dosage: '5mg',
    time: '09:00',
    time_of_day: 'morning',
    timeOfDay: 'morning',
    frequency: 'once_daily',
    taken: false,
    instructions: 'Take 1 tablet after breakfast',
    notes: 'Take 1 tablet after breakfast',
    simple_explanation: 'Take 1 tablet with a full glass of water after breakfast',
    food_instruction: 'after_meal',
    color: 'blue',
    shape: 'round',
    refill_days_left: 14,
  },
  {
    id: 'med-2',
    name: 'Metformin',
    dosage: '500mg',
    time: '13:00',
    time_of_day: 'afternoon',
    timeOfDay: 'afternoon',
    frequency: 'once_daily',
    taken: false,
    instructions: 'Take with warm water after lunch',
    simple_explanation: 'Take with lunch',
    food_instruction: 'with_meal',
    color: 'white',
    shape: 'oval',
    imageUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    notes: 'Take with warm water after lunch\n<!--SAHAY_META:{"imageUrl":"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==","color":"white","shape":"oval"}:SAHAY_META-->',
    refill_days_left: 20,
  },
];

/** Unsigned JWT-shaped token; the app never verifies it in tests (APIs are mocked). */
function fakeJwt(sub: string): string {
  const enc = (o: object) =>
    Buffer.from(JSON.stringify(o)).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  const exp = Math.floor(Date.now() / 1000) + 3600 * 24;
  return `${enc({ alg: 'HS256', typ: 'JWT' })}.${enc({ sub, exp, role: 'authenticated' })}.sig`;
}

/** A Supabase session object like signInWithPassword stores. */
export function fakeSession(user: { id: string; email: string }) {
  const expiresAt = Math.floor(Date.now() / 1000) + 3600 * 24;
  return {
    access_token: fakeJwt(user.id),
    refresh_token: 'test-refresh-token',
    token_type: 'bearer',
    expires_in: 3600 * 24,
    expires_at: expiresAt,
    user: {
      id: user.id,
      aud: 'authenticated',
      role: 'authenticated',
      email: user.email,
      app_metadata: {},
      user_metadata: {},
      created_at: new Date().toISOString(),
    },
  };
}

/**
 * Which mock user sent a request, read from the bearer token's `sub` (the
 * real API does the same). Falls back to `fallback` without a token.
 */
function roleFromRequest(route: any, fallback: 'caregiver' | 'care_receiver'): 'caregiver' | 'care_receiver' {
  const auth: string = route.request().headers()['authorization'] || '';
  const token = auth.replace(/^Bearer\s+/i, '');
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString());
    if (payload.sub === mockCaregiverUser.id) return 'caregiver';
    if (payload.sub === mockSeniorUser.id) return 'care_receiver';
  } catch {
    // no / malformed token
  }
  return fallback;
}

/** The /api/auth/me payload for a mock user. */
export function mockMe(role: 'caregiver' | 'care_receiver', linked = true) {
  const user = role === 'caregiver' ? mockCaregiverUser : mockSeniorUser;
  return {
    user: { id: user.id, email: user.email, name: user.name, role: user.role, care_code: role === 'care_receiver' ? user.care_code : null },
    circles: linked
      ? [
          {
            id: mockCareRelationship.id,
            access: role === 'caregiver' ? 'primary' : 'receiver',
            status: 'active',
            care_receiver: { id: mockSeniorUser.id, name: mockSeniorUser.name, nickname: 'Dada Ji' },
            primary_caregiver_id: mockCaregiverUser.id,
          },
        ]
      : [],
  };
}

/**
 * Makes the signed-in caregiver look unlinked until they enter a care code
 * (registered after setupMockApi, so it takes precedence).
 */
export async function mockUnlinkedCaregiver(page: Page) {
  let linked = false;
  await page.route(/\/api\/care-relationships\/link/, async (route) => {
    linked = true;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        status: 'active',
        access: 'primary',
        relationship_id: mockCareRelationship.id,
        care_receiver: { id: mockSeniorUser.id, name: mockSeniorUser.name },
      }),
    });
  });
  await page.route(/\/api\/auth\/me/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(mockMe('caregiver', linked)),
    });
  });
}

/**
 * Injects authenticated session directly into localStorage before page load.
 */
export async function injectSession(page: Page, role: 'caregiver' | 'care_receiver') {
  const user = role === 'caregiver' ? mockCaregiverUser : mockSeniorUser;
  await page.addInitScript(({ userData, session }) => {
    // Same key as lib/supabase-client.ts (AUTH_STORAGE_KEY)
    window.localStorage.setItem('sahay-auth', JSON.stringify(session));
    window.localStorage.setItem('sahay_onboarding_complete', 'true');
    window.localStorage.setItem(
      'sahay-app-data',
      JSON.stringify({
        userRole: userData.role === 'caregiver' ? 'caregiver' : 'careReceiver',
        caregiver: {
          name: 'Anita Patel',
          email: 'anita@sahay.app',
          phone: '+91 98765 43210',
          status: 'active',
          roleName: 'Primary Caregiver',
        },
        careReceiver: {
          name: 'Ramesh Patel',
          nickname: 'Dada Ji',
          independenceTimes: ['morning'],
        },
        medications: [
          {
            id: 'med-1',
            name: 'Amlodipine',
            dosage: '5mg',
            time: '09:00',
            timeOfDay: 'morning',
            frequency: 'once_daily',
            taken: false,
            instructions: 'Take 1 tablet after breakfast',
            simpleExplanation: 'Take 1 tablet with a full glass of water after breakfast',
            foodInstruction: 'after_meal',
            color: 'blue',
            shape: 'round',
            refillDaysLeft: 14,
          },
          {
            id: 'med-2',
            name: 'Metformin',
            dosage: '500mg',
            time: '13:00',
            timeOfDay: 'afternoon',
            frequency: 'once_daily',
            taken: false,
            instructions: 'Take with warm water after lunch',
            simpleExplanation: 'Take with lunch',
            foodInstruction: 'with_meal',
            color: 'white',
            shape: 'oval',
            imageUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
            notes: 'Take with warm water after lunch\n<!--SAHAY_META:{"imageUrl":"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==","color":"white","shape":"oval"}:SAHAY_META-->',
            refillDaysLeft: 20,
          },
        ],
        emergencyContacts: [
          {
            id: 'ec-1',
            name: 'Anita Patel',
            relationship: 'Daughter',
            phone: '9876543210',
            is_primary: true,
            isPrimary: true,
          },
        ],
        contextualNotes: [],
        timeline: [
          {
            id: 'tl-1',
            type: 'check_in',
            description: 'Morning wellness logged as Good',
            timestamp: new Date().toISOString(),
          },
        ],
      })
    );
  }, { userData: user, session: fakeSession(user) });
}

/**
 * Sets up network route mocking with regex patterns so tests NEVER depend on or hit a live external Supabase DB.
 */
export async function setupMockApi(page: Page, role: 'caregiver' | 'care_receiver' = 'care_receiver') {
  const activeUser = role === 'caregiver' ? mockCaregiverUser : mockSeniorUser;

  // Supabase Auth (password sign-in, token refresh, sign-out): never hit the network.
  await page.route(/\/auth\/v1\//, async (route) => {
    const url = route.request().url();
    if (url.includes('/logout')) {
      await route.fulfill({ status: 204, body: '' });
      return;
    }
    if (url.includes('/user')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fakeSession(activeUser).user) });
      return;
    }
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fakeSession(activeUser)) });
  });

  // Supabase realtime broadcasts (sent over REST before the socket joins).
  await page.route(/\/realtime\/v1\/api\/broadcast/, async (route) => {
    await route.fulfill({ status: 202, body: '' });
  });

  // Profile + circles for whoever the session belongs to
  await page.route(/\/api\/auth\/me/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(mockMe(roleFromRequest(route, role))),
    });
  });

  await page.route(/\/api\/auth\/register/, async (route) => {
    await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ user: mockMe(role).user }) });
  });

  // Care circles: link, members, and the circle itself
  await page.route(/\/api\/care-relationships/, async (route) => {
    const url = route.request().url();
    if (url.includes('/link')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          status: 'active',
          access: 'primary',
          relationship_id: mockCareRelationship.id,
          care_receiver: { id: mockSeniorUser.id, name: mockSeniorUser.name },
        }),
      });
      return;
    }
    if (url.includes('/members')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          members: [
            { user_id: mockCaregiverUser.id, name: mockCaregiverUser.name, email: mockCaregiverUser.email, member_role: 'primary', status: 'active', joined_at: new Date().toISOString() },
          ],
        }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        relationship: mockCareRelationship,
        access: roleFromRequest(route, role) === 'caregiver' ? 'primary' : 'receiver',
        care_receiver: { id: mockSeniorUser.id, name: 'Ramesh Patel', nickname: 'Dada Ji', care_code: mockSeniorUser.care_code },
        primary_caregiver: { id: mockCaregiverUser.id, name: 'Anita Patel' },
      }),
    });
  });

  // Intercept Medications CRUD & Actions
  const currentMedications: any[] = [...mockMedications];
  await page.route(/\/api\/medications/, async (route) => {
    const url = route.request().url();
    const method = route.request().method();

    if (url.includes('/take')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, taken: true }),
      });
      return;
    }
    if (url.includes('/skip')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, skipped: true }),
      });
      return;
    }
    if (method === 'POST') {
      let postData: any = {};
      try {
        postData = route.request().postDataJSON();
      } catch { }
      const newMed = {
        id: 'med-' + Date.now(),
        name: postData?.name || 'New Med',
        dosage: postData?.dosage || '10mg',
        time_of_day: postData?.time_of_day || 'morning',
        timeOfDay: postData?.time_of_day || 'morning',
        time: postData?.time || '08:00',
        taken: false,
        instructions: postData?.instructions || '',
        simple_explanation: postData?.simple_explanation || '',
        notes: postData?.notes || '',
        refill_days_left: postData?.refill_days_left || 30,
        color: postData?.color || 'yellow',
        shape: postData?.shape || 'oval',
      };
      currentMedications.push(newMed);
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, medication: newMed }),
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ medications: currentMedications }),
    });
  });

  // Intercept Timeline Events
  const postedEvents: any[] = [];
  await page.route(/\/api\/timeline/, async (route) => {
    const method = route.request().method();
    if (method === 'POST') {
      const body = route.request().postDataJSON() || {};
      const event = { ...body, id: `tl-posted-${postedEvents.length + 1}`, created_at: new Date().toISOString() };
      postedEvents.unshift(event);
      await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ event }) });
      return;
    }
    if (method === 'PATCH') {
      const open = postedEvents.filter((e) => e.type === 'help_requested');
      open.forEach((e) => (e.note = 'resolved'));
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ event: open[0] || null }) });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        events: [
          ...postedEvents,
          {
            id: 'tl-1',
            type: 'check_in',
            description: 'Checked in feeling good',
            created_at: new Date().toISOString(),
          },
        ],
        total: 1,
      }),
    });
  });

  // Intercept Notifications
  await page.route(/\/api\/notifications/, async (route) => {
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, notification: { id: 'notif-' + Date.now() } }),
    });
  });

  // Intercept Wellness
  const wellnessEntries: any[] = [];
  await page.route(/\/api\/wellness/, async (route) => {
    if (route.request().method() === 'POST') {
      let postData: any = {};
      try {
        postData = route.request().postDataJSON();
      } catch { }
      const newEntry = {
        id: 'w-' + Date.now(),
        level: postData?.level || 'great',
        note: postData?.note || '',
        date: new Date().toISOString().split('T')[0],
        created_at: new Date().toISOString(),
      };
      wellnessEntries.push(newEntry);
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, entry: newEntry }),
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        entries: wellnessEntries,
      }),
    });
  });

  // Intercept Medication Logs
  await page.route(/\/api\/medication-logs/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ logs: [] }),
    });
  });

  // Intercept Day Closures
  const dayClosuresList: any[] = [];
  await page.route(/\/api\/day/, async (route) => {
    if (route.request().method() === 'POST') {
      const newClosure = { id: 'closure-' + Date.now(), closed_at: new Date().toISOString() };
      dayClosuresList.push(newClosure);
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, closure: newClosure }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ closures: dayClosuresList }),
    });
  });

  // Intercept Contextual Notes
  const contextualNotesList: any[] = [];
  await page.route(/\/api\/notes/, async (route) => {
    if (route.request().method() === 'POST') {
      let postData: any = {};
      try {
        postData = route.request().postDataJSON();
      } catch { }
      const newNote = {
        id: 'note-' + Date.now(),
        text: postData?.text || 'Test note',
        linked_type: postData?.linked_type || 'day',
        created_at: new Date().toISOString(),
      };
      contextualNotesList.push(newNote);
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Note added', note: newNote }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ notes: contextualNotesList }),
    });
  });

  // Intercept Emergency Contacts
  await page.route(/\/api\/emergency-contacts/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        contacts: [
          {
            id: 'ec-1',
            name: 'Anita Patel',
            relationship: 'Daughter',
            phone: '9876543210',
            is_primary: true,
            isPrimary: true,
          },
        ],
      }),
    });
  });

  // Intercept Handover
  let activeHandover: any = null;
  await page.route(/\/api\/handover/, async (route) => {
    const url = route.request().url();
    const method = route.request().method();

    if (url.includes('/start') || (method === 'POST' && !url.includes('/end'))) {
      let postData: any = {};
      try {
        postData = route.request().postDataJSON();
      } catch { }
      activeHandover = {
        id: 'handover-' + Date.now(),
        is_active: true,
        to_person_name: postData?.to_person_name || 'Sister Priya',
        end_date: postData?.end_date || new Date(Date.now() + 86400000).toISOString(),
      };
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, handover: activeHandover }),
      });
      return;
    }

    if (url.includes('/end') || method === 'PATCH') {
      activeHandover = null;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, handover: null }),
      });
      return;
    }

    // Default GET (e.g. /current)
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ handover: activeHandover }),
    });
  });

  // Intercept Pharmacist Contacts
  await page.route(/\/api\/pharmacist-contacts/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ contacts: [] }),
    });
  });

  // Intercept Safety Checks & Messages
  await page.route(/\/api\/safety-check/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true }),
    });
  });

  await page.route(/\/api\/messages/, async (route) => {
    if (route.request().method() === 'POST') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: { id: 'msg-mock-1', created_at: new Date().toISOString() } }),
      });
    } else {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([]),
      });
    }
  });
}
