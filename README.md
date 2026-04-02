# job-tracker

Track your job applications without the clutter. Log applications, filter by status, and sync to Google Sheets if you want to.

## What it does

- **Log applications** – Company, role, platform, date applied, CTC range, and notes
- **Search and filter** – Find applications by company or role, or sort by status
- **See stats at a glance** – Total applications, how many are still active, offers counted
- **Works offline** – Saved to your browser automatically. No sign-up needed.
- **Optional sync** – Connect a Google Sheets backend if you want cloud backup
- **Works on mobile** – Responsive design

## Statuses

Applied, OA / Assessment, Interview, Offer, Rejected, Ghosted, Withdrawn

## Quick start

1. Clone this repo or download it
2. Open `index.html` in your browser
3. Start logging applications
4. (Optional) Add a Google Apps Script URL in the config banner for sync

## Files

- `index.html` – Structure
- `styles.css` – Styling (dark theme, monospace fonts)
- `script.js` – All the logic
- `app_script.gs` – Backend for Google Sheets sync (optional)

## Built with

HTML, CSS, JavaScript, and browser localStorage. No build step.

## License

MIT
