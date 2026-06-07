import { execSync } from 'child_process';
import path from 'path';
import fs from 'fs';
import os from 'os';
import type { FullConfig, FullResult, Reporter } from '@playwright/test/reporter';

/** Default failure categories for Allure reports. */
const CATEGORIES = [
  {
    name: '⚠️ Self-Healed Tests',
    description: 'Tests that passed but used self-healing to fix broken locators. Update POMs to resolve.',
    matchedStatuses: ['passed'],
    messageRegex: '.*SELF-HEALING ACTIVATED.*',
  },
  {
    name: 'Product Defects',
    description: 'Failures caused by actual application bugs',
    matchedStatuses: ['failed'],
    messageRegex: '.*expect\\(.*\\).*',
  },
  {
    name: 'Test Defects',
    description: 'Failures caused by test code issues (broken locators, timeouts, etc.)',
    matchedStatuses: ['broken'],
  },
  {
    name: 'Known Issues',
    description: 'Tests with known problems or flaky behavior',
    matchedStatuses: ['unknown'],
  },
  {
    name: 'Element Not Found',
    description: 'Locator or element resolution failures',
    matchedStatuses: ['failed', 'broken'],
    messageRegex: '.*(locator|element|selector|waiting for|Timeout).*',
  },
];

/**
 * Custom reporter that auto-generates the Allure single-file report
 * after every test run — works from CLI, Test Explorer, and CI.
 *
 * Populates: categories, executor info, and trend history.
 */
class AllureSingleFileReporter implements Reporter {
  onBegin(_config: FullConfig) {
    // Clear old results so the report only shows the current run
    const resultsDir = path.resolve(__dirname, '..', 'allure-results');
    if (fs.existsSync(resultsDir)) {
      fs.rmSync(resultsDir, { recursive: true, force: true });
      console.log('[report] Cleared old allure-results');
    }
  }

  onEnd(_result: FullResult) {
    const rootDir = path.resolve(__dirname, '..');
    const resultsDir = path.resolve(rootDir, 'allure-results');
    const reportsDir = path.resolve(rootDir, 'reports');
    const historyDir = path.resolve(rootDir, 'allure-history');

    // ── 1. Write categories.json ──
    fs.writeFileSync(
      path.join(resultsDir, 'categories.json'),
      JSON.stringify(CATEGORIES, null, 2),
    );

    // ── 2. Write executor.json ──
    const executor = {
      name: process.env.CI ? 'CI Pipeline' : os.userInfo().username,
      type: process.env.CI ? 'jenkins' : 'local',
      buildName: `Test Run — ${new Date().toISOString().slice(0, 19).replace('T', ' ')}`,
      buildUrl: process.env.BUILD_URL || '',
      reportName: 'GlobalTranz Test Report',
    };
    fs.writeFileSync(
      path.join(resultsDir, 'executor.json'),
      JSON.stringify(executor, null, 2),
    );

    // ── 3. Copy previous history into allure-results for trend data ──
    const prevHistory = path.join(historyDir);
    const resultsHistory = path.join(resultsDir, 'history');
    if (fs.existsSync(prevHistory)) {
      fs.cpSync(prevHistory, resultsHistory, { recursive: true });
    }

    // ── 4. Tag self-healed results so Allure Categories can match them ──
    this.tagSelfHealedResults(resultsDir);

    // ── Generate report ──
    console.log('\n[report] Generating Allure single-file report...');
    try {
      // First generate a regular report to capture history
      execSync('npx allure generate allure-results --clean -o allure-report-temp', {
        cwd: rootDir,
        stdio: 'inherit',
        timeout: 30_000,
      });

      // Preserve history for trend graphs on next run
      const generatedHistory = path.join(rootDir, 'allure-report-temp', 'history');
      if (fs.existsSync(generatedHistory)) {
        if (fs.existsSync(historyDir)) {
          fs.rmSync(historyDir, { recursive: true, force: true });
        }
        fs.cpSync(generatedHistory, historyDir, { recursive: true });
      }

      // Clean up the temp report
      fs.rmSync(path.join(rootDir, 'allure-report-temp'), { recursive: true, force: true });

      // Now generate the single-file report for distribution
      execSync('npx allure generate allure-results --single-file --clean -o reports', {
        cwd: rootDir,
        stdio: 'inherit',
        timeout: 30_000,
      });

      // Rename to a meaningful filename
      const src = path.join(reportsDir, 'index.html');
      const dest = path.join(reportsDir, 'GlobalTranz-Test-Report.html');
      if (fs.existsSync(src)) {
        if (fs.existsSync(dest)) fs.unlinkSync(dest);
        fs.renameSync(src, dest);
      }

      console.log('[report] Report saved to reports/GlobalTranz-Test-Report.html');

      // ── 4. Self-healing summary ──
      this.printSelfHealingSummary(resultsDir);
    } catch (err) {
      console.error('[report] Failed to generate report:', err);
    }
  }

  /**
   * Post-process allure-results: inject statusDetails.message into self-healed
   * test results so Allure's Categories tab can match them via messageRegex.
   */
  private tagSelfHealedResults(resultsDir: string) {
    try {
      const resultFiles = fs.readdirSync(resultsDir).filter(f => f.endsWith('-result.json'));

      for (const file of resultFiles) {
        const filePath = path.join(resultsDir, file);
        const content = JSON.parse(fs.readFileSync(filePath, 'utf-8'));

        const hasHealingStep = JSON.stringify(content.steps || []).includes('SELF-HEALING ACTIVATED');
        const hasHealingLabel = (content.labels || []).some(
          (l: { name: string; value: string }) => l.name === 'self-healed' && l.value === 'true',
        );

        if (hasHealingStep || hasHealingLabel) {
          // Add statusDetails.message so Allure Categories 'messageRegex' can match
          content.statusDetails = content.statusDetails || {};
          content.statusDetails.message =
            (content.statusDetails.message || '') +
            ' ⚠️ SELF-HEALING ACTIVATED — locator updates needed';
          fs.writeFileSync(filePath, JSON.stringify(content, null, 2));
        }
      }
    } catch {
      // Non-critical
    }
  }

  /** Scan allure-results for self-healing events and print a console summary. */
  private printSelfHealingSummary(resultsDir: string) {
    try {
      const resultFiles = fs.readdirSync(resultsDir).filter(f => f.endsWith('-result.json'));
      const healedTests: string[] = [];

      for (const file of resultFiles) {
        const content = JSON.parse(fs.readFileSync(path.join(resultsDir, file), 'utf-8'));
        const hasHealingStep = JSON.stringify(content.steps || []).includes('SELF-HEALING ACTIVATED');
        const hasHealingLabel = (content.labels || []).some(
          (l: { name: string; value: string }) => l.name === 'self-healed' && l.value === 'true',
        );
        if (hasHealingStep || hasHealingLabel) {
          healedTests.push(content.name || content.fullName || file);
        }
      }

      if (healedTests.length > 0) {
        console.log('\n' + '='.repeat(70));
        console.log('⚠️  SELF-HEALING SUMMARY — Locator updates needed!');
        console.log('='.repeat(70));
        for (const name of healedTests) {
          console.log(`  • ${name}`);
        }
        console.log('='.repeat(70));
        console.log(`  Total: ${healedTests.length} test(s) used self-healing.`);
        console.log('  Open the Allure report and check the "⚠️ Self-Healed Tests" category');
        console.log('  for details on which Page Object locators need updating.');
        console.log('='.repeat(70) + '\n');
      }
    } catch {
      // Non-critical — don't block the report
    }
  }
}

export default AllureSingleFileReporter;
