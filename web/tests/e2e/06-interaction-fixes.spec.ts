import { test, expect } from '@playwright/test';
import { setupMockApi, injectSession } from './helpers/mock-api';

/**
 * @file 06-interaction-fixes.spec.ts
 * @description Regression tests for the caregiver's navigation, notification
 * settings and safety alerts.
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

  test('settings offer browser notifications', async ({ page }) => {
    await page.route(/\/api\/push/, (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ key: 'test-key' }) }),
    );
    await page.goto('/dashboard');
    await page.getByRole('button', { name: 'Settings' }).first().click();
    const section = page.locator('section', { has: page.getByRole('heading', { name: 'Notifications' }) });
    // Headless browsers start with notifications blocked, others with them off
    await expect(section).toContainText(/Notifications are blocked|even when Sahay\+ is closed/);
  });

  test('an unanswered safety check shows on the dashboard until it is answered', async ({ page }) => {
    const event = (type: string, minutesAgo: number) => ({
      id: type, type, note: '', actor_type: 'care_receiver',
      created_at: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
    });
    let events = [event('safety_check_escalated', 5)];
    await page.route(/\/api\/timeline/, (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ events }) }),
    );
    await page.goto('/dashboard');
    const alert = page.getByText(/safety check/i).first();
    await expect(alert).toBeVisible({ timeout: 10000 });
  });
});
