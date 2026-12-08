# Vibes-R-Us lab handoff

## Everyday use

Leave notification mode open on the lab display. Choose Sticker printer or 3D printer to change the visible queue; both are monitored while the page is open. Manage opens Notifications. Use Queue Sheet there to view the selected queue’s Sheet.

The embedded editor loads only after **View / edit Sheet here** is clicked. It uses the regular Google edit page and existing Google permissions. If Google blocks sign-in or editing inside the frame, use **Open in Google Sheets**. Embedding does not grant access. Actual embedded editing still needs verification with the lab’s Google session.

Keep the current job marked Serving. Class prints go before other waiting prints when their mapped class marker matches; the active print stays current. The first three waiting people, total count, and wait remain visible. Bubbles, Pause bubbles, and reduced-motion preferences still apply.

## Connect a queue

Under Manage → Notifications, select the queue and paste its Google Sheet link. Expand **Match the Sheet** to enter its actual tab/range, headers, and status labels. Include the header row and use a bounded range. Keep at most 500 active jobs; shared reads can filter inactive responses within a source range of up to 2,000 response rows.

Each queue has independent saved settings. Both queues stay disconnected until configured. Do not substitute demonstration rows as live data.

Match ID/timestamp, name, and status. Optional fields include print/file, specific printer, person identifier, and class marker. Enter both the class column and its exact value (Class, Yes, TRUE, or the actual Sheet value). A blank class column disables priority. Blank status means waiting when checked. Call-up and pickup labels must differ, and pickup must not also be excluded.

Pasting a link does not grant Google access. Shared reads use only existing Google access; do not publish a private student Sheet to make integration work. Private credentials belong in hosting secrets or ignored local configuration, never the website editor or GitHub. Direct status controls require a Google write connection; shared-read mode alone cannot save through the status API. Use Google Sheets normally in that case.

## 3D printer timing and alerts

Map actual print start and **total expected duration in hours**, including time already printed. Use an explicit-offset ISO date or local date/time in the configured time zone with a four-digit year. Numeric duration means hours; explicit hours/minutes text also works.

The default display uses local time and has no opening-hours restriction. A deployment can [configure its time zone and service window](deployment.md). Prints continue overnight. Queued jobs and new arrivals wait for opening before starting. Holidays and special closures are not modeled. Missing/invalid timing, future starts, multiple current jobs, and overdue Serving jobs need a Sheet correction; the app does not assume zero wait. Estimated completion never changes a physical print’s status automatically.

The sticker queue uses staff-maintained per-print times: waiting durations plus the listed remaining Serving time.

The 3D queue has separate turn and pickup receipts. Initial page entry baselines existing ready jobs. Changed sources or mappings reset that baseline. After-hours transitions are deferred while the page remains open; reloading establishes a new baseline. This is not a persistent cloud outbox. The [Power Automate design](power-automate.md) documents that future email/Slack capability; no flow is installed by this app.

Printer-wide down, maintenance, workshop, or staff-use markers pause queue call-ups. Custom scheduled notifications continue. The latest operating marker in Sheet order wins; waiting rows do not clear a paused printer.

## Maintenance

| Responsibility | Location |
| --- | --- |
| Queue rows and actual statuses | Google Sheets |
| Settings, schedules, delivery receipts | App database |
| Service hours and 3D printer estimates | `shared/bambu-wait.js` |
| Timing boundary examples | `tests/bambu-wait.test.js` |
| Queue setup and credential isolation | `worker/queue-settings.js` |
| Parsing, statuses, waiting order | `shared/printer-queue.js` |

Keep IDs stable and unique; never reuse an old ID for a new print. Before releasing code, run `npm run build`, `npm test`, and `npm run validate` (build first on a fresh checkout). Follow CONTRIBUTING.md for local API checks and Conventional Commits.

GitHub pushes and hosted Site deployment are separate. Preserve Site identity, sharing, runtime settings, and secrets. Hand over repository/Site ownership, Sheet access, connections, and failure contacts before an assistant leaves; test the next maintainer’s access.

No QR feature is included. Slack/email delivery remains a documented future integration.
