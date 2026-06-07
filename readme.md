# Davidduvall — Playwright Test Automation Framework

AI-powered Playwright test automation for my application, featuring self-healing locators, data-driven testing, and Allure reporting.

## Key Features

- **Self-Healing Locators** — 3-tier recovery: primary locator → LLM-powered fix → fuzzy match
- **defineElements POM** — Page Objects with role-based selectors enabling auto-healing
- **Data-Driven Testing** — Business data in Excel (`test-data/test-data.xlsx`), one row = one test
- **Encrypted Credentials** — AES-256-GCM encryption for `.env` secrets
- **Allure Reporting** — Single-file HTML report with self-healing event tracking
- **secureFill** — Masks passwords in Playwright traces and reports

## Prerequisites

- **Node.js** ≥ 18
- **npm** ≥ 9
- A GitHub account (for LLM self-healing via GitHub Models API)

## Setup

```bash
# 1. Clone the repo
git clone https://github.com/davidduvall-automate/playwrightRepo1.git
cd davidduvall-automation

# 2. Install dependencies
npm install

# 3. Install Playwright browsers
npx playwright install chromium

# 4. Configure environment
cp .env.example .env
# Edit .env — fill in TEST_USERNAME, TEST_PASSWORD, and LLM_API_KEY
```

## Running Tests

```bash
# Run all tests
npm test

# Run with browser visible
npm run test:headed

# Run tests + generate Allure report
npm run test:full

# Debug mode (step through)
npm run test:debug

# Playwright UI mode
npm run test:ui

# Run specific browser
npm run test:chromium
npm run test:firefox
npm run test:webkit
```

## Reports

After a test run, the Allure report is saved to `reports/Davidduvall-Test-Report.html`.

To generate manually:

```bash
npm run allure:single
```

## Project Structure

```
specs/           → Business-language test specs (.spec.md)
tests/           → Playwright test files (.spec.ts) — mirrors specs/
lib/
  fixtures.ts    → Custom Playwright fixtures (Page Object injection)
  helpers.ts     → defineElements(), secureFill(), reactSelectFill(), loginToApp()
  self-heal.ts   → LLM-powered runtime self-healing
  pages/         → Page Object Models (LoginPage, CreateQuotePage, etc.)
  data/
    test-data.ts → Credentials + business data loaders
    data-loader.ts → Excel workbook reader
  utils/
    crypto.ts    → AES-256-GCM encryption for .env secrets
test-data/
  test-data.xlsx → Excel workbook with test data (one sheet per category)
```

## Environment Variables

| Variable | Description |
|---|---|
| `TEST_USERNAME` | TMS login username |
| `TEST_PASSWORD` | TMS login password |
| `LLM_API_KEY` | GitHub PAT or OpenAI key (for self-healing) |
| `LLM_BASE_URL` | LLM API endpoint (default: GitHub Models) |
| `LLM_MODEL` | Model name (default: `gpt-4o`) |
| `ENV_SECRET_KEY` | Master key for AES-256-GCM encrypted secrets |

See `.env.example` for all options.

## Self-Healing Locators

The framework includes an AI-powered self-healing system (`lib/self-heal.ts`) that automatically recovers from broken locators at runtime — no manual intervention needed.

**How it works (3 tiers):**

1. **Primary locator** — tries the `defineElements()` role-based locator first
2. **LLM healing** — if the primary fails, captures an `ariaSnapshot` of the page and sends it to an LLM (GPT-4o via GitHub Models) to generate a corrected locator
3. **Fuzzy match** — falls back to `getByRole()` with fuzzy `name` matching as a last resort

**What happens when healing triggers:**

- A `⚠️ SELF-HEALING ACTIVATED` step appears in the Allure report
- Old and new locator details are attached for review
- An `ACTION REQUIRED: Update the POM` note is added so developers can fix the source

**Why it matters:** UI changes (renamed buttons, updated labels) won't break your test suite. Tests keep running while the team updates Page Objects at their own pace.

**Requirements:** Set `LLM_API_KEY` in `.env` — a GitHub PAT works out of the box with GitHub Models (free).

## Adding New Tests

1. Write a spec in `specs/module/scenario.spec.md` (business language)
2. Generate the test using **GitHub Copilot** — open the Chat panel and run:
   ```
   /add-test specs/module/scenario.spec.md
   ```
   This AI prompt auto-generates the `.spec.ts` test file, Page Objects, and fixtures by reading the spec and inspecting the live app via Playwright MCP.
3. Add test data rows in `test-data/test-data.xlsx` if data-driven
4. Review the generated code — check Page Object selectors and assertions

> **Manual alternative:** You can also create `tests/module/scenario.spec.ts` and `lib/pages/` files by hand following the patterns in the existing tests.

For detailed framework conventions, see `AI-Testing-Approach.md`.
