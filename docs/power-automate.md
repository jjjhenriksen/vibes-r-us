# Power Automate for Vibes-R-Us

Design guide · October 14, 2026 · **No flow has been created or enabled.**

Power Automate could send a student an email or an approved Slack message when staff changes their print status in Google Sheets. Vibes-R-Us would keep monitoring that same Sheet for its queue display and full-screen alerts. The automation would run in the cloud, so off-screen messages would not depend on the lab computer staying awake.

The Sheet remains the source of truth. Power Automate does not replace it, reorder its rows, or need to control the website through a browser. There is currently no Power Automate webhook in the app. This design reads the Sheet directly and keeps delivery records separately.

## What someone would experience

| Staff action in the Sheet | Website behavior | Proposed automation |
| --- | --- | --- |
| Add a waiting print | Update the queue and estimate | No student message |
| Change a print to `Serving` | Show the current job; call the student on screen | Send “It’s your turn on Bambu!” once |
| Change a print to `Ready for pickup` | Show the Bambu pickup alert on a detected transition | Send “Pick up [print name] on Bambu” once |
| Mark a print completed or cancelled | Remove it from the active queue | Cancel any unsent message for that job |
| Mark the printer down, under maintenance, in a workshop, or in staff use | Show the printer-wide status | Hold student call-up/pickup messages |

These are proposed default Bambu status labels; use the actual configured Sheet values. Blank status means waiting. A class flag affects waiting order; it does not itself call a student or interrupt a current print. Rolando can use its existing `Serving` call-up rule independently.

## How the pieces fit together

```mermaid
flowchart TD
    A[Scheduled check] --> B[Read all queue pages from Google Sheets]
    B --> C[Validate IDs and compare saved statuses]
    C --> D[Save new notification events]
    D --> E[Save status snapshot]
    E --> F[Read pending events]
    F --> G{Lab open and printer available?}
    G -->|No| H[Keep pending for a later check]
    G -->|Yes| I[Recheck job and recipient]
    I --> J[Send approved email or Slack message]
    J --> K[Record delivery outcome]
    B --> L[Vibes-R-Us independently reads the same Sheet]
```

The newer GCI handoff describes separate intake flows, durable queued events, one scheduled processor, and a notification table with Sending/Sent states. Those are the main reference patterns here. A scheduled Sheet check replaces GCI’s Forms intake. See [GCI reference notes](power-automate-gci-reference.md) for the saved architecture, legacy export, and limits of that comparison.

## Before building

The lab needs its Bambu spreadsheet link, tab name, exact column headers, and agreed status labels. The Bambu link is still outstanding. Also choose the sending account/channel, a real recipient field, the person responsible for failures, and a durable place to store message receipts.

Recommended records:

| Sheet field | Purpose |
| --- | --- |
| Job ID | Unique, immutable ID for each print; never a row number |
| Name | Display name |
| Status | Waiting, serving, pickup, or closed state |
| Print name | Identifies what to collect |
| Printer | Optional specific Bambu name |
| Start time | Actual start with a known time zone |
| Print hours | Total expected duration, including time already printed |
| Class print | Exact configured class-priority flag |
| Email or approved messaging identity | Private delivery destination; never infer it from a name |

These are logical fields, not a claim that the final Bambu form already has these headers. Map to the actual form. If IDs use timestamps, verify uniqueness and stability. A second print needs a new ID even if the student and file are unchanged.

Keep recipient information out of the public queue response. The flow can access it through its own authorized connection. Do not copy GCI recipients, connection IDs, or workbook identifiers into the DCI setup.

## Build recipe

### 1. Create a scheduled cloud flow

