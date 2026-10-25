# Vibes-R-Us website

See the [lab handoff](docs/lab-handoff.md) for multi-queue setup. For the proposed cloud messaging setup, see [Power Automate for Vibes-R-Us](docs/power-automate.md) and the [GCI flow reference](docs/power-automate-gci-reference.md). These explain the design and handoff; no Power Automate flow is deployed by this app.

Chapman-branded notifications with a visual editor, weekday and calendar-date schedules, image uploads, and full-screen notification mode.

## Using the website

Create a notification, choose Every day, Selected weekdays, or Specific calendar dates, then enter its time, and choose **Save & schedule**. Images automatically hide the title and message; the title is used only to identify the saved schedule. All text popups use the Bold style. The bell briefly rings when a text popup appears, respecting reduced-motion preferences. Selected weekdays repeat weekly; specific dates appear once at the chosen time on each date. Supported image formats are PNG, JPG, WebP, and GIF, up to 10 MB. Choose Fit entire image or Fill screen (crop).

Use **Show now** for an immediate alert, or **Notification mode** to keep your display ready for scheduled alerts. Press Escape or click Dismiss to close an alert. Schedules use your device's local time, and the page must stay open. Browsers cannot make a closed website display an alert, or automatically cover another app. Browser throttling or a sleeping device may prevent a scheduled alert; keep notification mode visible and your device awake.

Each signed-in visitor's schedules and uploaded images are stored separately. Delivery claims prevent the same occurrence from appearing in multiple open tabs or devices at once. The site begins private; no audience changes are made by this project.

## Development

```
npm ci
npm run db:local
npm test
npm run build
npm run api
```

In another terminal, `npm run dev` serves the editor at http://127.0.0.1:5174 and proxies local API calls. `npm run db:generate` creates schema migrations; migrations are inspected and included with source. `npm run test:api` checks schedule eligibility and duplicate prevention against the running local API. `npm run validate` validates the packaged Worker output. Publishing uses the Sites workflow and the existing project identity in `.openai/hosting.json`.

The frontend and API are packaged into a Worker; schedules use D1, and uploaded images use R2. The API requires the platform's authenticated user identity. Development-only identity forwarding lives in the Vite development proxy and is not included in the published Worker.

Chapman's logo is included unchanged from its [logo toolkit](https://brand.chapman.edu/logo-and-marks/). Colors follow its [official palette](https://brand.chapman.edu/colors/), and Arial is its [approved fallback typeface](https://brand.chapman.edu/typography/).

## DCI Lab sticker printer queue

Notification mode now displays the live sticker printer queue and checks Google Sheets every 15 seconds while the site is open, including while the notification editor is visible. A job changing to the configured ready status creates a Bold, full-screen alert with the ringing bell, then returns to the queue after dismissal. Already-ready jobs establish a baseline when the site starts, so old completed jobs do not all replay. Each unique Job ID can produce one ready alert per signed-in account; multiple tabs share an atomic delivery claim. Jobs must use a new ID for each new print.

**The DCI Lab shared Sheet is configured for live monitoring.** It is the Roland Vinyl Printer-Cutter Queue (Responses), with the Form Responses 1 tab. The public read adapter requests only timestamp, status, name, printing type, and estimated time; it does not request student IDs, email addresses or agreement responses. Blank Status and Up Next mean waiting; Serving triggers a call-to-printer alert. Completed and No show rows are excluded. The displayed wait is for someone joining the end of the queue and adds the Sheet’s per-print times for waiting jobs and the single person being served. Existing Serving rows establish the baseline on entry. The site shows this state explicitly; it contains no sample jobs in production.

The current Sheet is readable through its existing shared link, verified without changing its sharing settings. Its read adapter uses Google’s Visualization CSV endpoint with the verified range and selected columns, a ten-second cache, and no write operation. Timestamps and names combine into hashed response IDs because timestamps alone repeat. The built-in Sites workspace-connector eligibility action is unavailable in this session. A private Sheet or direct status editing can use the prepared dedicated service account connection. Queue display needs Viewer access; the requested staff status editing needs Editor access to the selected sheet. The lab can keep its sheet private. It uses Google's [server-to-server authorization](https://developers.google.com/identity/protocols/oauth2/service-account) and the [read-only Sheets API](https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets.values/get).

