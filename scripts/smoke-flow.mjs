#!/usr/bin/env node
// AI-Pilot [AAP-844]: browser smoke, welcome to downloaded PDF on fake data, failing on CSP errors
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';

const SCREENS = ['welcome', 'consent', 'about-you', 'questions', 'generating', 'report', 'download', 'feedback'];
const TIMEOUT_MS = 30000;
// AI-Pilot [AAP-844]: desktop and phone widths of approved prototype v6
const DESKTOP = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 844 };

const base = (process.argv[2] ?? 'http://localhost:8081').replace(/\/$/, '');
if (!/^https?:\/\//.test(base)) {
  console.error('usage: node scripts/smoke-flow.mjs [url]');
  process.exit(2);
}

const errors = [];
const browser = await chromium.launch();
const dir = mkdtempSync(join(tmpdir(), 'smoke-flow-'));
try {
  // Reduced motion settles entry animations and tooltips at once, so layout is measured at rest.
  const context = await browser.newContext({ acceptDownloads: true, reducedMotion: 'reduce', viewport: DESKTOP });
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT_MS);
  // AI-Pilot [AAP-844]: each recorded error names the page it happened on
  page.on('pageerror', (e) => errors.push(`pageerror on ${page.url()}: ${e.message}`));
  page.on('console', (m) => { if (/Content Security Policy/i.test(m.text())) errors.push(`csp on ${page.url()}: ${m.text()}`); });

  const step = (name) => console.log(`smoke-flow: ${name}`);
  const onScreen = (id) => page.waitForURL((u) => new URL(u).pathname.replace(/\/$/, '') === `/${id}`);
  const where = () => `${new URL(page.url()).pathname} at ${page.viewportSize().width}px`;

  // AI-Pilot [AAP-844]: the @container frame scrolls to the bottom and the last control is in view
  const checkScroll = async () => {
    await page.waitForLoadState('networkidle');
    const r = await page.evaluate(() => {
      const frame = document.querySelector('[class~="@container"]');
      if (!frame) return { error: 'no @container frame' };
      frame.scrollTop = frame.scrollHeight;
      const reached = frame.scrollHeight - frame.clientHeight - frame.scrollTop <= 1;
      const last = [...frame.querySelectorAll('button, a[href], input, select, textarea, p, h1, h2')]
        .filter((el) => el.getBoundingClientRect().height > 0).pop();
      const box = last?.getBoundingClientRect();
      return { reached, inView: !box || (box.top >= 0 && box.bottom <= innerHeight + 1) };
    });
    if (r.error || !r.reached || !r.inView) throw new Error(`${where()}: does not scroll to the bottom (${JSON.stringify(r)})`);
  };

  // AI-Pilot [AAP-844]: every visible tooltip opens fully inside the viewport and its clipping ancestors
  const checkTooltips = async () => {
    await page.waitForLoadState('networkidle');
    const triggers = page.locator('div.relative.inline-block');
    let seen = 0;
    for (let k = 0; k < (await triggers.count()); k++) {
      const trigger = triggers.nth(k);
      if (!(await trigger.isVisible())) continue;
      await trigger.scrollIntoViewIfNeeded();
      await trigger.hover();
      const tip = trigger.locator('div.pointer-events-none.absolute.z-50');
      try { await tip.waitFor({ state: 'visible', timeout: 2000 }); } catch { continue; }
      await page.waitForTimeout(100);
      const cut = await tip.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const boxes = [{ left: 0, top: 0, right: innerWidth, bottom: innerHeight }];
        for (let p = el.parentElement; p; p = p.parentElement) {
          const st = getComputedStyle(p);
          if (st.overflowX !== 'visible' || st.overflowY !== 'visible') boxes.push(p.getBoundingClientRect());
        }
        return boxes.some((b) => r.left < b.left - 1 || r.top < b.top - 1 || r.right > b.right + 1 || r.bottom > b.bottom + 1);
      });
      if (cut) throw new Error(`${where()}: tooltip ${k + 1} is cut off`);
      seen++;
      await page.mouse.move(0, 0);
      await tip.waitFor({ state: 'hidden' });
    }
    if (!seen) throw new Error(`${where()}: no tooltip found`);
  };

  for (const size of [DESKTOP, PHONE]) {
    await page.setViewportSize(size);
    for (const id of SCREENS) {
      await page.goto(`${base}/${id}`);
      await page.waitForLoadState('networkidle');
      if (await page.getByText('Screen not found').count()) throw new Error(`/${id} renders "Screen not found"`);
      // Guarded screens redirect to an earlier step; the flow below checks those.
      if (new URL(page.url()).pathname.replace(/\/$/, '') === `/${id}`) await checkScroll();
    }
  }
  step('all participant screens open and scroll to the bottom at 1280px and 390px');

  // AI-Pilot [AAP-844]: welcome heading and body drawing side by side at 1280px, stacked at 390px
  const welcomeLayout = () => page.evaluate(() => {
    const h = document.querySelector('h1').getBoundingClientRect();
    const art = document.querySelector('h1').closest('.grid').children[1].getBoundingClientRect();
    return { side: art.left >= h.right - 1 && art.top < h.bottom && h.top < art.bottom, stacked: art.top >= h.bottom - 1 };
  });
  for (const [size, want] of [[DESKTOP, 'side'], [PHONE, 'stacked']]) {
    await page.setViewportSize(size);
    await page.goto(`${base}/welcome`);
    await page.waitForLoadState('networkidle');
    if (!(await welcomeLayout())[want]) throw new Error(`/welcome at ${size.width}px: heading and drawing are not ${want === 'side' ? 'side by side' : 'stacked'}`);
  }
  step('welcome is side by side at 1280px and stacked at 390px');

  await page.goto(`${base}/welcome`);
  await page.getByText('Start my assessment').click();
  await onScreen('consent');
  await checkTooltips();
  await page.getByText('I am 18 or older.').click();
  await page.getByText(/^I agree to share/).click();
  await page.getByRole('button', { name: 'Agree and continue' }).click();
  await onScreen('about-you');
  step('consent given');

  await page.fill('#age', '34');
  await page.fill('#h', '170');
  await page.fill('#w', '65');
  await page.getByRole('radiogroup', { name: 'Diet preference' }).getByRole('radio').first().click();
  await checkTooltips();
  await checkScroll();
  await page.getByRole('button', { name: 'Continue to questions' }).click();
  await onScreen('questions');
  step('basics entered');
  await checkTooltips();
  await checkScroll();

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
  await page.getByRole('button', { name: 'Download PDF' }).waitFor();
  step('report generated');
  await checkTooltips();
  await checkScroll();

  await page.getByRole('button', { name: 'Download PDF' }).click();
  await onScreen('download');
  await checkScroll();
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