Suggested name: **DCI — Queue notifications**. Start with a five-minute recurrence, running all day. Five minutes is a proposal, not a guaranteed delivery time. Check the tenant’s licensing and connector policies before choosing a final interval. Microsoft documents the [scheduled cloud flow setup](https://learn.microsoft.com/en-us/power-automate/run-scheduled-tasks).

Use one run at a time and sequential job processing. Keep one active dispatcher for each queue; do not enable a copied production flow alongside it. Sequential loops make shared state easier to reason about; Power Automate provides [concurrency controls](https://learn.microsoft.com/en-us/power-automate/guidance/coding-guidelines/implement-parallel-execution).

### 2. Read the queue

Use **Google Sheets — Get rows**. For a shared spreadsheet missing from the picker, enter its spreadsheet ID as a custom value. The connector currently documents actions rather than a row-change trigger, so this proposal polls. Get rows defaults to 256 rows; implement explicit Top Count/Skip Count paging until a short page, with a bounded maximum. If any page fails or the bound is reached, do not treat the partial result as a complete snapshot. Inspect returned field keys because headers can be encoded. The connector is classified Standard and lists 100 calls per 300 seconds per connection. It also cautions against simultaneous modifications. This design therefore avoids writing delivery flags into the working Sheet. [Google Sheets connector reference](https://learn.microsoft.com/en-us/connectors/googlesheet/)

For a long response history, consider a staff-maintained active-queue tab with stable IDs. Deduplicate repeated IDs across pages; conflicting duplicates are an exception to resolve, not permission to pick the first row. A changing Sheet is not a transactional snapshot—recheck a job immediately before messaging it.

### 3. Normalize and validate

Use **Select**, **Compose**, and **Condition** actions to produce a consistent record. Trim status whitespace, compare the configured labels, and preserve the original ID. Require exactly one matching job and a valid destination before delivery. Route missing IDs, duplicate IDs, unrecognized statuses, and invalid recipients to a staff exception list.

Treat printer-wide status rows separately from jobs, including rows without a student name. Match the app’s rule: the latest operating marker in source order wins; a waiting row does not clear an outage. A later availability/serving/completed marker can restore service. Do not send a batch of messages merely because maintenance ends.

### 4. Compare with a durable status snapshot

Proposed storage: two SharePoint Lists in a lab-managed site, or an equivalent durable store approved by the lab. Neither list becomes a second print queue. GCI keeps its event and notification records in Excel; Lists are a DCI design suggestion, not a claim that GCI was migrated. If the lab prefers workbook tables, adapt GCI’s single-writer approach and test its concurrency limits before adoption.

| List | Minimum fields |
| --- | --- |
| QueueStatusSnapshot | Unique key for queue + Sheet + Job ID; last observed status; last observed time |
| QueueNotificationEvents | Unique EventKey; queue/source/job/phase/channel; state; NotBefore UTC; attempt count; sent time; provider reference when available; last error |

On the first successful complete read, establish a baseline without messaging everyone already serving or ready. For later reads, create an event when a job enters `Serving` or `Ready for pickup`. A newly observed job already in one of those states counts as a transition after initialization.

Use an enforced unique EventKey, derived from **queue + Sheet ID + Job ID + phase + channel**. Hash or encode it to fit the chosen store’s key limits. `turn` and `pickup` are separate phases. The same print can receive each once per channel. A status toggled away and back does not send again; an intentional resend needs an explicit operator process. These are flow receipts, separate from the app’s on-screen receipts.

**Create the durable event before advancing that job’s snapshot.** If saving it fails, leave the snapshot unchanged so the next run can try again. A uniqueness conflict means the event already exists; read it instead of sending another copy.

Polling only sees sampled states. A job that moves from waiting through Serving to pickup between checks may produce only the pickup event. If every transition must be guaranteed, add an append-only change log at the point staff records each change; polling a mutable status cell cannot provide that guarantee.

### 5. Hold delivery outside lab hours

DCI service hours are **Monday–Friday, 10:30 a.m.–7 p.m. Pacific; closed weekends**. Exactly 7 p.m. is closed. Printing continues overnight and on weekends. Starting another job, service, and pickup wait until opening.

Store event timestamps in UTC. Convert the current time to `Pacific Standard Time` for the local weekday/hour comparison, using Power Automate’s [time-zone conversion](https://learn.microsoft.com/en-us/power-automate/convert-time-zone). The app uses the equivalent `America/Los_Angeles` zone. Do not subtract a fixed eight hours; daylight saving time changes the offset.

Before opening, leave the event Pending until 10:30 that weekday. After closing or on a weekend, use 10:30 on the next weekday. Convert that local opening back to UTC when saving NotBefore. Re-evaluate hours on every attempt. Use persistent pending records rather than keeping one flow run delayed through an entire weekend. Holidays and exceptional closures are not currently in the hardcoded schedule; adding them needs an agreed override shared with the app.

For example, a Friday 6 p.m. print expected to take three hours finishes at 9 p.m. Its earliest regular pickup is Monday 10:30 a.m. The estimate alone must not mark the physical print ready: staff must set the pickup status after checking it.

The app’s ETA logic lives in [shared/bambu-wait.js](../shared/bambu-wait.js), with examples in [tests/bambu-wait.test.js](../tests/bambu-wait.test.js). Keep wait calculations there; the flow needs the same opening-hours policy for message delivery, not a competing ETA calculation.

### 6. Dispatch and record the result

For each due Pending event, re-read the job. Cancel it if the job has closed or no longer has the triggering status; hold it if the printer is paused. Check the current recipient, then mark the event Sending before the send action. Start with one channel. Add a second channel only after its routing and message wording are agreed.

Example messages:

- **Your turn:** “Hi [name], it’s your turn on Bambu! Please come to the DCI Lab printer.”
- **Pickup:** “Hi [name], [print name] is ready. Pick it up on [printer] during DCI Lab hours: Monday–Friday, 10:30 a.m.–7 p.m.”

Use the Sheet value as message data, not HTML or executable expressions. Escape names and job text if building HTML emails. Never guess an email address from a display name. GCI’s receipt CC/BCC rules belong to GCI and are not DCI defaults.

After confirmed success, mark Sent with the timestamp and any available message reference. If sending may have succeeded but saving Sent fails, mark/reconcile **Needs review**; do not blindly resend. A Sending record left behind by an interrupted run also needs reconciliation. Email delivery and a SharePoint update are separate operations, so this design reduces duplicates but cannot promise exactly-once delivery.

### 7. Handle failures visibly

Wrap reading/processing and dispatch in named scopes. Use **Configure run after** to record failed or timed-out actions and bounded backoff for safe reads. A send retry after an ambiguous result can duplicate a message; inspect that case before retrying. Keep exception records minimal: event key, failed step, timestamp, run link, and a short sanitized error. Microsoft’s [error-handling guidance](https://learn.microsoft.com/en-us/power-automate/guidance/coding-guidelines/error-handling) covers scopes, failure paths, and retries.

Give staff a Pending / Sent / Needs review view. A successful Sheet read is not proof that a notification was delivered. During an outage, retain pending events without declaring a student notified. Before retrying an old event, check its current Sheet status again.

## Test before enabling

Use a test Sheet, test ledger, and explicitly chosen test destination. Keep production sends disabled until the lab has reviewed the result.

| Test | Expected result |
| --- | --- |
| Initial read includes old Serving/pickup rows | Baseline only; no backlog blast |
| Waiting → Serving, then several unchanged checks | One turn message |
| Same job → Ready for pickup | One separate pickup message |
| Status toggles back to a previously notified phase | No automatic repeat |
| Two students share a name but have different IDs | Independent jobs |
| Duplicate/missing ID or recipient | Exception; no guessed destination |
| Queue has more than 256 rows | All pages handled; no silent truncation |
| Sheet page or ledger write fails | No partial snapshot advance that loses events |
| Printer paused, then restored | Recheck status and hours before any pending send |
| Friday night / weekend / DST change | Delivery waits until the correct Pacific opening |
| Pending pickup is completed before opening | Cancel stale event |
| Message sent but receipt save fails | Needs review; no blind resend |
| Website is closed | Cloud messages still work; on-screen alerts wait for the app |

## Ownership and handoff

Choose a supported lab-owned connection arrangement and at least two maintainers. Sharing a flow does not transfer every connection or keep a departing owner’s sign-in valid; inspect the connection owners separately. Microsoft describes [flow sharing and owner access](https://learn.microsoft.com/en-us/power-automate/create-team-flows).

Keep a handoff record with flow/environment links, source tab and column mapping, ledger location, status meanings, lab hours, connection owners, failure contact, last successful test, and pause/restart instructions. Export the reviewed flow package after changes, without putting credentials or student records in GitHub. Before graduation/account turnover, have the next maintainer reconnect and run the test cases.

The setup is complete only after the actual Bambu Sheet, tenant access, recipient routing, after-hours behavior, and duplicate handling have been tested. This document supplies the design; it does not establish that an automation is live.