For a private Sheet or status editing, set these production runtime values through Sites, then deploy to apply them:

- `PRINTER_QUEUE_SHEET_ID`: the verified spreadsheet ID.
- `PRINTER_QUEUE_RANGE`: a bounded A1 range including the header row, such as a verified tab's A1:E501. Read no more than 500 active jobs. Use the actual lab tab name; the example is not a configured source.
- `PRINTER_QUEUE_GOOGLE_CREDENTIALS`: the service account JSON, stored **as a secret**, never in source or the browser. Enable the Sheets API for that account's Google Cloud project and arrange Viewer access to the lab's sheet through its owner. Staff status editing requires Editor access. No domain-wide delegation is used.
- `PRINTER_QUEUE_COLUMNS`: optional JSON mapping exact header text to `id`, `person`, `job`, `printer`, `status`, plus `readyValue`. Defaults: `{"id":"Job ID","person":"Name","job":"File","printer":"Printer","status":"Status","readyValue":"Ready"}`. Required fields are ID, name, and status; optional file/printer columns may be omitted.

- `PRINTER_QUEUE_ALLOWED_STATUSES`: JSON list of the lab's exact status labels. No statuses are guessed for live editing; the controls remain disabled until this is configured.

Manage now saves separate Rolando and Bambu Sheet/range/column settings. Shared-read mode monitors the selected Sheet through its existing Google access. Private connections remain tied to the exact runtime Sheet and cannot reuse credentials for a different pasted link; users cannot submit Google credentials. The optional staff operation updates only the mapped status cell for a verified Job ID, through an explicit Save click. It checks the configured status labels, current row and expected previous status before sending one RAW cell update; it never automatically retries a write. Google Sheets has no compare-and-swap cell update, so these preflight checks cannot eliminate a simultaneous direct Sheet edit or row move during the request. Keep job rows stable during staff edits. All other sheet columns are preserved. Read tokens request the read-only scope; write tokens request the Sheets write scope only for explicit requested updates. Queue failures keep the last successful data with an explicit stale notice, and ready claims check the current source and job status before storing delivery. Live private Google authorization cannot be verified until the lab grants access; local fixtures and generated test credentials verify the adapter and delivery behavior only.

The site runs on the lab computer. Anyone using its signed-in lab session can edit statuses once the Sheet connection is configured; there is no additional staff allowlist or approval step. Existing Site sharing remains unchanged.

The Google Sheet is the source of truth for sticker orders and their statuses. The app monitors that Sheet and writes requested status changes back to it, then verifies the updated row. D1 stores the Sheet link and notification-delivery receipts, not a competing printer queue. Connection failures retain a clearly marked last-known view rather than inventing job data or saving offline edits.

The opening screen is now notification mode with only two public facts: **People in the queue** and **Estimated wait**. Manage opens the notification editor directly. Manage also has a Queue Sheet tab with optional embedded viewing/editing and direct status controls when a write connection exists. The lab computer can enter true full screen with the Full screen button; browsers require that user action. Queue monitoring continues in the editor. Waiting people are grouped by the configured person identifier, or by name when no identifier exists; printing, ready, and collected orders are excluded from the waiting count.

Additional `PRINTER_QUEUE_COLUMNS` fields: `waitingValues` (default `["Queued"]`), `servingValue` (default `"Printing"`), `wait` (default `"Estimated wait"`), `personKey` (optional person-identifier header), and `waitUnit` (optional explicit unit suffix for numeric Sheet values). The site adds the staff-maintained Est. Time values for all waiting prints plus the Serving print’s listed time to estimate the wait for a new arrival. Enter numeric minutes, minute/hour units, or a duration range such as 10–15 min. Staff can update the Serving time as printing progresses; the site does not infer elapsed service time from submission timestamps. Missing/unreadable times do not become zero. Multiple people marked Serving make the estimate unavailable until statuses are corrected. The disconnected screen says it is waiting for the lab’s Sheet. A connected queue missing a wait estimate says Not provided yet; neither case invents a time. Minute abbreviations are expanded for readability without changing the Sheet value.

