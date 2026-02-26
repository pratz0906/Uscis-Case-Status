const express = require('express');
const { chromium } = require('playwright');
const { exec } = require('child_process');
const path = require('path');
const os = require('os');
const fs = require('fs');

const app = express();
const PORT = 3000;
const CASES_FILE = path.join(__dirname, 'cases.json');

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ─── Helpers ────────────────────────────────────────────────────────────────
function loadCases() {
  try {
    if (!fs.existsSync(CASES_FILE)) {
      fs.writeFileSync(CASES_FILE, '[]', 'utf-8');
      return [];
    }
    return JSON.parse(fs.readFileSync(CASES_FILE, 'utf-8'));
  } catch {
    return [];
  }
}

function saveCases(cases) {
  fs.writeFileSync(CASES_FILE, JSON.stringify(cases, null, 2), 'utf-8');
}

function findChrome() {
  const paths = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    `${process.env.LOCALAPPDATA}\\Google\\Chrome\\Application\\chrome.exe`,
  ];
  for (const p of paths) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

// ─── API: Get saved cases ───────────────────────────────────────────────────
app.get('/api/cases', (_req, res) => {
  res.json(loadCases());
});

// ─── API: Delete a saved case ───────────────────────────────────────────────
app.delete('/api/cases/:id', (req, res) => {
  let cases = loadCases();
  cases = cases.filter((c) => c.id !== req.params.id);
  saveCases(cases);
  res.json({ success: true });
});

