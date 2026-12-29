#!/usr/bin/env node
// Opens a deployed site in a real browser and fails when a page is broken. Atlas copies this file into every
// greenfield repo as .atlas/live-check.mjs; the deploy workflow runs it after each deploy. Needs: playwright.
import { appendFileSync, realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** Browser APIs that exist only on HTTPS or localhost. A plain-HTTP page gets `error` when it uses one; `source`
 *  must also be in the code that threw, since the same error text comes from any undefined object. */
export const SECURE_CONTEXT_APIS = [
  {
    api: 'crypto.randomUUID()',
    error: /randomUUID is not a function/,
    source: /randomUUID/,
    instead: 'build the id from crypto.getRandomValues()',
  },
  {
    api: 'crypto.subtle',
    error: /reading '(digest|importKey|generateKey|encrypt|decrypt|sign|verify|deriveKey|deriveBits|exportKey)'/,
    source: /\bsubtle\b/,
    instead: 'hash or sign on the server',
  },
  {
    api: 'navigator.clipboard',
    error: /reading '(writeText|readText|write|read)'/,
    source: /\bclipboard\b/,
    instead: 'fall back to a selectable text field',
  },
  {
    api: 'navigator.serviceWorker',
    error: /reading '(register|ready|getRegistrations?|controller)'/,
    source: /\bserviceWorker\b/,
    instead: 'skip offline support until the site has HTTPS',
  },
  {
    api: 'navigator.mediaDevices',
    error: /reading '(getUserMedia|getDisplayMedia|enumerateDevices)'/,
    source: /\bmediaDevices\b/,
    instead: 'this needs HTTPS',
  },
  {
    api: 'navigator.credentials',
    error: /reading '(create|get|store)'/,
    source: /\bnavigator\.credentials\b/,
    instead: 'this needs HTTPS',
  },
  { api: 'navigator.locks', error: /reading 'request'/, source: /\bnavigator\.locks\b/, instead: 'this needs HTTPS' },
  {
    api: 'navigator.storage',
    error: /reading '(persist|estimate|getDirectory)'/,
    source: /\bnavigator\.storage\b/,
    instead: 'this needs HTTPS',
  },
];

function firstLineOf(description) {
  return String(description ?? '').split('\n')[0];
}

/** True when the error text alone could come from a secure-context API; the code that threw decides. */
function mayBeSecureContextError(description) {
  const firstLine = firstLineOf(description);
  return /TypeError/.test(firstLine) && SECURE_CONTEXT_APIS.some(a => a.error.test(firstLine));
}

/** The secure-context API a thrown error points at, or null: its error text, and its name in `source`, the code
 *  around the throw. Only asked about pages on an insecure origin. */
export function secureContextApi(description, source = '') {
  const firstLine = firstLineOf(description);
  if (!/TypeError/.test(firstLine)) return null;
  const code = `${firstLine}\n${source}`;
  return SECURE_CONTEXT_APIS.find(a => a.error.test(firstLine) && a.source.test(code)) ?? null;
}

const SIGN_OUT = /(log|sign)[-_ ]?out/i;
const NOT_A_PAGE = /\.(?!html?$)[a-z0-9]{2,5}$/i;

/** Same-origin pages linked from `current`, in link order, without sign-out links, downloads or repeats. A path
 *  is opened once, with the query string of its first link. */
export function pagesToVisit(hrefs, current, limit) {
  const base = new URL(current);
  const seen = new Set([base.pathname]);
  const out = [];
  for (const href of hrefs) {
    let url;
    try {
      url = new URL(href, base);
    } catch {
      continue;
    }
    if (url.origin !== base.origin || seen.has(url.pathname)) continue;
    if (SIGN_OUT.test(url.pathname) || NOT_A_PAGE.test(url.pathname)) continue;
    seen.add(url.pathname);
    out.push(`${url.origin}${url.pathname}${url.search}`);
    if (out.length >= limit) break;
  }
  return out;
}

const BLOCKING_RESOURCES = new Set(['document', 'script', 'stylesheet']);
const DATA_REQUESTS = new Set(['fetch', 'xhr']);

/** How a failed or error response counts: 'failure' breaks the page, 'warning' is reported only, null is ignored. */
export function responseSeverity({ sameOrigin, resourceType, status, url }) {
  if (/\/favicon\.ico$/.test(url)) return null;
  if (!sameOrigin) return 'warning';
  if (BLOCKING_RESOURCES.has(resourceType)) return 'failure';
  if (DATA_REQUESTS.has(resourceType)) return status === 0 || status >= 500 ? 'failure' : 'warning';
  return 'warning';
}

function unique(list) {
  return [...new Set(list)];
}

const SOURCE_WINDOW = 300;

/** The code around a debugger location, read while the page is paused there; empty when it cannot be read. */
async function sourceAt(cdp, location) {
  if (!location?.scriptId) return '';
  try {
    const { scriptSource } = await cdp.send('Debugger.getScriptSource', { scriptId: location.scriptId });
    const line = scriptSource.split('\n')[location.lineNumber ?? 0] ?? '';
    const column = location.columnNumber ?? 0;
    return line.slice(Math.max(0, column - SOURCE_WINDOW), column + SOURCE_WINDOW);
  } catch {
    return '';
  }
}

function within(promise, ms, what) {
  let timer;
  const late = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${what} took longer than ${ms} ms`)), ms);
  });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
}

/** Opens one page and returns what went wrong on it. Thrown errors are read from the debugger, caught ones too.
 *  A `linked` page that asks for sign-in or starts a download is noted, not failed. */
async function checkPage(context, url, timeoutMs, linked = false) {
  const page = await context.newPage();
  const host = new URL(url).host;
  const failures = [];
  const warnings = [];
  const thrown = [];
  const cdp = await context.newCDPSession(page);
  cdp.on('Debugger.paused', async event => {
    try {
      const description = event.data?.description ?? '';
      const isThrow = event.reason === 'exception' || event.reason === 'promiseRejection';
      if (isThrow && mayBeSecureContextError(description))
        thrown.push({ description, source: await sourceAt(cdp, event.callFrames?.[0]?.location) });
    } finally {
      cdp.send('Debugger.resume').catch(() => undefined);
    }
  });
  await cdp.send('Debugger.enable');
  await cdp.send('Debugger.setPauseOnExceptions', { state: 'all' });

  page.on('pageerror', error => failures.push(`uncaught error: ${String(error.message ?? error).slice(0, 300)}`));
  page.on('console', message => {
    if (message.type() === 'error') warnings.push(`console error: ${message.text().slice(0, 300)}`);
  });
  const note = (request, status, what) => {
    const target = request.url();
    // The host, not the origin: a site that redirects http to https is still one site.
    const severity = responseSeverity({
      sameOrigin: URL.canParse(target) && new URL(target).host === host,
      resourceType: request.resourceType(),
      status,
      url: target,
    });
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) return;
    if (severity === 'failure') failures.push(`${what}: ${target}`);
    else if (severity === 'warning') warnings.push(`${what}: ${target}`);
  };
  page.on('requestfailed', request => {
    const reason = request.failure()?.errorText ?? 'failed';
    if (reason !== 'net::ERR_ABORTED') note(request, 0, `request failed (${reason})`);
  });
  page.on('response', response => {
    if (response.status() >= 400) note(response.request(), response.status(), `answered ${response.status()}`);
  });

  let status = 0;
  let secure = true;
  let links = [];
  try {
    const response = await page.goto(url, { waitUntil: 'load', timeout: timeoutMs });
    status = response?.status() ?? 0;
    await page.waitForLoadState('networkidle', { timeout: timeoutMs }).catch(() => undefined);
    const needsSignIn = linked && (status === 401 || status === 403);
    if (needsSignIn) warnings.push(`the page answered ${status}: it needs sign-in, so it was not checked`);
    else if (status < 200 || status >= 400) failures.push(`the page answered ${status}`);
    const seen = await within(
      page.evaluate(() => ({
        secure: window.isSecureContext,
        text: (document.body?.innerText ?? '').trim().length,
        visuals: document.querySelectorAll('img, svg, canvas, video, input, button, select, textarea').length,
        links: [...document.querySelectorAll('a[href]')].map(a => a.getAttribute('href')),
      })),
      timeoutMs,
      'reading the page',
    );
    secure = seen.secure;
    links = seen.links;
    if (status >= 200 && status < 400 && seen.text === 0 && seen.visuals === 0)
      failures.push('the page rendered nothing');
  } catch (error) {
    const reason = firstLineOf(error.message ?? error).slice(0, 300);
    if (linked && /Download is starting/.test(reason)) warnings.push('the link starts a download; not checked');
    else failures.push(`the page did not load: ${reason}`);
  }
  if (!secure) {
    for (const { description, source } of thrown) {
      const hit = secureContextApi(description, source);
      if (hit)
        failures.push(
          `the page used ${hit.api}, which browsers provide only over HTTPS or on localhost; this site is served over plain HTTP, so the call threw. Instead: ${hit.instead}.`,
        );
    }
  }
  const finalUrl = page.url();
  await page.close();
  return { url, finalUrl, status, secure, failures: unique(failures), warnings: unique(warnings), links };
}

/** The first page is retried while it does not load: a new load balancer, CDN or container needs time. */
async function checkFirstPage(context, url, { timeoutMs, waitMs, sleep }) {
  const until = Date.now() + waitMs;
  for (;;) {
    const result = await checkPage(context, url, timeoutMs);
    const notUp = result.status === 0 || result.status >= 500;
    if (!notUp || Date.now() >= until) return result;
    await sleep(Math.min(10_000, Math.max(0, until - Date.now())));
  }
}

/** `http://localhost:3000` reached under a plain name, so the browser applies the rules of a plain-HTTP site. */
const PLAIN_HTTP_HOST = 'plain-http.test';

function asPlainHttp(url) {
  const parsed = new URL(url);
  if (parsed.protocol !== 'http:') return { url, args: [] };
  const args = [`--host-resolver-rules=MAP ${PLAIN_HTTP_HOST} ${parsed.hostname}`];
  parsed.hostname = PLAIN_HTTP_HOST;
  return { url: parsed.toString(), args };
}

/** Checks `url` and up to `maxPages - 1` pages it links to; `ok` is false when any page has a failure.
 *  `plainHttp` reaches a local server the way a plain-HTTP deploy is reached. */
export async function runLiveCheck(options) {
  const { maxPages = 5, timeoutMs = 30_000, waitMs = 120_000, plainHttp = false } = options;
  const sleep = options.sleep ?? (ms => new Promise(resolve => setTimeout(resolve, ms)));
  const target = plainHttp ? asPlainHttp(options.url) : { url: options.url, args: [] };
  const chromium = options.chromium ?? (await import('playwright')).chromium;
  const browser = await chromium.launch({ headless: true, args: [...target.args, ...(options.launchArgs ?? [])] });
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const first = await checkFirstPage(context, target.url, { timeoutMs, waitMs, sleep });
    const pages = [first];
    // A first page that lands on another host (a hosted sign-in) is not this site: its links are not followed.
    const landed = URL.canParse(first.finalUrl) ? first.finalUrl : target.url;
    const onSite = new URL(landed).host === new URL(target.url).host;
    for (const next of onSite ? pagesToVisit(first.links, landed, Math.max(0, maxPages - 1)) : []) {
      pages.push(await checkPage(context, next, timeoutMs, true));
    }
    return { url: target.url, secure: first.secure, pages, ok: pages.every(p => p.failures.length === 0) };
  } finally {
    await browser.close();
  }
}

/** The report as plain lines: one per page, its failures and warnings under it. */
export function formatReport(result) {
  const lines = [
    `live-check: ${result.url}${result.secure ? '' : ' (plain HTTP: browsers treat this site as an insecure origin)'}`,
  ];
  for (const page of result.pages) {
    const asked = new URL(page.url).pathname;
    const landed = /^https?:/.test(page.finalUrl ?? '') ? new URL(page.finalUrl).pathname : asked;
    const path = landed === asked ? asked : `${asked} → ${landed}`;
    lines.push(`  ${page.failures.length ? 'FAIL' : 'PASS'} ${path} (${page.status || 'no answer'})`);
    for (const failure of page.failures) lines.push(`    - ${failure}`);
    for (const warning of page.warnings.slice(0, 5)) lines.push(`    ~ ${warning}`);
  }
  const failed = result.pages.filter(p => p.failures.length).length;
  lines.push(
    result.ok
      ? `live-check: ${result.pages.length} page(s) opened without a failure`
      : `live-check: ${failed} of ${result.pages.length} page(s) failed`,
  );
  return lines.join('\n');
}

function argValue(args, name) {
  const at = args.indexOf(name);
  return at >= 0 ? args[at + 1] : undefined;
}

async function main() {
  const args = process.argv.slice(2);
  const url = args.find(a => /^https?:\/\//.test(a)) ?? process.env.LIVE_CHECK_URL;
  if (!url) {
    console.error('usage: node live-check.mjs <url> [--plain-http] [--max-pages N]  (or set LIVE_CHECK_URL)');
    process.exit(2);
  }
  const result = await runLiveCheck({
    url,
    plainHttp: args.includes('--plain-http'),
    maxPages: Number(argValue(args, '--max-pages') ?? process.env.LIVE_CHECK_MAX_PAGES ?? 5),
    waitMs: Number(process.env.LIVE_CHECK_WAIT_SECONDS ?? 120) * 1000,
  });
  const report = formatReport(result);
  console.log(report);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Live check\n\n\`\`\`\n${report}\n\`\`\`\n`);
  }
  if (process.env.GITHUB_ACTIONS && !result.ok) {
    for (const page of result.pages) {
      for (const failure of page.failures) console.log(`::error::${new URL(page.url).pathname}: ${failure}`);
    }
  }
  process.exit(result.ok ? 0 : 1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  main().catch(error => {
    console.error(`live-check: ${error.message}`);
    process.exit(2);
  });
}
