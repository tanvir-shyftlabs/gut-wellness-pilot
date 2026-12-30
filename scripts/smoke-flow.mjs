#!/usr/bin/env node
// AI-Pilot [AAP-844]: browser smoke, welcome to downloaded PDF on fake data, failing on CSP errors
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';

const SCREENS = ['welcome', 'consent', 'about-you', 'questions', 'generating', 'report', 'download', 'feedback'];
const TIMEOUT_MS = 30000;

const base = (process.argv[2] ?? 'http://localhost:8081').replace(/\/$/, '');
if (!/^https?:\/\//.test(base)) {
  console.error('usage: node scripts/smoke-flow.mjs [url]');
  process.exit(2);
}

const errors = [];
const browser = await chromium.launch();
const dir = mkdtempSync(join(tmpdir(), 'smoke-flow-'));
try {
  const context = await browser.newContext({ acceptDownloads: true });
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (/Content Security Policy/i.test(m.text())) errors.push(`csp: ${m.text()}`); });

  const step = (name) => console.log(`smoke-flow: ${name}`);
  const onScreen = (id) => page.waitForURL((u) => new URL(u).pathname.replace(/\/$/, '') === `/${id}`);

  for (const id of SCREENS) {
    await page.goto(`${base}/${id}`);
    await page.waitForLoadState('networkidle');
    if (await page.getByText('Screen not found').count()) throw new Error(`/${id} renders "Screen not found"`);
  }
  step('all participant screens open');

  await page.goto(`${base}/welcome`);
  await page.getByText('Start my assessment').click();
  await onScreen('consent');
  await page.getByText('I am 18 or older.').click();
  await page.getByText(/^I agree to share/).click();
  await page.getByRole('button', { name: 'Agree and continue' }).click();
  await onScreen('about-you');
  step('consent given');

  await page.fill('#age', '34');
  await page.fill('#h', '170');
  await page.fill('#w', '65');
  await page.getByRole('radiogroup', { name: 'Diet preference' }).getByRole('radio').first().click();
  await page.getByRole('button', { name: 'Continue to questions' }).click();
  await onScreen('questions');
  step('basics entered');

  const next = page.getByRole('button', { name: /Next question|Make my report/ });
  for (let n = 0; n < 50; n++) {
    const heading = await page.locator('#question-heading').textContent();
    const last = /Make my report/.test((await next.textContent()) ?? '');
    await page.locator('[role=radio],[role=checkbox]').first().click();
    await next.click();
    if (last) break;
    // The previous question animates out first; wait for exactly one, new heading.
    await page.waitForFunction((prev) => {
      const h = document.querySelectorAll('#question-heading');
      return h.length === 1 && h[0].textContent !== prev;
    }, heading);
  }
  // generating may finish before a wait on it starts, so wait on report only
  await onScreen('report');
  step('report generated');

  await page.getByRole('button', { name: 'Download PDF' }).click();
  await onScreen('download');
  const save = page.getByRole('button', { name: 'Download PDF' });
  await save.waitFor();
  await page.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => b.textContent?.includes('Download PDF') && !b.disabled));
  const [download] = await Promise.all([page.waitForEvent('download'), save.click()]);
  const file = join(dir, 'plan.pdf');
  await download.saveAs(file);
  if (!download.suggestedFilename().endsWith('.pdf')) throw new Error(`unexpected file name ${download.suggestedFilename()}`);
  if (statSync(file).size === 0) throw new Error('downloaded PDF is empty');
  step(`PDF downloaded (${statSync(file).size} bytes)`);

  await page.getByRole('button', { name: 'Finish and clear session' }).click();
  await onScreen('welcome');
  await page.goto(`${base}/questions`);
  await onScreen('consent');
  step('/questions without a session lands on /consent');

  if (errors.length) throw new Error(errors.join('\n'));
  console.log('smoke-flow: PASS');
} catch (err) {
  console.error(`smoke-flow: FAILED: ${err.message}`);
  if (errors.length) console.error(errors.join('\n'));
  process.exitCode = 1;
} finally {
  await browser.close();
  rmSync(dir, { recursive: true, force: true });
}
