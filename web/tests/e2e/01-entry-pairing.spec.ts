import { test, expect } from '@playwright/test';
import { setupMockApi, injectSession, mockUnlinkedCaregiver } from './helpers/mock-api';

/**
 * @file 01-entry-pairing.spec.ts
 * @description Phase 1: Entry & Account Setup Flow
 * 1. Explore Landing & multi-step Onboarding intro wizard
 * 2. Authenticate at /login
 * 3. Link Senior and Caregiver using Care Code at /care-code
 */

test.describe('Phase 1: Entry & Care Pairing Flow', () => {
  test.beforeEach(async ({ page }) => {
    await setupMockApi(page, 'caregiver');
  });

  test('Step 1: should render landing page and allow starting onboarding', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    // Confirm landing screen branding
    await expect(page.getByText('Sahay+').first()).toBeVisible();

    // Verify navigation options to Onboarding or Login
    const startLink = page.getByRole('link', { name: /Get Started|Start|Onboarding/i }).or(page.getByRole('button', { name: /Get Started|Start/i })).first();
    if (await startLink.isVisible()) {
      await startLink.click();
      await expect(page).toHaveURL(/\/(onboarding|login)/, { timeout: 10000 });
    }
  });

  test('Step 2: should step through intro wizard and proceed to login', async ({ page }) => {
    await page.goto('/onboarding');
    await page.waitForLoadState('networkidle');

    // Card 1: Welcome
    await expect(page.getByText('Welcome to Sahay+')).toBeVisible();
    const continueBtn = page.getByRole('button', { name: /Continue/i });
    await expect(continueBtn).toBeVisible();
    await continueBtn.click();

    // Card 2: Features
    await expect(continueBtn).toBeVisible();
    await continueBtn.click();

    // Card 3: Goals
    await expect(continueBtn).toBeVisible();
    await continueBtn.click();

    // Card 4: Ready -> Click "Get Started" to navigate to login
    const getStartedBtn = page.getByRole('button', { name: /Get Started/i });
    await expect(getStartedBtn).toBeVisible();
    await getStartedBtn.click();

    await expect(page).toHaveURL('/login', { timeout: 10000 });
  });

  test('Step 3: should enforce validation and allow caregiver to sign in', async ({ page }) => {
    await page.goto('/login');
    await page.waitForLoadState('networkidle');

    // Heading, email and password inputs
    await expect(page.getByRole('heading', { name: /Welcome to Sahay\+|Sign In/i })).toBeVisible();
    const emailInput = page.getByPlaceholder(/^Email$/i);
    const passwordInput = page.getByPlaceholder(/^Password$/i);
    await expect(emailInput).toBeVisible();
    await expect(passwordInput).toBeVisible();

    // Sign in is disabled until both are filled
    const signInBtn = page.getByRole('button', { name: /^Sign in$/i });
    await expect(signInBtn).toBeDisabled();
    await emailInput.fill('anita@sahay.app');
    await expect(signInBtn).toBeDisabled();
    await passwordInput.fill('correct-horse');
    await expect(signInBtn).toBeEnabled();
    await signInBtn.click();

    // Navigates to onboarding, dashboard or pairing
    await expect(page).toHaveURL(/\/(onboarding|caregiver|care-code|dashboard)/, { timeout: 10000 });
  });

  test('Step 4: should send a care receiver to the Android app', async ({ page }) => {
    await injectSession(page, 'care_receiver');
    for (const path of ['/', '/care-code', '/dashboard', '/caregiver/analytics']) {
      await page.goto(path);
      await expect(page).toHaveURL('/get-app', { timeout: 10000 });
    }
    await expect(page.getByRole('heading', { name: 'Open Sahay+ on your phone' })).toBeVisible();
  });

  test('Step 4b: should only create caregiver accounts', async ({ page }) => {
    let sent: any;
    await page.route(/\/api\/auth\/register/, async (route) => {
      sent = route.request().postDataJSON();
      await route.fulfill({ status: 201, contentType: 'application/json', body: '{"user":{}}' });
    });
    await page.goto('/login');
    await page.getByRole('button', { name: /Create an account/ }).click();
    await page.getByLabel('Your name').fill('Anita Patel');
    await page.getByLabel('Email').fill('anita@sahay.app');
    await page.getByLabel('Password', { exact: true }).fill('correct-horse');
    await page.getByRole('button', { name: /^Create account$/ }).click();
    await expect.poll(() => sent?.role).toBe('caregiver');
  });

  test('Step 5: should allow caregiver to link with senior using 6-character care code', async ({ page }) => {
    await injectSession(page, 'caregiver');
    await mockUnlinkedCaregiver(page);
    await page.goto('/care-code');
    await page.waitForLoadState('networkidle');

    // Caregiver sees link input
    await expect(page.getByRole('heading', { name: 'Link to Care Receiver' })).toBeVisible();
    const codeInput = page.getByPlaceholder(/6-character code/i);
    await expect(codeInput).toBeVisible();

    // Fill 6-character care code
    await codeInput.fill('T9TSXM');
    const linkButton = page.getByRole('button', { name: 'Link' });
    await expect(linkButton).toBeEnabled();
    await linkButton.click();

    // Successfully redirects to caregiver dashboard
    await expect(page).toHaveURL('/dashboard', { timeout: 10000 });
  });
});