// ─── API: Check case status ────────────────────────────────────────────────
app.post('/api/check', async (req, res) => {
  const { receiptNumber } = req.body;
  if (!receiptNumber || !/^[A-Z]{3}\d{10}$/i.test(receiptNumber)) {
    return res.status(400).json({ error: 'Invalid receipt number format. Expected 3 letters + 10 digits (e.g. IOE0933380072).' });
  }

  const chromePath = findChrome();
  if (!chromePath) {
    return res.status(500).json({ error: 'Google Chrome not found on this system.' });
  }

  const tempDir = path.join(os.tmpdir(), 'uscis_chrome_' + Date.now());
  const debugPort = 9222 + Math.floor(Math.random() * 100);
  let chromeProcess = null;
  let browser = null;

  try {
    // 1. Launch Chrome with fresh profile
    chromeProcess = exec(
      `"${chromePath}" --remote-debugging-port=${debugPort} --user-data-dir="${tempDir}" --no-first-run --no-default-browser-check --disable-default-apps --start-maximized about:blank`,
      (err) => { if (err && !err.killed) console.error('Chrome error:', err.message); }
    );

    await sleep(3000);

    // 2. Connect via CDP
    browser = await retry(() => chromium.connectOverCDP(`http://127.0.0.1:${debugPort}`), 3, 2000);

    const context = browser.contexts()[0];
    const page = context.pages()[0] || (await context.newPage());

    // 3. Clear cookies/storage
    await context.clearCookies();
    await page.evaluate(() => {
      try { localStorage.clear(); } catch {}
      try { sessionStorage.clear(); } catch {}
    });

    // 4. Navigate to USCIS
    await page.goto('https://egov.uscis.gov/', { waitUntil: 'domcontentloaded', timeout: 30000 });

    // 5. Wait for CAPTCHA to be completed — poll for the receipt input field
    console.log('Waiting for user to complete CAPTCHA...');
    const inputSel = '#receipt_number';
    try {
      await page.waitForSelector(inputSel, { state: 'visible', timeout: 120000 });
    } catch {
      return res.status(408).json({ error: 'Timed out waiting for CAPTCHA completion (120s). Please try again.' });
    }

    // 6. Enter receipt number
    await page.waitForTimeout(1000);
    const input = page.locator(inputSel);
    await input.click();
    await input.fill(receiptNumber.toUpperCase());

    // 7. Click Check Status
    await page.waitForTimeout(500);
    const btn = page.locator('button:has-text("Check Status")').first();
    await btn.click();

    // 8. Wait for results
    await page.waitForTimeout(5000);
    await page.waitForLoadState('networkidle').catch(() => {});

    // 9. Take screenshot
    const screenshotPath = path.join(__dirname, 'public', 'screenshots', `${receiptNumber}.png`);
    fs.mkdirSync(path.dirname(screenshotPath), { recursive: true });
    await page.screenshot({ path: screenshotPath, fullPage: true });

    // 10. Extract results
    const pageText = await page.textContent('body');

    // Status heading
    let status = '';
    try {
      const h2s = await page.$$('h2');
      for (const h2 of h2s) {
        const text = (await h2.textContent())?.trim();
        if (text && text.length > 5 && text.length < 200 && !['Topics', 'Forms', 'Newsroom', 'Citizenship', 'Green Card', 'Laws', 'Tools', 'Related Tools'].includes(text)) {
          status = text;
          break;
        }
      }
    } catch {}

    // Date
    const datePattern = /(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},\s+\d{4}/gi;
    const dates = pageText?.match(datePattern) || [];

    // Description paragraph
    let description = '';
    try {
      // Get the status description text — it's the first paragraph after the h2
      const statusSection = await page.$('.text-center, .card-body, [class*="case"], p');
      if (statusSection) {
        description = (await statusSection.textContent())?.trim() || '';
      }
      // Fallback: extract from page text near the date
      if (!description && dates.length > 0) {
        const dateIdx = pageText.indexOf(dates[0]);
        if (dateIdx !== -1) {
          const start = Math.max(0, dateIdx - 20);
          const end = Math.min(pageText.length, dateIdx + 500);
          description = pageText.substring(start, end).replace(/\s+/g, ' ').trim();
        }
      }
    } catch {}

    // If description still empty, try to extract just the main content
    if (!description) {
      try {
        const paragraphs = await page.$$('p');
        for (const p of paragraphs) {
          const text = (await p.textContent())?.trim();
          if (text && text.includes(receiptNumber.toUpperCase())) {
            description = text;
            break;
          }
        }
      } catch {}
    }

    // 11. Save the case with history
    const cases = loadCases();
    const existing = cases.findIndex(c => c.receiptNumber === receiptNumber.toUpperCase());
    const now = new Date().toISOString();
    const currentStatus = status || 'Unknown';
    const currentDate = dates[0] || 'N/A';
    const currentDesc = description || 'No description available.';

    const historyEntry = {
      status: currentStatus,
      date: currentDate,
      description: currentDesc,
      checkedAt: now,
    };

    let caseData;
    if (existing >= 0) {
      // Update existing case and append to history
      caseData = cases[existing];
      caseData.status = currentStatus;
      caseData.date = currentDate;
      caseData.description = currentDesc;
      caseData.lastChecked = now;
      caseData.screenshot = `/screenshots/${receiptNumber}.png`;
      if (!Array.isArray(caseData.history)) caseData.history = [];
      caseData.history.push(historyEntry);
    } else {
      // Create new case with initial history
      caseData = {
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        receiptNumber: receiptNumber.toUpperCase(),
        status: currentStatus,
        date: currentDate,
        description: currentDesc,
        lastChecked: now,
        screenshot: `/screenshots/${receiptNumber}.png`,
        history: [historyEntry],
      };
      cases.unshift(caseData);
    }
    saveCases(cases);

    // 12. Close browser
    await browser.close();
    chromeProcess.kill();
    try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch {}

    res.json(caseData);
  } catch (err) {
    console.error('Error during check:', err);
    if (browser) try { await browser.close(); } catch {}
    if (chromeProcess) try { chromeProcess.kill(); } catch {}
    try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch {}
    res.status(500).json({ error: err.message || 'Unexpected error during status check.' });
  }
});

// ─── Utility ────────────────────────────────────────────────────────────────
function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function retry(fn, attempts, delayMs) {
  for (let i = 0; i < attempts; i++) {
    try { return await fn(); }
    catch (e) {
      if (i === attempts - 1) throw e;
      await sleep(delayMs);
    }
  }
}

// ─── Start ──────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n🚀 USCIS Case Status Checker running at http://localhost:${PORT}\n`);
});