Manage includes a **Printer queue Sheet** panel. Paste a standard Google Sheets edit/view link and choose **Save link**; it is validated and saved in D1 for the signed-in lab account. **Open Sheet** opens the saved link in a new tab. The pasted link does not grant Google access; expand Match the Sheet to configure column mappings. A changed private source remains disconnected until its exact runtime connection is configured, preventing edits through unrelated credentials. Shared sources use the saved range and mappings. D1 stores the Sheet link and delivery receipts; the Sheet remains the authority for queue rows.

The shared Sheet read mode uses `PRINTER_QUEUE_PUBLIC_READ=true`, `PRINTER_QUEUE_PUBLIC_QUERY=select A,B,C,D,J`, and the verified Form Responses 1 range A1:J1940. It filters inactive statuses before the 500 active-job bound. Direct status editing is disabled in shared-link read mode; use Open Sheet to edit with normal Google permissions until a write connection is configured. Switching to the service account requires disabling public read mode and verifying stable IDs and the complete original column mapping again.

When the latest operating status in source row order is **Printer Down**, notification mode shows only **Rolando is out of service (he has a boo-boo)**. The waiting count, estimated wait and queue footer are hidden; the outage is not presented as an active queue. New blank/Up Next entries do not clear an outage; a later Serving/Completed entry clears it. Sheet call-up alerts and their delivery claims are paused during an outage. Custom scheduled notifications continue to work.

Queue estimates count every waiting print duration, even when several prints belong to one person; the public count still groups people. Completed, no-show and other excluded statuses contribute no time. Empty queues with no one serving show No wait. Printer Down continues to show only Rolando is out of service (he has a boo-boo).

In Manage, each saved schedule has an explicit Edit button. It loads that notification and focuses its title so the editor is reachable on narrower screens. Save changes updates the existing notification rather than making a copy and preserves its active/paused state. New notifications use Save & schedule.

Use **Duplicate** beside a saved schedule to open a new draft with its message, image, style, sound, duration, and timing. Review or change the draft, then choose **Save & schedule** to create a separate notification. Duplicating alone saves nothing and leaves the original schedule unchanged.

Creating and editing are distinct: Manage opens a fresh New notification form; Save & schedule appends a new event with a unique ID and resets the form for the next event. It never overwrites the previous event. Only an explicit Edit action switches to Save changes for that existing event. Reloading retains all saved events without selecting one for replacement.

## GitHub repository

This private repository contains the application's source and reconstructed feature-level Conventional Commit history. Import commit bodies identify the original managed Site snapshots; the import does not rewrite the live Site's checkout or original history. The initial import matched the deployed source at `ec7a8444719e2d960977606098f5dd65d433bd29`. Subsequent changes use new Conventional Commits.

The repository does not contain production runtime values, Google credentials, local databases, build output or QA screenshots. To configure a local queue, copy `.env.example` to `.dev.vars` and fill in the verified Sheet ID/link. Adjust the verified range and columns if the lab changes its Sheet. Run `npm run db:local`, `npm run build`, then `npm run api` and `npm run dev` in separate terminals. The template starts without a selected Sheet. A shared link grants read access only; status editing still needs Google write authorization.

Pushing to GitHub does not automatically deploy the Site. Publishing remains a separate Sites workflow using the existing project identity. See [CONTRIBUTING.md](CONTRIBUTING.md) for commit conventions and checks.

The app’s display name is **Vibes-R-Us**, the name used by the DCI Lab. Legacy local storage resource identifiers remain stable to preserve saved schedules and images.


