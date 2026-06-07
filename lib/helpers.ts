import type { Page, Locator } from '@playwright/test';
import { LoginPage } from './pages/LoginPage';
import { selfHealingLocator, type ElementDescriptor } from './self-heal';

// ── Element Definition (single source of truth) ─────────────

/**
 * Defines an element once — role, name, purpose — and optionally a custom locator.
 *
 * By default, the locator is auto-created from `page.getByRole(role, { name })`.
 * For elements that need a different strategy (getByLabel, .or(), etc.), provide
 * a `locator` factory function.
 */
export interface ElementDef {
  purpose: string;
  role: string;
  name: string;
  /** Override the default getByRole locator with a custom one */
  locator?: (page: Page) => Locator;
}

type ElementsResult<T extends Record<string, ElementDef>> = {
  locators: { [K in keyof T]: Locator };
  descriptors: { [K in keyof T]: ElementDescriptor };
  /** Self-heal a locator by key name */
  heal: (key: keyof T) => Promise<Locator>;
};

/**
 * Create locators + descriptors from a single element definitions map.
 *
 * Usage:
 * ```ts
 * const els = defineElements(page, {
 *   username: { role: 'textbox', name: 'Username', purpose: 'Username input field' },
 *   login:    { role: 'button',  name: 'LOGIN',    purpose: 'Login submit button' },
 *   // Custom locator for tricky elements:
 *   nmfc:     { role: 'textbox', name: 'NMFC#', purpose: 'NMFC input',
 *               locator: (p) => p.getByLabel('NMFC#').or(p.getByLabel('NMFC')) },
 * });
 *
 * await els.locators.username.fill('admin');
 * // Or with self-healing:
 * const btn = await els.heal('login');
 * await btn.click();
 * ```
 */
export function defineElements<T extends Record<string, ElementDef>>(
  page: Page,
  defs: T,
): ElementsResult<T> {
  const locators = {} as { [K in keyof T]: Locator };
  const descriptors = {} as { [K in keyof T]: ElementDescriptor };

  for (const [key, def] of Object.entries(defs) as [keyof T & string, ElementDef][]) {
    locators[key] = def.locator
      ? def.locator(page)
      : page.getByRole(def.role as any, { name: def.name });

    descriptors[key] = { purpose: def.purpose, role: def.role, name: def.name };
  }

  const heal = async (key: keyof T): Promise<Locator> => {
    return selfHealingLocator(page, descriptors[key], locators[key]);
  };

  return { locators, descriptors, heal };
}

// ── Authentication ──────────────────────────────────────────

/** Login to GlobalTranz IS portal with given credentials. */
export async function loginToApp(page: Page, username: string, password: string) {
  const loginPage = new LoginPage(page);
  await loginPage.goto();
  await loginPage.waitForReady();
  await loginPage.login(username, password);
  await loginPage.waitForLoaderToDisappear();
}

// ── Loaders & Spinners ──────────────────────────────────────

/** Wait for any page loader/spinner to disappear. */
export async function waitForLoaderToDisappear(page: Page, timeout = 30_000) {
  const loader = page.locator('.loading-overlay, .spinner, [class*="loader"]');
  await loader.waitFor({ state: 'hidden', timeout }).catch(() => {});
}

// ── Debugging ───────────────────────────────────────────────

/** Take a named screenshot for debugging. */
export async function debugScreenshot(page: Page, name: string) {
  await page.screenshot({ path: `test-results/debug-${name}.png`, fullPage: true });
}

// ── Secure Fill (mask sensitive values from traces) ─────────

/**
 * Fill a text input with a sensitive value (e.g. password) without
 * exposing the value in Playwright trace steps or Allure reports.
 *
 * Uses DOM `evaluate()` instead of `fill()` so Playwright never logs
 * the actual value in any step name.
 */
export async function secureFill(locator: Locator, value: string) {
  await locator.click();
  await locator.evaluate((el, val) => {
    const input = el as HTMLInputElement;
    // Use native setter for React compatibility
    const setter = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype, 'value',
    )?.set;
    if (setter) setter.call(input, val);
    else input.value = val;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);
}

// ── React Select ────────────────────────────────────────────

/**
 * Interact with a React Select dropdown.
 *
 * Handles the full lifecycle: activate → type → wait for results → select option.
 */
export async function reactSelectFill(
  page: Page,
  inputLocator: Locator,
  searchText: string,
  options: {
    /** Click option containing this exact text (strict match) */
    optionText?: string;
    /** Click the first option containing this text (partial match) */
    optionContains?: string;
    /** Placeholder text to click if the input is hidden (e.g. 'Select Class') */
    placeholderText?: string;
    /** Timeout for waiting on dropdown options (default: 30s) */
    timeout?: number;
  } = {},
) {
  const timeout = options.timeout ?? 30_000;

  if (options.placeholderText) {
    const placeholder = page.getByText(options.placeholderText);
    await placeholder.scrollIntoViewIfNeeded();
    await placeholder.click();
  } else {
    await inputLocator.click({ force: true });
    await inputLocator.clear();
  }

  await inputLocator.pressSequentially(searchText, { delay: 100 });

  // Wait for the dropdown menu container to appear
  await page.locator('[id*="-listbox"], [role="listbox"], [class*="menu"]').first().waitFor({ state: 'visible', timeout });

  if (options.optionText) {
    const option = page.getByText(options.optionText, { exact: true });
    await option.waitFor({ state: 'visible', timeout });
    await option.click();
    await option.waitFor({ state: 'hidden', timeout: 10_000 }).catch(() => {});
  } else if (options.optionContains) {
    const option = page.locator('[id*="-option-"]')
      .filter({ hasText: options.optionContains })
      .first();
    await option.waitFor({ state: 'visible', timeout });
    await option.click();
    await option.waitFor({ state: 'hidden', timeout: 10_000 }).catch(() => {});
  }
}

