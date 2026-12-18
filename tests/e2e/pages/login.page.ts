import { Page, Locator, expect } from '@playwright/test';

/**
 * @file login.page.ts
 * @description Page Object Model (POM) for the Authentication screens.
 * Sign in uses email + password; "Create an account" switches to the
 * sign-up form (name, role, email, password).
 */

export class LoginPage {
  readonly page: Page;
  readonly emailInput: Locator;
  readonly passwordInput: Locator;
  readonly signInButton: Locator;
  readonly createAccountButton: Locator;
  readonly switchToSignUp: Locator;
  readonly nameInput: Locator;
  readonly caregiverRoleButton: Locator;
  readonly receiverRoleButton: Locator;
  readonly errorMessage: Locator;

  /**
   * Initializes the LoginPage with the provided Playwright Page instance.
   * @param {Page} page - The Playwright Page object.
   */
  constructor(page: Page) {
    this.page = page;
    this.emailInput = page.locator('input[type="email"]');
    this.passwordInput = page.locator('input[autocomplete="current-password"], input[autocomplete="new-password"]');
    this.signInButton = page.getByRole('button', { name: /^Sign in$/ });
    this.createAccountButton = page.getByRole('button', { name: /^Create account$/ });
    this.switchToSignUp = page.getByRole('button', { name: /Create an account/ });
    this.nameInput = page.locator('input[autocomplete="name"]');
    this.caregiverRoleButton = page.locator('button:has-text("Caregiver")');
    this.receiverRoleButton = page.locator('button:has-text("Care Receiver")');
    this.errorMessage = page.locator('[role="alert"]');
  }

  /**
   * Navigates the browser to the login page.
   * @returns {Promise<void>}
   */
  async goto() {
    await this.page.goto('/login');
  }

  /**
   * Signs in with email and password.
   * @param {string} email - The user's email address.
   * @param {string} password - The user's password.
   * @returns {Promise<void>}
   */
  async login(email: string, password: string) {
    await this.emailInput.fill(email);
    await this.passwordInput.fill(password);
    await this.signInButton.click();
  }

  /**
   * Creates a new account.
   *
   * @param {string} email - The user's email address.
   * @param {string} password - At least 8 characters.
   * @param {string} name - The user's full name.
   * @param {'caregiver' | 'care_receiver'} role - The role to assign to the new user.
   * @returns {Promise<void>}
   */
  async signup(email: string, password: string, name: string, role: 'caregiver' | 'care_receiver') {
    await this.switchToSignUp.click();
    await this.nameInput.fill(name);
    if (role === 'caregiver') {
      await this.caregiverRoleButton.click();
    } else {
      await this.receiverRoleButton.click();
    }
    await this.emailInput.fill(email);
    await this.passwordInput.fill(password);
    await this.createAccountButton.click();
  }
}
