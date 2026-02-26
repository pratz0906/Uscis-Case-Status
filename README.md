# USCIS Case Status Checker

A desktop web application that automates checking USCIS immigration case status using Playwright and a real Google Chrome browser. Features a premium dark-themed UI, saved case management, and full status history tracking.

![Windows](https://img.shields.io/badge/platform-Windows-blue)
![Node.js](https://img.shields.io/badge/Node.js-18%2B-green)
![License](https://img.shields.io/badge/license-MIT-yellow)

---

## Features

- **Automated Status Check** — Enter a USCIS receipt number and the app automatically retrieves the case status from [egov.uscis.gov](https://egov.uscis.gov/)
- **Saved Cases** — Receipt numbers and results are saved locally for quick re-checking
- **Status History** — Every check is recorded with timestamps, so you can track status changes over time
- **Global Search History** — A chronological feed of all searches across all cases
- **Desktop Shortcut** — One-click launch from your desktop (Windows)
- **Clean Browser Sessions** — Each status check uses a fresh Chrome profile with cleared cookies to avoid bot detection
- **Premium Dark UI** — Glassmorphism design with smooth animations

---

## Requirements

| Requirement          | Details                                                        |
| -------------------- | -------------------------------------------------------------- |
| **Operating System** | Windows 10 or later                                            |
| **Node.js**          | v18.0.0 or later — [Download](https://nodejs.org/)             |
| **npm**              | Included with Node.js                                          |
| **Google Chrome**    | Must be installed — [Download](https://www.google.com/chrome/) |

> **Note:** This application is designed for Windows. The launcher scripts (`.bat`, `.vbs`) and desktop shortcut creation (`.ps1`) are Windows-specific. The core Node.js application (`server.js`) may work on other platforms, but the launcher and shortcut features will not.

---

## Installation

### 1. Clone the Repository

```bash
git clone https://github.com/pratz0906/Uscis-Case-Status.git
cd Uscis-Case-Status
```

### 2. Install Dependencies

```bash
npm install
```

This installs:

- **[express](https://www.npmjs.com/package/express)** — Web server framework
- **[playwright](https://www.npmjs.com/package/playwright)** — Browser automation library

### 3. Install Playwright Browsers

```bash
npx playwright install chromium
```

### 4. Create Local Data File

```bash
copy cases.json.example cases.json
```

Or on PowerShell:

```powershell
Copy-Item cases.json.example cases.json
```

---

## Usage

### Option 1: Run from Command Line

```bash
node server.js
```

Then open **http://localhost:3000** in your browser.

### Option 2: Create a Desktop Shortcut (Windows)

Run the shortcut creation script:

```powershell
powershell -ExecutionPolicy Bypass -File create_shortcut.ps1
```

This creates a **"USCIS Case Checker"** shortcut on your desktop. Double-click it to launch the app — it starts the server (minimized) and auto-opens the browser.

### Option 3: Double-click `start.bat`

Navigate to the project folder and double-click `start.bat`. This starts the server and opens the browser automatically.

---

## How It Works

1. **Enter a receipt number** (e.g., `IOE0933380072`) in the web UI
2. **A Chrome window opens** — the app navigates to the USCIS site
3. **Complete the CAPTCHA** (human verification) in the Chrome window
4. **Results appear automatically** — the app extracts the status, date, and description
5. **Case is saved** — the receipt number and result are stored locally for future checks

### Architecture

```
Browser (localhost:3000)  →  Express Server (server.js)
                                    ↓
                          Playwright via CDP
                                    ↓
                           Real Chrome Browser
                                    ↓
                          egov.uscis.gov (USCIS)
```

The app connects to Chrome via the **Chrome DevTools Protocol (CDP)**, making the automation undetectable as a bot. Each check uses a fresh Chrome profile with cleared cookies.

---

## Project Structure

```
├── server.js              # Express backend + Playwright automation
├── public/
│   ├── index.html         # Main HTML page
│   ├── styles.css         # Dark theme CSS
│   └── app.js             # Client-side JavaScript
├── cases.json             # Local data store (auto-created, gitignored)
├── cases.json.example     # Template for cases.json
├── start.bat              # Windows batch launcher
├── launcher.vbs           # Silent launcher (minimized window)
├── create_shortcut.ps1    # Creates desktop shortcut
├── check_status.js        # Standalone CLI script (optional)
├── package.json           # Node.js project config
├── .gitignore             # Git ignore rules
└── README.md              # This file
```

---

## Data Storage

All data is stored **locally** in `cases.json`. No data is sent to any external server (except the USCIS website for status checks). The file is gitignored to prevent accidental upload of personal receipt numbers.

Each saved case includes:

- Receipt number
- Current status and date
- Full status description
- Status check history (timestamped log of every check)

---

## Stopping the Server

- **If launched from the command line:** Press `Ctrl+C` in the terminal
- **If launched from the desktop shortcut:** Find the minimized terminal window in the taskbar and close it
- **If the port is busy:** The `start.bat` script automatically kills any existing server on port 3000 before starting

---

## Troubleshooting

| Issue                          | Solution                                                                                                 |
| ------------------------------ | -------------------------------------------------------------------------------------------------------- |
| **"Node.js not found"**        | Install Node.js from [nodejs.org](https://nodejs.org/) and restart your terminal                         |
| **"Chrome not found"**         | Install Google Chrome from [google.com/chrome](https://www.google.com/chrome/)                           |
| **CAPTCHA won't complete**     | Make sure you're clicking the CAPTCHA in the Chrome window that the app opens (not your regular browser) |
| **Port 3000 already in use**   | Close other apps using port 3000, or the `start.bat` script handles this automatically                   |
| **`cases.json` missing error** | Run `copy cases.json.example cases.json` to create it                                                    |

---

## License

MIT License. See [LICENSE](LICENSE) for details.

---

## Disclaimer

This tool is for personal use only. It automates checking your own USCIS case status from the publicly available [USCIS Case Status Online](https://egov.uscis.gov/) tool. Please use responsibly and in accordance with USCIS terms of service.
