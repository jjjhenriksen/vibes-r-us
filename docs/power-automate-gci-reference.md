# GCI flow reference for the DCI design

Reviewed October 14, 2026. This uses the saved October 5 handoff and an older export. It is not a live health check of GCI’s current flows.

## Main reference: replacement-system handoff

The saved `makerspace-automation-architecture.md`, updated October 5, documents three replacement flows: **GCI Checkout Intake**, **GCI Team Action Intake**, and **GCI Makerspace Processor**. It describes successful live verification at that time; that historical report has not been rerun for this task. The saved `work/gci-excel-automation.zip` was also inspected directly to verify the packaged flow steps.

The recorded structure is:

1. Checkout and team-action submissions become uniquely named JSON queue files in the existing SharePoint document library.
2. One scheduled processor runs every five minutes, with concurrency one, and processes queued events in order.
3. Existing Excel workbooks retain inventory and drawer records. `GCIEvents` stores accepted/rejected events, `GCILoans` stores loan state, and `GCINotifications` stores notification IDs, content, recipients, state, and errors.
4. Stable event IDs prevent normal processing retries from applying the same stock change twice.
5. Notices become Sending before mail is attempted and Sent afterward. Uncertain sends require checking delivery before requeueing.
6. Receipt and reminder routing are separate rules; reminders depend on current outstanding loans and due dates.

This replacement design **retains Excel and introduces no SharePoint Lists**. Those facts correct the earlier proposal to move operational records into Lists. DCI can reuse the durable-event and notification-state patterns while retaining Google Sheets for its print queue.

Local source: `outputs/makerspace-automation-architecture.md` in the October 1 GCI workspace (`jacqueline-that-would-be-amazing-another`). It was read directly for this guide. Account-specific routing and source identifiers are intentionally omitted here.

The replacement package confirms Forms → Get response details → Normalize submission → Create file in each intake. Its processor has a five-minute `Pacific Standard Time` recurrence, one concurrent run, sequential queue and message loops, Office Script processing, and explicit `Mark_notice_sent` / `Mark_notice_failed` actions. Package definitions can lag later designer edits; these checks establish the saved structure, not current deployment equivalence.

Definition SHA-256 fingerprints for the inspected replacement package:

| Flow | SHA-256 |
| --- | --- |
| GCI Checkout Intake | `ef3d948913f2a269b4552113b39b56a8a680409d328ea6c8f591abf0ce6bd7ed` |
| GCI Team Action Intake | `5dcaedc47924e9851b18217403e94db7e91af5df0594b5725ac07948fb9762f5` |
| GCI Makerspace Processor | `4a0624ccaf9a15cf9be62c90b53b6514bbf6a814f0810390945e3ebc23ba3720` |

## Additional reference: legacy export

- Local export: `GCIcheckoutbaseline_20261001233624.zip` (October 1 filename), supplied previously and present in Downloads.
- Export display name: **GCI Inventory Management**.
- Definition: `Microsoft.Flow/flows/d804bc48-b86e-4cf6-977b-6ece539799be/definition.json`.
- Definition SHA-256: `3590d81b24a544835afeb1960cfdef8ae08ceba4261f1f1537711d1a2336e3f3`.

Only the structure is documented here. The package, connection identifiers, form/workbook identifiers, message bodies, and recipient addresses have not been copied into this repository. The replacement handoff above takes precedence for the later design.

## What the definition actually does

1. Microsoft Forms **When a new response is submitted** triggers the flow.
2. **Get response details** reads the submitted response.
3. **Split IDs** prepares the requested item IDs.
4. Excel **List rows present in a table** reads inventory, with Top Count set to 1,500.
5. The flow initializes SuccessList and FailureList, then processes each requested ID.
6. **Filter ID** must return exactly one match. A nested quantity check requires at least one available unit.
7. **Update a row** targets the trimmed ID in the `ID` column and sets `STATUS` to `Pending`. This action changes the status; it does not decrement quantity.
8. Successful and unsuccessful items are collected into separate arrays and formatted as HTML tables.
9. Two Outlook **Send an email (V2)** actions follow in sequence. The second requires the first to succeed.

The inspected definition does not contain a durable per-message delivery ledger. This observation is limited to this export, not a claim about newer GCI replacements.

## What to reuse for DCI

| GCI pattern | DCI adaptation |
| --- | --- |
| Separate intake from the scheduled processor | Poll the Sheet into durable notification events, then dispatch them |
| Stable event and notice IDs | Separate one-time turn and pickup receipts for each print |
| Sending / Sent and manual uncertain-send review | Reconcile ambiguous delivery before retrying |
| Read the submitted record before acting | Read the authoritative Sheet and recheck before messaging |
| Require exactly one matching ID | Reject duplicate/missing print IDs |
| Conditions before a record update | Validate status, recipient, printer availability, and lab hours before delivery |
| Separate success/failure summaries | Keep staff-visible delivery outcomes and exceptions |
| Explicit action dependencies | Save a durable notification event before advancing the observed-status snapshot |
| Familiar staff-maintained records | Keep Google Sheets as the queue authority |

## What to change for DCI

Use scheduled polling because the queue is edited in Google Sheets; a Forms-submission trigger alone would miss later status changes. Keep turn and pickup as different events. Add persistent pending/sent receipts, and hold after-hours events until a weekday opening.

Do not import the GCI package unchanged: its Forms, Excel, and Outlook connections are specific to another workflow. Do not inherit its recipients or make one failed student message prevent unrelated jobs from being examined. The legacy export’s fixed 1,500-row read is also not a reason to skip paging the DCI queue.

The [DCI build guide](power-automate.md) describes these adaptations as a proposal. No GCI flow was edited, run, enabled, or copied into production during this documentation work.
