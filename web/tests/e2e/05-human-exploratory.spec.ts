import { test, expect } from '@playwright/test';
import { setupMockApi, injectSession } from './helpers/mock-api';
import {
  humanClick,
  humanType,
  humanScroll,
  auditVisualLayout,
  monitorBrowserErrors,
} from './helpers/human-actions';

/**
 * @file 05-human-exploratory.spec.ts
 * @description Human-Like Exploratory QA Test Suite for Sahay+.
 *
 * Simulates real human behaviors across all core modules:
 * - Observing page layout, contrast, and headings before clicking
 * - Realistic mouse hover, hesitation pauses, and keystroke-cadence typing
 * - Caregiver persona: schedule management, empty input resilience, Chemist 1-tap WhatsApp refills
 * - Adversarial & edge cases: mid-flow page refresh, browser back navigation, mobile viewport audits
 */

test.describe('Human-Like Exploratory QA Testing: First Visit', () => {
  test('Exploratory 1: Newcomer observes onboarding', async ({ page }) => {
    const errorMonitor = monitorBrowserErrors(page);
    await setupMockApi(page);

    await page.goto('/');
    await page.waitForLoadState('networkidle');

    // Human observes the initial landing screen
    await expect(page.locator('h1, h2').first()).toBeVisible();

    // Visual layout audit: verify no horizontal scroll overflow
    const layout = await auditVisualLayout(page);
    expect(layout.hasHorizontalOverflow).toBeFalsy();

    // Human scrolls down to read the full page
    await humanScroll(page, 200);

    // If on landing page, click Get Started to begin
    const getStartedBtn = page.getByRole('link', { name: /Get Started|Start/i }).or(
      page.getByRole('button', { name: /Get Started|Start/i })
    ).first();

    if (await getStartedBtn.isVisible().catch(() => false)) {
      await humanClick(getStartedBtn);
      await page.waitForLoadState('networkidle');
    }

    errorMonitor.stop();
    if (errorMonitor.errors.length > 0) {
      console.log('CAPTURED_EXPLORATORY_2_ERRORS:', errorMonitor.errors);
    }
    expect(errorMonitor.errors.length).toBe(0);
  });
});

