import type { Page, Locator } from '@playwright/test';
import OpenAI from 'openai';
import dotenv from 'dotenv';
import * as allure from 'allure-js-commons';
import { resolveSecret } from './utils/crypto';

dotenv.config();

/**
 * Self-healing locator utility — LLM-powered.
 *
 * When a primary locator fails:
 * 1. Captures the live page accessibility snapshot
 * 2. Sends the snapshot + element description to an LLM (GitHub Models / OpenAI)
 * 3. LLM analyzes the page and returns the correct locator
 * 4. Uses the LLM-suggested locator to continue the test
 * 5. Falls back to fuzzy match and CSS if LLM is unavailable
 */

/** Describes what element we're looking for when self-healing. */
export interface ElementDescriptor {
  /** Semantic description of the element's purpose (e.g., "username input field", "login submit button") */
  purpose: string;
  /** Accessible role hint: 'button', 'textbox', 'link', etc. */
  role: string;
  /** Last known accessible name */
  name: string;
}

/** LLM client — configured via env vars, lazy-initialized. */
let llmClient: OpenAI | null = null;

function getLLMClient(): OpenAI | null {
  if (llmClient) return llmClient;

  const rawKey = process.env.LLM_API_KEY || process.env.GITHUB_TOKEN;
  if (!rawKey) {
    console.warn('[self-heal] No LLM_API_KEY or GITHUB_TOKEN found. LLM healing disabled.');
    return null;
  }

  const apiKey = resolveSecret(rawKey);
  const baseURL = process.env.LLM_BASE_URL || 'https://models.inference.ai.azure.com';
  llmClient = new OpenAI({ apiKey, baseURL });
  return llmClient;
}

/**
 * Ask the LLM to find the correct element on the page given the accessibility snapshot.
 */
async function askLLMForLocator(
  snapshot: string,
  descriptor: ElementDescriptor,
): Promise<{ role: string; name: string } | null> {
  const client = getLLMClient();
  if (!client) return null;

  const model = process.env.LLM_MODEL || 'gpt-4o';

  const prompt = `You are a Playwright test automation expert. A test locator failed.
Given the page's accessibility snapshot below, find the correct element.

I'm looking for: "${descriptor.purpose}"
- Expected role: ${descriptor.role}
- Last known name: "${descriptor.name}"

Page accessibility snapshot:
${snapshot.slice(0, 3000)}

Respond with ONLY a JSON object (no markdown, no explanation):
{"role": "<aria role>", "name": "<exact accessible name from the snapshot>"}

If you cannot find a matching element, respond with: {"role": "", "name": ""}`;

  try {
    console.log(`[self-heal] Asking LLM to find "${descriptor.purpose}" on the page...`);
    const response = await client.chat.completions.create({
      model,
      messages: [{ role: 'user', content: prompt }],
      temperature: 0,
      max_tokens: 100,
    });

    const content = response.choices[0]?.message?.content?.trim();
    if (!content) return null;

    const parsed = JSON.parse(content);
    if (parsed.role && parsed.name) {
      return { role: parsed.role, name: parsed.name };
    }
  } catch (error) {
    console.warn(`[self-heal] LLM call failed: ${error instanceof Error ? error.message : error}`);
  }

  return null;
}

/**
 * Fuzzy match fallback: search snapshot for elements with matching role + similar name.
 */
function fuzzyMatchFromSnapshot(
  snapshot: string,
  descriptor: ElementDescriptor,
): { role: string; name: string } | null {
  const lines = snapshot.split('\n');
  const rolePattern = descriptor.role.toLowerCase();
  let bestMatch: { role: string; name: string; score: number } | null = null;

  for (const line of lines) {
    const trimmed = line.trim().replace(/^- /, '');
    const match = trimmed.match(/^(\w+)\s+"([^"]+)"/);
    if (!match) continue;

    const [, role, name] = match;
    if (role.toLowerCase() !== rolePattern) continue;

    const a = name.toLowerCase();
    const e = descriptor.name.toLowerCase();
    let score = 0;
    if (a === e) score = 1.0;
    else if (a.includes(e) || e.includes(a)) score = 0.8;
    else {
      const aWords = new Set(a.split(/\s+/));
      const eWords = e.split(/\s+/);
      const overlap = eWords.filter(w => aWords.has(w)).length;
      if (overlap > 0) score = 0.5 * (overlap / eWords.length);
    }

    if (score > (bestMatch?.score ?? 0.3)) {
      bestMatch = { role, name, score };
    }
  }

  return bestMatch;
}

/**
 * Self-healing locator resolve — LLM-powered with fallbacks.
 */
