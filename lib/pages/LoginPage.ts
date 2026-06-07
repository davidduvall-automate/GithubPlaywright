import type { Page } from '@playwright/test';
import { defineElements, secureFill, type ElementDef } from '../helpers';

// REVIEW comments resolved from test-3.spec.ts codegen recording — selectors verified.
const elements = {
  usernameInput: { role: 'textbox', name: 'Username or Email', purpose: 'Username or email input field for login' },
  passwordInput: { role: 'textbox', name: 'Password',          purpose: 'Password input field for login' },
  loginButton:   { role: 'button',  name: 'Log In',            purpose: 'Login submit button' },
} satisfies Record<string, ElementDef>;

export class LoginPage {
  readonly page: Page;
  private readonly els;

  constructor(page: Page) {
    this.page = page;
    this.els = defineElements(page, elements);
  }

  async goto() {
    // Use the direct login URL — matches codegen recording exactly.
    await this.page.goto(
      'https://subdomain.duvallsite.com/directory2/Account/Login?ReturnUrl=%2fcr2%2f',
      { waitUntil: 'domcontentloaded', timeout: 60_000 },
    );
  }

  async waitForReady() {
    await this.els.heal('usernameInput');
    await this.els.heal('passwordInput');
    await this.els.heal('loginButton');
  }

  async login(username: string, password: string) {
    // Match recording exactly: click wrapper to focus form, fill, Tab, fill, click
    await this.page.locator('#login_wrapper').click();
    const userInput = await this.els.heal('usernameInput');
    await userInput.fill(username);
    await userInput.press('Tab');
    const passInput = await this.els.heal('passwordInput');
    await secureFill(passInput, password);
    const loginBtn  = await this.els.heal('loginButton');
    await loginBtn.click();
    // Do NOT wait for URL/load here — the React SPA load event is unreliable.
    // The caller is responsible for asserting the post-login state.
  }

  async fillUsername(username: string) {
    const input = await this.els.heal('usernameInput');
    await input.fill(username);
  }

  async fillPassword(password: string) {
    const input = await this.els.heal('passwordInput');
    await secureFill(input, password);
  }

  async clickLogin() {
    const btn = await this.els.heal('loginButton');
    await btn.click();
  }

  /** Wait for the dashboard to be ready after login. */
  async waitForLoaderToDisappear() {
    // Wait for the URL to leave the login page first, then for dashboard content.
    await this.page.waitForURL(
      url => !url.pathname.toLowerCase().includes('login'),
      { waitUntil: 'commit', timeout: 120_000 },
    );
  }
}
