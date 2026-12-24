import { test, expect, type Page } from '@playwright/test';
import { setupMockApi, injectSession } from './helpers/mock-api';

/**
 * @file 06-interaction-fixes.spec.ts
 * @description Regression tests for navigation and help-flow fixes:
 * single caregiver home, working Messages route, role guards, and an SOS
 * that a second tap can never cancel.
 */

test.describe('Caregiver navigation', () => {
  test.beforeEach(async ({ page }) => {
    await setupMockApi(page, 'caregiver');
    await injectSession(page, 'caregiver');
  });

  test('old /caregiver home forwards to /dashboard', async ({ page }) => {
    await page.goto('/caregiver');
    await expect(page).toHaveURL('/dashboard', { timeout: 10000 });
  });

  test('Messages route exists and opens the thread', async ({ page }) => {
    await page.goto('/caregiver/messages');
    await expect(page.getByRole('button', { name: 'Go back' })).toBeVisible({ timeout: 10000 });
  });

  test('caregiver cannot open the care receiver screen', async ({ page }) => {
    await page.goto('/care-receiver');
    await expect(page).toHaveURL('/dashboard', { timeout: 10000 });
  });
});

test.describe('Care receiver help flow', () => {
  test.beforeEach(async ({ page }) => {
    await setupMockApi(page, 'care_receiver');
    await injectSession(page, 'care_receiver');
  });

  test('care receiver cannot open caregiver pages', async ({ page }) => {
    await page.goto('/caregiver/analytics');
    await expect(page).toHaveURL('/care-receiver', { timeout: 10000 });
  });

  test('tapping SOS again while an alert is active does not cancel it', async ({ page }) => {
    test.setTimeout(60000);
    await page.goto('/care-receiver');
    await page.waitForLoadState('networkidle');

    const notNow = page.getByRole('button', { name: 'Not right now' });
    if (await notNow.isVisible().catch(() => false)) await notNow.click();

    await page.getByRole('button', { name: 'Emergency SOS' }).click();
    await expect(page.getByText(/Emergency SOS Triggered/i)).toBeVisible();

    // Let the 10s grace countdown run out, then close the modal but keep the alert
    const keepOn = page.getByRole('button', { name: 'Close (keep alert on)' });
    await expect(keepOn).toBeVisible({ timeout: 15000 });
    await keepOn.click();

    await expect(page.getByText('Help Alert Active')).toBeVisible();

    // Second tap opens the call screen; the alert stays active
    await page.getByRole('button', { name: /Sent to your caregiver/i }).click();
    await expect(page.getByRole('heading', { name: 'Need Help?' })).toBeVisible();
  });

  test('a dose falling due during the SOS countdown does not cancel the alert', async ({ page }) => {
    // Open the page before the 1 PM dose, then stop the clock 3 seconds short of it.
    const at = (h: number, m: number, s: number) => new Date(new Date().setHours(h, m, s, 0));
    await page.clock.install({ time: at(12, 50, 0) });

    let helpRequests = 0;
    page.on('request', (r) => {
      if (r.method() === 'POST' && r.url().includes('/api/timeline') && r.postData()?.includes('help_requested')) {
        helpRequests++;
      }
    });

    await page.goto('/care-receiver');
    const sos = page.getByRole('button', { name: 'Emergency SOS' });
    await expect(sos).toBeVisible();
    await page.clock.pauseAt(at(12, 59, 57));
    await sos.click();
    await expect(page.getByText(/Emergency SOS Triggered/i)).toBeVisible();

    for (let s = 0; s < 25; s++) await page.clock.runFor(1000);

    const keepOn = page.getByRole('button', { name: 'Close (keep alert on)' });
    await expect(keepOn).toBeVisible();
    expect(helpRequests).toBe(1);

    // The dose is not lost: its alarm appears once SOS is closed.
    await keepOn.click();
    await page.clock.runFor(11000);
    await expect(page.getByRole('dialog', { name: 'Medication reminder' })).toBeVisible();
  });

  /** Opens SOS and lets the ten-second countdown run out. */
  async function sendSos(page: Page) {
    await page.clock.install({ time: new Date(new Date().setHours(6, 30, 0, 0)) }); // no dose is due
    await page.goto('/care-receiver');
    await page.getByRole('button', { name: 'Emergency SOS' }).click();
    await page.clock.runFor(11000);
  }

  test('SOS that cannot be sent says so, retries, and confirms only once saved', async ({ page }) => {
    let online = false;
    let saved = 0;
    await page.route(/\/api\/timeline/, async (route) => {
      if (route.request().method() !== 'POST') return route.fallback();
      if (!online) return route.abort('internetdisconnected');
      saved++;
      await route.fallback();
    });

    await sendSos(page);
    const sentTitle = page.getByRole('heading', { name: 'Your caregiver has been alerted' });
    await expect(page.getByRole('heading', { name: 'The alert has not been sent yet' })).toBeVisible();
    await expect(sentTitle).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Call 112' })).toBeVisible();

    // Closing the window keeps trying, and the home screen says it is not sent.
    await page.getByRole('button', { name: 'Close (keep alert on)' }).click();
    await expect(page.getByText('Help alert not sent')).toBeVisible();

    // Still failing well past the minute in which a refresh could drop the event.
    await page.clock.runFor(90000);
    await expect(page.getByText('Help alert not sent')).toBeVisible();

    online = true;
    await page.clock.runFor(6000);
    await expect(page.getByText('Help alert active')).toBeVisible();
    await expect(page.getByText('Sent to your caregiver', { exact: true })).toBeVisible();
    await page.clock.runFor(20000);
    expect(saved).toBe(1);
  });

  test('"I am safe now" stops an unsent SOS from going out later', async ({ page }) => {
    let online = false;
    let saved = 0;
    await page.route(/\/api\/timeline/, async (route) => {
      if (route.request().method() !== 'POST') return route.fallback();
      if (!online) return route.abort('internetdisconnected');
      saved++;
      await route.fallback();
    });

    await sendSos(page);
    await expect(page.getByRole('heading', { name: 'The alert has not been sent yet' })).toBeVisible();
    await page.getByRole('button', { name: 'I am safe now' }).click();
    online = true;
    await page.clock.runFor(20000);
    expect(saved).toBe(0);
    await expect(page.getByRole('button', { name: 'Emergency SOS' })).toBeVisible();
  });
});