export async function selfHealingLocator(
  page: Page,
  descriptor: ElementDescriptor,
  primaryLocator: Locator,
  timeoutMs = 3_000,
): Promise<Locator> {
  // Step 1: Try the primary locator
  try {
    await primaryLocator.waitFor({ state: 'visible', timeout: timeoutMs });
    return primaryLocator;
  } catch {
    // Primary failed — proceed to self-heal
  }

  console.log(`[self-heal] Primary locator for "${descriptor.purpose}" failed. Inspecting page...`);

  // Step 2: Capture the live accessibility snapshot
  let snapshot = '';
  try {
    snapshot = await page.locator('body').ariaSnapshot({ timeout: 5_000 });
  } catch {
    // ariaSnapshot failed
  }

  if (snapshot) {
    // Step 3: Ask LLM to find the element (intelligent healing)
    const llmResult = await askLLMForLocator(snapshot, descriptor);

    if (llmResult) {
      const healedLocator = page.getByRole(llmResult.role as any, { name: llmResult.name });
      try {
        await healedLocator.waitFor({ state: 'visible', timeout: timeoutMs });
        console.log(
          `[self-heal] LLM HEALED "${descriptor.purpose}" → ` +
          `getByRole('${llmResult.role}', { name: '${llmResult.name}' })\n` +
          `  Update your POM to use this locator.`
        );

        // Report in Allure — mark test as self-healed for summary visibility
        await allure.label('tag', '⚠️ SELF-HEALED');
        await allure.label('self-healed', 'true');
        await allure.step(`⚠️ SELF-HEALING ACTIVATED: "${descriptor.purpose}"`, async () => {
          await allure.attachment(
            'Self-Healing Details',
            [
              `Element:       ${descriptor.purpose}`,
              `Heal Method:   LLM (${process.env.LLM_MODEL || 'gpt-4o'})`,
              `Old Locator:   getByRole('${descriptor.role}', { name: '${descriptor.name}' })`,
              `New Locator:   getByRole('${llmResult.role}', { name: '${llmResult.name}' })`,
              '',
              '⚠️  ACTION REQUIRED:',
              `Update the element definition in your Page Object to use the new locator:`,
              `  name: '${descriptor.name}'  →  name: '${llmResult.name}'`,
              '',
              'This will prevent self-healing from running on every execution',
              'and improve test performance.',
            ].join('\n'),
            { contentType: 'text/plain' },
          );
        });

        return healedLocator;
      } catch {
        console.log(`[self-heal] LLM suggestion didn't match. Falling back to fuzzy match...`);
      }
    }

    // Step 4: Fuzzy match fallback (if LLM unavailable or wrong)
    const fuzzyResult = fuzzyMatchFromSnapshot(snapshot, descriptor);
    if (fuzzyResult) {
      const healedLocator = page.getByRole(fuzzyResult.role as any, { name: fuzzyResult.name });
      try {
        await healedLocator.waitFor({ state: 'visible', timeout: timeoutMs });
        console.log(
          `[self-heal] FUZZY HEALED "${descriptor.purpose}" → ` +
          `getByRole('${fuzzyResult.role}', { name: '${fuzzyResult.name}' })\n` +
          `  Update your POM to use this locator.`
        );

        // Report in Allure — mark test as self-healed for summary visibility
        await allure.label('tag', '⚠️ SELF-HEALED');
        await allure.label('self-healed', 'true');
        await allure.step(`⚠️ SELF-HEALING ACTIVATED: "${descriptor.purpose}"`, async () => {
          await allure.attachment(
            'Self-Healing Details',
            [
              `Element:       ${descriptor.purpose}`,
              `Heal Method:   Fuzzy name match`,
              `Old Locator:   getByRole('${descriptor.role}', { name: '${descriptor.name}' })`,
              `New Locator:   getByRole('${fuzzyResult.role}', { name: '${fuzzyResult.name}' })`,
              '',
              '⚠️  ACTION REQUIRED:',
              `Update the element definition in your Page Object to use the new locator:`,
              `  name: '${descriptor.name}'  →  name: '${fuzzyResult.name}'`,
              '',
              'This will prevent self-healing from running on every execution',
              'and improve test performance.',
            ].join('\n'),
            { contentType: 'text/plain' },
          );
        });

        return healedLocator;
      } catch {
        // Fuzzy match didn't work either
      }
    }
  }

  // Nothing worked
  const snipSnapshot = snapshot ? snapshot.slice(0, 2000) : 'unavailable';
  throw new Error(
    `[self-heal] Could not find "${descriptor.purpose}" (role: ${descriptor.role}) on the page.\n` +
    `Page accessibility snapshot (truncated):\n${snipSnapshot}\n\n` +
    `Action: Inspect the snapshot above and update the ElementDescriptor in your POM.`
  );
}
