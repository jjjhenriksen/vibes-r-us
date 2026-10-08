# Pop Studio website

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

**The DCI Lab sheet is not connected yet.** Its link, exact tab/range, column mapping, and read/write access are pending from the lab. The site shows this state explicitly; it contains no sample jobs in production.

The built-in Sites workspace-connector eligibility action is unavailable in this session. The prepared direct Google Sheets connection instead uses a dedicated service account. Queue display needs Viewer access; the requested staff status editing needs Editor access to the selected sheet. The lab can keep its sheet private. It uses Google's [server-to-server authorization](https://developers.google.com/identity/protocols/oauth2/service-account) and the [read-only Sheets API](https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets.values/get).

Once the lab supplies its sheet, set these production runtime values through Sites, then deploy to apply them:

- `PRINTER_QUEUE_SHEET_ID`: the verified spreadsheet ID.
- `PRINTER_QUEUE_RANGE`: a bounded A1 range including the header row, such as a verified tab's A1:E501. Read no more than 500 active jobs. Use the actual lab tab name; the example is not a configured source.
- `PRINTER_QUEUE_GOOGLE_CREDENTIALS`: the service account JSON, stored **as a secret**, never in source or the browser. Enable the Sheets API for that account's Google Cloud project and arrange Viewer access to the lab's sheet through its owner. Staff status editing requires Editor access. No domain-wide delegation is used.
- `PRINTER_QUEUE_COLUMNS`: optional JSON mapping exact header text to `id`, `person`, `job`, `printer`, `status`, plus `readyValue`. Defaults: `{"id":"Job ID","person":"Name","job":"File","printer":"Printer","status":"Status","readyValue":"Ready"}`. Required fields are ID, name, and status; optional file/printer columns may be omitted.

- `PRINTER_QUEUE_ALLOWED_STATUSES`: JSON list of the lab's exact status labels. No statuses are guessed for live editing; the controls remain disabled until this is configured.

Only the fixed configured sheet is read. The browser cannot select arbitrary Sheets or submit Google credentials. The optional staff operation updates only the mapped status cell for a verified Job ID, through an explicit Save click. It checks the configured status labels, current row and expected previous status before sending one RAW cell update; it never automatically retries a write. Google Sheets has no compare-and-swap cell update, so these preflight checks cannot eliminate a simultaneous direct Sheet edit or row move during the request. Keep job rows stable during staff edits. All other sheet columns are preserved. Read tokens request the read-only scope; write tokens request the Sheets write scope only for explicit requested updates. Queue failures keep the last successful data with an explicit stale notice, and ready claims check the current source and job status before storing delivery. Live private Google authorization cannot be verified until the lab grants access; local fixtures and generated test credentials verify the adapter and delivery behavior only.

The site runs on the lab computer. Anyone using its signed-in lab session can edit statuses once the Sheet connection is configured; there is no additional staff allowlist or approval step. Existing Site sharing remains unchanged.

The Google Sheet is the source of truth for sticker orders and their statuses. The app monitors that Sheet and writes requested status changes back to it, then verifies the updated row. D1 stores notification-delivery receipts only, not a competing printer queue. Connection failures retain a clearly marked last-known view rather than inventing job data or saving offline edits.

The opening screen is now notification mode with only two public facts: **People in the queue** and **Estimated wait**. Manage opens the notification editor directly. When the Sheet is connected, Edit printer statuses is a secondary control in that editor. The lab computer can enter true full screen with the Full screen button; browsers require that user action. Queue monitoring continues in the editor. Waiting people are grouped by the configured person identifier, or by name when no identifier exists; printing, ready, and collected orders are excluded from the waiting count.

Additional `PRINTER_QUEUE_COLUMNS` fields: `waitingValues` (default `["Queued"]`), `servingValue` (default `"Printing"`), `wait` (default `"Estimated wait"`), `personKey` (optional person-identifier header), and `waitUnit` (optional explicit unit suffix for numeric Sheet values). The displayed estimate is the next waiting person's Sheet estimate, read verbatim; no local duration estimate is calculated. The exact mapping and units must be verified against the lab's real columns once its link arrives. The disconnected screen says it is waiting for the lab’s Sheet. A connected queue missing a wait estimate says Not provided yet; neither case invents a time. Minute abbreviations are expanded for readability without changing the Sheet value.