Rolando’s printer-wide status comes from the same Sheet **Status** column. The latest operating marker in row order wins: **Printer Down** (or **Rolando is out of service**), **Being worked on**, **Workshop**, and **Being used by staff** show a dedicated status screen and pause call-up delivery. These rows are not print jobs and may have blank name/timestamp cells. Later blank/Up Next rows do not clear a printer-wide status. Set the marker to **Available**, or add a later Serving/Completed row, to return to the queue. Optional mapping fields `downValue`, `maintenanceValue`, `workshopValue`, `staffValue`, and `availableValue` override the respective Sheet labels.

Between alerts, notification mode shows the single person marked **Serving**, their job description when mapped, the waiting-person count, and the calculated wait. Serving remains current even when it also triggers the call-up notification. Conflicting Serving people show a correction message instead of guessing who is current. With no current job, it says Ready to print. Subtle background bubbles use slow CSS transforms; the header pause/resume control stops them, and reduced-motion preferences disable them. No inactivity timer or system screensaver is installed: keep notification mode open on the lab display. Alerts overlay the resting display and return to it after dismissal.

### Christmas display

In **Manage → Notifications → Display appearance**, choose **Christmas** for evergreen accents, string lights, ornaments, and a quiet snowflake background on either printer's resting display. Optionally enable **Let it snow** for drifting six-point snowflakes. Choose **Standard** to restore the original appearance. These settings apply immediately and persist only in this browser, not across accounts or devices. Storage restrictions show a warning if the preference cannot be saved.

**Pause background motion** pauses snow as well as the standard bubbles. Reduced-motion preferences hide falling snow; the still background snowflakes remain. Decorations are noninteractive and hidden from assistive technology; queue status, names, waits, schedules, and full-screen alerts are unchanged. Christmas is automatically enforced November 1 through December 25, inclusive, every year using the display’s local date, including while the page stays open. During that period the theme selector is locked to Christmas; snow remains optional. Outside the season, the saved manual theme is restored.

### Idle message

In Manage, edit Idle message and choose Save message. The wording updates immediately in notification mode and is saved for the signed-in account. It replaces Ready to print when no current job is being served; current-job names and printer-wide Sheet statuses continue to take priority. The idle capsule no longer shows the Rolando label.

### Next reminder and countdowns

Notification mode shows the nearest enabled reminder at the bottom, with time remaining and its title. Daily, selected-weekday and calendar-date schedules use the device's local time; paused, expired and already-delivered occurrences are skipped. A countdown's next reminder time is when its full-screen countdown begins.

Choose Countdown in Manage, enter a title (for example, The DCI Lab is closing in:), set its Target time, and choose how many minutes before that time the countdown should begin (1–1440). It updates in whole minutes, reaches zero, and stays until dismissed. Dismissal consumes that scheduled occurrence; it does not reappear during the same countdown. Preview shows the selected lead time. Show now runs a countdown to the next target time. Images still replace the text.

### First three people waiting

Notification mode lists the first three distinct waiting people in stable Sheet order within class-priority groups beneath the waiting count and estimated wait. People being served or already finished are excluded. Fewer than three people shows only the available names; an empty or paused queue hides the list. The total waiting count still includes everyone waiting. The existing floating bubbles, pause control and reduced-motion behavior remain active.

### Both printers on one display

Notification mode opens with **Both printers** selected. Rolando and Bambu appear side by side on wide screens and stack below 800px. Each keeps its own current job, queue count, wait calculation, waiting list, connection errors and outage state. Select Rolando or Bambu for the original single-printer display. Staff Sheet/settings selection remains independent. Layout colors inherit the active theme, including seasonal themes.

### Halloween display

Every October 1–31 (local display date), notification mode automatically uses Halloween: warm cream, pumpkin accents, plum text, pennant garlands, bats, a moon and a pumpkin. Decorations are static with no flashing. On November 1 it changes to Christmas; after December 25 it returns to the saved off-season preference. The theme menu allows Standard, Halloween or Christmas outside these seasonal windows. Alerts, queue data and motion controls retain their existing behavior.
