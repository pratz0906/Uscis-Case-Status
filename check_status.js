const { chromium } = require('playwright');
const { exec } = require('child_process');
const path = require('path');
const os = require('os');
const fs = require('fs');

const RECEIPT_NUMBER = 'IOE0933380072';
const REMOTE_DEBUGGING_PORT = 9222;

// Create a fresh temporary user data dir to ensure clean cookies/state
const tempUserDataDir = path.join(os.tmpdir(), 'chrome_uscis_' + Date.now());

async function launchChromeManually() {
  // Find Chrome installation
  const chromePaths = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    `${process.env.LOCALAPPDATA}\\Google\\Chrome\\Application\\chrome.exe`,
  ];

  let chromePath = null;
  for (const p of chromePaths) {
    if (fs.existsSync(p)) {
      chromePath = p;
      break;
    }
  }

  if (!chromePath) {
    console.error('Chrome not found! Please install Google Chrome.');
    process.exit(1);
  }

  console.log(`Found Chrome at: ${chromePath}`);
  console.log(`Using temp profile: ${tempUserDataDir}`);

  // Launch Chrome with remote debugging - completely fresh profile (no cookies)
  const chromeProcess = exec(
    `"${chromePath}" --remote-debugging-port=${REMOTE_DEBUGGING_PORT} --user-data-dir="${tempUserDataDir}" --no-first-run --no-default-browser-check --disable-default-apps --start-maximized about:blank`,
    (err) => {
      if (err && err.killed !== true) console.error('Chrome process error:', err.message);
    }
  );

  // Give Chrome a moment to start
  await new Promise((r) => setTimeout(r, 3000));
  return chromeProcess;
}

