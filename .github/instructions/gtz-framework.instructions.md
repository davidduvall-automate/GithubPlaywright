---
description: "Generate a Playwright test from a .spec.md file. Use when: adding a new test scenario, creating test automation from a spec, building a Page Object Model."
agent: "agent"
tools: ["search", "editFiles", "runCommands", "playwright/*"]
---

# Add Test Scenario

You are generating a Playwright TypeScript test for the GlobalTranz TMS automation framework.

## Your Inputs

The user will provide a `.spec.md` file (or point you to one under `specs/`).

If no spec is provided, ask: "Which `.spec.md` file should I use? You can point me to an existing one in `specs/` or describe the scenario and I'll create one first."

## Context Files — Read These First

Before generating anything, read these files to understand the framework patterns:

- [fixtures.ts](../../lib/fixtures.ts) — Custom Playwright fixtures and Page Object injection
- [helpers.ts](../../lib/helpers.ts) — `defineElements()`, `secureFill()`, `reactSelectFill()`, `loginToApp()`
- [self-heal.ts](../../lib/self-heal.ts) — Self-healing locator system
- [test-data.ts](../../lib/data/test-data.ts) — Credentials and Excel-based test data
- [data-loader.ts](../../lib/data/data-loader.ts) — Excel workbook reader
- [LoginPage.ts](../../lib/pages/LoginPage.ts) — Login POM (reference pattern)
- [CreateQuotePage.ts](../../lib/pages/CreateQuotePage.ts) — LTL POM (reference pattern)
- [create-ltl-order.spec.ts](../../tests/ltl-order/create-ltl-order.spec.ts) — Data-driven test (reference pattern)
- [.prompt.md](../../.prompt.md) — Step-to-action mapping rules

## Workflow

Follow these steps in order:

### Step 1 — Read the Spec

Read the `.spec.md` file the user provided. Identify:
- Feature name → becomes `test.describe()`
- Test name(s) → becomes `test()`
- Preconditions → login, navigation, setup steps
- Steps → user actions to automate
- Expected results → assertions

### Step 2 — Check If a Page Object Exists

Search `lib/pages/` for an existing POM that covers the page(s) in the spec.
- If one exists, reuse it.
- If not, create a new POM (see Step 3).

### Step 3 — Create Page Object (if needed)

Use the Playwright MCP browser to navigate to the page in the spec and discover element roles, names, and labels.

Create the POM in `lib/pages/<PageName>.ts` following this exact pattern:

```typescript
import type { Page } from '@playwright/test';
import { defineElements, type ElementDef } from '../helpers';

const elements = {
  // Each element: role + name + purpose (for self-healing)
  submitButton: { role: 'button', name: 'SUBMIT', purpose: 'Submit form button' },
  nameInput:    { role: 'textbox', name: 'Name', purpose: 'Name input field' },
  // For tricky elements, add a custom locator:
  nmfcInput:    { role: 'textbox', name: 'NMFC#', purpose: 'NMFC input',
                  locator: (p) => p.getByLabel('NMFC#').or(p.getByLabel('NMFC')) },
} satisfies Record<string, ElementDef>;

export class YourPage {
  readonly page: Page;
  private readonly els;

  constructor(page: Page) {
    this.page = page;
    this.els = defineElements(page, elements);
  }

  // Use self-healing for every interaction:
  async clickSubmit() {
    const btn = await this.els.heal('submitButton');
    await btn.click();
  }

  async fillName(value: string) {
    const input = await this.els.heal('nameInput');
    await input.fill(value);
  }
}
```

**Rules:**
- Always use `defineElements()` — never raw locators in POMs
- Always use `this.els.heal('key')` for interactions — enables self-healing
- Use `secureFill()` for password fields only
- Use `reactSelectFill()` for React Select dropdowns is available in helpers
- Group related actions into named methods (e.g., `fillForm()`, `selectCustomer()`)

### Step 4 — Add Test Data

Determine if the test needs data-driven input:

**If data-driven (multiple rows/scenarios):**
1. Add a new sheet to `test-data/test-data.xlsx` with column headers matching a TypeScript interface
2. Add the interface and `get*()` function to `lib/data/test-data.ts`:
   ```typescript
   export interface YourRow { field1: string; field2: string; }
   export function getYourData(): YourRow[] { return readSheet<YourRow>('sheet-name'); }
   ```

**If single data set:**
- Add a named export object to `lib/data/test-data.ts`

**Credentials:** Always use `credentials.username` and `credentials.password` from test-data — never hardcode.

### Step 5 — Register Fixture (if new POM)

If you created a new Page Object in Step 3, register it in `lib/fixtures.ts`:
1. Import the new class
2. Add it to the `PageFixtures` type
3. Add the fixture factory in `base.extend()`

### Step 6 — Generate the Test File

Create the test in `tests/<module>/<scenario>.spec.ts` following this pattern:

```typescript
import { test, expect } from '../../lib/fixtures';
import { loginToApp } from '../../lib/helpers';
import { credentials, getYourData, type YourRow } from '../../lib/data/test-data';
import * as allure from 'allure-js-commons';

const dataRows = getYourData();

test.describe('Feature Name', () => {
  for (const [index, row] of dataRows.entries()) {
    test(`Test Name — ${row.label} (#${index + 1})`, async ({ page, yourPage }) => {

      await allure.step('Login to GlobalTranz TMS', async () => {
        await loginToApp(page, credentials.username, credentials.password);
      });

      await allure.step('Step description from spec', async () => {
        // Page Object method calls
      });

      await allure.step('Verify expected result', async () => {
        await expect(page.getByText('Success')).toBeVisible();
      });
    });
  }
});
```

**Rules:**
- Every user-visible step wrapped in `allure.step()`
- Use Page Object methods — never raw locators in test files
- Use `credentials` from test-data — never hardcode usernames/passwords
- Data-driven: loop over Excel rows, each row = separate named test
- Test file path mirrors spec file path: `specs/x/y.spec.md` → `tests/x/y.spec.ts`

### Step 7 — Run and Verify

Run the new test in headed mode:
```bash
export ENV_SECRET_KEY="$ENV_SECRET_KEY" && npx playwright test tests/<module>/<scenario>.spec.ts --headed
```

If the test fails, diagnose the error and fix it. Common issues:
- Wrong locator → Use MCP to re-inspect the element
- Timing → Add appropriate waits or increase timeout
- Overlay intercepting click → Use `{ force: true }` or dismiss the overlay first

### Step 8 — Summary

After the test passes, provide a summary:
- Files created/modified
- Number of test scenarios (data rows)
- Any self-healing that was triggered
- Remind the user to commit the spec + test + POM together