/**
 * Clear a React Select's current value.
 *
 * Clicks the clear indicator (×) if present, or uses keyboard to backspace.
 */
export async function reactSelectClear(page: Page, inputLocator: Locator) {
  // Find the control wrapper by navigating up from the input (using Playwright's locator composition)
  const controlArea = page.locator('[class*="control"]').filter({ has: inputLocator }).first();
  const clearBtn = controlArea.locator('[class*="indicatorContainer"]').filter({ has: page.locator('svg') }).first();

  if (await clearBtn.isVisible({ timeout: 2_000 }).catch(() => false)) {
    await clearBtn.click();
  } else {
    await inputLocator.click({ force: true });
    await inputLocator.press('Control+a');
    await inputLocator.press('Backspace');
  }
}

/**
 * Get the currently selected value text from a React Select.
 */
export async function reactSelectGetValue(page: Page, inputLocator: Locator): Promise<string> {
  // Find the container by looking for elements with singleValue class near the input
  const singleValue = page.locator('[class*="singleValue"]').first();
  if (await singleValue.isVisible({ timeout: 2_000 }).catch(() => false)) {
    return (await singleValue.textContent()) ?? '';
  }
  return '';
}

// ── React Modal / Dialog ────────────────────────────────────

/**
 * Wait for a React modal/dialog to appear.
 *
 * @param page    Playwright page
 * @param name    Accessible name of the dialog (optional — if omitted, waits for any dialog)
 * @param timeout Max wait time (default: 30s)
 */
export async function reactModalWaitFor(
  page: Page,
  options: { name?: string; timeout?: number } = {},
) {
  const timeout = options.timeout ?? 30_000;
  const dialog = options.name
    ? page.getByRole('dialog', { name: options.name })
    : page.getByRole('dialog');
  await dialog.waitFor({ state: 'visible', timeout });
  return dialog;
}

/**
 * Dismiss a React modal by clicking a button inside it.
 *
 * @param dialog    The dialog locator
 * @param buttonName  Accessible name of the button to click (e.g. 'Close', 'Cancel', 'OK')
 */
export async function reactModalClickButton(dialog: Locator, buttonName: string) {
  const btn = dialog.getByRole('button', { name: buttonName });
  await btn.waitFor({ state: 'visible', timeout: 10_000 });
  await btn.click();
}

/**
 * Get all text content from a React modal/dialog.
 */
export async function reactModalGetText(dialog: Locator): Promise<string> {
  return (await dialog.textContent()) ?? '';
}

// ── React Toast / Notification ──────────────────────────────

/**
 * Wait for a toast notification and return its text.
 *
 * Common React toast libraries (react-toastify, react-hot-toast) use
 * role="alert" or class patterns like "Toastify", "toast".
 */
export async function reactToastWaitFor(
  page: Page,
  options: { text?: string | RegExp; timeout?: number } = {},
): Promise<string> {
  const timeout = options.timeout ?? 15_000;
  const toast = page.locator('[role="alert"], [class*="toast"], [class*="Toastify"]').first();
  await toast.waitFor({ state: 'visible', timeout });

  if (options.text) {
    const pattern = options.text instanceof RegExp ? options.text : new RegExp(options.text, 'i');
    await page.locator('[role="alert"], [class*="toast"], [class*="Toastify"]')
      .filter({ hasText: pattern })
      .first()
      .waitFor({ state: 'visible', timeout });
  }

  return (await toast.textContent()) ?? '';
}

/**
 * Dismiss a toast notification if a close button is present.
 */
export async function reactToastDismiss(page: Page) {
  const closeBtn = page.locator('[class*="toast"] button[aria-label="close"], [class*="Toastify__close-button"]').first();
  if (await closeBtn.isVisible({ timeout: 3_000 }).catch(() => false)) {
    await closeBtn.click();
  }
}

// ── React Tabs ──────────────────────────────────────────────

/**
 * Click a React tab by its name.
 */
export async function reactTabClick(page: Page, tabName: string) {
  const tab = page.getByRole('tab', { name: tabName });
  await tab.waitFor({ state: 'visible', timeout: 10_000 });
  await tab.click();
}

/**
 * Get the currently selected tab name.
 */
export async function reactTabGetSelected(page: Page): Promise<string> {
  const selected = page.locator('[role="tab"][aria-selected="true"]');
  return (await selected.textContent()) ?? '';
}