(async () => {
  console.log('=== USCIS Case Status Checker ===');
  console.log('');

  // Step 1: Launch a real Chrome with remote debugging
  console.log('Step 1: Launching Chrome with clean profile (no cookies)...');
  const chromeProcess = await launchChromeManually();

  // Step 2: Connect Playwright to the running Chrome via CDP
  console.log('Step 2: Connecting to Chrome via CDP...');
  let browser;
  try {
    browser = await chromium.connectOverCDP(`http://127.0.0.1:${REMOTE_DEBUGGING_PORT}`);
  } catch (e) {
    console.error('Failed to connect to Chrome. Retrying in 3 seconds...');
    await new Promise((r) => setTimeout(r, 3000));
    browser = await chromium.connectOverCDP(`http://127.0.0.1:${REMOTE_DEBUGGING_PORT}`);
  }

  const contexts = browser.contexts();
  const context = contexts[0];
  const pages = context.pages();
  const page = pages[0] || (await context.newPage());

  // Step 3: Clear ALL cookies, storage, cache before navigating
  console.log('Step 3: Clearing all cookies and storage...');
  await context.clearCookies();
  await page.evaluate(() => {
    try { localStorage.clear(); } catch(e) {}
    try { sessionStorage.clear(); } catch(e) {}
  });

  // Step 4: Navigate to USCIS
  console.log('Step 4: Navigating to USCIS case status page...');
  await page.goto('https://egov.uscis.gov/', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForTimeout(3000);

  // Step 5: Handle CAPTCHA
  console.log('');
  console.log('=============================================');
  console.log('  PLEASE complete the CAPTCHA in the Chrome  ');
  console.log('  window, then press ENTER here to continue  ');
  console.log('=============================================');
  console.log('');

  const readline = require('readline');
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  await new Promise((resolve) => rl.question('Press Enter after completing CAPTCHA... ', resolve));
  rl.close();

  // Step 6: Enter receipt number
  console.log(`Step 6: Entering receipt number: ${RECEIPT_NUMBER}`);
  await page.waitForTimeout(2000);

  // Try to find the input field
  let inputFound = false;
  const inputSelectors = [
    '#receipt_number',
    'input[name="receipt_number"]',
    'input[placeholder*="receipt" i]',
    'input[placeholder*="Enter" i]',
    'input[aria-label*="receipt" i]',
    'input[type="text"]',
  ];

  for (const sel of inputSelectors) {
    try {
      const el = page.locator(sel).first();
      if (await el.isVisible({ timeout: 2000 })) {
        await el.click();
        await page.waitForTimeout(300);
        await el.fill(RECEIPT_NUMBER);
        console.log(`  Found input with: ${sel}`);
        inputFound = true;
        break;
      }
    } catch (e) { /* next */ }
  }

  if (!inputFound) {
    console.log('ERROR: Could not find receipt number input.');
    await page.screenshot({ path: 'debug_page.png', fullPage: true });
    console.log('Debug screenshot saved to debug_page.png');
    await browser.close();
    chromeProcess.kill();
    return;
  }

  // Step 7: Click Check Status
  console.log('Step 7: Clicking Check Status...');
  await page.waitForTimeout(500);

  const buttonSelectors = [
    'button:has-text("Check Status")',
    'button:has-text("check status")',
    'input[value*="Check" i]',
    'button[type="submit"]',
    'a:has-text("Check Status")',
  ];

  let clicked = false;
  for (const sel of buttonSelectors) {
    try {
      const btn = page.locator(sel).first();
      if (await btn.isVisible({ timeout: 2000 })) {
        await btn.click();
        console.log(`  Clicked: ${sel}`);
        clicked = true;
        break;
      }
    } catch (e) { /* next */ }
  }

  if (!clicked) {
    console.log('ERROR: Could not find Check Status button.');
    await page.screenshot({ path: 'debug_page.png', fullPage: true });
    await browser.close();
    chromeProcess.kill();
    return;
  }

  // Step 8: Wait for and extract results
  console.log('Step 8: Waiting for results...');
  await page.waitForTimeout(8000);
  await page.waitForLoadState('networkidle').catch(() => {});

  // Screenshot
  await page.screenshot({ path: 'result_screenshot.png', fullPage: true });
  console.log('Screenshot saved: result_screenshot.png');

  // Extract text
  const pageText = await page.textContent('body');

  console.log('');
  console.log('============================================');
  console.log('       USCIS CASE STATUS RESULTS            ');
  console.log('============================================');

  // Try heading selectors
  for (const sel of ['h1', 'h2', 'h3', '.case-status', '.current-status']) {
    try {
      const els = await page.$$(sel);
      for (const el of els) {
        const text = (await el.textContent())?.trim();
        if (text && text.length > 3 && text.length < 300) {
          console.log(`[${sel}]: ${text}`);
        }
      }
    } catch (e) { /* skip */ }
  }

  // Find dates
  const datePattern = /(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},\s+\d{4}/gi;
  const dates = pageText?.match(datePattern);

  // Find status
  const statusKeywords = [
    'Case Was Approved', 'Case Was Received', 'Case Was Denied',
    'Case Was Transferred', 'New Card Is Being Produced',
    'Card Was Delivered', 'Card Was Mailed',
    'Card Was Picked Up By The United States Postal Service',
    'Case Is Being Actively Reviewed', 'Request for Evidence Was Sent',
    'Case Was Updated', 'Case Was Rejected',
    'Fingerprint Fee Was Received', 'Interview Was Scheduled',
    'Interview Was Completed',
  ];

  let foundStatus = null;
  for (const kw of statusKeywords) {
    if (pageText?.toLowerCase().includes(kw.toLowerCase())) {
      foundStatus = kw;
      break;
    }
  }

  console.log('');
  if (foundStatus) console.log(`>>> VISA STATUS: ${foundStatus}`);
  else console.log('>>> STATUS: Check page text below');

  if (dates?.length) console.log(`>>> DATE(S): ${dates.join(', ')}`);
  else console.log('>>> No dates found in standard format');

  console.log('');
  console.log('--- Page Text (first 2500 chars) ---');
  console.log(pageText?.substring(0, 2500));
  console.log('---');

  // Keep open briefly
  await page.waitForTimeout(5000);

  await browser.close();
  chromeProcess.kill();

  // Clean up temp dir
  try { fs.rmSync(tempUserDataDir, { recursive: true, force: true }); } catch(e) {}

  console.log('Done!');
})();