test.describe('Human-Like Exploratory QA Testing: Caregiver Persona', () => {
  test('Exploratory 4: Medication form input resilience & neighborhood chemist refills', async ({ page }) => {
    const errorMonitor = monitorBrowserErrors(page);
    await setupMockApi(page, 'caregiver');
    await injectSession(page, 'caregiver');

    // 1. Navigate to caregiver dashboard
    await page.goto('/dashboard');
    await page.waitForLoadState('networkidle');

    // Human scrolls down to inspect existing regimen
    await humanScroll(page, 150);

    // Open Medication Form on dashboard
    const openAddMedBtn = page.getByRole('button', { name: /Add medication/i }).first();
    await humanClick(openAddMedBtn);

    // Adversarial Check: Submit button inside form is disabled when required inputs are empty
    const submitBtn = page.getByRole('button', { name: 'Add medication' }).last();
    await expect(submitBtn).toBeDisabled();

    // Human enters realistic medication details with keystroke cadence
    const nameInput = page.getByPlaceholder(/e\.g\., Aspirin|Medication name/i).first();
    await humanType(nameInput, 'Atorvastatin', { delayMs: 70, makeTypo: true });

    const doseInput = page.getByPlaceholder(/e\.g\., 1 tablet|Dosage/i).first();
    await humanType(doseInput, '20mg', { delayMs: 65 });

    // Select Meal Timing: "Before Meal"
    const beforeMealOption = page.getByRole('button', { name: /Before Meal/i }).first();
    if (await beforeMealOption.isVisible().catch(() => false)) {
      await humanClick(beforeMealOption);
    }

    // Now submit button is enabled!
    await expect(submitBtn).toBeEnabled();
    await humanClick(submitBtn);
    await page.waitForTimeout(600);

    // 2. Navigate to Pharmacist Panel
    await page.goto('/caregiver/pharmacist');
    await page.waitForLoadState('networkidle');

    await expect(page.getByRole('heading', { name: 'Pharmacist Panel' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Local Pharmacy' })).toBeVisible();

    // Verify 1-Tap Direct WhatsApp Refill Section
    await expect(page.getByText(/Chemist Direct Refill/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /1-Tap WhatsApp Refill/i })).toBeVisible();

    // Human clicks "Copy Text" button to copy pre-formatted WhatsApp refill message
    const copyBtn = page.getByRole('button', { name: /Copy Text/i });
    await humanClick(copyBtn);
    await expect(page.getByText(/Copied/i)).toBeVisible({ timeout: 3000 });

    errorMonitor.stop();
    if (errorMonitor.errors.length > 0) {
      console.log('CAPTURED_EXPLORATORY_2_ERRORS:', errorMonitor.errors);
    }
    expect(errorMonitor.errors.length).toBe(0);
  });

  test('Exploratory 5: Habit pattern insights delay bands & temporary care handover', async ({ page }) => {
    const errorMonitor = monitorBrowserErrors(page);
    await setupMockApi(page, 'caregiver');
    await injectSession(page, 'caregiver');

    // 1. Navigate to Analytics
    await page.goto('/caregiver/analytics');
    await page.waitForLoadState('networkidle');

    // Observe Time-of-Day Consistency Performance Bands
    await expect(page.getByText(/Habit Pattern Insights & Delay Analytics/i)).toBeVisible();
    await expect(page.getByText(/Morning Routine/i).first()).toBeVisible();
    await expect(page.getByText(/Afternoon Routine/i).first()).toBeVisible();
    await expect(page.getByText(/Evening Routine/i).first()).toBeVisible();

    // Observe Proactive Schedule Recommendations
    await expect(page.getByRole('heading', { name: /Proactive Schedule Recommendations/i })).toBeVisible();
    await expect(page.getByText(/Generated from rolling 7-day intake timestamps/i)).toBeVisible();

    // 2. Navigate to Temporary Care Handover
    await page.goto('/caregiver/roles');
    await page.waitForLoadState('networkidle');

    await expect(page.getByRole('heading', { name: 'Care Roles' })).toBeVisible();

    // Click "Start a handover" to open form
    const initiateBtn = page.getByRole('button', { name: /Start a handover/i });
    await humanClick(initiateBtn);

    // Enter secondary caregiver details with human typing
    const nameInput = page.getByPlaceholder(/Sister, Sibling/i).first();
    await humanType(nameInput, 'Sister Priya', { delayMs: 60 });

    const emailInput = page.getByPlaceholder(/sister@example\.com/i).first();
    await humanType(emailInput, 'priya.sister@gmail.com', { delayMs: 65, makeTypo: true });

    // Confirm Handover and generate claim code
    const confirmBtn = page.getByRole('button', { name: /Confirm Handover/i });
    await humanClick(confirmBtn);
    await page.waitForTimeout(600);

    // Verify Active Handover state with claim/invite code
    await expect(page.getByText(/Handed to Sister Priya/i)).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('Care code', { exact: true })).toBeVisible();

    // Human clicks "Resume Full Care (End Handover)" to restore primary caregiver authority
    const endHandoverBtn = page.getByRole('button', { name: /Resume Full Care \(End Handover\)/i });
    await humanClick(endHandoverBtn);
    await page.waitForTimeout(600);

    // Verify return to initial state with Initiate button visible
    await expect(page.getByRole('button', { name: /Start a handover/i })).toBeVisible({ timeout: 10000 });

    errorMonitor.stop();
    if (errorMonitor.errors.length > 0) {
      console.log('CAPTURED_EXPLORATORY_2_ERRORS:', errorMonitor.errors);
    }
    expect(errorMonitor.errors.length).toBe(0);
  });

  test('Exploratory 6: Mid-flow page refresh & browser back-navigation resilience', async ({ page }) => {
    const errorMonitor = monitorBrowserErrors(page);
    await setupMockApi(page, 'caregiver');
    await injectSession(page, 'caregiver');

    // Navigate to Contextual Notes
    await page.goto('/caregiver/notes');
    await page.waitForLoadState('networkidle');

    // Expand Note Creator
    const addNoteBtn = page.getByRole('button', { name: /Add a note/i });
    await humanClick(addNoteBtn);

    // Human writes a contextual note
    const noteInput = page.getByPlaceholder(/Why did something change/i).first();
    await humanType(noteInput, 'Slight joint stiffness reported this morning.', { delayMs: 60 });

    const saveBtn = page.getByRole('button', { name: /Save note/i });
    await humanClick(saveBtn);
    await page.waitForTimeout(400);

    // Verify note rendered
    await expect(page.getByText('Slight joint stiffness reported this morning.').first()).toBeVisible();

    // Adversarial Check: Page Refresh Mid-Session
    await page.reload();
    await page.waitForLoadState('networkidle');

    // Verify session and note persist across refresh without session drop
    await expect(page.getByText('Slight joint stiffness reported this morning.').first()).toBeVisible();

    // Adversarial Check: Browser Back Button Navigation
    await page.goto('/caregiver/doctor-prep');
    await page.waitForLoadState('networkidle');
    await expect(page.getByRole('heading', { name: /Doctor Visit Prep/i })).toBeVisible();

    // Click browser Back
    await page.goBack();
    await page.waitForLoadState('networkidle');

    // Confirms back navigation returns to Notes seamlessly
    await expect(page.getByRole('heading', { name: /Notes/i }).first()).toBeVisible();

    errorMonitor.stop();
    if (errorMonitor.errors.length > 0) {
      console.log('CAPTURED_EXPLORATORY_2_ERRORS:', errorMonitor.errors);
    }
    expect(errorMonitor.errors.length).toBe(0);
  });
});
