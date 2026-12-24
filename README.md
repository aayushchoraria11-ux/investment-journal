# Investment & IPO Journal

A fast, static personal website for presenting FY26 Indian equity trades, IPO applications, 1-page shareable company tear-sheets, and market notes.

## Key Features
- **3 Clean Sections on Home:** FY26 Equity Trades, IPO Applications (Allotted & Not Allotted tables), and Notes & Learnings.
- **Standalone Firm Links + 1-Page PDF Export:** Every IPO and equity trade has its own direct URL (`#/ipo/<slug>` or `#/trade/<slug>`) and a print-ready A4 1-page PDF layout.
- **Owner Edit Mode (No Prompts Needed):** Click `Owner Edit` in the footer (or press `Ctrl + Shift + E`) to edit any text/table cell inline, drag and drop cards on tear-sheets, add/delete boxes, rows, or notes, and push changes live via GitHub.
- **Automated 52-Week Range Refresh:** Optional weekly GitHub Action (`scripts/update_52wk.py`) updates listed IPO 52-week ranges automatically.

## Free Deployment (2 Minutes)

### Option A: Vercel (Recommended)
1. Push this folder to a GitHub repository (e.g. `yourusername/investment-journal`).
2. Import the repo at [vercel.com/new](https://vercel.com/new) and click **Deploy** (zero build command needed; static output).
3. Your live public link is ready (`https://your-project.vercel.app`).

### Option B: GitHub Pages
1. Push this folder to a GitHub repository.
2. Go to **Settings -> Pages -> Deploy from a branch (`main` / root)**.

## Connecting 1-Click Live Publishing (Owner Edit Mode)
1. Create a GitHub Fine-Grained Personal Access Token limited to **only this repository** with **Contents: Read & Write** permission.
2. On your live site, press `Ctrl + Shift + E` (or click `Owner Edit` in the footer), make your edits, and click **Publish Live**.
3. Enter your `owner/repo` and token once (stored only in your own browser's local storage). Every click of **Publish Live** commits `data/site-data.json` and updates the public site in ~20 seconds.
