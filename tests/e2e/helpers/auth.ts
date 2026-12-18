import { Page, expect } from '@playwright/test';
import fs from 'fs';

/**
 * @file auth.ts
 * @description Authentication helper utilities for E2E tests.
 * This module provides shared functionality for logging in users and
 * persisting their authentication state to disk. By saving the
 * storage state, subsequent tests can bypass the login flow,
 * significantly reducing test execution time.
 */

/**
 * Signs in (or creates the account first when name and role are given) and
 * saves the resulting storage state, including the Supabase session.
 *
 * @param {Page} page - The Playwright Page instance to perform actions in.
 * @param {string} email - The user's email address.
 * @param {string} password - The user's password (8+ characters for new accounts).
 * @param {string} [name] - Name for a new account.
 * @param {'caregiver' | 'care_receiver'} [role] - Role for a new account.
 * @returns {Promise<void>}
 */
export async function loginAndSaveState(
  page: Page,
  email: string,
  password: string,
  name?: string,
  role?: 'caregiver' | 'care_receiver',
) {
  await page.goto('/login');

  if (name && role) {
    await page.getByRole('button', { name: /Create an account/ }).click();
    await page.locator('input[autocomplete="name"]').fill(name);
    await page.click(`text=${role === 'caregiver' ? 'Caregiver' : 'Care Receiver'}`);
  }

  await page.fill('input[type="email"]', email);
  await page.locator('input[autocomplete="current-password"], input[autocomplete="new-password"]').fill(password);
  await page.getByRole('button', { name: name && role ? /^Create account$/ : /^Sign in$/ }).click();

  // Verify login success
  await expect(page).not.toHaveURL('/login');

  // Save state to a file
  await page.context().storageState({ path: 'auth/user.json' });
}
